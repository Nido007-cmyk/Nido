/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidoocr

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.content.Context
import android.graphics.Bitmap
import java.nio.FloatBuffer

/**
 * PP-OCRv6 small (PaddleOCR, Apache-2.0) on the phone's CPU, with the ONNX
 * Runtime the voice already brings. Two models inside the app: one finds the
 * lines, the other reads them. Nothing here uses the network.
 *
 * Each model is checked against its SHA-256 before it is opened.
 */
internal class PaperReader(context: Context) : AutoCloseable {
  private val env = OrtEnvironment.getEnvironment()
  private val finder: OrtSession
  private val reader: OrtSession
  private val letters: List<String>

  init {
    finder = open(context, "ppocr/det.onnx", DET_SHA256)
    try {
      reader = open(context, "ppocr/rec.onnx", REC_SHA256)
    } catch (e: Throwable) {
      finder.close()
      throw e
    }
    letters = reader.metadata.customMetadata.getValue("character").split("\n")
  }

  private fun open(context: Context, asset: String, expected: String): OrtSession {
    val bytes = context.assets.open(asset).use { it.readBytes() }
    check(NidoOcrCore.sha256Hex(bytes) == expected) { "$asset failed its integrity check" }
    return OrtSession.SessionOptions().use { options ->
      options.setIntraOpNumThreads(Runtime.getRuntime().availableProcessors().coerceIn(1, 4))
      env.createSession(bytes, options)
    }
  }

  /** The text of an image, line by line, as it is read. */
  fun read(bitmap: Bitmap): String {
    val px = IntArray(bitmap.width * bitmap.height)
    bitmap.getPixels(px, 0, bitmap.width, 0, 0, bitmap.width, bitmap.height)
    val img = Pixels(bitmap.width, bitmap.height, px)
    val (w, h) = PaperReaderCore.detectSize(img.w, img.h)
    val map = run(finder, PaperReaderCore.detectInput(img, w, h), longArrayOf(1, 3, h.toLong(), w.toLong())).first
    val found = PaperReaderCore.boxes(map, w, h, img.w, img.h).mapNotNull { box ->
      val (input, width) = PaperReaderCore.lineInput(img, box)
      val (probs, shape) = run(reader, input, longArrayOf(1, 3, PaperReaderCore.LINE_HEIGHT.toLong(), width.toLong()))
      PaperReaderCore.decode(probs, shape[1].toInt(), shape[2].toInt(), letters)?.let { box to it }
    }
    return PaperReaderCore.assemble(found)
  }

  private fun run(session: OrtSession, input: FloatArray, shape: LongArray): Pair<FloatArray, LongArray> =
    OnnxTensor.createTensor(env, FloatBuffer.wrap(input), shape).use { tensor ->
      session.run(mapOf(session.inputNames.first() to tensor)).use { result ->
        val out = result[0] as OnnxTensor
        val buffer = out.floatBuffer
        FloatArray(buffer.remaining()).also(buffer::get) to out.info.shape
      }
    }

  override fun close() {
    finder.close()
    reader.close()
  }

  companion object {
    const val DET_SHA256 = "d8b858452b4ab10acb4d551e9f967b0e75551dcd9467e3ea8f33a339963e36a5"
    const val REC_SHA256 = "c04bb7f137f5e2c1d4519f32a916ed30d2560cc3ce373aa0bd12946c5ce6e390"
  }
}
