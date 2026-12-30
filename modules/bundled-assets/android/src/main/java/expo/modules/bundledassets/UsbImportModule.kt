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
import java.util.concurrent.Executors
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel

/**
 * Lo que una computadora le manda a NIDO por el cable: modelos y paquetes en
 * Android/data/team.nido.app/files/usb-import/, la carpeta que adb puede
 * escribir sin ser root (scripts/usb-setup.mjs). Aquí se leen, se copian a lo
 * de NIDO comprobando su huella y se borran. Qué se acepta lo decide
 * src/models/usbImport.ts, con el catálogo firmado.
 *
 * Nada de esto usa la red. Antes de Android 11 otra app con permiso de
 * almacenamiento podía escribir en esa carpeta: ahí se usa una privada.
 */
class UsbImportModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("UsbImport: no react context")

  // DN-3 (auditoría 2026-12-23): fuera de la cola común de los módulos de
  // Expo. Copiar y comprobar un modelo de varios GB en esa cola dejaba al
  // resto de la app sin ficheros mientras duraba (ajustes, historial, el
  // estado para la computadora, que no veía progreso). La copia va en su
  // propio hilo de E/S; lo de la carpeta, en otro hilo, uno detrás de otro,
  // para que los estados lleguen a la computadora en orden.
  private val copyScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
  private val folderExecutor = Executors.newSingleThreadExecutor { r -> Thread(r, "nido-usb-folder") }
  private val folderScope = CoroutineScope(SupervisorJob() + folderExecutor.asCoroutineDispatcher())

  /**
   * Antes de Android 11 la carpeta es una privada de NIDO: la computadora no llega
   * a ella (igual que antes), y sirve para lo que pasa otro teléfono
   * (nido-p2p/HandoffModule.kt).
   */
  private fun folder(): File? = when {
    Build.VERSION.SDK_INT < Build.VERSION_CODES.R -> File(context.filesDir, "usb-import")
    else -> context.getExternalFilesDir(null)?.let { File(it, "usb-import") }
  }

  /** java.nio.file existe desde Android 8: antes, la misma carpeta con java.io. */
  private val core: FolderCore
    get() = if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) PrivateFolderCore else UsbFolderCore

  private fun requireFolder(): File = folder() ?: throw IllegalStateException("no USB folder")

  override fun definition() = ModuleDefinition {
    Name("NidoUsbImport")
    Events("onBytes")

    /** Dónde está, o null si este Android no la tiene. */
    AsyncFunction("uri") { folder()?.let { android.net.Uri.fromFile(it).toString() } }.runOnQueue(folderScope)

    /** Los ficheros que hay, con su tamaño. Vacío si no hay carpeta. Sin enlaces (DN-4). */
    AsyncFunction("list") {
      folder()?.let { dir -> core.list(dir).map { (name, size) -> mapOf("name" to name, "size" to size.toDouble()) } }.orEmpty()
    }.runOnQueue(folderScope)

    /** Un texto corto (el recado de la computadora), o null si no está. */
    AsyncFunction("read") { name: String ->
      core.read(requireFolder(), name)
    }.runOnQueue(folderScope)

    /** Lo que va pasando, para la computadora, que lo lee por adb. */
    AsyncFunction("write") { name: String, text: String ->
      core.write(requireFolder(), name, text)
      true
    }.runOnQueue(folderScope)

    /** Copia [name] a [destination] (dentro de lo de NIDO) si su SHA-256 es [sha256]. */
    AsyncFunction("take") { name: String, destination: String, sha256: String ->
      val dest = BundledAssetsCore.fileOf(destination)
      require(BundledAssetsCore.inside(context.filesDir, dest)) { "outside NIDO's files" }
      core.open(requireFolder(), name).use { input ->
        BundledAssetsCore.copy(input, dest, sha256) { done -> sendEvent("onBytes", mapOf("name" to name, "bytes" to done.toDouble())) }
      }
    }.runOnQueue(copyScope)

    AsyncFunction("remove") { name: String -> core.remove(requireFolder(), name) }.runOnQueue(folderScope)

    /** DN-2: vacía la carpeta, con cualquier nombre dentro. Lanza si queda algo. */
    AsyncFunction("clear") {
      folder()?.let(core::clear)
      true
    }.runOnQueue(folderScope)

    OnDestroy {
      copyScope.cancel()
      folderScope.cancel()
      folderExecutor.shutdown()
    }
  }
}
