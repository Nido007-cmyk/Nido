/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidogeo

import java.text.Normalizer
import java.util.Locale
import kotlin.math.abs
import kotlin.math.hypot

/**
 * Rutas y nombres de calle sobre una StreetGraph (2026-12-21).
 *
 * La ruta es la más rápida (A*), a pie o en coche con sus sentidos. Devuelve
 * los tramos recorridos; los pasos «gira a la derecha en…» los sigue
 * escribiendo routing.ts, que es donde están sus pruebas y sus textos.
 *
 * Una instancia la usa un solo hilo a la vez (el del módulo).
 */
class StreetEngine(val graph: StreetGraph) {
  enum class Status { OK, OFF_NETWORK, NO_ROUTE, CANCELLED }

  /**
   * [legs]: por tramo, seis números: metro inicial, metro final, largo, clase,
   * permisos y cuántos puntos tiene. [points]: lat y lon de todos, seguidos.
   */
  class Result(val status: Status, val legs: DoubleArray, val points: DoubleArray, val names: List<String>, val seconds: Double, val visited: Int)

  private val nv = graph.vertexCount
  private val dist = DoubleArray(nv)
  private val prev = IntArray(nv)
  private val done = BooleanArray(nv)
  private val heap = Heap()

  // Cota inferior de la distancia: metros por grado de longitud en la latitud
  // más lejana del ecuador, donde son menos. Nunca sobrestima.
  private val kxMin = StreetGraph.M_PER_DEG * Math.cos(Math.toRadians(graph.lat.fold(0.0) { m, x -> maxOf(m, abs(x)) }))

  /** [cancelled] se consulta cada 4.096 cruces: una ruta nueva no espera a la vieja. */
  fun route(fromLat: Double, fromLon: Double, toLat: Double, toLon: Double, mode: Int, cancelled: () -> Boolean = { false }): Result {
    // Primero lo cercano; si de ahí no se puede salir o llegar, un poco más lejos.
    // Si cerca no hay calle, también se mira más lejos (un aeropuerto tiene su
    // punto en medio, lejos de la calle de coches). Fuera de la red solo si
    // tampoco lejos hay calle. Igual que routeBetween en routing.ts.
    for (widen in 0..1) {
      val a = graph.snaps(fromLat, fromLon, mode, if (widen == 0) 300.0 else 800.0, if (widen == 0) 4 else 24)
      val b = graph.snaps(toLat, toLon, mode, if (widen == 0) 400.0 else 1000.0, if (widen == 0) 4 else 24)
      if (a.isEmpty() || b.isEmpty()) {
        if (widen == 1) return empty(Status.OFF_NETWORK)
        continue
      }
      val r = search(a, b, toLat, toLon, mode, cancelled)
      if (r.status != Status.NO_ROUTE) return r
    }
    return empty(Status.NO_ROUTE)
  }

  private fun empty(s: Status, visited: Int = 0) = Result(s, DoubleArray(0), DoubleArray(0), emptyList(), 0.0, visited)

  private fun search(a: List<StreetGraph.Snap>, b: List<StreetGraph.Snap>, toLat: Double, toLon: Double, mode: Int, cancelled: () -> Boolean): Result {
    val g = graph
    dist.fill(Double.POSITIVE_INFINITY)
    prev.fill(NONE)
    done.fill(false)
    heap.clear()
    val top = if (mode == StreetGraph.FOOT) StreetGraph.FOOT_MPS else StreetGraph.MAX_CAR_MPS
    val scale = 0.999 / top
    fun h(v: Int): Double = hypot((g.lon[v] - toLon) * kxMin, (g.lat[v] - toLat) * StreetGraph.M_PER_DEG) * scale

    var best = Double.POSITIVE_INFINITY
    var bestVertex = -1
    var bestEnd = -1
    var direct: Pair<Int, Int>? = null
    for ((i, s) in a.withIndex()) for ((j, t) in b.withIndex()) {
      if (s.edge != t.edge || !g.canGo(s.edge, mode, t.along >= s.along)) continue
      val c = (s.off + t.off) * OFF_ROAD_S_PER_M + g.seconds(s.edge, abs(t.along - s.along), mode)
      if (c < best) {
        best = c
        direct = i to j
      }
    }
    for ((i, s) in a.withIndex()) {
      val base = s.off * OFF_ROAD_S_PER_M
      if (g.canGo(s.edge, mode, false)) relax(g.from[s.edge], base + g.seconds(s.edge, s.along, mode), START - 2 * i, ::h)
      if (g.canGo(s.edge, mode, true)) relax(g.to[s.edge], base + g.seconds(s.edge, g.length[s.edge] - s.along, mode), START - 2 * i - 1, ::h)
    }
    // Los finales: por qué cruce se entra al tramo del destino, y cuánto cuesta desde ahí.
    val endVertex = IntArray(2 * b.size) { -1 }
    val endCost = DoubleArray(2 * b.size)
    for ((j, t) in b.withIndex()) {
      val base = t.off * OFF_ROAD_S_PER_M
      if (g.canGo(t.edge, mode, true)) {
        endVertex[2 * j] = g.from[t.edge]
        endCost[2 * j] = base + g.seconds(t.edge, t.along, mode)
      }
      if (g.canGo(t.edge, mode, false)) {
        endVertex[2 * j + 1] = g.to[t.edge]
        endCost[2 * j + 1] = base + g.seconds(t.edge, g.length[t.edge] - t.along, mode)
      }
    }

    var visits = 0
    while (heap.size > 0) {
      val u = heap.pop()
      if (done[u]) continue
      done[u] = true
      if (++visits and 4095 == 0 && cancelled()) return empty(Status.CANCELLED, visits)
      val du = dist[u]
      if (du + h(u) >= best) break
      for (k in endVertex.indices) {
        if (endVertex[k] == u && du + endCost[k] < best) {
          best = du + endCost[k]
          bestVertex = u
          bestEnd = k
          direct = null
        }
      }
      for (k in g.adjStart[u] until g.adjStart[u + 1]) {
        val e = g.adjEdge[k]
        val forward = g.from[e] == u
        if (!g.canGo(e, mode, forward)) continue
        val w = if (forward) g.to[e] else g.from[e]
        if (!done[w]) relax(w, du + g.seconds(e, g.length[e].toDouble(), mode), e, ::h)
      }
    }

    val legs = ArrayList<Leg>()
    val d = direct
    if (d != null) {
      legs.add(Leg(a[d.first].edge, a[d.first].along, b[d.second].along))
    } else {
      if (bestVertex < 0) return empty(Status.NO_ROUTE, visits)
      val t = b[bestEnd / 2]
      legs.add(Leg(t.edge, if (bestEnd % 2 == 0) 0.0 else g.length[t.edge].toDouble(), t.along))
      var v = bestVertex
      while (true) {
        val e = prev[v]
        if (e <= START) {
          val s = a[(START - e) / 2]
          legs.add(Leg(s.edge, s.along, if ((START - e) % 2 == 0) 0.0 else g.length[s.edge].toDouble()))
          break
        }
        val forward = g.to[e] == v
        val len = g.length[e].toDouble()
        legs.add(Leg(e, if (forward) 0.0 else len, if (forward) len else 0.0))
        v = if (forward) g.from[e] else g.to[e]
      }
      legs.reverse()
    }
    return pack(legs, best, visits)
  }

  private class Leg(val edge: Int, val from: Double, val to: Double)

  private inline fun relax(v: Int, cost: Double, via: Int, h: (Int) -> Double) {
    if (cost < dist[v]) {
      dist[v] = cost
      prev[v] = via
      heap.push(cost + h(v), v)
    }
  }

  private fun pack(legs: List<Leg>, seconds: Double, visited: Int): Result {
    val g = graph
    val head = DoubleArray(6 * legs.size)
    val points = DoubleArray(2 * legs.sumOf { g.pointCount(it.edge) })
    val names = ArrayList<String>(legs.size)
    var at = 0
    for ((i, l) in legs.withIndex()) {
      val e = l.edge
      val n = g.pointCount(e)
      head[6 * i] = l.from
      head[6 * i + 1] = l.to
      head[6 * i + 2] = g.length[e].toDouble()
      head[6 * i + 3] = (g.cls[e].toInt() and 0xff).toDouble()
      head[6 * i + 4] = (g.flags[e].toInt() and 0xff).toDouble()
      head[6 * i + 5] = n.toDouble()
      for (k in 0 until n) {
        points[at++] = g.pointLat(e, k)
        points[at++] = g.pointLon(e, k)
      }
      names.add(if (g.name[e] >= 0) g.names[g.name[e]] else "")
    }
    return Result(Status.OK, head, points, names, seconds, visited)
  }

  // ------------------------------------------------------------- calles

  class Street(val name: String, val folded: String, val lat: Double, val lon: Double)
  class StreetHit(val street: Street, val score: Int, val meters: Double)

  /** Un punto por calle: el medio de su tramo más largo. */
  val streets: List<Street> by lazy {
    val g = graph
    val best = IntArray(g.names.size) { -1 }
    val order = ArrayList<Int>()
    for (e in 0 until g.edgeCount) {
      val n = g.name[e]
      if (n < 0) continue
      if (best[n] < 0) order.add(n)
      if (best[n] < 0 || g.length[e] > g.length[best[n]]) best[n] = e
    }
    order.map { n ->
      val e = best[n]
      val k = g.pointCount(e)
      val two = k == 2
      Street(
        g.names[n],
        fold(g.names[n]),
        if (two) (g.pointLat(e, 0) + g.pointLat(e, 1)) / 2 else g.pointLat(e, k / 2),
        if (two) (g.pointLon(e, 0) + g.pointLon(e, 1)) / 2 else g.pointLon(e, k / 2),
      )
    }
  }

  /** Las calles que casan con [query]: mejor coincidencia, luego la más cercana, luego por nombre. */
  fun searchStreets(query: String, fromLat: Double, fromLon: Double, limit: Int, byName: Comparator<String> = naturalOrder()): List<StreetHit> {
    val q = fold(query)
    if (q.length < 2) return emptyList()
    val here = !fromLat.isNaN() && !fromLon.isNaN()
    return streets.mapNotNull { s ->
      val score = matchScore(s.folded, q)
      if (score == 0) null else StreetHit(s, score, if (here) meters(fromLat, fromLon, s.lat, s.lon) else 0.0)
    }.sortedWith(compareByDescending<StreetHit> { it.score }.thenBy { it.meters }.thenComparing({ it.street.name }, byName)).take(limit)
  }

  private class Heap {
    private var key = DoubleArray(1024)
    private var value = IntArray(1024)
    var size = 0
      private set

    fun clear() { size = 0 }

    fun push(k: Double, v: Int) {
      if (size == key.size) {
        key = key.copyOf(size * 2)
        value = value.copyOf(size * 2)
      }
      var i = size++
      while (i > 0) {
        val up = (i - 1) shr 1
        if (key[up] <= k) break
        key[i] = key[up]
        value[i] = value[up]
        i = up
      }
      key[i] = k
      value[i] = v
    }

    fun pop(): Int {
      val top = value[0]
      val k = key[--size]
      val v = value[size]
      var i = 0
      while (true) {
        var c = 2 * i + 1
        if (c >= size) break
        if (c + 1 < size && key[c + 1] < key[c]) c++
        if (key[c] >= k) break
        key[i] = key[c]
        value[i] = value[c]
        i = c
      }
      key[i] = k
      value[i] = v
      return top
    }
  }

  companion object {
    private const val NONE = -1
    private const val START = -2

    /** Ir campo a través hasta la calle cuesta el triple que andar: gana la calle de al lado salvo que no lleve a ningún sitio. */
    const val OFF_ROAD_S_PER_M = 3 / StreetGraph.FOOT_MPS

    fun meters(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
      val dLat = Math.toRadians(lat2 - lat1)
      val dLon = Math.toRadians(lon2 - lon1)
      val s = Math.sin(dLat / 2)
      val t = Math.sin(dLon / 2)
      val x = s * s + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * t * t
      return 2 * 6371008.8 * Math.asin(minOf(1.0, Math.sqrt(x)))
    }

    /** 3 empieza igual, 2 una palabra empieza igual, 1 lo contiene (con tres letras o más), 0 nada. */
    fun matchScore(text: String, q: String): Int = when {
      q.isEmpty() || text.isEmpty() -> 0
      text.startsWith(q) -> 3
      text.contains(" $q") -> 2
      q.length >= 3 && text.contains(q) -> 1
      else -> 0
    }

    /** Sin acentos ni mayúsculas y con lo que no es letra ni número hecho un espacio. Igual que fold en search.ts. */
    fun fold(s: String): String {
      val d = Normalizer.normalize(s, Normalizer.Form.NFD)
      val bare = StringBuilder(d.length)
      var i = 0
      while (i < d.length) {
        val c = d.codePointAt(i)
        i += Character.charCount(c)
        when (Character.getType(c).toByte()) {
          Character.NON_SPACING_MARK, Character.ENCLOSING_MARK, Character.COMBINING_SPACING_MARK -> Unit
          else -> bare.appendCodePoint(c)
        }
      }
      val low = bare.toString().lowercase(Locale.ROOT).replace("ß", "ss")
      val out = StringBuilder(low.length)
      var gap = false
      i = 0
      while (i < low.length) {
        val c = low.codePointAt(i)
        i += Character.charCount(c)
        val number = when (Character.getType(c).toByte()) {
          Character.DECIMAL_DIGIT_NUMBER, Character.LETTER_NUMBER, Character.OTHER_NUMBER -> true
          else -> false
        }
        if (Character.isLetter(c) || number) {
          if (gap && out.isNotEmpty()) out.append(' ')
          gap = false
          out.appendCodePoint(c)
        } else {
          gap = true
        }
      }
      return out.toString()
    }
  }
}
