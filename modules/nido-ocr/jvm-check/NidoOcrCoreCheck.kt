/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidoocr

import java.io.File

/**
 * Batería JVM del núcleo del OCR (auditoría 0.1.112, bloque 6). El primer
 * argumento es la carpeta tessdata del repositorio: sus ficheros tienen
 * que coincidir con los hashes fijados, o el OCR se negaría a arrancar en
 * el teléfono.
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

fun main(args: Array<String>) {
  val C = NidoOcrCore
  check("imagen pequeña intacta", C.dimensions(800, 600) == (800 to 600))
  val (w, h) = C.dimensions(4000, 3000)
  check("12 MP baja a ≤4 MP", w.toLong() * h <= 4_000_000 && w > 2000)
  check("proporción conservada", kotlin.math.abs(w.toDouble() / h - 4.0 / 3.0) < 0.01)
  val (pw, ph) = C.dimensions(20000, 100)
  check("lado largo ≤4096", pw <= 4096 && ph >= 1)
  check("1×1 no da 0", C.dimensions(1, 1) == (1 to 1))
  check("tira extrema no da 0", C.dimensions(100_000, 1).second == 1)
  check("ancho 0 rechazado", runCatching { C.dimensions(0, 10) }.isFailure)

  // Android 7 y 8 leen la foto con BitmapFactory: se salta puntos, pero nunca de más.
  check("foto pequeña entera", C.sampleSize(800, 600, 800, 600) == 1)
  check("12 MP a 4 MP no se salta nada", C.sampleSize(4000, 3000, w, h) == 1)
  val (gw, gh) = C.dimensions(12000, 9000)
  check("108 MP se lee a un cuarto y aún cubre lo pedido", C.sampleSize(12000, 9000, gw, gh) == 4 && 12000 / 4 >= gw && 9000 / 4 >= gh)
  check("las ocho marcas de la cámara", (0..9).map(C::orientation) == listOf(0 to false, 0 to false, 0 to true, 180 to false, 180 to true, 270 to true, 90 to false, 90 to true, 270 to false, 0 to false))

  check("A4 a 300 dpi", C.renderSize(595, 842) == (2479 to 3508))
  val (rw, rh) = C.renderSize(5000, 5000)
  check("página enorme ≤12 MP y ≤4096", rw.toLong() * rh <= 12_000_000 && rw <= 4096 && rh <= 4096)
  check("página 1×1 no da 0", C.renderSize(1, 1).first >= 1)

  check("vacía es escaneada", C.isScannedText("   \n "))
  check("número de página es escaneada", C.isScannedText("  12 \n"))
  check("15 caracteres, escaneada", C.isScannedText("a".repeat(15)))
  check("16 caracteres, texto", !C.isScannedText("a".repeat(16)))

  check("sha256 vacío", C.sha256Hex(ByteArray(0)) == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")
  check("sha256 abc", C.sha256Hex("abc".toByteArray()) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")

  val dir = File(args.getOrNull(0) ?: "")
  check("hay carpeta tessdata", dir.isDirectory)
  check("tres idiomas fijados", C.TRAINEDDATA_SHA256.keys == setOf("eng", "spa", "por"))
  for ((lang, expected) in C.TRAINEDDATA_SHA256) {
    val f = File(dir, "$lang.traineddata")
    check("$lang.traineddata coincide con su hash", f.isFile && C.sha256Hex(f.readBytes()) == expected)
  }

  // PP-OCRv6 (2026-12-31): los dos modelos son los fijados.
  val ppocr = File(dir.parentFile, "ppocr")
  val reader = File("modules/nido-ocr/android/src/main/java/expo/modules/nidoocr/PaperReader.kt").readText()
  for ((name, const) in listOf("det" to "DET_SHA256", "rec" to "REC_SHA256")) {
    val expected = Regex("$const = \"([0-9a-f]{64})\"").find(reader)?.groupValues?.get(1)
    val f = File(ppocr, "$name.onnx")
    check("$name.onnx coincide con su hash", f.isFile && C.sha256Hex(f.readBytes()) == expected)
  }

  val R = PaperReaderCore
  check("detector: lado largo 1600, de 32 en 32", R.detectSize(1732, 2309).let { (a, b) -> b == 1600 && a % 32 == 0 && a in 1184..1216 })
  check("detector: lo pequeño no crece", R.detectSize(640, 480) == (640 to 480))
  check("detector: una tira no da 0", R.detectSize(3000, 5).second == 32)
  // Dos renglones y una mota en un mapa de 200×100.
  val map = FloatArray(200 * 100)
  fun paint(x0: Int, x1: Int, y0: Int, y1: Int, v: Float) { for (y in y0..y1) for (x in x0..x1) map[y * 200 + x] = v }
  paint(20, 179, 20, 27, .9f); paint(20, 99, 60, 67, .9f); paint(150, 150, 60, 60, .9f); paint(120, 160, 80, 90, .35f)
  val found = R.boxes(map, 200, 100, 400, 200).sortedBy { it.cy }
  check("dos renglones, sin motas ni dudas", found.size == 2)
  check("en su sitio y a su tamaño", found.isNotEmpty() && kotlin.math.abs(found[0].cx - 201f) < 3 && kotlin.math.abs(found[0].cy - 49f) < 3 && found[0].w > 330 && found[0].h in 18f..45f && kotlin.math.abs(found[0].angle) < .02f)
  check("un mapa vacío no da nada", R.boxes(FloatArray(100), 10, 10, 10, 10).isEmpty())
  // Un renglón inclinado diez grados.
  val tilted = FloatArray(300 * 200)
  for (u in 0..220) for (v in -5..5) { val a = Math.toRadians(10.0); tilted[(80 + u * Math.sin(a) + v * Math.cos(a)).toInt() * 300 + (30 + u * Math.cos(a) - v * Math.sin(a)).toInt()] = 1f }
  check("la inclinación", R.boxes(tilted, 300, 200, 300, 200).singleOrNull()?.let { kotlin.math.abs(Math.toDegrees(it.angle.toDouble()) - 10) < 1.5 } == true)
  // Lo que sale de la segunda red: a, a, blanco, a, b.
  val probs = FloatArray(5 * 4) { .01f }; intArrayOf(1, 1, 0, 1, 2).forEachIndexed { t, k -> probs[t * 4 + k] = .97f }
  check("letras sin repetidas ni blancos", R.decode(probs, 5, 4, listOf("a", "b")) == "aab")
  check("sin seguridad, nada", R.decode(FloatArray(5 * 4) { if (it % 4 == 1) .3f else .2f }, 5, 4, listOf("a", "b")) == null)
  fun box(x: Float, y: Float, w: Float = 100f) = TextBox(x, y, w, 20f, 0f)
  check("orden de lectura", R.assemble(listOf(box(300f, 52f) to "$97.10", box(100f, 50f) to "Total", box(100f, 90f) to "Gracias")) == "Total $97.10\nGracias")
  val (line, width) = R.lineInput(Pixels(100, 40, IntArray(4000) { -1 }), TextBox(50f, 20f, 90f, 20f, 0f))
  check("un renglón blanco, en 48 de alto", width == 320 && line.size == 3 * 48 * 320 && line[0] > .99f && line[319] == 0f)

  if (failures == 0) println("check-ocr-core: PASS ($checks comprobaciones)")
  else println("check-ocr-core: FAIL ($failures de $checks)")
}
