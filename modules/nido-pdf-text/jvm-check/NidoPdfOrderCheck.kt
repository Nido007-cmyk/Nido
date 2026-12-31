/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidopdftext

import kotlin.system.exitProcess

/** Batería JVM del orden de lectura de un PDF: qué página se ordena por posición y cuál se deja como viene. */
fun main() {
  val prose = 60
  fun column(from: Int, n: Int, chars: Int, step: Int = 16) = (0 until n).map { PdfLine(from + it * step.toFloat(), 11f, chars) }
  val cases = listOf(
    Triple("una columna", column(60, 40, prose), false),
    Triple("dos columnas de texto: no se mezclan", column(60, 40, prose) + column(60, 40, prose), false),
    Triple("tres columnas", column(60, 40, 34) + column(60, 40, 34) + column(60, 40, 34), false),
    Triple("pie de página escrito el primero", column(760, 1, 10) + column(60, 40, prose), false),
    Triple("tabla escrita por columnas: cada importe con lo suyo", column(60, 1, 30) + column(100, 6, 16) + column(100, 6, 7), true),
    Triple("página escrita a trozos", column(60, 30, prose).let { l -> l.indices.map { l[(it * 7) % 30] } }, true),
    Triple("vacía", emptyList(), false),
  )
  val bad = cases.filter { (_, lines, sort) -> NidoPdfOrder.sortByPosition(lines) != sort }
  bad.forEach { println("FALLO: ${it.first}") }
  if (bad.isNotEmpty()) exitProcess(1)
  println("check-pdf-order: PASS (${cases.size} comprobaciones)")
}
