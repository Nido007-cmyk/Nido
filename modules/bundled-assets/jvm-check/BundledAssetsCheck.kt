/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.bundledassets

import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream

/** Batería JVM de BundledAssetsCore: el destino tal como lo da Expo, carpetas nuevas, reemplazar y fallar limpio. */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

fun main() {
  val dir = File(System.getProperty("java.io.tmpdir"), "nido-assets-${System.nanoTime()}")
  val data = ByteArray(2_500_000) { (it * 31 + 7).toByte() }
  try {
    // Así llega en el teléfono: FileSystem.documentDirectory + "corpus/paquete.bin".
    val uri = "file://${dir.path}/files/corpus/paquete.bin"
    val dest = BundledAssetsCore.fileOf(uri)
    check("una URI file:// es la ruta que nombra", dest.path == "${dir.path}/files/corpus/paquete.bin")
    check("la carpeta del destino se crea y se copia todo", BundledAssetsCore.copy(ByteArrayInputStream(data), dest) == data.size.toLong())
    check("el contenido es el mismo", dest.readBytes().contentEquals(data))
    check("no queda el .part", !File("${dest.path}.part").exists())
    check("reemplaza lo que hubiera", BundledAssetsCore.copy(ByteArrayInputStream(byteArrayOf(1, 2, 3)), dest) == 3L && dest.length() == 3L)
    check("una ruta normal vale igual", BundledAssetsCore.fileOf("${dir.path}/a b") == File(dir, "a b"))
    check("los %20 de la URI son espacios", BundledAssetsCore.fileOf("file:///data/mi%20carpeta/x.bin").path == "/data/mi carpeta/x.bin")
    check("una URI sin codificar también se entiende", BundledAssetsCore.fileOf("file:///data/mi carpeta ñ/x.bin").path == "/data/mi carpeta ñ/x.bin")
    check("con una sola barra también", BundledAssetsCore.fileOf("file:/data/x.bin").path == "/data/x.bin")
    // Una lectura que se corta no deja nada a medias y respeta lo que ya había.
    val cut = object : InputStream() {
      private var n = 0
      override fun read(): Int = throw IOException("cut")
      override fun read(b: ByteArray, off: Int, len: Int): Int = if (n++ == 0) len else throw IOException("cut")
    }
    val failed = try { BundledAssetsCore.copy(cut, dest); false } catch (_: IOException) { true }
    check("si se corta, lanza", failed)
    check("si se corta, lo anterior sigue y no queda .part", dest.length() == 3L && !File("${dest.path}.part").exists())
    // Lo que llega por USB entra solo si es lo que dice el catálogo.
    val sha = java.security.MessageDigest.getInstance("SHA-256").digest(data).joinToString("") { "%02x".format(it) }
    val seen = mutableListOf<Long>()
    val pushed = File(dir, "files/models/modelo.gguf")
    check("con su huella, entra", BundledAssetsCore.copy(ByteArrayInputStream(data), pushed, sha.uppercase()) { seen += it } == data.size.toLong())
    check("y se cuenta hasta el final", seen.last() == data.size.toLong())
    val refused = try { BundledAssetsCore.copy(ByteArrayInputStream(data.copyOf(data.size - 1)), pushed, sha); false } catch (_: BundledAssetsCore.Mismatch) { true }
    check("con otra huella, no", refused)
    check("y lo que había sigue, sin restos", pushed.readBytes().contentEquals(data) && !File("${pushed.path}.part").exists())
    check("solo nombres, sin carpetas", listOf("qwen2.5-0.5b.gguf", "import.json").all(BundledAssetsCore::plainName) && listOf("../x", "a/b", "..", "", ".oculto", "a..b", "a b").none(BundledAssetsCore::plainName))
    check("dentro de su carpeta, y no fuera", BundledAssetsCore.inside(dir, pushed) && !BundledAssetsCore.inside(File(dir, "files"), File(dir, "files/../otra/x")) && !BundledAssetsCore.inside(dir, dir))
    val file = File(dir, "un-fichero").apply { writeText("x") }
    val blocked = try { BundledAssetsCore.copy(ByteArrayInputStream(data), File(file, "x.bin")); false } catch (_: IOException) { true }
    check("si la carpeta no se puede crear, lo dice", blocked)
  } finally {
    dir.deleteRecursively()
  }
  println(if (failures == 0) "check-bundled-assets: PASS ($checks comprobaciones)" else "check-bundled-assets: FAIL ($failures de $checks)")
  if (failures > 0) kotlin.system.exitProcess(1)
}
