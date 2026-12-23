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

  /** Solo la toca el hilo de calles. Una red a la vez: la del mapa abierto. */
  private var engine: Pair<String, StreetEngine>? = null
  private val tileDbs = HashMap<String, SQLiteDatabase>()

  /** La última ruta pedida: las anteriores dejan de buscarse. */
  @Volatile private var wantedRoute = 0

  override fun definition() = ModuleDefinition {
    Name("NidoStreets")

    /** Monta la red de calles del pack. Devuelve cuántos tramos tiene. */
    AsyncFunction("open") { path: String -> engineFor(path).graph.edgeCount }.runOnQueue(streetScope)

    Function("wantRoute") { id: Int ->
      wantedRoute = id
      true
    }

    AsyncFunction("route") { path: String, id: Int, from: List<Double>, to: List<Double>, mode: String ->
      val r = engineFor(path).route(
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

    AsyncFunction("searchStreets") { path: String, query: String, from: List<Double>?, limit: Int ->
      val collator = Collator.getInstance()
      val hits = engineFor(path).searchStreets(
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
    AsyncFunction("tile") { path: String, z: Int, x: Int, row: Int -> readTile(path, z, x, row) }.runOnQueue(tileScope)

    /** Suelta la memoria y los ficheros de un pack que se cierra. */
    AsyncFunction("close") { path: String ->
      if (engine?.first == path) engine = null
      synchronized(tileDbs) { tileDbs.remove(path) }?.close()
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
    }
  }

  private fun engineFor(path: String): StreetEngine {
    engine?.let { if (it.first == path) return it.second }
    engine = null // la anterior se suelta antes de montar otra
    val db = openDb(path)
    val graph = try {
      StreetGraph.decode { part -> readPart(db, part) }
    } finally {
      db.close()
    }
    return StreetEngine(graph).also { engine = path to it }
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

  private fun readTile(path: String, z: Int, x: Int, row: Int): String? {
    val db = synchronized(tileDbs) { tileDbs.getOrPut(path) { openDb(path) } }
    val png = db.rawQuery(
      "SELECT tile_data FROM tiles WHERE zoom_level = $z AND tile_column = $x AND tile_row = $row AND length(tile_data) <= $MAX_TILE_BYTES",
      null,
    ).use { if (it.moveToFirst()) it.getBlob(0) else null } ?: return null
    if (png.size < PNG_MAGIC.size || PNG_MAGIC.indices.any { png[it] != PNG_MAGIC[it] }) return null
    return PNG_PREFIX + Base64.encodeToString(png, Base64.NO_WRAP)
  }
}
