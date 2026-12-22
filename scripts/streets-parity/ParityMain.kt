/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidogeo

import java.io.File

/**
 * El lado Kotlin de scripts/check-streets-parity.mjs: monta la red de una
 * carpeta, contesta las preguntas de `ask.txt` (una por línea, campos
 * separados por tabuladores) y escribe una respuesta JSON por línea.
 */
private fun json(s: String): String = buildString {
  append('"')
  for (c in s) when {
    c == '"' || c == '\\' -> append('\\').append(c)
    c < ' ' || c.isSurrogate() -> append("\\u%04x".format(c.code))
    else -> append(c)
  }
  append('"')
}

fun main(args: Array<String>) {
  val dir = File(args[0])
  val engine = StreetEngine(StreetGraph.decode { File(dir, "$it.bin").takeIf { f -> f.exists() }?.readBytes() })
  val out = StringBuilder()
  for (line in File(dir, "ask.txt").readLines()) {
    val f = line.split('\t')
    when (f[0]) {
      "route" -> {
        val r = engine.route(f[1].toDouble(), f[2].toDouble(), f[3].toDouble(), f[4].toDouble(), if (f[5] == "car") StreetGraph.CAR else StreetGraph.FOOT)
        out.append("""{"status":${json(r.status.name.lowercase().replace('_', '-'))},"legs":[${r.legs.joinToString(",")}],"points":[${r.points.joinToString(",")}],"names":[${r.names.joinToString(",") { json(it) }}]}""")
      }
      "search" -> {
        val hits = engine.searchStreets(f[1], f[2].toDouble(), f[3].toDouble(), 8)
        out.append("[" + hits.joinToString(",") { """{"name":${json(it.street.name)},"lat":${it.street.lat},"lon":${it.street.lon},"score":${it.score}}""" } + "]")
      }
      "fold" -> out.append(json(StreetEngine.fold(f[1])))
      else -> error("pregunta desconocida: ${f[0]}")
    }
    out.append('\n')
  }
  File(dir, "answers.jsonl").writeText(out.toString())
}
