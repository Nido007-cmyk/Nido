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
import java.util.concurrent.locks.ReentrantLock

/**
 * El modelo Kokoro abierto con ONNX Runtime (MIT), en el teléfono y sin
 * red: de una frase en números de fonema a su onda. No toca el audio ni
 * Android, así que también corre en un ordenador para probarlo.
 */
class KokoroSynth(modelPath: String, threads: Int) : Closeable {
  private val env: OrtEnvironment = OrtEnvironment.getEnvironment()
  private val session: OrtSession
  /**
   * V-5 (PREP-VOZ §4.6): la sesión no admite un run y un close a la
   * vez, y el módulo no siempre puede esperar al job dueño del run:
   * stop, stopSelf y fail sueltan la referencia del job sin join, así
   * que un unload o un cambio de modelo que caiga en esa ventana
   * cerraba la sesión con el hilo de síntesis todavía dentro de
   * session.run. Este cerrojo lo hace imposible por construcción:
   * synthesize lo toma alrededor de session.run y close() lo toma
   * antes de cerrar, así que el cierre espera a que la frase en
   * curso termine (el hilo sale solo al acabar la frase: runSynth
   * mira la cancelación entre frases) y dos síntesis nunca corren
   * a la vez sobre la misma sesión. Es un cerrojo hoja: synthesize
   * no toma ningún otro cerrojo dentro, así que no hay inversión
   * con el `lock` del módulo, que sí se sostiene al llamar a close.
   */
  private val sessionLock = ReentrantLock()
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
    sessionLock.lock()
    try {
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
    } finally {
      sessionLock.unlock()
    }
  }

  override fun close() {
    // Con el mismo cerrojo que synthesize: si una frase está dentro
    // de session.run, el cierre espera a que salga; nunca corre
    // concurrente con él (V-5).
    sessionLock.lock()
    try {
      session.close()
    } finally {
      sessionLock.unlock()
    }
  }

  companion object {
    /** Lee el fichero de una voz. */
    fun readVoice(path: String): FloatArray = KokoroCore.parseVoice(File(path.removePrefix("file://")).readBytes())
  }
}
