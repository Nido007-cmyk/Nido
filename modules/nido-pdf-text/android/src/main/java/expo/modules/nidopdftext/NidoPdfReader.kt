/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidopdftext

import com.tom_roush.pdfbox.pdmodel.PDDocument
import com.tom_roush.pdfbox.text.PDFTextStripper
import com.tom_roush.pdfbox.text.TextPosition
import java.io.Writer

/** Unchecked on purpose: PDFBox logs and skips some IOExceptions inside form XObjects. */
internal class TextTooLargeException : RuntimeException("text too large")

/**
 * The text of a PDF page by page, each in its own reading order (NidoPdfOrder),
 * never holding more than [maxChars] characters.
 */
internal class NidoPdfReader(private val maxChars: Int) {
  private val out = StringBuilder()

  fun read(document: PDDocument): String {
    for (page in 1..document.numberOfPages) {
      val asWritten = Page(page, sorted = false)
      val text = asWritten.text(document)
      append(if (NidoPdfOrder.sortByPosition(asWritten.lines)) Page(page, sorted = true).text(document) else text)
    }
    return out.toString()
  }

  private fun append(text: String) {
    if (out.length.toLong() + text.length > maxChars) throw TextTooLargeException()
    out.append(text)
  }

  /** Counts characters while the page is read, before they pile up in memory. */
  private inner class Page(page: Int, sorted: Boolean) : PDFTextStripper() {
    val lines = ArrayList<PdfLine>()
    private var count = out.length.toLong()

    init {
      startPage = page
      endPage = page
      sortByPosition = sorted
    }

    fun text(document: PDDocument): String {
      val page = CappedWriter()
      writeText(document, page)
      return page.text.toString()
    }

    override fun processTextPosition(text: TextPosition) {
      count += (text.unicode?.length ?: 1).toLong()
      if (count > maxChars) throw TextTooLargeException()
      super.processTextPosition(text)
    }

    override fun writeString(text: String, positions: List<TextPosition>) {
      positions.firstOrNull()?.let { first ->
        val before = lines.lastOrNull()
        // Words of one line come one by one: they count as that line.
        if (before != null && kotlin.math.abs(before.top - first.yDirAdj) < 1f) {
          lines[lines.size - 1] = PdfLine(before.top, before.height, before.chars + text.length + 1)
        } else {
          lines += PdfLine(first.yDirAdj, first.heightDir, text.length)
        }
      }
      super.writeString(text, positions)
    }
  }

  /** Stops the extraction as soon as it passes the limit. */
  private inner class CappedWriter : Writer() {
    val text = StringBuilder()
    override fun write(cbuf: CharArray, off: Int, len: Int) {
      if (out.length.toLong() + text.length + len > maxChars) throw TextTooLargeException()
      text.append(cbuf, off, len)
    }
    override fun flush() {}
    override fun close() {}
  }
}
