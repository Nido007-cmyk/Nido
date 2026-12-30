/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.bundledassets

import java.io.File
import java.io.IOException
import java.io.InputStream

internal const val FOLDER_MAX_TEXT = 1L shl 20

/** Lo que UsbImportModule.kt hace con la carpeta usb-import/. */
interface FolderCore {
  /** Los ficheros normales que hay, con su tamaño. Vacío si no hay carpeta. */
  fun list(folder: File): List<Pair<String, Long>>

  /** Un texto corto (el recado), o null si no está, es grande o no es un fichero normal. */
  fun read(folder: File, name: String): String?

  fun write(folder: File, name: String, text: String)

  /** Abre [name] para copiarlo, solo si es un fichero normal dentro de la carpeta. */
  fun open(folder: File, name: String): InputStream

  fun remove(folder: File, name: String): Boolean

  /** Vacía la carpeta entera. Lanza si después queda algo. */
  fun clear(folder: File)
}

/**
 * La misma carpeta en Android 7, que no trae java.nio.file (visto en un
 * emulador: recibir NIDO de otro teléfono fallaba siempre con
 * NoClassDefFoundError). Aquí va con java.io, y solo vale para una carpeta
 * privada de NIDO, donde nadie más puede dejar un enlace. En la que escribe la
 * computadora, desde Android 11, se usa UsbFolderCore, que no los sigue.
 */
object PrivateFolderCore : FolderCore {
  private fun entry(folder: File, name: String): File {
    require(BundledAssetsCore.plainName(name)) { "not a file name" }
    if (!folder.isDirectory) throw IOException("no folder")
    return File(folder, name)
  }

  override fun list(folder: File): List<Pair<String, Long>> = folder.listFiles().orEmpty().filter { it.isFile }.map { it.name to it.length() }

  override fun read(folder: File, name: String): String? {
    val f = entry(folder, name)
    return if (f.isFile && f.length() < FOLDER_MAX_TEXT) f.readText() else null
  }

  /** Por un temporal y un renombrado: rename(2) reemplaza lo que hubiera. */
  override fun write(folder: File, name: String, text: String) {
    folder.mkdirs()
    val target = entry(folder, name)
    val part = File(folder, "$name.tmp")
    part.writeText(text)
    if (!part.renameTo(target)) {
      part.delete()
      throw IOException("cannot write $name")
    }
  }

  override fun open(folder: File, name: String): InputStream {
    val f = entry(folder, name)
    if (!f.isFile) throw IOException("$name is not a plain file")
    return f.inputStream()
  }

  override fun remove(folder: File, name: String): Boolean = entry(folder, name).delete()

  override fun clear(folder: File) {
    folder.listFiles().orEmpty().forEach { it.deleteRecursively() }
    val left = folder.list()?.size ?: 0
    if (left > 0) throw IOException("usb-import: $left entries left")
  }
}
