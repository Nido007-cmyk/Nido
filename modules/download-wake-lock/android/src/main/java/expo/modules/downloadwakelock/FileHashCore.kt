/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.downloadwakelock

import java.io.File
import java.io.FileInputStream
import java.io.IOException
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.security.MessageDigest

/**
 * SHA-256 de un fichero con el código nativo de Android (2026-12-21).
 *
 * Por qué: comprobar un mapa o un modelo recién bajado se hacía en JavaScript,
 * en el hilo que mueve la pantalla. Sin JIT eran unos 1,3 MB por segundo en un
 * servidor: el mapa de San Diego (398 MB) tenía la app congelada varios
 * minutos, y como la descarga la mantiene viva, al reabrirla salía en blanco.
 *
 * Lógica pura, sin Android: jvm-check/FileHashCheck.kt la prueba en la JVM.
 */
object FileHashCore {
  const val CHUNK_BYTES = 1 shl 20

  class Cancelled : Exception("cancelled")

  /**
   * El digest en hexadecimal. Lanza si el fichero no está, está vacío, o si
   * cambia de tamaño mientras se lee: una huella a medias no prueba nada.
   * [cancelled] se consulta en cada trozo; [onProgress] recibe lo leído.
   */
  fun sha256Hex(file: File, cancelled: () -> Boolean = { false }, onProgress: (Long, Long) -> Unit = { _, _ -> }): String {
    if (!file.isFile) throw IOException("missing")
    val total = file.length()
    if (total <= 0L) throw IOException("empty")
    val digest = MessageDigest.getInstance("SHA-256")
    val buffer = ByteBuffer.allocateDirect(CHUNK_BYTES)
    var done = 0L
    FileInputStream(file).channel.use { channel ->
      while (true) {
        if (cancelled()) throw Cancelled()
        buffer.clear()
        if (channel.read(buffer) < 0) break
        buffer.flip()
        done += buffer.remaining()
        digest.update(buffer)
        onProgress(done, total)
      }
    }
    if (done != total) throw IOException("read $done of $total bytes")
    return hex(digest.digest())
  }

  /**
   * Deja [file] en sus primeros [size] bytes y lo asienta en el disco (DN-1,
   * auditoría 2026-12-23). Una reanudación que el servidor contesta con un
   * error ya ha añadido el cuerpo del error al parcial: recortarlo al tamaño
   * de antes recupera lo bueno sin tener que copiar antes todo lo bajado.
   * Devuelve el tamaño final. Lanza si no está, si es una carpeta o si es más
   * corto que [size]: recortar nunca alarga.
   */
  fun truncateTo(file: File, size: Long): Long {
    if (size < 0L) throw IOException("negative size")
    if (!file.isFile) throw IOException("missing")
    RandomAccessFile(file, "rw").use { raf ->
      val channel = raf.channel
      if (channel.size() < size) throw IOException("shorter than $size bytes")
      channel.truncate(size)
      channel.force(true)
      return channel.size()
    }
  }

  fun hex(bytes: ByteArray): String {
    val digits = "0123456789abcdef"
    val out = StringBuilder(bytes.size * 2)
    for (b in bytes) {
      out.append(digits[(b.toInt() shr 4) and 0xf]).append(digits[b.toInt() and 0xf])
    }
    return out.toString()
  }
}
