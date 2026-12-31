/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidop2p

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.LinkProperties
import android.net.Network
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.Socket
import java.util.concurrent.Executors

/**
 * «NIDO de mano en mano»: pasar la app y los modelos a otro teléfono que está al
 * lado, sin internet y sin computadora.
 *
 * El que tiene NIDO crea una Wi-Fi solo para esto (LocalOnlyHotspot, sin salida a
 * internet) y sirve en ella la app y los ficheros públicos del catálogo que tiene
 * instalados (HandoffCore.kt). Nada de la persona se ofrece: el que llama pasa la
 * lista y aquí solo se aceptan ficheros de los modelos y la propia app. Todo se
 * apaga al cerrar la pantalla.
 *
 * El que recibe deja lo que baja en la misma carpeta que la instalación por USB,
 * y desde ahí NIDO comprueba la huella de cada uno con su catálogo firmado.
 */
class HandoffModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("handoff: no react context")

  private val io = Executors.newCachedThreadPool { r -> Thread(r, "nido-handoff-io").apply { isDaemon = true } }
  private val lock = Any()
  private var server: HandoffServer? = null
  private var hotspot: WifiManager.LocalOnlyHotspotReservation? = null
  @Volatile private var stopReceiving = false

  /** Sube cada vez que se apaga. La Wi-Fi tarda en encender: si al llegar no es la misma vuelta, ya nadie la espera. */
  private var round = 0

  private val wifi: WifiManager
    get() = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
  private val connectivity: ConnectivityManager
    get() = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager

  private fun hotspotPermission(): String =
    if (Build.VERSION.SDK_INT >= 33) Manifest.permission.NEARBY_WIFI_DEVICES else Manifest.permission.ACCESS_FINE_LOCATION

  /** El permiso lo pide la pantalla (systemDialogs.ts); aquí solo se mira. */
  private fun granted(): Boolean =
    ContextCompat.checkSelfPermission(context, hotspotPermission()) == PackageManager.PERMISSION_GRANTED

  /** Las direcciones de red local de este teléfono, por interfaz. Sin las de la operadora. */
  private fun localAddresses(): Map<String, InetAddress> =
    NetworkInterface.getNetworkInterfaces()?.toList().orEmpty()
      .filter { it.isUp && !it.isLoopback && !it.isPointToPoint && !MOBILE.containsMatchIn(it.name) }
      .mapNotNull { n -> n.inetAddresses.toList().firstOrNull { it is Inet4Address && it.isSiteLocalAddress }?.let { n.name to it } }
      .toMap()

  /** La Wi-Fi a la que está conectado, con salida a internet o sin ella. */
  private fun wifiNetwork(): Pair<Network, LinkProperties>? {
    @Suppress("DEPRECATION") // la de ahora solo avisa por eventos, y aquí se mira una vez
    val all = connectivity.allNetworks
    return all.firstNotNullOfOrNull { n ->
      val wifi = connectivity.getNetworkCapabilities(n)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
      connectivity.getLinkProperties(n)?.takeIf { wifi }?.let { n to it }
    }
  }

  private fun wifiAddress(): InetAddress? =
    wifiNetwork()?.second?.linkAddresses?.map { it.address }?.firstOrNull { it is Inet4Address && it.isSiteLocalAddress }

  private fun appFile(): File? {
    val info = context.applicationInfo
    // Instalada por partes (una tienda): una sola no se puede instalar en otro teléfono.
    if (!info.splitSourceDirs.isNullOrEmpty()) return null
    return File(info.sourceDir).takeIf { it.isFile }
  }

  private fun stopServing(): Int = synchronized(lock) {
    round++
    server?.close()
    server = null
    if (Build.VERSION.SDK_INT >= 26) hotspot?.close()
    hotspot = null
    round
  }

  private fun current(mine: Int): Boolean = synchronized(lock) { round == mine }

  override fun definition() = ModuleDefinition {
    Name("NidoHandoff")
    Events("onSent", "onReceived", "onStopped")

    /** Lo que ocupa la app, o 0 si no se puede pasar. */
    Function("appSize") { (appFile()?.length() ?: 0L).toDouble() }

    /** Crea la Wi-Fi. Falla con uno de: unsupported, permission, location-off, busy, failed. */
    AsyncFunction("openHotspot") { promise: Promise ->
      if (Build.VERSION.SDK_INT < 26) {
        promise.reject("unsupported", "needs Android 8", null)
        return@AsyncFunction
      }
      if (!granted()) {
        promise.reject("permission", "not granted", null)
        return@AsyncFunction
      }
      val mine = stopServing()
      val before = localAddresses()
      val callback = object : WifiManager.LocalOnlyHotspotCallback() {
        override fun onStarted(reservation: WifiManager.LocalOnlyHotspotReservation) {
          val wanted = synchronized(lock) { (round == mine).also { if (it) hotspot = reservation } }
          if (!wanted) {
            // Se salió de la pantalla mientras encendía: se apaga aquí mismo.
            reservation.close()
            promise.reject("stopped", "left while starting", null)
            return
          }
          io.execute {
            val address = waitForAddress(before)
            val (name, password) = credentials(reservation)
            if (!current(mine)) {
              promise.reject("stopped", "left while starting", null)
            } else if (address == null || name == null) {
              stopServing()
              promise.reject("failed", "no address for the hotspot", null)
            } else {
              promise.resolve(mapOf("name" to name, "password" to password, "address" to address.hostAddress))
            }
          }
        }

        /** El sistema lo cerró (otra app, el modo avión): la pantalla lo dice. */
        override fun onStopped() {
          if (!current(mine)) return
          stopServing()
          sendEvent("onStopped", emptyMap<String, Any>())
        }

        override fun onFailed(reason: Int) =
          promise.reject(if (reason == ERROR_TETHERING_DISALLOWED || reason == ERROR_INCOMPATIBLE_MODE) "busy" else "failed", "reason $reason", null)
      }
      try {
        wifi.startLocalOnlyHotspot(callback, Handler(Looper.getMainLooper()))
      } catch (e: SecurityException) {
        // Hasta Android 12 pide también la ubicación del teléfono encendida.
        promise.reject("location-off", e.message ?: "", e)
      } catch (e: IllegalStateException) {
        promise.reject("busy", e.message ?: "", e)
      }
    }

    /** La dirección en la Wi-Fi a la que ya está conectado, o null. */
    AsyncFunction("wifiAddress") { wifiAddress()?.hostAddress }

    /**
     * Empieza a servir en [address]. [files]: nombre publicado y uri de cada
     * modelo; [withApp]: ofrecer también la app como [appName]. Devuelve el puerto.
     */
    AsyncFunction("serve") { address: String, pages: Map<String, String>, index: String, files: Map<String, String>, appName: String? ->
      val here = requireLocal(address)
      val offered = LinkedHashMap<String, File>()
      for ((name, uri) in files) {
        val file = File(requireNotNull(Uri.parse(uri).path) { "not a file" })
        require(HandoffServer.plainName(name) && isModel(file)) { "not a model" }
        offered[name] = file
      }
      if (appName != null) {
        require(HandoffServer.plainName(appName)) { "not a file name" }
        offered[appName] = appFile() ?: throw IllegalStateException("app in parts")
      }
      synchronized(lock) {
        server?.close()
        val s = HandoffServer(pages, offered, index) { name, bytes -> sendEvent("onSent", mapOf("name" to name, "bytes" to bytes.toDouble())) }
        server = s
        s.start(here)
      }
    }

    AsyncFunction("stop") {
      stopServing()
      Unit
    }

    /**
     * Busca el NIDO que ofrece: el que creó la Wi-Fi a la que está conectado este
     * teléfono, o [address] si la persona la escribió. Devuelve dónde y su lista.
     */
    AsyncFunction("find") { address: String?, promise: Promise ->
      io.execute {
        val link = wifiNetwork()
        if (link == null) {
          promise.reject("no-wifi", "not on Wi-Fi", null)
          return@execute
        }
        val host = try {
          address?.let(::requireLocal) ?: link.second.routes.firstOrNull { it.isDefaultRoute && it.gateway is Inet4Address }?.gateway ?: hotspotOwner(link.second)
        } catch (_: IllegalArgumentException) {
          null
        }
        if (host == null) {
          promise.reject("not-found", "no address", null)
          return@execute
        }
        for (port in HandoffServer.PORTS) {
          try {
            val index = HandoffClient(host, port, link.first.socketFactory::createSocket).index()
            promise.resolve(mapOf("address" to host.hostAddress, "port" to port, "index" to index))
            return@execute
          } catch (_: java.io.IOException) {
            // En ese puerto no contesta un NIDO: el siguiente.
          }
        }
        promise.reject("not-found", "nobody answers", null)
      }
    }

    /** Baja [name] a la carpeta de llegada. La huella se comprueba después, al instalarlo. */
    AsyncFunction("receive") { address: String, port: Int, name: String, size: Double, folder: String, promise: Promise ->
      stopReceiving = false
      io.execute {
        try {
          val link = wifiNetwork() ?: throw java.io.IOException("not on Wi-Fi")
          val dir = File(requireNotNull(Uri.parse(folder).path) { "not a folder" })
          require(isArrivals(dir)) { "not the arrivals folder" }
          var told = 0L
          HandoffClient(requireLocal(address), port, link.first.socketFactory::createSocket).fetch(name, size.toLong(), dir, { stopReceiving }) { bytes ->
            // Un aviso cada 4 MB: cada trozo son 256 KB y la pantalla no necesita más.
            if (bytes - told >= STEP || bytes == size.toLong()) {
              told = bytes
              sendEvent("onReceived", mapOf("name" to name, "bytes" to bytes.toDouble()))
            }
          }
          promise.resolve(true)
        } catch (e: Exception) {
          promise.reject(if (stopReceiving) "stopped" else "cut", e.message ?: e.javaClass.simpleName, e)
        }
      }
    }

    Function("stopReceiving") { stopReceiving = true }

    OnDestroy {
      stopReceiving = true
      stopServing()
      io.shutdown()
    }
  }

  /** Solo direcciones de red local, escritas con números: aquí no se pregunta a ningún DNS. */
  private fun requireLocal(address: String): InetAddress {
    require(Regex("\\d{1,3}(\\.\\d{1,3}){3}").matches(address)) { "not an address" }
    val a = InetAddress.getByName(address)
    require(NidoLanManager.isLocalIpv4(a)) { "not a local address" }
    return a
  }

  /** Lo que se puede ofrecer: un fichero de las carpetas de modelos, paquetes y mapas de NIDO, nunca otro de la app. */
  private fun isModel(file: File): Boolean =
    file.isFile && MODEL_FOLDERS.any { file.canonicalFile.parentFile == File(context.filesDir, it).canonicalFile }

  private fun isArrivals(dir: File): Boolean {
    val own = listOfNotNull(context.getExternalFilesDir(null), context.filesDir).map { File(it, "usb-import").canonicalPath }
    return dir.canonicalPath in own && (dir.isDirectory || dir.mkdirs())
  }

  /** La red del punto de acceso tarda un momento en tener dirección. */
  private fun waitForAddress(before: Map<String, InetAddress>): InetAddress? {
    repeat(25) {
      localAddresses().entries.firstOrNull { (name, address) -> before[name] != address }?.let { return it.value }
      Thread.sleep(200)
    }
    // Un teléfono que ya compartía la suya: la que tiene nombre de punto de acceso.
    return localAddresses().entries.firstOrNull { HOTSPOT.containsMatchIn(it.key) }?.value
  }

  private fun credentials(r: WifiManager.LocalOnlyHotspotReservation): Pair<String?, String> {
    if (Build.VERSION.SDK_INT >= 30) {
      val c = r.softApConfiguration
      @Suppress("DEPRECATION") // getWifiSsid es de Android 13, y este da el mismo texto
      return c.ssid to c.passphrase.orEmpty()
    }
    @Suppress("DEPRECATION")
    val c = r.wifiConfiguration
    @Suppress("DEPRECATION")
    return c?.SSID?.trim('"') to c?.preSharedKey?.trim('"').orEmpty()
  }

  /** Una Wi-Fi sin salida a internet puede no anunciar puerta de enlace: la que da las direcciones es la del otro teléfono. */
  private fun hotspotOwner(link: LinkProperties): InetAddress? {
    if (Build.VERSION.SDK_INT >= 30) link.dhcpServerAddress?.let { return it }
    @Suppress("DEPRECATION")
    val raw = wifi.dhcpInfo?.serverAddress?.takeIf { it != 0 } ?: return null
    return InetAddress.getByAddress(byteArrayOf(raw.toByte(), (raw shr 8).toByte(), (raw shr 16).toByte(), (raw shr 24).toByte()))
  }

  private companion object {
    val MODEL_FOLDERS = listOf("models", "corpus", "maps")
    const val STEP = 4L * 1024 * 1024
    val MOBILE = Regex("^(rmnet|ccmni|pdp|wwan|tun|ppp|dummy|v4-)")
    val HOTSPOT = Regex("^(ap|swlan|softap|wlan1)")
  }
}
