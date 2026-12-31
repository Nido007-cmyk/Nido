/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidoocr

import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin

/** An image as the platform gives it: [px] holds 0xAARRGGBB, row by row. */
internal class Pixels(val w: Int, val h: Int, val px: IntArray)

/** A line of text found on the page: a rectangle that may be tilted, by its centre. */
internal class TextBox(val cx: Float, val cy: Float, val w: Float, val h: Float, val angle: Float)

/**
 * What PP-OCRv6 needs around its two models (2026-12-31): the image as they
 * want it, the rectangles out of the first one and the letters out of the
 * second. It follows PaddleOCR's own steps (Apache-2.0, see ATTRIBUTION.md).
 *
 * Pure, without Android or ONNX Runtime: jvm-check/PaperReaderCoreCheck.kt.
 */
internal object PaperReaderCore {
  /** Longest side the detector sees. Measured on 36 bad photos: 1600 lost nothing, 1280 and 960 did. */
  const val DETECT_SIDE = 1600
  const val LINE_HEIGHT = 48
  private const val MIN_LINE_WIDTH = 320
  private const val MAX_LINE_WIDTH = 3200
  private const val PIXEL = 0.3f
  private const val BOX = 0.5f
  private const val UNCLIP = 1.6f
  const val MIN_SCORE = 0.5f
  private const val MAX_BOXES = 1000

  /** The size the detector works at: as it is, or down to [DETECT_SIDE], in steps of 32. */
  fun detectSize(w: Int, h: Int): Pair<Int, Int> {
    val scale = min(1.0, DETECT_SIDE.toDouble() / max(w, h))
    fun step(v: Int) = max(32, ((v * scale).toInt() / 32.0).roundToInt() * 32)
    return step(w) to step(h)
  }

  private fun sample(img: Pixels, x: Float, y: Float, out: FloatArray, at: Int, plane: Int) {
    val fx = x.coerceIn(0f, img.w - 1f)
    val fy = y.coerceIn(0f, img.h - 1f)
    val x0 = fx.toInt(); val y0 = fy.toInt()
    val x1 = min(x0 + 1, img.w - 1); val y1 = min(y0 + 1, img.h - 1)
    val ax = fx - x0; val ay = fy - y0
    val a = img.px[y0 * img.w + x0]; val b = img.px[y0 * img.w + x1]
    val c = img.px[y1 * img.w + x0]; val d = img.px[y1 * img.w + x1]
    // Blue, green, red: the order the models were trained with.
    for (ch in 0..2) {
      val s = ch * 8
      val top = ((a shr s) and 255) * (1 - ax) + ((b shr s) and 255) * ax
      val low = ((c shr s) and 255) * (1 - ax) + ((d shr s) and 255) * ax
      out[at + ch * plane] = (top * (1 - ay) + low * ay) / 127.5f - 1f
    }
  }

  fun detectInput(img: Pixels, w: Int, h: Int): FloatArray {
    val out = FloatArray(3 * w * h)
    val sx = img.w.toFloat() / w; val sy = img.h.toFloat() / h
    for (y in 0 until h) for (x in 0 until w) sample(img, (x + .5f) * sx - .5f, (y + .5f) * sy - .5f, out, y * w + x, w * h)
    return out
  }

  /** The detector's map ([w]×[h], how likely each point is text) to rectangles on the [imgW]×[imgH] image. */
  fun boxes(map: FloatArray, w: Int, h: Int, imgW: Int, imgH: Int): List<TextBox> {
    // Each point also reaches its right and lower neighbours: a thin gap doesn't break a line.
    val ink = BooleanArray(w * h)
    for (y in 0 until h) for (x in 0 until w) if (map[y * w + x] > PIXEL) {
      for (ny in y..min(h - 1, y + 1)) for (nx in x..min(w - 1, x + 1)) ink[ny * w + nx] = true
    }
    val seen = BooleanArray(w * h)
    val stack = IntArray(w * h)
    val found = ArrayList<TextBox>()
    val kx = imgW.toFloat() / w; val ky = imgH.toFloat() / h
    for (start in ink.indices) {
      if (seen[start] || !ink[start]) continue
      if (found.size >= MAX_BOXES) break
      var top = 0
      stack[top++] = start; seen[start] = true
      // The ends of each row are enough for the outline.
      val left = HashMap<Int, Int>(); val right = HashMap<Int, Int>()
      while (top > 0) {
        val p = stack[--top]; val x = p % w; val y = p / w
        left[y] = min(left[y] ?: x, x); right[y] = max(right[y] ?: x, x)
        for (ny in max(0, y - 1)..min(h - 1, y + 1)) for (nx in max(0, x - 1)..min(w - 1, x + 1)) {
          val n = ny * w + nx
          if (!seen[n] && ink[n]) { seen[n] = true; stack[top++] = n }
        }
      }
      val pts = ArrayList<FloatArray>(left.size * 2)
      for ((y, x) in left) { pts += floatArrayOf(x.toFloat(), y.toFloat()); if (right[y] != x) pts += floatArrayOf(right.getValue(y).toFloat(), y.toFloat()) }
      val r = smallestRect(hull(pts)) ?: continue
      if (min(r.w, r.h) < 3f || score(map, w, h, r) < BOX) continue
      // The detector marks the core of the line: it grows back by area over outline.
      val grow = r.w * r.h * UNCLIP / (2 * (r.w + r.h))
      val bw = r.w + 2 * grow; val bh = r.h + 2 * grow
      // Both axes scale almost alike (steps of 32): good enough for a tilted one.
      val c = cos(r.angle); val s = sin(r.angle)
      found += TextBox((r.cx + .5f) * kx, (r.cy + .5f) * ky, bw * hypot(c * kx, s * ky), bh * hypot(s * kx, c * ky), atan2(s * ky, c * kx))
    }
    return found
  }

  private fun score(map: FloatArray, w: Int, h: Int, r: TextBox): Float {
    val c = cos(r.angle); val s = sin(r.angle)
    var sum = 0f; var n = 0
    val nx = max(1, r.w.roundToInt()); val ny = max(1, r.h.roundToInt())
    for (j in 0..ny) for (i in 0..nx) {
      val u = r.w * i / nx - r.w / 2; val v = r.h * j / ny - r.h / 2
      val x = (r.cx + u * c - v * s).roundToInt(); val y = (r.cy + u * s + v * c).roundToInt()
      if (x in 0 until w && y in 0 until h) { sum += map[y * w + x]; n++ }
    }
    return if (n == 0) 0f else sum / n
  }

  fun hull(points: List<FloatArray>): List<FloatArray> {
    val p = points.sortedWith(compareBy({ it[0] }, { it[1] }))
    if (p.size < 3) return p
    fun half(seq: List<FloatArray>): MutableList<FloatArray> {
      val out = mutableListOf<FloatArray>()
      for (q in seq) {
        while (out.size >= 2) {
          val a = out[out.size - 2]; val b = out[out.size - 1]
          if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break
          out.removeAt(out.size - 1)
        }
        out += q
      }
      out.removeAt(out.size - 1)
      return out
    }
    return half(p) + half(p.reversed())
  }

  /** The smallest rectangle around a convex outline: one of its sides always lies on one of the outline's. */
  fun smallestRect(h: List<FloatArray>): TextBox? {
    if (h.size < 2) return null
    var best: TextBox? = null; var area = Float.MAX_VALUE
    for (i in h.indices) {
      val a = h[i]; val b = h[(i + 1) % h.size]
      val t = atan2(b[1] - a[1], b[0] - a[0])
      val c = cos(t); val s = sin(t)
      var u0 = Float.MAX_VALUE; var u1 = -Float.MAX_VALUE; var v0 = Float.MAX_VALUE; var v1 = -Float.MAX_VALUE
      for (p in h) {
        val u = p[0] * c + p[1] * s; val v = -p[0] * s + p[1] * c
        u0 = min(u0, u); u1 = max(u1, u); v0 = min(v0, v); v1 = max(v1, v)
      }
      val size = (u1 - u0) * (v1 - v0)
      if (size < area) {
        area = size
        val u = (u0 + u1) / 2; val v = (v0 + v1) / 2
        best = upright(TextBox(u * c - v * s, u * s + v * c, u1 - u0, v1 - v0, t))
      }
    }
    return best
  }

  /** The same rectangle, told so that its angle is between -45° and 45°. */
  private fun upright(r: TextBox): TextBox {
    val quarter = (Math.PI / 2).toFloat()
    var a = r.angle; var w = r.w; var h = r.h
    while (a > quarter / 2) { a -= quarter; val t = w; w = h; h = t }
    while (a <= -quarter / 2) { a += quarter; val t = w; w = h; h = t }
    return TextBox(r.cx, r.cy, w, h, a)
  }

  /** The line cut out, straightened and brought to [LINE_HEIGHT]. Its width is what goes with it. */
  fun lineInput(img: Pixels, box: TextBox): Pair<FloatArray, Int> {
    // Taller than wide: it was written sideways.
    val side = box.h >= box.w * 1.5f
    val w = if (side) box.h else box.w; val h = if (side) box.w else box.h
    val angle = if (side) box.angle - (Math.PI / 2).toFloat() else box.angle
    val inner = ceil(LINE_HEIGHT * w / h).toInt().coerceIn(8, MAX_LINE_WIDTH)
    val total = max(inner, MIN_LINE_WIDTH)
    val out = FloatArray(3 * LINE_HEIGHT * total)
    val c = cos(angle); val s = sin(angle)
    val k = h / LINE_HEIGHT
    // Letters larger than the model wants: several points are averaged, or their edges break.
    val n = floor(k).toInt().coerceIn(1, 4)
    val part = FloatArray(3)
    for (y in 0 until LINE_HEIGHT) for (x in 0 until inner) {
      val at = y * total + x
      for (j in 0 until n) for (i in 0 until n) {
        val u = (x + (i + .5f) / n) * w / inner - w / 2; val v = (y + (j + .5f) / n) * k - h / 2
        sample(img, box.cx + u * c - v * s - .5f, box.cy + u * s + v * c - .5f, part, 0, 1)
        for (ch in 0..2) out[at + ch * LINE_HEIGHT * total] += part[ch] / (n * n)
      }
    }
    return out to total
  }

  /** The best letter at each step, without repeats or blanks. Null if it isn't sure enough. */
  fun decode(probs: FloatArray, steps: Int, classes: Int, letters: List<String>): String? {
    val out = StringBuilder(); var last = 0; var sum = 0f; var n = 0
    for (t in 0 until steps) {
      var best = 0; val at = t * classes
      for (k in 1 until classes) if (probs[at + k] > probs[at + best]) best = k
      if (best != 0 && best != last) { out.append(letters.getOrElse(best - 1) { " " }); sum += probs[at + best]; n++ }
      last = best
    }
    return if (n == 0 || sum / n < MIN_SCORE) null else out.toString().trim().ifEmpty { null }
  }

  /** The pieces in reading order: those at the same height, on one line. The page may be tilted. */
  fun assemble(found: List<Pair<TextBox, String>>): String {
    if (found.isEmpty()) return ""
    val tilts = found.map { it.first }.filter { it.w > it.h * 4 }.map { it.angle }.sorted()
    val g = if (tilts.isEmpty()) 0f else tilts[tilts.size / 2]
    class Piece(val y: Float, val x: Float, val h: Float, val text: String)
    val pieces = found.map { (b, t) -> Piece(b.cy * cos(g) - b.cx * sin(g), b.cx * cos(g) + b.cy * sin(g), min(b.h, b.w), t) }.sortedBy { it.y }
    val rows = ArrayList<MutableList<Piece>>()
    for (p in pieces) {
      val row = rows.lastOrNull()
      if (row != null && abs(p.y - row.map { it.y }.average()) < 0.5 * min(p.h, row.last().h)) row += p else rows += mutableListOf(p)
    }
    return rows.joinToString("\n") { r -> r.sortedBy { it.x }.joinToString(" ") { it.text } }
  }
}
