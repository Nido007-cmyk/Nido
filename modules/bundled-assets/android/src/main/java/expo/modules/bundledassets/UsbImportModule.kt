/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.bundledassets

import android.content.Context
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Lo que una computadora le manda a NIDO por el cable: modelos y paquetes en
 * Android/data/team.nido.app/files/usb-import/, la carpeta que adb puede
 * escribir sin ser root (scripts/usb-setup.mjs). Aquí se leen, se copian a lo
 * de NIDO comprobando su huella y se borran. Qué se acepta lo decide
 * src/models/usbImport.ts, con el catálogo firmado.
 *
 * Nada de esto usa la red. Antes de Android 11 otra app con permiso de
 * almacenamiento podía escribir en esa carpeta: ahí está apagado.
 */
class UsbImportModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("UsbImport: no react context")

  private fun folder(): File? =
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) null else context.getExternalFilesDir(null)?.let { File(it, "usb-import") }

  private fun file(name: String): File {
    require(BundledAssetsCore.plainName(name)) { "not a file name" }
    return File(folder() ?: throw IllegalStateException("no USB folder"), name)
  }

  override fun definition() = ModuleDefinition {
    Name("NidoUsbImport")
    Events("onBytes")

    /** Los ficheros que hay, con su tamaño. Vacío si no hay carpeta. */
    AsyncFunction("list") {
      folder()?.listFiles().orEmpty().filter { it.isFile }.map { mapOf("name" to it.name, "size" to it.length().toDouble()) }
    }

    /** Un texto corto (el recado de la computadora), o null si no está. */
    AsyncFunction("read") { name: String ->
      file(name).takeIf { it.isFile && it.length() < MAX_TEXT }?.readText()
    }

    /** Lo que va pasando, para la computadora, que lo lee por adb. */
    AsyncFunction("write") { name: String, text: String ->
      val target = file(name)
      target.parentFile?.mkdirs()
      val part = File(target.parentFile, "$name.tmp")
      part.writeText(text)
      // Lo escribe NIDO como su usuario: sin esto, adb no puede leerlo en algunos teléfonos.
      part.setReadable(true, false)
      part.renameTo(target)
    }

    /** Copia [name] a [destination] (dentro de lo de NIDO) si su SHA-256 es [sha256]. */
    AsyncFunction("take") { name: String, destination: String, sha256: String ->
      val dest = BundledAssetsCore.fileOf(destination)
      require(BundledAssetsCore.inside(context.filesDir, dest)) { "outside NIDO's files" }
      file(name).inputStream().use { input ->
        BundledAssetsCore.copy(input, dest, sha256) { done -> sendEvent("onBytes", mapOf("name" to name, "bytes" to done.toDouble())) }
      }
    }

    AsyncFunction("remove") { name: String -> file(name).delete() }
  }

  private companion object {
    const val MAX_TEXT = 1L shl 20
  }
}
