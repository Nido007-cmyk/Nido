/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.downloadwakelock

import java.io.File
import java.security.MessageDigest

/** Batería JVM de FileHashCore: vectores del NIST, bordes de trozo, cancelar y ficheros imposibles. */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

private fun fails(f: () -> Unit): Boolean = try { f(); false } catch (_: Exception) { true }

fun main() {
  val dir = File(System.getProperty("java.io.tmpdir"), "nido-hash-${System.nanoTime()}").apply { mkdirs() }
  fun put(name: String, bytes: ByteArray) = File(dir, name).apply { writeBytes(bytes) }
  try {
    check(
      "vector del NIST «abc»",
      FileHashCore.sha256Hex(put("abc", "abc".toByteArray())) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    )
    check(
      "vector del NIST, un millón de «a»",
      FileHashCore.sha256Hex(put("a", ByteArray(1_000_000) { 'a'.code.toByte() })) ==
        "cdc76e5c9914fb9281a1c7e284d73e67f1809a48a497200e046d39ccc7112cd0",
    )
    val c = FileHashCore.CHUNK_BYTES
    for (n in intArrayOf(1, 63, 64, c - 1, c, c + 1, 3 * c + 17)) {
      val b = ByteArray(n) { (it * 31 + 7).toByte() }
      val expected = MessageDigest.getInstance("SHA-256").digest(b).joinToString("") { "%02x".format(it) }
      val seen = ArrayList<Long>()
      check("$n bytes", FileHashCore.sha256Hex(put("n$n", b), onProgress = { d, t -> seen.add(d); check("total de $n", t == n.toLong()) }) == expected)
      check("$n bytes: el avance acaba en el total y nunca baja", seen.last() == n.toLong() && seen == seen.sorted())
    }
    check("un nombre con espacios y acentos", FileHashCore.sha256Hex(put("mapa de Tijuana ñ.mbtiles", "abc".toByteArray())).startsWith("ba7816bf"))
    check("vacío: lanza", fails { FileHashCore.sha256Hex(put("vacio", ByteArray(0))) })
    check("no está: lanza", fails { FileHashCore.sha256Hex(File(dir, "nada")) })
    check("es una carpeta: lanza", fails { FileHashCore.sha256Hex(dir) })
    var asked = 0
    val big = put("big", ByteArray(5 * c))
    val cancelled = try { FileHashCore.sha256Hex(big, { ++asked > 2 }); false } catch (_: FileHashCore.Cancelled) { true }
    check("cancelar para en el trozo siguiente", cancelled && asked == 3)
    // Un fichero que crece mientras se lee no da una huella de la mitad.
    val grows = put("grows", ByteArray(2 * c))
    var once = false
    check("si cambia de tamaño a mitad, lanza", fails {
      FileHashCore.sha256Hex(grows, onProgress = { _, _ -> if (!once) { once = true; grows.appendBytes(ByteArray(10)) } })
    })
    // DN-1: recortar el parcial al tamaño de antes de la reanudación.
    val partial = put("modelo.gguf.partial", ByteArray(3 * c + 5) { (it * 13 + 1).toByte() })
    val prefix = partial.readBytes().copyOf(2 * c + 3)
    check("recorta al tamaño pedido", FileHashCore.truncateTo(partial, (2 * c + 3).toLong()) == (2 * c + 3).toLong())
    check("y lo que queda es el principio, intacto", partial.readBytes().contentEquals(prefix))
    check("recortar a su propio tamaño no cambia nada", FileHashCore.truncateTo(partial, prefix.size.toLong()) == prefix.size.toLong() && partial.readBytes().contentEquals(prefix))
    check("nunca alarga: más corto que lo pedido, lanza", fails { FileHashCore.truncateTo(partial, (4 * c).toLong()) } && partial.length() == prefix.size.toLong())
    check("tamaño negativo: lanza", fails { FileHashCore.truncateTo(partial, -1) })
    check("no está: lanza y no lo crea", fails { FileHashCore.truncateTo(File(dir, "nada2"), 0) } && !File(dir, "nada2").exists())
    check("es una carpeta: lanza", fails { FileHashCore.truncateTo(dir, 0) })
    check("un nombre con espacios y acentos", FileHashCore.truncateTo(put("mapa de Tijuana ñ.partial", ByteArray(10)), 4) == 4L)
  } finally {
    dir.deleteRecursively()
  }
  println(if (failures == 0) "check-file-hash: PASS ($checks comprobaciones)" else "check-file-hash: FAIL ($failures de $checks)")
}
