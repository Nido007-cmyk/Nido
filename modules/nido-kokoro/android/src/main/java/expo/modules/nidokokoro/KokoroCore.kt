/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidokokoro

import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * La parte pura de la voz Kokoro: sin Android y sin el motor ONNX, para
 * que su batería JVM (jvm-check/KokoroCoreCheck.kt) la pruebe tal cual.
 *
 * Kokoro-82M recibe una frase como números de fonema con un relleno 0 a
 * cada lado, un vector de estilo de 256 valores sacado del fichero de la
 * voz y la velocidad; devuelve la onda a 24 000 muestras por segundo.
 * El fichero de cada voz (.bin) son 510 filas de 256 float32 en orden
 * little-endian: la fila que se usa es la del número de fonemas de la
 * frase. Así lo hace el código de referencia (kokoro-js, Apache-2.0).
 */
object KokoroCore {
  const val SAMPLE_RATE = 24_000
  const val STYLE_DIM = 256
  const val STYLE_ROWS = 510
  /** Lo más largo que admite una frase, sin los dos rellenos. */
  const val MAX_PHONEMES = STYLE_ROWS - 1
  const val VOICE_FILE_BYTES = STYLE_ROWS * STYLE_DIM * 4
  /** El número más alto de la tabla de fonemas del modelo. */
  const val MAX_TOKEN_ID = 177
  const val MIN_SPEED = 0.5f
  const val MAX_SPEED = 2.0f

  /** El fichero de una voz → sus 510 × 256 valores. Lanza si el tamaño no es el de una voz. */
  fun parseVoice(bytes: ByteArray): FloatArray {
    require(bytes.size == VOICE_FILE_BYTES) { "voice file is ${bytes.size} bytes, expected $VOICE_FILE_BYTES" }
    val out = FloatArray(STYLE_ROWS * STYLE_DIM)
    ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asFloatBuffer().get(out)
    return out
  }

  /** La fila de estilo para una frase de [phonemes] fonemas. */
  fun styleRow(voice: FloatArray, phonemes: Int): FloatArray {
    require(voice.size == STYLE_ROWS * STYLE_DIM) { "voice has ${voice.size} values" }
    val row = phonemes.coerceIn(0, MAX_PHONEMES)
    return voice.copyOfRange(row * STYLE_DIM, (row + 1) * STYLE_DIM)
  }

  /**
   * Los números de una frase con sus rellenos. Rechaza la frase vacía,
   * la que no cabe y cualquier número fuera de la tabla: mejor un error
   * que un sonido inventado.
   */
  fun paddedIds(ids: IntArray): LongArray {
    require(ids.isNotEmpty()) { "empty utterance" }
    require(ids.size <= MAX_PHONEMES) { "utterance has ${ids.size} phonemes, max $MAX_PHONEMES" }
    val out = LongArray(ids.size + 2)
    for (i in ids.indices) {
      val id = ids[i]
      require(id in 1..MAX_TOKEN_ID) { "phoneme id $id out of range" }
      out[i + 1] = id.toLong()
    }
    return out
  }

  /** La velocidad dentro de lo que la voz aguanta sin deformarse. */
  fun clampSpeed(speed: Double): Float {
    if (speed.isNaN()) return 1.0f
    return speed.toFloat().coerceIn(MIN_SPEED, MAX_SPEED)
  }

  /** La onda (−1…1) → PCM de 16 bits para el altavoz, recortando lo que se sale. */
  fun toPcm16(samples: FloatArray): ShortArray {
    val out = ShortArray(samples.size)
    for (i in samples.indices) {
      val s = samples[i]
      val v = if (s.isNaN()) 0f else s.coerceIn(-1f, 1f)
      out[i] = (v * 32767f).toInt().toShort()
    }
    return out
  }

  /**
   * Hilos para el motor: la mitad de los núcleos, entre 1 y 4. Los
   * móviles mezclan núcleos grandes y pequeños, y con más hilos que
   * núcleos grandes la síntesis no va más rápido.
   */
  fun threadCount(cpus: Int): Int = (cpus / 2).coerceIn(1, 4)

  /** Duración en milisegundos de [frames] muestras. */
  fun durationMs(frames: Long): Long = frames * 1000L / SAMPLE_RATE
}
