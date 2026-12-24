/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.voiceinput

import kotlin.math.PI
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/**
 * Batería JVM del detector de voz del modo conversación (VoiceVad.kt),
 * con señales sintéticas: ruido de fondo, una «voz» (tono modulado) y
 * golpes sueltos, a 16 kHz y 16 bits como las da AudioRecord.
 */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

private const val RATE = 16000

private fun amp(dbfs: Double) = 32767.0 * 10.0.pow(dbfs / 20)

/** Ruido blanco al nivel dado. */
private fun noise(ms: Int, dbfs: Double, rnd: Random): ShortArray {
  val n = RATE * ms / 1000
  // Ruido uniforme: RMS = a / sqrt(3).
  val a = amp(dbfs) * 1.7320508
  return ShortArray(n) { ((rnd.nextDouble() * 2 - 1) * a).toInt().coerceIn(-32768, 32767).toShort() }
}

/** «Voz»: un tono de 220 Hz modulado a 4 Hz, más el ruido de fondo. */
private fun speech(ms: Int, dbfs: Double, bgDb: Double, rnd: Random): ShortArray {
  val bg = noise(ms, bgDb, rnd)
  val a = amp(dbfs) * 1.41
  return ShortArray(bg.size) { i ->
    val t = i.toDouble() / RATE
    val env = 0.6 + 0.4 * sin(2 * PI * 4 * t)
    (bg[i] + a * env * sin(2 * PI * 220 * t)).toInt().coerceIn(-32768, 32767).toShort()
  }
}

private fun bytes(vararg parts: ShortArray): ByteArray {
  val total = parts.sumOf { it.size }
  val out = ByteArray(total * 2)
  var o = 0
  for (p in parts) for (s in p) {
    out[o++] = (s.toInt() and 0xFF).toByte()
    out[o++] = ((s.toInt() shr 8) and 0xFF).toByte()
  }
  return out
}

/** Alimenta en trozos de `chunk` bytes y devuelve (veredicto, ms en que llegó). */
private fun run(vad: VoiceVad, data: ByteArray, chunk: Int = 1280): Pair<VoiceVad.Verdict, Int> {
  var off = 0
  while (off < data.size) {
    val n = minOf(chunk, data.size - off)
    val v = vad.feed(data.copyOfRange(off, off + n), n)
    off += n
    if (v != VoiceVad.Verdict.CONTINUE) return v to (off / 2) * 1000 / RATE
  }
  return VoiceVad.Verdict.CONTINUE to (data.size / 2) * 1000 / RATE
}

fun main() {
  val rnd = Random(7)
  check("un tramo son 30 ms: 480 muestras", VoiceVad().frameSamples == 480)
  check("silencio digital: -96 dBFS", VoiceVad.frameDbfs(ShortArray(480), 480) == VoiceVad.FLOOR_DBFS)
  check("onda cuadrada al máximo: 0 dBFS", kotlin.math.abs(VoiceVad.frameDbfs(ShortArray(480) { if (it % 2 == 0) 32767 else -32767 }, 480)) < 0.01)

  check("lo más fuerte de un silencio digital: 0", VoiceVad.loudest(ByteArray(960)) == 0)
  check("lo más fuerte, también en negativo", VoiceVad.loudest(bytes(shortArrayOf(5, -32768, 12000))) == 32768)
  check("lo que sobra del trozo no cuenta", VoiceVad.loudest(bytes(shortArrayOf(7, 9000)), 2) == 7)
  check("un cuarto en silencio ya no es un micrófono mudo", VoiceVad.loudest(bytes(noise(1000, -60.0, rnd))) >= 33)

  // 1. Solo ruido: nadie habla y a los 8 s se para sin voz.
  run(VoiceVad(), bytes(noise(9000, -70.0, rnd))).let { (v, ms) ->
    check("solo ruido: sin voz", v == VoiceVad.Verdict.NO_SPEECH)
    check("solo ruido: a los 8 s y no antes (${ms} ms)", ms in 8000..8100)
  }

  // 2. Ruido, frase, silencio: se para tras 1,2 s de silencio.
  val vad2 = VoiceVad()
  run(vad2, bytes(noise(500, -70.0, rnd), speech(1500, -20.0, -70.0, rnd), noise(3000, -70.0, rnd))).let { (v, ms) ->
    check("frase y silencio: fin de frase", v == VoiceVad.Verdict.SILENCE)
    check("frase y silencio: 1,2 s después de la voz (${ms} ms)", ms in 3150..3300)
    check("frase y silencio: oyó voz", vad2.heardSpeech)
  }

  // 3. Un golpe de 60 ms no es voz.
  run(VoiceVad(), bytes(noise(500, -70.0, rnd), speech(60, -10.0, -70.0, rnd), noise(8000, -70.0, rnd))).let { (v, _) ->
    check("golpe suelto: no cuenta como voz", v == VoiceVad.Verdict.NO_SPEECH)
  }

  // 3b. V-11: un estallido de 240 ms tampoco es voz (antes, con
  // 150 ms seguidos, abría la transcripción y Whisper la
  // rellenaba con texto fantasma).
  run(VoiceVad(), bytes(noise(500, -70.0, rnd), speech(240, -10.0, -70.0, rnd), noise(8000, -70.0, rnd))).let { (v, _) ->
    check("estallido de 240 ms: no cuenta como voz", v == VoiceVad.Verdict.NO_SPEECH)
  }

  // 4. Quien habla desde el primer instante también se oye (el umbral queda
  //    más alto, así que el valle final de la «voz» ya cuenta como silencio).
  run(VoiceVad(), bytes(speech(1500, -20.0, -70.0, rnd), noise(2000, -70.0, rnd))).let { (v, ms) ->
    check("voz desde el principio: fin de frase", v == VoiceVad.Verdict.SILENCE)
    check("voz desde el principio: tras la voz (${ms} ms)", ms in 2500..2800)
  }

  // 5. Fondo ruidoso (-35 dBFS): la voz por encima se oye; el fondo solo, no.
  run(VoiceVad(), bytes(noise(500, -35.0, rnd), speech(1500, -12.0, -35.0, rnd), noise(3000, -35.0, rnd))).let { (v, _) ->
    check("fondo ruidoso: la voz se oye", v == VoiceVad.Verdict.SILENCE)
  }
  run(VoiceVad(), bytes(noise(9000, -35.0, rnd))).let { (v, _) ->
    check("fondo ruidoso solo: sin voz", v == VoiceVad.Verdict.NO_SPEECH)
  }

  // 6. Pausas cortas (600 ms) dentro de la frase no la cortan.
  run(
    VoiceVad(),
    bytes(
      noise(400, -70.0, rnd), speech(900, -20.0, -70.0, rnd), noise(600, -70.0, rnd),
      speech(900, -20.0, -70.0, rnd), noise(3000, -70.0, rnd),
    ),
  ).let { (v, ms) ->
    check("pausa corta: sigue grabando hasta el final", v == VoiceVad.Verdict.SILENCE && ms >= 2800 + 1150)
  }

  // 7. Voz muy baja (-60 dBFS) no pasa del mínimo absoluto.
  run(VoiceVad(), bytes(noise(500, -90.0, rnd), speech(2000, -60.0, -90.0, rnd), noise(7000, -90.0, rnd))).let { (v, _) ->
    check("voz por debajo de -50 dBFS: no cuenta", v == VoiceVad.Verdict.NO_SPEECH)
  }

  // 8. Trozos de cualquier tamaño (impares incluidos) dan lo mismo.
  val data = bytes(noise(500, -70.0, Random(3)), speech(1500, -20.0, -70.0, Random(4)), noise(3000, -70.0, Random(5)))
  val whole = run(VoiceVad(), data, chunk = data.size)
  val odd = run(VoiceVad(), data, chunk = 777)
  check("trozos de 777 bytes: mismo veredicto", whole.first == odd.first)

  // 9. El veredicto no cambia una vez dado.
  val vad9 = VoiceVad()
  run(vad9, bytes(noise(9000, -70.0, rnd)))
  check("veredicto fijo tras darse", vad9.feed(bytes(speech(2000, -10.0, -70.0, rnd))) == VoiceVad.Verdict.NO_SPEECH)

  // 10. Los límites se pueden ajustar.
  run(VoiceVad(silenceMs = 600, noSpeechMs = 3000), bytes(noise(4000, -70.0, rnd))).let { (v, ms) ->
    check("sin voz a los 3 s si así se pide (${ms} ms)", v == VoiceVad.Verdict.NO_SPEECH && ms in 3000..3100)
  }

  // 11. H-10: un ruido fuerte y constante (-25 dBFS, por encima del tope
  //     de calibración más el margen) no es voz: a los 8 s se para sin
  //     voz. Antes todo era «voz» y no paraba hasta el tope de 30 s.
  for (bg in listOf(-25.0, -15.0)) {
    val vad11 = VoiceVad()
    run(vad11, bytes(noise(12000, bg, rnd))).let { (v, ms) ->
      check("ruido constante a $bg dBFS: sin voz (${v})", v == VoiceVad.Verdict.NO_SPEECH)
      check("ruido constante a $bg dBFS: a los 8 s y no antes (${ms} ms)", ms in 8000..8100)
      check("ruido constante a $bg dBFS: no oyó voz", !vad11.heardSpeech)
      check("ruido constante a $bg dBFS: el fondo sube a su nivel (${vad11.noiseFloorDb})", kotlin.math.abs(vad11.noiseFloorDb - bg) < 3.0)
    }
  }

  // 12. H-10: con ese ruido, quien habla por encima se oye y la frase
  //     termina poco después de callar, no a los 30 s.
  val vad12 = VoiceVad()
  run(vad12, bytes(noise(500, -25.0, rnd), speech(1500, -5.0, -25.0, rnd), noise(10000, -25.0, rnd))).let { (v, ms) ->
    check("ruido fuerte y frase: fin de frase (${v})", v == VoiceVad.Verdict.SILENCE)
    check("ruido fuerte y frase: oyó voz", vad12.heardSpeech)
    check("ruido fuerte y frase: termina antes de 3 s tras la voz (${ms} ms)", ms in 2000..5000)
  }

  // 13. H-10: el ruido que llega a mitad de la escucha (se enciende un
  //     ventilador) tampoco se toma por voz.
  run(VoiceVad(), bytes(noise(1000, -70.0, rnd), noise(9000, -25.0, rnd))).let { (v, ms) ->
    check("ruido que empieza a mitad: sin voz (${v}, ${ms} ms)", v == VoiceVad.Verdict.NO_SPEECH && ms in 8000..8100)
  }

  // 14. H-10: la voz que fluctúa no se toma por ruido constante aunque
  //     dure mucho más que el rato de comprobación, en silencio o con
  //     ruido moderado de fondo.
  for (bg in listOf(-70.0, -35.0)) {
    val vad14 = VoiceVad()
    run(vad14, bytes(noise(500, bg, rnd), speech(6000, -12.0, bg, rnd), noise(3000, bg, rnd))).let { (v, ms) ->
      check("voz de 6 s con fondo a $bg dBFS: no se corta a media frase (${v}, ${ms} ms)", v == VoiceVad.Verdict.SILENCE && ms in 7650..7900)
      check("voz de 6 s con fondo a $bg dBFS: oyó voz", vad14.heardSpeech)
    }
  }

  if (failures > 0) {
    println("check-voice-vad: FAIL ($failures de $checks)")
    kotlin.system.exitProcess(1)
  }
  println("check-voice-vad: PASS ($checks comprobaciones)")
}
