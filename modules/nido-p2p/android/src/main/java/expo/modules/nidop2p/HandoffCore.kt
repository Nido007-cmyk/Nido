/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidop2p

import java.io.BufferedInputStream
import java.io.Closeable
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.Semaphore

/**
 * «NIDO de mano en mano» (HandoffModule.kt), sin nada de Android para que se
 * pruebe en la JVM (jvm-check/HandoffCheck.kt).
 *
 * Un teléfono enseña una página y unos ficheros públicos (la app, los modelos y
 * las guías del catálogo firmado) a otro que tiene al lado. Solo se sirve lo que
 * hay en la lista, por su nombre exacto: la petición nunca se convierte en una
 * ruta del teléfono. Y el que recibe no se fía: cada fichero se comprueba con la
 * huella de su propio catálogo antes de usarse.
 */
class HandoffServer(
  private val pages: Map<String, String>,
  private val files: Map<String, File>,
  private val index: String,
  private val onSent: (name: String, bytes: Long) -> Unit = { _, _ -> },
) : Closeable {
  private var socket: ServerSocket? = null
  private val workers = Executors.newCachedThreadPool { r -> Thread(r, "nido-handoff").apply { isDaemon = true } }
  /** Un navegador abre varias a la vez; una más espera a que acabe otra. */
  private val slots = Semaphore(MAX_CLIENTS)
  /** Las que están abiertas: al cerrar se cuelgan, también a media descarga. */
  private val open: MutableSet<Socket> = ConcurrentHashMap.newKeySet()

  /** Escucha solo en [address], la de la red que crea este teléfono. Devuelve el puerto. */
  fun start(address: InetAddress, ports: IntRange = PORTS): Int {
    var busy: IOException? = null
    val s = ports.firstNotNullOfOrNull { port ->
      val one = ServerSocket()
      try {
        one.reuseAddress = true
        one.bind(InetSocketAddress(address, port), 8)
        one
      } catch (e: IOException) {
        one.close()
        busy = e
        null
      }
    } ?: throw IOException("no free port", busy)
    socket = s
    workers.execute {
      while (!s.isClosed) {
        val client = try { s.accept() } catch (_: IOException) { break }
        if (!slots.tryAcquire()) {
          client.close()
          continue
        }
        open.add(client)
        try {
          workers.execute {
            try {
              client.use(::answer)
            } catch (_: IOException) {
              // El otro teléfono se fue o cortó: puede volver a pedirlo desde donde iba.
            } finally {
              open.remove(client)
              slots.release()
            }
          }
        } catch (_: RejectedExecutionException) {
          // Alguien entró justo al cerrar: se le cuelga, para que no espere una
          // respuesta que ya no va a llegar. Sin esto, además, se cerraba NIDO.
          client.close()
          break
        }
      }
    }
    return s.localPort
  }

  private fun answer(client: Socket) {
    client.soTimeout = TIMEOUT_MS
    val head = readHead(BufferedInputStream(client.getInputStream())) ?: return
    val out = client.getOutputStream()
    val request = head.first().split(" ")
    if (request.size < 3 || (request[0] != "GET" && request[0] != "HEAD")) {
      out.write("HTTP/1.1 405 Method Not Allowed\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
      return
    }
    val body = request[0] == "GET"
    val headers = head.drop(1).mapNotNull { l -> l.indexOf(':').takeIf { it > 0 }?.let { l.take(it).trim().lowercase() to l.substring(it + 1).trim() } }.toMap()
    val path = request[1].substringBefore('?').removePrefix("/")
    val text = when (path) {
      "" -> pageFor(headers["accept-language"]) to "text/html; charset=utf-8"
      INDEX -> index to "application/json"
      else -> null
    }
    if (text != null) {
      val bytes = text.first.toByteArray(Charsets.UTF_8)
      out.write(headOf("200 OK", text.second, bytes.size.toLong()).toByteArray())
      if (body) out.write(bytes)
      out.flush()
      return
    }
    val file = files[path]
    if (file == null || !file.isFile) {
      out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
      return
    }
    val size = file.length()
    val from = rangeStart(headers["range"], size)
    if (from == null) {
      out.write("HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */$size\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
      return
    }
    val type = if (path.endsWith(".apk")) "application/vnd.android.package-archive" else "application/octet-stream"
    val range = if (from > 0) "Content-Range: bytes $from-${size - 1}/$size\r\n" else ""
    out.write(headOf(if (from > 0) "206 Partial Content" else "200 OK", type, size - from, "Accept-Ranges: bytes\r\nContent-Disposition: attachment; filename=\"$path\"\r\n$range").toByteArray())
    if (!body) return
    RandomAccessFile(file, "r").use { f ->
      f.seek(from)
      val buffer = ByteArray(256 * 1024)
      var at = from
      while (true) {
        val n = f.read(buffer)
        if (n < 0) break
        out.write(buffer, 0, n)
        at += n
        onSent(path, at)
      }
    }
    out.flush()
  }

  private fun pageFor(languages: String?): String {
    val wanted = languages.orEmpty().split(",").map { it.trim().take(2).lowercase() }
    return pages[wanted.firstOrNull { it in pages }] ?: pages.values.first()
  }

  override fun close() {
    socket?.close()
    workers.shutdownNow()
    open.forEach { runCatching { it.close() } }
  }

  companion object {
    /** El que recibe prueba estos, en orden: si otro programa tiene el primero, sirve el siguiente. */
    val PORTS = 8765..8769
    const val INDEX = "nido-index"
    private const val MAX_CLIENTS = 12
    const val TIMEOUT_MS = 30_000
    private const val MAX_HEAD = 16 * 1024

    private fun headOf(status: String, type: String, length: Long, extra: String = "") =
      "HTTP/1.1 $status\r\nContent-Type: $type\r\nContent-Length: $length\r\n${extra}X-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n"

    /** Un nombre de fichero de los que publica NIDO: nunca una ruta. */
    fun plainName(name: String): Boolean = Regex("[A-Za-z0-9][A-Za-z0-9._-]{0,150}").matches(name) && ".." !in name

    /** Las líneas de la cabecera; null si no llega entera o es enorme. */
    fun readHead(input: InputStream): List<String>? {
      val out = StringBuilder()
      while (!out.endsWith("\r\n\r\n")) {
        val b = input.read()
        if (b < 0 || out.length >= MAX_HEAD) return null
        out.append(b.toChar())
      }
      return out.trimEnd().split("\r\n")
    }

    /** Desde qué byte se pide. 0 sin Range; null si no se puede servir. Solo «desde aquí hasta el final», lo que pide quien reanuda. */
    fun rangeStart(range: String?, size: Long): Long? {
      if (range == null) return 0
      val m = Regex("bytes=(\\d{1,15})-(\\d*)").matchEntire(range.replace(" ", "")) ?: return 0
      val from = m.groupValues[1].toLong()
      return if (from < size) from else null
    }
  }
}

/** El que recibe: pide por un socket normal lo que el otro teléfono ofrece. */
class HandoffClient(private val address: InetAddress, private val port: Int, private val socket: () -> Socket) {
  private fun <T> get(path: String, from: Long, use: (status: Int, length: Long, body: InputStream) -> T): T =
    socket().use { s ->
      s.connect(InetSocketAddress(address, port), 8_000)
      s.soTimeout = HandoffServer.TIMEOUT_MS
      val range = if (from > 0) "Range: bytes=$from-\r\n" else ""
      s.getOutputStream().write("GET /$path HTTP/1.1\r\nHost: ${address.hostAddress}\r\n${range}Connection: close\r\n\r\n".toByteArray())
      val input = BufferedInputStream(s.getInputStream(), 256 * 1024)
      val head = HandoffServer.readHead(input) ?: throw IOException("no answer")
      val status = head.first().split(" ").getOrNull(1)?.toIntOrNull() ?: throw IOException("not HTTP")
      val length = head.firstOrNull { it.startsWith("content-length:", true) }?.substringAfter(':')?.trim()?.toLongOrNull() ?: -1
      use(status, length, input)
    }

  /** La lista de lo que ofrece el otro. */
  fun index(): String = get(HandoffServer.INDEX, 0) { status, length, body ->
    if (status != 200 || length !in 1..MAX_INDEX) throw IOException("not a NIDO")
    val bytes = ByteArray(length.toInt())
    var at = 0
    while (at < bytes.size) {
      val n = body.read(bytes, at, bytes.size - at)
      if (n < 0) throw IOException("cut")
      at += n
    }
    String(bytes, Charsets.UTF_8)
  }

  /**
   * Baja [name] a [folder], siguiendo por donde iba si se cortó. [size] es lo que
   * dice el catálogo propio: ni un byte más. [stopped] corta entre trozos.
   */
  fun fetch(name: String, size: Long, folder: File, stopped: () -> Boolean, onBytes: (Long) -> Unit) {
    require(HandoffServer.plainName(name)) { "not a file name" }
    val done = File(folder, name)
    if (done.isFile && done.length() == size) return onBytes(size)
    val part = File(folder, "$name.part")
    val from = if (part.isFile && part.length() < size) part.length() else 0L
    if (from == 0L) part.delete()
    get(name, from) { status, _, body ->
      val at0 = when (status) {
        206 -> from
        200 -> 0L
        else -> throw IOException("status $status")
      }
      RandomAccessFile(part, "rw").use { f ->
        f.setLength(at0)
        f.seek(at0)
        val buffer = ByteArray(256 * 1024)
        var at = at0
        while (at < size) {
          if (stopped()) throw IOException("stopped")
          val n = body.read(buffer, 0, minOf(buffer.size.toLong(), size - at).toInt())
          if (n < 0) throw IOException("cut at $at of $size")
          f.write(buffer, 0, n)
          at += n
          onBytes(at)
        }
      }
    }
    if (part.length() != size || !part.renameTo(done)) throw IOException("could not keep $name")
  }

  private companion object {
    const val MAX_INDEX = 256L * 1024
  }
}
