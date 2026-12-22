/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidogeo

import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.abs
import kotlin.random.Random

/**
 * Batería JVM de la red de calles: leer, pegar un punto, rutas a pie y en
 * coche, búsqueda de nombres y redes rotas. La comparación número a número con
 * la versión TypeScript es de scripts/check-streets-parity.mjs.
 */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

private fun fails(f: () -> Unit): Boolean = try { f(); false } catch (_: Exception) { true }

private const val FOOT = StreetGraph.FOOT
private const val CAR = StreetGraph.CAR
private const val BOTH = 7

/** Una ciudad de juguete, en metros desde (32, -110), con el mismo formato que el constructor. */
private class City {
  private val vs = ArrayList<Pair<Int, Int>>()
  private val es = ArrayList<IntArray>()
  private val ls = ArrayList<Float>()
  private val gs = ArrayList<Int>()
  private val names = ArrayList<String>()

  fun lat(y: Double) = 32 + y / StreetGraph.M_PER_DEG
  fun lon(x: Double) = -110 + x / (StreetGraph.M_PER_DEG * Math.cos(Math.toRadians(32.0)))
  private fun e7(d: Double) = Math.round(d * 1e7).toInt()

  fun v(x: Double, y: Double): Int { vs.add(e7(lat(y)) to e7(lon(x))); return vs.size - 1 }

  fun e(a: Int, b: Int, name: String?, cls: String = "residential", flags: Int = BOTH, vararg mid: Pair<Double, Double>) {
    val start = gs.size / 2
    for ((x, y) in mid) { gs.add(e7(lat(y))); gs.add(e7(lon(x))) }
    val pts = listOf(vs[a]) + mid.map { (x, y) -> e7(lat(y)) to e7(lon(x)) } + listOf(vs[b])
    val len = pts.zipWithNext().sumOf { (p, q) -> StreetEngine.meters(p.first / 1e7, p.second / 1e7, q.first / 1e7, q.second / 1e7) }
    val n = if (name == null) -1 else names.indexOf(name).let { if (it >= 0) it else { names.add(name); names.size - 1 } }
    es.add(intArrayOf(a, b, n, start, mid.size, (StreetGraph.CLASSES.indexOf(cls) shl 8) or flags))
    ls.add(len.toFloat())
  }

  fun parts(): Map<String, ByteArray> {
    fun ints(xs: List<Int>) = ByteBuffer.allocate(4 * xs.size).order(ByteOrder.LITTLE_ENDIAN).also { b -> xs.forEach { b.putInt(it) } }.array()
    val json = names.joinToString(",", "[", "]") { "\"" + it.replace("\\", "\\\\").replace("\"", "\\\"") + "\"" }
    return mapOf(
      "v" to ints(vs.flatMap { listOf(it.first, it.second) }),
      "e" to ints(es.flatMap { it.toList() }),
      "el" to ByteBuffer.allocate(4 * ls.size).order(ByteOrder.LITTLE_ENDIAN).also { b -> ls.forEach { b.putFloat(it) } }.array(),
      "g" to ints(gs),
      "names" to json.toByteArray(),
    )
  }

  fun engine(): StreetEngine { val p = parts(); return StreetEngine(StreetGraph.decode { p[it] }) }
}

private fun total(r: StreetEngine.Result): Double = (0 until r.legs.size / 6).sumOf { abs(r.legs[6 * it + 1] - r.legs[6 * it]) }

fun main() {
  // Una cuadrícula: Mayor (y=0), Alta (y=200), y dos calles que las unen.
  val c = City()
  val a = c.v(0.0, 0.0); val b = c.v(400.0, 0.0); val d = c.v(0.0, 200.0); val f = c.v(400.0, 200.0)
  c.e(a, b, "Calle Mayor", mid = arrayOf(200.0 to 0.0))
  c.e(d, f, "Calle Alta", flags = StreetGraph.FLAG_FOOT or StreetGraph.FLAG_CAR_FWD) // en coche, solo al este
  c.e(a, d, "Paseo Ñandú")
  c.e(b, f, "Avenida Única")
  // Un patio cerrado para coches junto al destino, unido solo a pie.
  val p1 = c.v(300.0, 230.0); val p2 = c.v(340.0, 230.0); val gate = c.v(320.0, 200.0)
  c.e(p1, p2, null, "service")
  c.e(p1, gate, null, "footway", StreetGraph.FLAG_FOOT)
  c.e(gate, f, "Calle Alta", "footway", StreetGraph.FLAG_FOOT)
  // Una carretera recta de 6 km sin puntos por el medio.
  val far = c.v(6400.0, 0.0)
  c.e(b, far, "Carretera Larga", "primary")
  val en = c.engine()
  fun go(x0: Double, y0: Double, x1: Double, y1: Double, mode: Int) = en.route(c.lat(y0), c.lon(x0), c.lat(y1), c.lon(x1), mode)

  val r1 = go(50.0, 3.0, 350.0, -3.0, FOOT)
  check("misma calle: directo, 300 m", r1.status == StreetEngine.Status.OK && abs(total(r1) - 300) < 1 && r1.names == listOf("Calle Mayor"))
  val r2 = go(100.0, 0.0, 300.0, 200.0, FOOT)
  check("a pie da la vuelta a la manzana, 600 m", r2.status == StreetEngine.Status.OK && abs(total(r2) - 600) < 2)
  val r3 = go(300.0, 200.0, 100.0, 200.0, CAR)
  check("en coche no va contra el sentido: rodea", r3.status == StreetEngine.Status.OK && abs(total(r3) - 1000) < 2)
  val r4 = go(100.0, 200.0, 300.0, 200.0, CAR)
  check("y a favor va directo", abs(total(r4) - 200) < 1)
  val r5 = go(50.0, 0.0, 320.0, 232.0, CAR)
  check("el patio cerrado no da «sin ruta»: llega a la calle de al lado", r5.status == StreetEngine.Status.OK && r5.names.last() == "Calle Alta")
  val r6 = go(50.0, 0.0, 3400.0, 60.0, CAR)
  check("en medio de una recta larga sin puntos también hay calle", r6.status == StreetEngine.Status.OK && r6.names.last() == "Carretera Larga")
  check("lejos de toda calle: fuera de la red", go(50.0, 0.0, 3400.0, 5000.0, FOOT).status == StreetEngine.Status.OFF_NETWORK)
  check("otro continente: fuera de la red", en.route(-33.0, 151.0, 32.0, -110.0, FOOT).status == StreetEngine.Status.OFF_NETWORK)
  check("origen y destino iguales", go(50.0, 0.0, 50.0, 0.0, FOOT).let { it.status == StreetEngine.Status.OK && total(it) < 0.01 })
  // Una red grande: cancelar para de verdad, y a mitad no queda nada roto.
  val wide = City()
  val side = 100
  val w = Array(side) { y -> IntArray(side) { x -> wide.v(x * 100.0, y * 100.0) } }
  for (y in 0 until side) for (x in 0 until side) {
    if (x + 1 < side) wide.e(w[y][x], w[y][x + 1], "Fila $y")
    if (y + 1 < side) wide.e(w[y][x], w[y + 1][x], "Columna $x")
  }
  val big = wide.engine()
  fun across(cancelled: () -> Boolean) = big.route(wide.lat(5.0), wide.lon(5.0), wide.lat(9895.0), wide.lon(9895.0), FOOT, cancelled)
  check("cancelar corta la búsqueda", across { true }.let { it.status == StreetEngine.Status.CANCELLED && it.visited <= 4096 })
  check("y la siguiente sale bien", across { false }.let { it.status == StreetEngine.Status.OK && abs(total(it) - 19780) < 30 })

  check("busca sin acentos ni mayúsculas", en.searchStreets("ÑANDU", Double.NaN, Double.NaN, 8).single().street.name == "Paseo Ñandú")
  check("empieza igual antes que contiene", en.searchStreets("al", Double.NaN, Double.NaN, 8).map { it.street.name } == listOf("Calle Alta"))
  check("con posición, la más cercana primero", en.searchStreets("calle", c.lat(200.0), c.lon(200.0), 8).first().street.name == "Calle Alta")
  check("una letra no busca", en.searchStreets("c", 0.0, 0.0, 8).isEmpty())
  check("doblado", StreetEngine.fold("  Straße «Ñu-ñoa» №5 ") == "strasse nu noa 5")

  // Redes rotas: todas lanzan, ninguna se cuelga.
  val good = c.parts()
  fun broken(k: String, edit: (ByteArray) -> ByteArray?) = fails { StreetGraph.decode { if (it == k) edit(good[it]!!) else good[it] } }
  for (k in good.keys) check("falta $k", broken(k) { null })
  check("vértices a medias", broken("v") { it.copyOf(it.size - 1) })
  check("tramos y largos no cuadran", broken("el") { it.copyOf(it.size - 4) })
  check("un tramo a un cruce que no existe", broken("e") { x -> x.copyOf().also { ByteBuffer.wrap(it).order(ByteOrder.LITTLE_ENDIAN).putInt(0, 9999) } })
  check("largo NaN", broken("el") { x -> x.copyOf().also { ByteBuffer.wrap(it).order(ByteOrder.LITTLE_ENDIAN).putFloat(0, Float.NaN) } })
  check("latitud de 91°", broken("v") { x -> x.copyOf().also { ByteBuffer.wrap(it).order(ByteOrder.LITTLE_ENDIAN).putInt(0, 910_000_000) } })
  for (bad in listOf("", "[", "[\"a\"", "[\"a\",]", "[1]", "{}", "[\"a\"] x", "[\"\\u12\"]", "[\"\\x\"]")) check("nombres rotos: $bad", fails { StreetGraph.parseNames(bad) })
  check("nombres con escapes", StreetGraph.parseNames("[ \"a\\\"b\" , \"\\u00f1\\n\" ,\"\\\\\"]").toList() == listOf("a\"b", "ñ\n", "\\"))
  check("sin nombres", StreetGraph.parseNames("[]").isEmpty())
  val none = City().parts()
  check("una red vacía se lee y no da rutas", StreetEngine(StreetGraph.decode { none[it] }).route(0.0, 0.0, 1.0, 1.0, FOOT).status == StreetEngine.Status.OFF_NETWORK)

  // Contra Dijkstra a mano en ciudades al azar: A* no se deja una ruta mejor.
  val rnd = Random(7)
  repeat(25) { round ->
    val city = City()
    val n = 9
    val grid = Array(n) { y -> IntArray(n) { x -> city.v(x * 150.0 + rnd.nextDouble(-40.0, 40.0), y * 150.0 + rnd.nextDouble(-40.0, 40.0)) } }
    val kinds = listOf("residential", "primary", "service", "steps", "footway", "motorway")
    for (y in 0 until n) for (x in 0 until n) for ((dx, dy) in listOf(1 to 0, 0 to 1)) {
      if (x + dx >= n || y + dy >= n || rnd.nextInt(5) == 0) continue
      val kind = kinds.random(rnd)
      val fl = if (kind == "steps" || kind == "footway") 1 else listOf(7, 7, 3, 5, 2, 6).random(rnd)
      city.e(grid[y][x], grid[y + dy][x + dx], if (rnd.nextBoolean()) "Calle ${rnd.nextInt(30)}" else null, kind, fl)
    }
    val e = city.engine()
    for (mode in listOf(FOOT, CAR)) repeat(12) {
      val (x0, y0) = rnd.nextDouble(0.0, 1200.0) to rnd.nextDouble(0.0, 1200.0)
      val (x1, y1) = rnd.nextDouble(0.0, 1200.0) to rnd.nextDouble(0.0, 1200.0)
      val from = e.graph.snaps(city.lat(y0), city.lon(x0), mode, 300.0)
      val to = e.graph.snaps(city.lat(y1), city.lon(x1), mode, 400.0)
      val r = e.route(city.lat(y0), city.lon(x0), city.lat(y1), city.lon(x1), mode)
      val slow = dijkstra(e.graph, from, to, mode)
      if (slow.isInfinite()) return@repeat
      check("ciudad $round, modo $mode: el mismo coste que Dijkstra", r.status == StreetEngine.Status.OK && abs(r.seconds - slow) < 1e-6 * (1 + slow))
    }
  }
  println(if (failures == 0) "check-street-engine: PASS ($checks comprobaciones)" else "check-street-engine: FAIL ($failures de $checks)")
}

/** Bellman-Ford sin adornos: la respuesta correcta, despacio. */
private fun dijkstra(g: StreetGraph, a: List<StreetGraph.Snap>, b: List<StreetGraph.Snap>, mode: Int): Double {
  val dist = DoubleArray(g.vertexCount) { Double.POSITIVE_INFINITY }
  val off = StreetEngine.OFF_ROAD_S_PER_M
  var best = Double.POSITIVE_INFINITY
  for (s in a) {
    if (g.canGo(s.edge, mode, false)) dist[g.from[s.edge]] = minOf(dist[g.from[s.edge]], s.off * off + g.seconds(s.edge, s.along, mode))
    if (g.canGo(s.edge, mode, true)) dist[g.to[s.edge]] = minOf(dist[g.to[s.edge]], s.off * off + g.seconds(s.edge, g.length[s.edge] - s.along, mode))
    for (t in b) if (s.edge == t.edge && g.canGo(s.edge, mode, t.along >= s.along)) best = minOf(best, (s.off + t.off) * off + g.seconds(s.edge, abs(t.along - s.along), mode))
  }
  var again = true
  while (again) {
    again = false
    for (e in 0 until g.edgeCount) {
      val w = g.seconds(e, g.length[e].toDouble(), mode)
      if (g.canGo(e, mode, true) && dist[g.from[e]] + w < dist[g.to[e]] - 1e-12) { dist[g.to[e]] = dist[g.from[e]] + w; again = true }
      if (g.canGo(e, mode, false) && dist[g.to[e]] + w < dist[g.from[e]] - 1e-12) { dist[g.from[e]] = dist[g.to[e]] + w; again = true }
    }
  }
  for (t in b) {
    if (g.canGo(t.edge, mode, true)) best = minOf(best, dist[g.from[t.edge]] + t.off * off + g.seconds(t.edge, t.along, mode))
    if (g.canGo(t.edge, mode, false)) best = minOf(best, dist[g.to[t.edge]] + t.off * off + g.seconds(t.edge, g.length[t.edge] - t.along, mode))
  }
  return best
}
