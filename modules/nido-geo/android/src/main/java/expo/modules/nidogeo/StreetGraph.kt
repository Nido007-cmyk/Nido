/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidogeo

import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max

/**
 * La red de calles de un pack de mapa, en memoria y lista para buscar.
 *
 * Es la misma que lee src/maps/routing.ts (tabla `graph`, formato en
 * scripts/build-map-pack.py), con arreglos planos: San Diego son 420.229
 * tramos, y montarla en JavaScript congelaba la pantalla. Sin Android:
 * jvm-check/StreetEngineCheck.kt la prueba en la JVM y
 * scripts/check-streets-parity.mjs la compara con la versión TypeScript.
 */
class StreetGraph private constructor(
  val lat: DoubleArray,
  val lon: DoubleArray,
  val from: IntArray,
  val to: IntArray,
  val name: IntArray,
  val geomStart: IntArray,
  val geomCount: IntArray,
  val cls: ByteArray,
  val flags: ByteArray,
  val length: FloatArray,
  /** Puntos intermedios, lat y lon alternadas, en diezmillonésimas de grado. */
  val geom: IntArray,
  val names: Array<String>,
) {
  val vertexCount get() = lat.size
  val edgeCount get() = from.size

  /** Tramos por vértice: los de `v` están en adjEdge[adjStart[v] until adjStart[v + 1]]. */
  val adjStart = IntArray(vertexCount + 1)
  val adjEdge = IntArray(2 * edgeCount)

  // Rejilla para pegar un punto a la calle más cercana.
  private val cellRow0: Int
  private val cellCol0: Int
  private val cellRows: Int
  private val cellCols: Int
  private val cellStart: IntArray
  private val cellEdge: IntArray

  /** Parte conexa de cada vértice, por modo; y la mayor de cada uno. */
  private val component = Array(2) { IntArray(0) }
  private val mainComponent = IntArray(2)

  init {
    for (e in 0 until edgeCount) {
      adjStart[from[e] + 1]++
      adjStart[to[e] + 1]++
    }
    for (v in 0 until vertexCount) adjStart[v + 1] += adjStart[v]
    val fill = adjStart.copyOf(vertexCount)
    for (e in 0 until edgeCount) {
      adjEdge[fill[from[e]]++] = e
      adjEdge[fill[to[e]]++] = e
    }

    var r0 = Int.MAX_VALUE
    var r1 = Int.MIN_VALUE
    var c0 = Int.MAX_VALUE
    var c1 = Int.MIN_VALUE
    fun see(la: Double, lo: Double) {
      val r = cellOf(la)
      val c = cellOf(lo)
      if (r < r0) r0 = r
      if (r > r1) r1 = r
      if (c < c0) c0 = c
      if (c > c1) c1 = c
    }
    for (v in 0 until vertexCount) see(lat[v], lon[v])
    for (p in 0 until geom.size / 2) see(geom[2 * p] / SCALE, geom[2 * p + 1] / SCALE)
    if (r0 > r1) {
      r0 = 0; r1 = -1; c0 = 0; c1 = -1
    }
    cellRow0 = r0
    cellCol0 = c0
    cellRows = r1 - r0 + 1
    cellCols = c1 - c0 + 1
    require(cellRows.toLong() * cellCols <= MAX_CELLS) { "graph: area too large" }
    val counts = IntArray(cellRows * cellCols + 1)
    val stamp = IntArray(cellRows * cellCols)
    eachEdgeCell(stamp, 1) { cell, _ -> counts[cell + 1]++ }
    for (i in 0 until cellRows * cellCols) counts[i + 1] += counts[i]
    cellStart = counts
    cellEdge = IntArray(counts[cellRows * cellCols])
    val at = counts.copyOf(cellRows * cellCols)
    eachEdgeCell(stamp, 1 + edgeCount) { cell, e -> cellEdge[at[cell]++] = e }

    for (mode in 0..1) labelComponents(mode)
  }

  /** Celdas que pisa cada tramo, una vez por tramo, también por el medio de un tramo largo y recto. */
  private inline fun eachEdgeCell(stamp: IntArray, base: Int, body: (Int, Int) -> Unit) {
    for (e in 0 until edgeCount) {
      val n = pointCount(e)
      var la0 = pointLat(e, 0)
      var lo0 = pointLon(e, 0)
      for (k in 1 until n) {
        val la1 = pointLat(e, k)
        val lo1 = pointLon(e, k)
        val steps = max(1, floor(max(Math.abs(la1 - la0), Math.abs(lo1 - lo0)) / (CELL_DEG / 2)).toInt() + 1)
        for (s in 0..steps) {
          val t = s.toDouble() / steps
          // El redondeo de un punto justo en el borde no debe salirse de la rejilla.
          val row = (cellOf(la0 + t * (la1 - la0)) - cellRow0).coerceIn(0, cellRows - 1)
          val col = (cellOf(lo0 + t * (lo1 - lo0)) - cellCol0).coerceIn(0, cellCols - 1)
          val cell = row * cellCols + col
          if (stamp[cell] != base + e) {
            stamp[cell] = base + e
            body(cell, e)
          }
        }
        la0 = la1
        lo0 = lo1
      }
    }
  }

  fun pointCount(e: Int): Int = geomCount[e] + 2

  fun pointLat(e: Int, k: Int): Double = when (k) {
    0 -> lat[from[e]]
    geomCount[e] + 1 -> lat[to[e]]
    else -> geom[2 * (geomStart[e] + k - 1)] / SCALE
  }

  fun pointLon(e: Int, k: Int): Double = when (k) {
    0 -> lon[from[e]]
    geomCount[e] + 1 -> lon[to[e]]
    else -> geom[2 * (geomStart[e] + k - 1) + 1] / SCALE
  }

  fun canGo(e: Int, mode: Int, forward: Boolean): Boolean {
    val f = flags[e].toInt()
    return if (mode == FOOT) f and FLAG_FOOT != 0 else f and (if (forward) FLAG_CAR_FWD else FLAG_CAR_BWD) != 0
  }

  /** Segundos para recorrer [meters] de un tramo. Las mismas cuentas que edgeSeconds en routing.ts. */
  fun seconds(e: Int, meters: Double, mode: Int): Double {
    val c = cls[e].toInt().let { if (it in CLASSES.indices) it else RESIDENTIAL }
    if (mode == FOOT) return meters / FOOT_SPEED[c] * (if (name[e] < 0 && FOOT_SIDE[c]) 1.2 else 1.0)
    return meters / CAR_SPEED[c]
  }

  private fun labelComponents(mode: Int) {
    val parent = IntArray(vertexCount) { it }
    fun root(v0: Int): Int {
      var v = v0
      while (parent[v] != v) {
        parent[v] = parent[parent[v]]
        v = parent[v]
      }
      return v
    }
    for (e in 0 until edgeCount) {
      if (!canGo(e, mode, true) && !canGo(e, mode, false)) continue
      val a = root(from[e])
      val b = root(to[e])
      if (a != b) parent[max(a, b)] = minOf(a, b)
    }
    val size = IntArray(vertexCount)
    var best = -1
    for (v in 0 until vertexCount) {
      val r = root(v)
      parent[v] = r
      size[r]++
      if (best < 0 || size[r] > size[best]) best = r
    }
    component[mode] = parent
    mainComponent[mode] = best
  }

  /** ¿El tramo está en la parte principal de la red (y no en un patio cerrado)? */
  fun inMainNetwork(e: Int, mode: Int): Boolean = component[mode][from[e]] == mainComponent[mode]

  /** Un punto pegado a un tramo. [along]: metros desde el inicio; [off]: metros hasta la calle. */
  class Snap(val edge: Int, val along: Double, val lat: Double, val lon: Double, val off: Double)

  private val seen = IntArray(edgeCount)
  private var seenGen = 0

  /**
   * Las calles más cercanas por las que se puede ir en [mode], a menos de
   * [maxM]: las [few] más próximas y las [few] más próximas de la red
   * principal, de cerca a lejos. Con una sola, un destino pegado a un patio sin
   * salida daba «no hay ruta».
   */
  fun snaps(la: Double, lo: Double, mode: Int, maxM: Double, few: Int = 4): List<Snap> {
    if (cellRows <= 0 || cellCols <= 0) return emptyList()
    val kx = M_PER_DEG * Math.cos(Math.toRadians(la))
    val px = lo * kx
    val py = la * M_PER_DEG
    val row = cellOf(la)
    val col = cellOf(lo)
    val reach = max(1, Math.ceil(maxM / 111195.0 / CELL_DEG / max(0.2, Math.cos(Math.toRadians(la)))).toInt())
    seenGen++
    val found = ArrayList<Snap>()
    for (r in row - reach..row + reach) {
      if (r < cellRow0 || r >= cellRow0 + cellRows) continue
      for (c in col - reach..col + reach) {
        if (c < cellCol0 || c >= cellCol0 + cellCols) continue
        val cell = (r - cellRow0) * cellCols + (c - cellCol0)
        for (i in cellStart[cell] until cellStart[cell + 1]) {
          val e = cellEdge[i]
          if (seen[e] == seenGen) continue
          seen[e] = seenGen
          if (!canGo(e, mode, true) && !canGo(e, mode, false)) continue
          nearest(e, px, py, kx, maxM)?.let { found.add(it) }
        }
      }
    }
    found.sortWith(compareBy({ it.off }, { it.edge }))
    val out = LinkedHashMap<Int, Snap>()
    for (s in found.take(few)) out[s.edge] = s
    var main = 0
    for (s in found) {
      if (main == few) break
      if (!inMainNetwork(s.edge, mode)) continue
      main++
      out[s.edge] = s
    }
    return out.values.sortedWith(compareBy({ it.off }, { it.edge }))
  }

  private fun nearest(e: Int, px: Double, py: Double, kx: Double, maxM: Double): Snap? {
    var best = Double.MAX_VALUE
    var bestLat = 0.0
    var bestLon = 0.0
    var bestAlong = 0.0
    var walked = 0.0
    val n = pointCount(e)
    var la0 = pointLat(e, 0)
    var lo0 = pointLon(e, 0)
    for (k in 1 until n) {
      val la1 = pointLat(e, k)
      val lo1 = pointLon(e, k)
      val ax = lo0 * kx
      val ay = la0 * M_PER_DEG
      val dx = lo1 * kx - ax
      val dy = la1 * M_PER_DEG - ay
      val seg = hypot(dx, dy)
      val t = if (seg > 0) (((px - ax) * dx + (py - ay) * dy) / (seg * seg)).coerceIn(0.0, 1.0) else 0.0
      val off = hypot(px - (ax + t * dx), py - (ay + t * dy))
      if (off < best) {
        best = off
        bestLat = la0 + t * (la1 - la0)
        bestLon = lo0 + t * (lo1 - lo0)
        bestAlong = walked + t * seg
      }
      walked += seg
      la0 = la1
      lo0 = lo1
    }
    if (best > maxM) return null
    // El largo guardado manda; se reescala lo recorrido.
    val along = if (walked > 0) bestAlong / walked * length[e] else 0.0
    return Snap(e, along, bestLat, bestLon, best)
  }

  companion object {
    const val FOOT = 0
    const val CAR = 1
    const val FLAG_FOOT = 1
    const val FLAG_CAR_FWD = 2
    const val FLAG_CAR_BWD = 4
    const val SCALE = 1e7
    const val CELL_DEG = 0.004
    const val M_PER_DEG = 111195.0798
    /** Más celdas que esto (un país entero) no es un pack de ciudad: se rechaza. */
    const val MAX_CELLS = 16_000_000L

    /** En el orden del constructor (ROUTE_CLASSES de build-map-pack.py). */
    val CLASSES = arrayOf(
      "motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
      "pedestrian", "service", "motorway_link", "trunk_link", "primary_link", "secondary_link", "tertiary_link",
      "bridleway", "cycleway", "footway", "path", "steps", "track",
    )
    private const val RESIDENTIAL = 6
    const val FOOT_MPS = 1.35
    const val MAX_CAR_MPS = 100 / 3.6

    private val CAR_KMH = mapOf(
      "motorway" to 100, "trunk" to 80, "primary" to 60, "secondary" to 50, "tertiary" to 45, "unclassified" to 35,
      "residential" to 30, "living_street" to 15, "service" to 15, "motorway_link" to 60, "trunk_link" to 50,
      "primary_link" to 45, "secondary_link" to 40, "tertiary_link" to 35,
    )
    private val CAR_SPEED = DoubleArray(CLASSES.size) { (CAR_KMH[CLASSES[it]] ?: 30) / 3.6 }
    private val FOOT_SPEED = DoubleArray(CLASSES.size) { if (CLASSES[it] == "steps") FOOT_MPS * 0.5 else FOOT_MPS }
    private val SIDE = setOf("footway", "path", "cycleway", "track", "bridleway", "steps", "service", "pedestrian")
    private val FOOT_SIDE = BooleanArray(CLASSES.size) { CLASSES[it] in SIDE }

    private fun cellOf(deg: Double): Int = floor(deg / CELL_DEG).toInt()

    /**
     * Lee las filas de la tabla `graph`. Lanza si no cuadran entre sí: mejor
     * sin rutas que con una red rota.
     */
    fun decode(part: (String) -> ByteArray?): StreetGraph {
      fun need(k: String): ByteBuffer =
        ByteBuffer.wrap(requireNotNull(part(k)) { "graph: missing $k" }).order(ByteOrder.LITTLE_ENDIAN)
      val v = need("v")
      val nv = v.remaining() / 8
      require(v.remaining() % 8 == 0) { "graph: bad size" }
      val lat = DoubleArray(nv)
      val lon = DoubleArray(nv)
      for (i in 0 until nv) {
        lat[i] = v.getInt() / SCALE
        lon[i] = v.getInt() / SCALE
        require(lat[i] in -90.0..90.0 && lon[i] in -180.0..180.0) { "graph: vertex $i off the world" }
      }
      val g = need("g")
      require(g.remaining() % 8 == 0) { "graph: bad size" }
      val geom = IntArray(g.remaining() / 4).also { g.asIntBuffer().get(it) }
      val points = geom.size / 2
      for (i in 0 until points) {
        require(geom[2 * i] in -900_000_000..900_000_000 && geom[2 * i + 1] in -1_800_000_000..1_800_000_000) { "graph: point $i off the world" }
      }
      val names = parseNames(String(requireNotNull(part("names")) { "graph: missing names" }, Charsets.UTF_8))
      val e = need("e")
      val el = need("el")
      val ne = e.remaining() / 24
      require(e.remaining() % 24 == 0 && el.remaining() == 4 * ne) { "graph: edges and lengths differ" }
      val from = IntArray(ne)
      val to = IntArray(ne)
      val name = IntArray(ne)
      val start = IntArray(ne)
      val count = IntArray(ne)
      val cls = ByteArray(ne)
      val flags = ByteArray(ne)
      val length = FloatArray(ne)
      for (i in 0 until ne) {
        from[i] = e.getInt()
        to[i] = e.getInt()
        name[i] = e.getInt()
        start[i] = e.getInt()
        count[i] = e.getInt()
        val cf = e.getInt()
        cls[i] = (cf shr 8).toByte()
        flags[i] = cf.toByte()
        length[i] = el.getFloat()
        require(from[i] in 0 until nv && to[i] in 0 until nv && name[i] < names.size) { "graph: edge $i out of range" }
        require(start[i] >= 0 && count[i] >= 0 && start[i].toLong() + count[i] <= points) { "graph: edge $i geometry" }
        require(length[i].isFinite() && length[i] >= 0f) { "graph: edge $i length" }
      }
      return StreetGraph(lat, lon, from, to, name, start, count, cls, flags, length, geom, names)
    }

    /** Una lista JSON de textos, y nada más que eso. */
    fun parseNames(json: String): Array<String> {
      val out = ArrayList<String>()
      var i = 0
      fun ws() { while (i < json.length && json[i] in " \t\r\n") i++ }
      fun bad(): Nothing = throw IllegalArgumentException("graph: names")
      fun take(c: Char) { if (i >= json.length || json[i] != c) bad(); i++ }
      ws(); take('['); ws()
      if (i < json.length && json[i] == ']') return emptyArray()
      while (true) {
        ws(); take('"')
        val sb = StringBuilder()
        while (true) {
          if (i >= json.length) bad()
          val c = json[i++]
          if (c == '"') break
          if (c != '\\') { sb.append(c); continue }
          if (i >= json.length) bad()
          when (val x = json[i++]) {
            '"', '\\', '/' -> sb.append(x)
            'b' -> sb.append('\b')
            'f' -> sb.append('\u000C')
            'n' -> sb.append('\n')
            'r' -> sb.append('\r')
            't' -> sb.append('\t')
            'u' -> {
              if (i + 4 > json.length) bad()
              sb.append((json.substring(i, i + 4).toIntOrNull(16) ?: bad()).toChar())
              i += 4
            }
            else -> bad()
          }
        }
        out.add(sb.toString())
        ws()
        if (i >= json.length) bad()
        when (json[i++]) {
          ',' -> continue
          ']' -> break
          else -> bad()
        }
      }
      ws()
      if (i != json.length) bad()
      return out.toTypedArray()
    }
  }
}
