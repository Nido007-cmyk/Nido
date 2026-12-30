/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.bundledassets

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.nio.ByteBuffer
import java.nio.file.FileVisitResult
import java.nio.file.Files
import java.nio.file.LinkOption
import java.nio.file.Path
import java.nio.file.SimpleFileVisitor
import java.nio.file.StandardCopyOption
import java.nio.file.StandardOpenOption
import java.nio.file.attribute.BasicFileAttributes

/**
 * La carpeta usb-import/ (UsbImportModule.kt), sin nada de Android para que se
 * pruebe en la JVM (jvm-check/BundledAssetsCheck.kt).
 *
 * Esa carpeta la escribe la computadora (el usuario `shell` de adb), que no
 * puede tocar los ficheros privados de NIDO. Por eso aquí no se sigue ningún
 * enlace simbólico (DN-4, auditoría 2026-12-23): un enlace llamado
 * `status.json.tmp` que apuntara a un fichero privado hacía que NIDO
 * escribiera dentro de él. Cada fichero se abre con NOFOLLOW_LINKS, el
 * temporal se crea nuevo (CREATE_NEW falla si ya hay algo con ese nombre,
 * enlace incluido) y una carpeta que sea un enlace no se usa.
 */
object UsbFolderCore : FolderCore {
  const val MAX_TEXT = FOLDER_MAX_TEXT

  private val NOFOLLOW = arrayOf(LinkOption.NOFOLLOW_LINKS)

  /** ¿Es una carpeta de verdad (y no un enlace a otra)? */
  fun usable(folder: File): Boolean = Files.isDirectory(folder.toPath(), *NOFOLLOW)

  private fun entry(folder: File, name: String): Path {
    require(BundledAssetsCore.plainName(name)) { "not a file name" }
    if (!usable(folder)) throw IOException("no USB folder")
    return folder.toPath().resolve(name)
  }

  private fun isPlainFile(path: Path): Boolean = Files.isRegularFile(path, *NOFOLLOW)

  /** Los ficheros normales que hay (ni enlaces ni carpetas), con su tamaño. Vacío si no hay carpeta. */
  override fun list(folder: File): List<Pair<String, Long>> {
    if (!usable(folder)) return emptyList()
    return folder.listFiles().orEmpty().mapNotNull { f ->
      val p = f.toPath()
      if (isPlainFile(p)) f.name to Files.size(p) else null
    }
  }

  /** Un texto corto (el recado de la computadora), o null si no está, es grande o no es un fichero normal. */
  override fun read(folder: File, name: String): String? {
    val p = entry(folder, name)
    if (!isPlainFile(p)) return null
    Files.newByteChannel(p, setOf(StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS)).use { ch ->
      val size = ch.size()
      if (size >= MAX_TEXT) return null
      val buffer = ByteBuffer.allocate(size.toInt())
      while (buffer.hasRemaining() && ch.read(buffer) >= 0) Unit
      return String(buffer.array(), 0, buffer.position(), Charsets.UTF_8)
    }
  }

  /**
   * Escribe [text] en [name] por un temporal nuevo y un renombrado atómico.
   * Lanza si algo con el nombre del temporal reaparece entre medias.
   */
  override fun write(folder: File, name: String, text: String) {
    if (!folder.exists() && !Files.isSymbolicLink(folder.toPath())) folder.mkdirs()
    val target = entry(folder, name)
    val part = folder.toPath().resolve("$name.tmp")
    // Borra un temporal anterior o un enlace con ese nombre (el enlace, no a lo que apunta).
    Files.deleteIfExists(part)
    Files.newOutputStream(part, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE, LinkOption.NOFOLLOW_LINKS).use {
      it.write(text.toByteArray(Charsets.UTF_8))
    }
    // Lo escribe NIDO como su usuario: sin esto, adb no puede leerlo en algunos teléfonos.
    if (isPlainFile(part)) part.toFile().setReadable(true, false)
    // rename(2): reemplaza lo que hubiera en [name], también un enlace, sin seguirlo.
    Files.move(part, target, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING)
  }

  /** Abre [name] para copiarlo, solo si es un fichero normal dentro de la carpeta. */
  override fun open(folder: File, name: String): InputStream {
    val p = entry(folder, name)
    if (!isPlainFile(p)) throw IOException("$name is not a plain file")
    return Files.newInputStream(p, StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS)
  }

  /** Borra [name] (si es un enlace, el enlace). */
  override fun remove(folder: File, name: String): Boolean = Files.deleteIfExists(entry(folder, name))

  /**
   * Vacía la carpeta entera, con cualquier nombre dentro (espacios, acentos,
   * un punto delante, nombres largos, subcarpetas), para «Borrar todo» y el
   * botón de pánico (DN-2): remove() solo acepta nombres de catálogo, y el
   * borrado se cortaba en el primer «modelo (1).gguf». Los enlaces se borran
   * sin seguirlos. Si la propia carpeta es un enlace, se borra el enlace.
   * Lanza si después queda algo.
   */
  override fun clear(folder: File) {
    val root = folder.toPath()
    if (!Files.exists(root, *NOFOLLOW)) return
    if (!Files.isDirectory(root, *NOFOLLOW)) {
      Files.delete(root)
      return
    }
    Files.walkFileTree(
      root,
      object : SimpleFileVisitor<Path>() {
        override fun visitFile(file: Path, attrs: BasicFileAttributes): FileVisitResult {
          Files.deleteIfExists(file)
          return FileVisitResult.CONTINUE
        }

        override fun visitFileFailed(file: Path, exc: IOException): FileVisitResult {
          Files.deleteIfExists(file)
          return FileVisitResult.CONTINUE
        }

        override fun postVisitDirectory(dir: Path, exc: IOException?): FileVisitResult {
          if (dir != root) Files.deleteIfExists(dir)
          return FileVisitResult.CONTINUE
        }
      },
    )
    val left = folder.list()?.size ?: 0
    if (left > 0) throw IOException("usb-import: $left entries left")
  }
}
