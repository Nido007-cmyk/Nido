/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidopdftext

import kotlin.math.max
import kotlin.math.min

/** One line of a page, in the order the PDF writes it: [top] from the top of the page, in points. */
internal class PdfLine(val top: Float, val height: Float, val chars: Int)

/**
 * In which order a page is read (2026-12-31).
 *
 * NIDO always sorted the text by its position, and on a page with two columns
 * that joins each line of the left one with the one beside it: a first aid
 * leaflet mixed the steps for a wound with the steps for CPR. The PDF usually
 * writes its text in reading order already, so that order is kept, except when
 * it isn't one: a page written in pieces, or a table written column by column,
 * where the amount would end up far from what it is for.
 *
 * Pure, without Android: jvm-check/NidoPdfOrderCheck.kt tests it in CI.
 */
internal object NidoPdfOrder {
  /** Shorter than this on average, a block is a column of cells and not of prose. */
  private const val CELL_CHARS = 22

  fun sortByPosition(lines: List<PdfLine>): Boolean {
    if (lines.size < 2) return false
    // Blocks that go down the page; each jump back up starts another.
    val blocks = mutableListOf(mutableListOf(lines[0]))
    for (i in 1 until lines.size) {
      val up = lines[i - 1].top - lines[i].top
      if (up > max(lines[i].height, 4f)) blocks += mutableListOf(lines[i]) else blocks.last() += lines[i]
    }
    val jumps = blocks.size - 1
    if (jumps == 0) return false
    // A header, a footer or a few columns: up to three jumps are normal. Many are a page in pieces.
    if (jumps > 3 && jumps * 6 > lines.size) return true
    // Side by side and made of cells: a table written by columns.
    for (i in 1 until blocks.size) {
      val a = blocks[i - 1]
      val b = blocks[i]
      if (a.size < 2 || b.size < 2) continue
      val shared = min(a.maxOf { it.top }, b.maxOf { it.top }) - max(a.minOf { it.top }, b.minOf { it.top })
      val shorter = min(a.maxOf { it.top } - a.minOf { it.top }, b.maxOf { it.top } - b.minOf { it.top })
      if (shared > 0 && shared * 2 >= shorter && min(mean(a), mean(b)) < CELL_CHARS) return true
    }
    return false
  }

  private fun mean(lines: List<PdfLine>): Int = lines.sumOf { it.chars } / lines.size
}
