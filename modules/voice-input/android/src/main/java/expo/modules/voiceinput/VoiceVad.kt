/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.voiceinput

import kotlin.math.abs
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.sqrt

/**
 * Detector de voz por energía para el modo conversación (manos libres).
 *
 * La grabación de Whisper no sabe sola cuándo has terminado de hablar: en
 * el dictado normal la paras con un toque. En el modo conversación no hay
 * toque, así que la grabación se para sola cuando:
 *   · hubo voz y después `silenceMs` seguidos de silencio → SILENCE
 *     (la frase terminó: se transcribe);
 *   · pasan `noSpeechMs` sin que empiece ninguna voz → NO_SPEECH
 *     (nadie habló: no se transcribe nada).
 *
 * Voz es un tramo de 30 ms cuya energía supera en `MARGIN_DB` el ruido de
 * fondo medido y además el mínimo absoluto `MIN_SPEECH_DBFS`. El ruido de
 * fondo se mide en los primeros tramos (sin pasar de `NOISE_CAP_DBFS`),
 * luego baja deprisa si el ruido baja y sube despacio solo con tramos que
 * no son voz. La voz empieza al juntar la voz acumulada de
 * `START_SPEECH_FRAMES` (un golpe suelto no la junta).
 *
 * H-10: un ruido fuerte y constante (un ventilador, el motor del coche)
 * por encima del tope de calibración más el margen pasaba entero por voz:
 * el ruido no se adaptaba en tramos de voz y nunca llegaba SILENCE hasta
 * el tope de la grabación. La voz fluctúa (sílabas, pausas) y un ruido
 * así no: si durante `STEADY_MS` todos los tramos son «voz» y no se
 * separan más de `STEADY_RANGE_DB`, eso es el fondo. El ruido sube a ese
 * nivel, esos tramos cuentan como silencio y, si nada pasó del nuevo
 * umbral desde que la «voz» empezó, la voz se da por no oída.
 *
 * Sin Android: lo prueba modules/voice-input/jvm-check en la CI.
 */
class VoiceVad(
  private val sampleRate: Int = 16000,
  private val silenceMs: Int = DEFAULT_SILENCE_MS,
  private val noSpeechMs: Int = DEFAULT_NO_SPEECH_MS,
) {
  enum class Verdict { CONTINUE, SILENCE, NO_SPEECH }

  val frameSamples: Int = sampleRate * FRAME_MS / 1000
  private val pending = ShortArray(frameSamples)
  private var pendingCount = 0
  private var frames = 0
  private var noiseDb = Double.NaN
  private var calSum = 0.0
  private var calMin = Double.MAX_VALUE
  /** V-11: voz acumulada (sube 2 por tramo de voz, baja 1 por tramo que no lo es). */
  private var speechBank = 0
  private var silenceRun = 0
  private var speaking = false
  private var verdict = Verdict.CONTINUE
  /** H-10: los últimos tramos (en dBFS), para ver si el «habla» es un ruido constante. */
  private val recent = DoubleArray(STEADY_MS / FRAME_MS)
  private var recentCount = 0
  private var recentAt = 0
  /** H-10: lo más fuerte desde que la voz se dio por empezada. */
  private var peakSinceSpeech = Double.NEGATIVE_INFINITY

  /** ¿Empezó ya la voz en esta grabación? */
  val heardSpeech: Boolean get() = speaking

  /** Ruido de fondo medido ahora, en dBFS (NaN antes del primer tramo). */
  val noiseFloorDb: Double get() = noiseDb

  /**
   * Muestras PCM de 16 bits little-endian, tal como llegan de AudioRecord.
   * Devuelve el veredicto; una vez que no es CONTINUE, ya no cambia.
   */
  fun feed(bytes: ByteArray, length: Int = bytes.size): Verdict {
    var i = 0
    while (i + 1 < length && verdict == Verdict.CONTINUE) {
      val s = ((bytes[i + 1].toInt() shl 8) or (bytes[i].toInt() and 0xFF)).toShort()
      pending[pendingCount++] = s
      if (pendingCount == frameSamples) {
        onFrame(frameDbfs(pending, frameSamples))
        pendingCount = 0
      }
      i += 2
    }
    return verdict
  }

  private fun onFrame(db: Double) {
    frames++
    if (frames <= CALIBRATION_FRAMES) {
      // La media de los primeros tramos, sin pasar de 6 dB sobre el más
      // bajo: si alguien ya habla al empezar, su voz no sube el ruido.
      calSum += db
      calMin = minOf(calMin, db)
      // Y nunca por encima de NOISE_CAP_DBFS: quien habla desde el primer
      // instante no puede pasar por ruido de fondo.
      noiseDb = minOf(calSum / frames, calMin + 6.0, NOISE_CAP_DBFS)
    } else if (db < noiseDb) {
      // El ruido baja deprisa (se fue el ruido o la voz del principio).
      noiseDb += (db - noiseDb) * NOISE_DROP
    }
    recent[recentAt] = db
    recentAt = (recentAt + 1) % recent.size
    if (recentCount < recent.size) recentCount++
    if (frames > CALIBRATION_FRAMES) adaptToSteadyNoise()
    val threshold = max(MIN_SPEECH_DBFS, noiseDb + MARGIN_DB)
    val isSpeech = frames > CALIBRATION_FRAMES / 2 && db >= threshold
    if (speaking && db > peakSinceSpeech) peakSinceSpeech = db
    if (isSpeech) {
      speechBank += 2
      silenceRun = 0
      // V-11: la voz se da por empezada solo con la acumulada
      // (START_SPEECH_FRAMES): la voz real fluctúa y una racha
      // larga de tramos seguidos no llega nunca (la batería JVM
      // lo mide con la voz desde el principio), pero un golpe o
      // un estallido corto tampoco juntan la acumulada entera.
      if (speechBank >= START_SPEECH_FRAMES && !speaking) {
        speaking = true
        peakSinceSpeech = db
      }
    } else {
      speechBank = maxOf(0, speechBank - 1)
      if (frames > CALIBRATION_FRAMES && db > noiseDb) noiseDb += (db - noiseDb) * NOISE_ADAPT
      if (speaking) silenceRun++
    }
    val elapsedMs = frames * FRAME_MS
    verdict = when {
      speaking && silenceRun * FRAME_MS >= silenceMs -> Verdict.SILENCE
      !speaking && elapsedMs >= noSpeechMs -> Verdict.NO_SPEECH
      else -> Verdict.CONTINUE
    }
  }

  /**
   * H-10: si los últimos `STEADY_MS` son todos «voz» y casi del mismo nivel,
   * son ruido de fondo: el ruido sube a su media y esos tramos pasan a
   * contar como silencio. Si desde que la «voz» empezó nada pasó del nuevo
   * umbral, aquella «voz» era este ruido y se olvida.
   */
  private fun adaptToSteadyNoise() {
    if (recentCount < recent.size) return
    var lo = Double.MAX_VALUE
    var hi = -Double.MAX_VALUE
    var sum = 0.0
    for (v in recent) {
      if (v < lo) lo = v
      if (v > hi) hi = v
      sum += v
    }
    val threshold = max(MIN_SPEECH_DBFS, noiseDb + MARGIN_DB)
    if (lo < threshold || hi - lo > STEADY_RANGE_DB) return
    noiseDb = sum / recent.size
    val newThreshold = max(MIN_SPEECH_DBFS, noiseDb + MARGIN_DB)
    if (speaking && peakSinceSpeech < newThreshold) {
      // Nunca hubo voz: era el ruido. Vuelve a esperar a alguien.
      speaking = false
      speechBank = 0
      silenceRun = 0
      peakSinceSpeech = Double.NEGATIVE_INFINITY
    } else if (speaking) {
      // Hubo voz y después solo este ruido: ese rato ya era silencio.
      silenceRun = max(silenceRun, recent.size)
      speechBank = 0
    } else {
      speechBank = 0
    }
  }

  companion object {
    const val FRAME_MS = 30
    const val DEFAULT_SILENCE_MS = 1200
    const val DEFAULT_NO_SPEECH_MS = 8000
    const val CALIBRATION_FRAMES = 10
    /**
     * V-11: unidades de voz acumulada para dar la voz por
     * empezada (speechBank: +2 por tramo de voz, −1 por tramo
     * que no lo es): 20 unidades son unos 300 ms de voz plena, y
     * más si la voz fluctúa. Antes bastaban 150 ms seguidos y
     * un ruido corto abría una transcripción que Whisper
     * rellenaba con texto fantasma. La tasa real de falsos
     * positivos se mide en el aparato.
     */
    const val START_SPEECH_FRAMES = 20
    const val MARGIN_DB = 12.0
    const val MIN_SPEECH_DBFS = -50.0
    const val NOISE_ADAPT = 0.05
    const val NOISE_DROP = 0.3
    const val NOISE_CAP_DBFS = -40.0
    /** H-10: cuánto rato de «voz» sin altibajos hace falta para tomarla por ruido. */
    const val STEADY_MS = 2010
    /** H-10: separación máxima (dB) entre los tramos de ese rato. La voz real se separa mucho más. */
    const val STEADY_RANGE_DB = 6.0
    /** Silencio digital: lo más bajo que se mide. */
    const val FLOOR_DBFS = -96.0

    /** La muestra más fuerte (0 a 32768) de un trozo PCM de 16 bits. */
    fun loudest(bytes: ByteArray, length: Int = bytes.size): Int {
      var peak = 0
      var i = 0
      while (i + 1 < length) {
        val v = abs((bytes[i + 1].toInt() shl 8) or (bytes[i].toInt() and 0xFF))
        if (v > peak) peak = v
        i += 2
      }
      return peak
    }

    /** Energía RMS de un tramo en dBFS (0 = el máximo de 16 bits). */
    fun frameDbfs(samples: ShortArray, count: Int): Double {
      if (count <= 0) return FLOOR_DBFS
      var sum = 0.0
      for (k in 0 until count) {
        val v = samples[k] / 32768.0
        sum += v * v
      }
      val rms = sqrt(sum / count)
      return if (rms <= 0.0) FLOOR_DBFS else max(FLOOR_DBFS, 20 * log10(rms))
    }
  }
}
