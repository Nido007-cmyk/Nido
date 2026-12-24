/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidogeo

import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import android.net.Uri
import android.util.Base64
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.text.Collator
import java.util.concurrent.Executors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel

/**
 * Lo pesado de los mapas sin red, fuera del hilo de JavaScript (2026-12-21):
 * montar la red de calles, buscar rutas y nombres, y leer las imágenes.
 *
 * Aquí no se comprueba el fichero: solo llega la ruta de un pack que
 * src/maps/mbtiles.ts ya abrió tras verificar su huella. Todo se abre para
 * leer, y nada usa la red.
 */
class NidoStreetsModule : Module() {
  private companion object {
    /** Una fila de SQLite en Android no pasa de 2 MB: los bloques grandes se leen a trozos. */
    const val CHUNK = 1 shl 20
    const val MAX_TILE_BYTES = 1 shl 20
    const val MAX_PART_BYTES = 256L shl 20
    const val PNG_PREFIX = "data:image/png;base64,"
    val PNG_MAGIC = byteArrayOf(0x89.toByte(), 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)
  }

  private val streetThread = Executors.newSingleThreadExecutor { Thread(it, "nido-streets") }
  private val tileThreads = Executors.newFixedThreadPool(2) { Thread(it, "nido-tiles") }
  private val streetScope = CoroutineScope(SupervisorJob() + streetThread.asCoroutineDispatcher())
  private val tileScope = CoroutineScope(SupervisorJob() + tileThreads.asCoroutineDispatcher())

  /**
   * MN-8: cada apertura de un pack en JavaScript trae su propia llave
   * (attachStreets en index.ts), y todo lo de aquí va por esa llave, no
   * por la ruta del fichero: al reabrir el mismo mapa, cerrar la apertura
   * vieja ya no suelta la red ni la conexión de imágenes de la nueva, y la
   * nueva no lee imágenes de una conexión que apunta al fichero anterior.
   */
  private val packs = HashMap<String, String>()

  /** Solo la toca el hilo de calles. Una red a la vez: la de la última apertura que la pidió. */
  private var engine: Pair<String, StreetEngine>? = null
  private val tileDbs = HashMap<String, SQLiteDatabase>()

  /** La última ruta pedida: las anteriores dejan de buscarse. */
  @Volatile private var wantedRoute = 0

  override fun definition() = ModuleDefinition {
    Name("NidoStreets")

    /** Da de alta una apertura del pack (MN-8): su llave y el fichero ya verificado. */
    Function("attach") { pack: String, path: String ->
      synchronized(packs) { packs[pack] = path }
      true
    }

    /** Monta la red de calles de esa apertura. Devuelve cuántos tramos tiene. */
    AsyncFunction("open") { pack: String -> engineFor(pack).graph.edgeCount }.runOnQueue(streetScope)

    Function("wantRoute") { id: Int ->
      wantedRoute = id
      true
    }

    AsyncFunction("route") { pack: String, id: Int, from: List<Double>, to: List<Double>, mode: String ->
      val r = engineFor(pack).route(
        from[0], from[1], to[0], to[1],
        if (mode == "car") StreetGraph.CAR else StreetGraph.FOOT,
      ) { wantedRoute != id }
      mapOf(
        "status" to r.status.name.lowercase().replace('_', '-'),
        "legs" to r.legs.toList(),
        "points" to r.points.toList(),
        "names" to r.names,
      )
    }.runOnQueue(streetScope)

    AsyncFunction("searchStreets") { pack: String, query: String, from: List<Double>?, limit: Int ->
      val collator = Collator.getInstance()
      val hits = engineFor(pack).searchStreets(
        query,
        from?.getOrNull(0) ?: Double.NaN,
        from?.getOrNull(1) ?: Double.NaN,
        limit.coerceIn(1, 100),
      ) { a, b -> collator.compare(a, b) }
      hits.map {
        mapOf(
          "name" to it.street.name,
          "lat" to it.street.lat,
          "lon" to it.street.lon,
          "score" to it.score,
        )
      }
    }.runOnQueue(streetScope)

    /** Una imagen del mapa lista para enseñar, o null si el pack no la trae. */
    AsyncFunction("tile") { pack: String, z: Int, x: Int, row: Int -> readTile(pack, z, x, row) }.runOnQueue(tileScope)

    /** Suelta la memoria y los ficheros de una apertura que se cierra; las demás siguen con lo suyo. */
    AsyncFunction("close") { pack: String ->
      synchronized(packs) { packs.remove(pack) }
      if (engine?.first == pack) engine = null
      synchronized(tileDbs) { tileDbs.remove(pack) }?.close()
      true
    }.runOnQueue(streetScope)

    OnDestroy {
      streetScope.cancel()
      tileScope.cancel()
      streetThread.shutdown()
      tileThreads.shutdown()
      synchronized(tileDbs) {
        tileDbs.values.forEach { it.close() }
        tileDbs.clear()
      }
      synchronized(packs) { packs.clear() }
    }
  }

  /** El fichero de una apertura viva, o null si ya se cerró. */
  private fun pathOf(pack: String): String? = synchronized(packs) { packs[pack] }

  private fun engineFor(pack: String): StreetEngine {
    engine?.let { if (it.first == pack) return it.second }
    engine = null // la anterior se suelta antes de montar otra
    val path = requireNotNull(pathOf(pack)) { "map pack closed" }
    val db = openDb(path)
    val graph = try {
      StreetGraph.decode { part -> readPart(db, part) }
    } finally {
      db.close()
    }
    return StreetEngine(graph).also { engine = pack to it }
  }

  private fun openDb(path: String): SQLiteDatabase = SQLiteDatabase.openDatabase(
    if (path.startsWith("file:")) requireNotNull(Uri.parse(path).path) { "bad path" } else path,
    null,
    SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS,
    // El manejador de fábrica borra un fichero que no se puede leer: un mapa
    // de cientos de megas desaparecería sin preguntar.
    DatabaseErrorHandler { Log.w("NidoStreets", "map pack unreadable") },
  )

  private fun readPart(db: SQLiteDatabase, name: String): ByteArray? {
    val size = db.rawQuery("SELECT length(data) FROM graph WHERE name = ?", arrayOf(name)).use {
      if (it.moveToFirst()) it.getLong(0) else return null
    }
    require(size in 0..MAX_PART_BYTES) { "graph: $name has $size bytes" }
    val out = ByteArray(size.toInt())
    var at = 0
    while (at < out.size) {
      val got = db.rawQuery("SELECT substr(data, ${at + 1}, $CHUNK) FROM graph WHERE name = ?", arrayOf(name)).use {
        if (it.moveToFirst()) it.getBlob(0) else null
      }
      require(got != null && got.isNotEmpty() && at + got.size <= out.size) { "graph: $name cut short" }
      got.copyInto(out, at)
      at += got.size
    }
    return out
  }

  private fun readTile(pack: String, z: Int, x: Int, row: Int): String? {
    // Una apertura ya cerrada no abre otra conexión que nadie cerraría.
    val db = synchronized(tileDbs) {
      tileDbs[pack] ?: (pathOf(pack) ?: return null).let { openDb(it).also { db -> tileDbs[pack] = db } }
    }
    val png = db.rawQuery(
      "SELECT tile_data FROM tiles WHERE zoom_level = $z AND tile_column = $x AND tile_row = $row AND length(tile_data) <= $MAX_TILE_BYTES",
      null,
    ).use { if (it.moveToFirst()) it.getBlob(0) else null } ?: return null
    if (png.size < PNG_MAGIC.size || PNG_MAGIC.indices.any { png[it] != PNG_MAGIC[it] }) return null
    return PNG_PREFIX + Base64.encodeToString(png, Base64.NO_WRAP)
  }
}
