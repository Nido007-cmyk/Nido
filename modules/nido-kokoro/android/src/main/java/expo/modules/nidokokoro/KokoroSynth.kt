/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidokokoro

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import java.io.Closeable
import java.io.File
import java.nio.FloatBuffer
import java.nio.LongBuffer

/**
 * El modelo Kokoro abierto con ONNX Runtime (MIT), en el teléfono y sin
 * red: de una frase en números de fonema a su onda. No toca el audio ni
 * Android, así que también corre en un ordenador para probarlo.
 */
class KokoroSynth(modelPath: String, threads: Int) : Closeable {
  private val env: OrtEnvironment = OrtEnvironment.getEnvironment()
  private val session: OrtSession
  private val idsName: String
  private val styleName: String
  private val speedName: String

  init {
    val opts = OrtSession.SessionOptions()
    opts.setIntraOpNumThreads(threads.coerceAtLeast(1))
    opts.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT)
    session = env.createSession(modelPath, opts)
    val names = session.inputNames
    // La exportación de onnx-community llama «input_ids» a los fonemas;
    // otras exportaciones del mismo modelo los llaman «tokens».
    idsName = when {
      "input_ids" in names -> "input_ids"
      "tokens" in names -> "tokens"
      else -> throw IllegalStateException("Kokoro model has no phoneme input: $names")
    }
    styleName = if ("style" in names) "style" else throw IllegalStateException("Kokoro model has no style input: $names")
    speedName = if ("speed" in names) "speed" else throw IllegalStateException("Kokoro model has no speed input: $names")
  }

  /** Una frase → su onda a 24 kHz (valores entre −1 y 1). */
  fun synthesize(ids: IntArray, voice: FloatArray, speed: Float): FloatArray {
    val padded = KokoroCore.paddedIds(ids)
    val style = KokoroCore.styleRow(voice, ids.size)
    OnnxTensor.createTensor(env, LongBuffer.wrap(padded), longArrayOf(1, padded.size.toLong())).use { idsT ->
      OnnxTensor.createTensor(env, FloatBuffer.wrap(style), longArrayOf(1, KokoroCore.STYLE_DIM.toLong())).use { styleT ->
        OnnxTensor.createTensor(env, FloatBuffer.wrap(floatArrayOf(speed)), longArrayOf(1)).use { speedT ->
          session.run(mapOf(idsName to idsT, styleName to styleT, speedName to speedT)).use { result ->
            val out = result.get(0) as OnnxTensor
            val fb = out.floatBuffer
            val wave = FloatArray(fb.remaining())
            fb.get(wave)
            return wave
          }
        }
      }
    }
  }

  override fun close() {
    session.close()
  }

  companion object {
    /** Lee el fichero de una voz. */
    fun readVoice(path: String): FloatArray = KokoroCore.parseVoice(File(path.removePrefix("file://")).readBytes())
  }
}
