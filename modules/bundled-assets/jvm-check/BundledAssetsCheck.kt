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
import java.nio.file.Files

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
    usbFolderChecks(dir, data, sha)
    privateFolderChecks(dir, data, sha)
    partChecks(dir, data)
  } finally {
    dir.deleteRecursively()
  }
  println(if (failures == 0) "check-bundled-assets: PASS ($checks comprobaciones)" else "check-bundled-assets: FAIL ($failures de $checks)")
  if (failures > 0) kotlin.system.exitProcess(1)
}

/** DN-5: la copia cortada no deja `.part` y el reemplazo es de una vez. */
private fun partChecks(dir: File, data: ByteArray) {
  val dest = File(dir, "files/models/otro.gguf")
  dest.parentFile.mkdirs()
  dest.writeBytes(byteArrayOf(9, 9, 9))
  // Lo que dejó una copia que murió a mitad (la app cerrada por Android).
  val stale = BundledAssetsCore.partOf(dest).apply { writeBytes(ByteArray(10_000) { 1 }) }
  check("el .part es <destino>.part, junto a él", stale.path == "${dest.path}.part")
  check("una copia nueva sobre un .part viejo termina con lo nuevo", BundledAssetsCore.copy(ByteArrayInputStream(data), dest) == data.size.toLong() && dest.readBytes().contentEquals(data))
  check("y no deja .part", !stale.exists())
  // Un destino que no se puede reemplazar (una carpeta con algo dentro): lo de antes sigue, sin restos.
  val busy = File(dir, "files/models/ocupado.gguf").apply { mkdirs(); File(this, "dentro").writeText("x") }
  val refused = try { BundledAssetsCore.copy(ByteArrayInputStream(data), busy); false } catch (_: IOException) { true }
  check("si no se puede poner en su sitio, lanza", refused)
  check("y lo de antes sigue, sin .part", File(busy, "dentro").isFile && !BundledAssetsCore.partOf(busy).exists())
}

/** DN-2 y DN-4: la carpeta usb-import vacía con cualquier nombre y no sigue enlaces. */
private fun usbFolderChecks(dir: File, data: ByteArray, sha: String) {
  val priv = File(dir, "files").apply { mkdirs() }
  val secret = File(priv, "settings.json").apply { writeText("{\"privado\":true}") }
  val usb = File(dir, "external/usb-import").apply { mkdirs() }
  fun link(name: String, to: File) = Files.createSymbolicLink(File(usb, name).toPath(), to.toPath())

  // DN-4: un enlace con el nombre del temporal no hace que NIDO escriba dentro de lo enlazado.
  link("status.json.tmp", secret)
  UsbFolderCore.write(usb, "status.json", "{\"state\":\"copying\"}")
  check("write no pisa el fichero al que apunta un enlace", secret.readText() == "{\"privado\":true}")
  check("y deja su estado en la carpeta, como fichero normal", File(usb, "status.json").readText() == "{\"state\":\"copying\"}" && !Files.isSymbolicLink(File(usb, "status.json").toPath()))
  check("sin temporal ni enlace detrás", !File(usb, "status.json.tmp").exists() && !Files.isSymbolicLink(File(usb, "status.json.tmp").toPath()))
  // Un enlace con el nombre final se reemplaza (rename), no se sigue.
  File(usb, "status.json").delete()
  link("status.json", secret)
  UsbFolderCore.write(usb, "status.json", "{\"state\":\"done\"}")
  check("write sobre un enlace con el nombre final lo reemplaza sin seguirlo", secret.readText() == "{\"privado\":true}" && File(usb, "status.json").readText() == "{\"state\":\"done\"}")
  check("escribir dos veces seguidas vale", runCatching { UsbFolderCore.write(usb, "status.json", "a"); UsbFolderCore.write(usb, "status.json", "b") }.isSuccess && File(usb, "status.json").readText() == "b")

  link("import.json", secret)
  check("read no lee a través de un enlace", UsbFolderCore.read(usb, "import.json") == null)
  File(usb, "import.json").delete()
  File(usb, "import.json").writeText("{\"transfer\":\"t1\"}")
  check("read lee el recado normal", UsbFolderCore.read(usb, "import.json") == "{\"transfer\":\"t1\"}")
  File(usb, "grande.json").writeBytes(ByteArray((UsbFolderCore.MAX_TEXT).toInt()))
  check("read no lee un texto demasiado grande", UsbFolderCore.read(usb, "grande.json") == null)
  File(usb, "grande.json").delete()

  link("modelo.gguf", secret)
  check("open (take) no abre un enlace", runCatching { UsbFolderCore.open(usb, "modelo.gguf").close() }.isFailure)
  check("list no muestra enlaces", UsbFolderCore.list(usb).none { it.first == "modelo.gguf" })
  File(usb, "modelo.gguf").delete()
  File(usb, "modelo.gguf").writeBytes(data)
  val taken = File(priv, "models/modelo.gguf")
  val copied = UsbFolderCore.open(usb, "modelo.gguf").use { BundledAssetsCore.copy(it, taken, sha) }
  check("open (take) copia un fichero normal con su huella", copied == data.size.toLong() && taken.readBytes().contentEquals(data))
  check("list da el tamaño", UsbFolderCore.list(usb).any { it.first == "modelo.gguf" && it.second == data.size.toLong() })
  check("remove de un enlace borra el enlace, no lo enlazado", run { link("viejo.gguf", secret); UsbFolderCore.remove(usb, "viejo.gguf") } && secret.isFile)
  check("remove sigue sin aceptar rutas", runCatching { UsbFolderCore.remove(usb, "../files/settings.json") }.isFailure && secret.isFile)

  // DN-2: «Borrar todo» vacía la carpeta, con cualquier nombre dentro.
  for (n in listOf("modelo (1).gguf", "guía.sqlite", ".DS_Store", "._wiki-vital5.sqlite", "x".repeat(200), "wiki-vital5 - copia.sqlite")) File(usb, n).writeText("x")
  File(usb, "sub/carpeta").mkdirs()
  File(usb, "sub/carpeta/dentro.bin").writeText("x")
  link("enlace-a-privado", priv)
  check("antes de vaciar, remove no acepta esos nombres", runCatching { UsbFolderCore.remove(usb, "modelo (1).gguf") }.isFailure)
  UsbFolderCore.clear(usb)
  check("clear deja la carpeta vacía", usb.isDirectory && usb.list()!!.isEmpty())
  check("clear no entra en un enlace a otra carpeta", secret.isFile && taken.isFile)
  check("clear de una carpeta vacía o que no existe no falla", runCatching { UsbFolderCore.clear(usb); UsbFolderCore.clear(File(dir, "no-existe")) }.isSuccess)

  // Si la propia carpeta es un enlace (a lo privado), no se usa y clear borra solo el enlace.
  usb.delete()
  Files.createSymbolicLink(usb.toPath(), priv.toPath())
  check("una carpeta que es un enlace no se lista", UsbFolderCore.list(usb).isEmpty())
  check("ni se lee", runCatching { UsbFolderCore.read(usb, "settings.json") }.isFailure)
  check("ni se escribe en ella", runCatching { UsbFolderCore.write(usb, "settings.json", "pisado") }.isFailure && secret.readText() == "{\"privado\":true}")
  UsbFolderCore.clear(usb)
  check("clear borra el enlace y deja lo privado", !Files.exists(usb.toPath(), java.nio.file.LinkOption.NOFOLLOW_LINKS) && secret.isFile && taken.isFile)
  check("write vuelve a crear la carpeta de verdad", runCatching { UsbFolderCore.write(usb, "status.json", "ok") }.isSuccess && UsbFolderCore.usable(usb))
}

/** La misma carpeta en Android 7, con java.io. */
private fun privateFolderChecks(dir: File, data: ByteArray, sha: String) {
  val folder = File(dir, "files/usb-import-7")
  val core: FolderCore = PrivateFolderCore
  check("Android 7: sin carpeta, la lista está vacía y leer falla", core.list(folder).isEmpty() && runCatching { core.read(folder, "import.json") }.isFailure)
  core.write(folder, "import.json", "uno")
  core.write(folder, "import.json", "dos")
  check("Android 7: escribe, reemplaza y no deja temporal", core.read(folder, "import.json") == "dos" && core.list(folder) == listOf("import.json" to 3L))
  check("Android 7: lo que no está es null", core.read(folder, "handoff.json") == null)
  check("Android 7: solo nombres, sin rutas", runCatching { core.write(folder, "../x", "a") }.isFailure && runCatching { core.remove(folder, "../x") }.isFailure)
  File(folder, "grande.json").writeBytes(ByteArray(FOLDER_MAX_TEXT.toInt()))
  check("Android 7: no lee un texto demasiado grande", core.read(folder, "grande.json") == null)
  File(folder, "modelo.gguf").writeBytes(data)
  val taken = File(dir, "files/models/siete.gguf")
  check("Android 7: copia un modelo con su huella", core.open(folder, "modelo.gguf").use { BundledAssetsCore.copy(it, taken, sha) } == data.size.toLong() && taken.readBytes().contentEquals(data))
  check("Android 7: borra uno", core.remove(folder, "modelo.gguf") && !File(folder, "modelo.gguf").exists() && !core.remove(folder, "modelo.gguf"))
  File(folder, "sub carpeta").mkdirs()
  File(folder, "sub carpeta/con acento ñ.txt").writeText("x")
  core.clear(folder)
  check("Android 7: vaciar deja la carpeta vacía", folder.isDirectory && folder.list()!!.isEmpty())
  check("Android 7: vaciar lo que no existe no falla", runCatching { core.clear(File(dir, "no-existe-7")) }.isSuccess)
}
