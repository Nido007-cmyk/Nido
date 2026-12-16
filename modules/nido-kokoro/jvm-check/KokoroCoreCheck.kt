/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidokokoro

import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Batería JVM del núcleo de la voz Kokoro (KokoroCore.kt): la lectura del
 * fichero de voz, la fila de estilo según el largo de la frase, los
 * rellenos y los límites de la entrada, la velocidad y el paso a PCM.
 * El primer argumento, si lo hay, es la carpeta con los vectores de
 * prueba de jvm-check (una voz sintética y su fila esperada).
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

private fun syntheticVoice(): ByteArray {
  val buf = ByteBuffer.allocate(KokoroCore.VOICE_FILE_BYTES).order(ByteOrder.LITTLE_ENDIAN)
  for (row in 0 until KokoroCore.STYLE_ROWS) for (col in 0 until KokoroCore.STYLE_DIM) buf.putFloat(row + col / 1000f)
  return buf.array()
}

fun main(args: Array<String>) {
  val C = KokoroCore
  check("una voz son 522 240 bytes", C.VOICE_FILE_BYTES == 522_240)
  val voice = C.parseVoice(syntheticVoice())
  check("510 × 256 valores", voice.size == 510 * 256)
  check("little-endian: fila 0, columna 0", voice[0] == 0f)
  check("little-endian: fila 3, columna 7", voice[3 * 256 + 7] == 3.007f)
  check("tamaño de voz equivocado rechazado", runCatching { C.parseVoice(ByteArray(1000)) }.isFailure)

  check("frase de 10 fonemas usa la fila 10", C.styleRow(voice, 10)[0] == 10f)
  check("la fila tiene 256 valores", C.styleRow(voice, 10).size == 256)
  check("0 fonemas usa la fila 0", C.styleRow(voice, 0)[5] == 0.005f)
  check("más de 509 se queda en la última fila", C.styleRow(voice, 9999)[0] == 509f)
  check("negativo se queda en la fila 0", C.styleRow(voice, -3)[0] == 0f)

  val p = C.paddedIds(intArrayOf(50, 57, 54, 43))
  check("relleno 0 al principio y al final", p.size == 6 && p.first() == 0L && p.last() == 0L)
  check("los números van en medio y en orden", p[1] == 50L && p[4] == 43L)
  check("frase vacía rechazada", runCatching { C.paddedIds(IntArray(0)) }.isFailure)
  check("509 fonemas caben", runCatching { C.paddedIds(IntArray(509) { 43 }) }.isSuccess)
  check("510 fonemas no caben", runCatching { C.paddedIds(IntArray(510) { 43 }) }.isFailure)
  check("número fuera de la tabla rechazado", runCatching { C.paddedIds(intArrayOf(43, 178)) }.isFailure)
  check("el relleno no puede ir dentro", runCatching { C.paddedIds(intArrayOf(43, 0, 43)) }.isFailure)

  check("velocidad normal", C.clampSpeed(1.0) == 1.0f)
  check("velocidad mínima 0,5", C.clampSpeed(0.1) == 0.5f)
  check("velocidad máxima 2", C.clampSpeed(5.0) == 2.0f)
  check("velocidad NaN → 1", C.clampSpeed(Double.NaN) == 1.0f)

  val pcm = C.toPcm16(floatArrayOf(0f, 1f, -1f, 0.5f, 3f, -7f, Float.NaN))
  check("0 → 0", pcm[0] == 0.toShort())
  check("1 → 32767", pcm[1] == 32767.toShort())
  check("−1 → −32767", pcm[2] == (-32767).toShort())
  check("0,5 → 16383", pcm[3] == 16383.toShort())
  check("lo que se sale se recorta", pcm[4] == 32767.toShort() && pcm[5] == (-32767).toShort())
  check("NaN → silencio", pcm[6] == 0.toShort())

  check("8 núcleos → 4 hilos", C.threadCount(8) == 4)
  check("4 núcleos → 2 hilos", C.threadCount(4) == 2)
  check("1 núcleo → 1 hilo", C.threadCount(1) == 1)
  check("16 núcleos → 4 hilos", C.threadCount(16) == 4)
  check("24 000 muestras = 1 s", C.durationMs(24_000) == 1000L)

  // Las voces de verdad del catálogo, si la batería recibe su carpeta.
  if (args.isNotEmpty()) {
    val dir = File(args[0])
    dir.listFiles { f -> f.name.endsWith(".bin") }?.forEach { f ->
      val v = runCatching { C.parseVoice(f.readBytes()) }.getOrNull()
      check("${f.name} se lee como voz", v != null && v.all { it.isFinite() })
    }
  }

  if (failures == 0) {
    println("check-kokoro-core: PASS ($checks comprobaciones)")
  } else {
    println("check-kokoro-core: $failures de $checks comprobaciones fallaron")
    System.exit(1)
  }
}
