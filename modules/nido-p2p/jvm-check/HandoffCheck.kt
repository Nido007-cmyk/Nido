/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Comprobación en la JVM de «NIDO de mano en mano» (HandoffCore.kt): lo que se
// sirve, lo que no, seguir por donde iba y no pasarse del tamaño del catálogo.
//
// La corre scripts/check-native-cores.mjs.

package expo.modules.nidop2p

import java.io.File
import java.io.IOException
import java.io.RandomAccessFile
import java.net.InetAddress
import java.net.Socket
import java.net.SocketTimeoutException
import java.nio.file.Files

private var bad = 0
private fun check(what: String, ok: Boolean) {
  println((if (ok) "bien  " else "MAL   ") + what)
  if (!ok) bad++
}

private fun raw(port: Int, request: String): String = Socket(InetAddress.getLoopbackAddress(), port).use { s ->
  s.soTimeout = 20_000 // Una comprobación que falla, no una que se queda esperando.
  s.getOutputStream().write(request.toByteArray())
  s.shutdownOutput()
  String(s.getInputStream().readBytes(), Charsets.ISO_8859_1)
}

fun main() {
  val dir = Files.createTempDirectory("handoff").toFile()
  val secret = File(dir, "secreto").apply { writeText("privado") }
  val model = File(dir, "modelo-de-verdad").apply { writeBytes(ByteArray(3_000_000) { (it * 31).toByte() }) }
  val loop = InetAddress.getLoopbackAddress()
  val server = HandoffServer(mapOf("es" to "<p>hola</p>", "en" to "<p>hi</p>"), mapOf("modelo.gguf" to model, "NIDO.apk" to model), """{"v":1}""")
  val port = server.start(loop)

  val second = HandoffServer(mapOf("es" to ""), emptyMap(), "{}")
  check("con el primer puerto ocupado, el siguiente", second.start(loop) == port + 1)
  second.close()
  check("la página, en el idioma del navegador", raw(port, "GET / HTTP/1.1\r\nAccept-Language: en-US,en;q=0.9\r\n\r\n").endsWith("<p>hi</p>"))
  check("otro idioma: la primera", raw(port, "GET / HTTP/1.1\r\nAccept-Language: fr\r\n\r\n").endsWith("<p>hola</p>"))
  check("la app va como app", "application/vnd.android.package-archive" in raw(port, "HEAD /NIDO.apk HTTP/1.1\r\n\r\n"))
  for (p in listOf("secreto", "../secreto", "..%2Fsecreto", secret.absolutePath, "modelo-de-verdad", "modelo.gguf/", "//modelo.gguf")) {
    val a = raw(port, "GET /$p HTTP/1.1\r\n\r\n")
    check("no se sirve $p", a.startsWith("HTTP/1.1 404") && "privado" !in a)
  }
  check("solo se lee", raw(port, "POST / HTTP/1.1\r\n\r\n").startsWith("HTTP/1.1 405"))
  check("una cabecera sin fin se corta", raw(port, "GET / HTTP/1.1\r\n" + "X: y\r\n".repeat(5000)) == "")
  check("un trozo", raw(port, "GET /modelo.gguf HTTP/1.1\r\nRange: bytes=2999990-\r\n\r\n").let { "206" in it && "Content-Range: bytes 2999990-2999999/3000000" in it })
  check("un trozo que no hay", raw(port, "GET /modelo.gguf HTTP/1.1\r\nRange: bytes=3000000-\r\n\r\n").startsWith("HTTP/1.1 416"))

  val here = Files.createTempDirectory("recibe").toFile()
  val client = HandoffClient(loop, port) { Socket() }
  check("la lista", client.index() == """{"v":1}""")
  var seen = 0L
  try {
    client.fetch("modelo.gguf", 3_000_000, here, { seen > 1_000_000 }) { seen = it }
    check("se para cuando se pide", false)
  } catch (_: IOException) {
    check("se para cuando se pide", File(here, "modelo.gguf.part").length() in 1..2_999_999 && !File(here, "modelo.gguf").exists())
  }
  val first = File(here, "modelo.gguf.part").length()
  var start = -1L
  client.fetch("modelo.gguf", 3_000_000, here, { false }) { if (start < 0) start = it }
  check("sigue por donde iba", start > first)
  check("llega igual", File(here, "modelo.gguf").readBytes().contentEquals(model.readBytes()) && !File(here, "modelo.gguf.part").exists())
  client.fetch("NIDO.apk", 1000, here, { false }) {}
  check("ni un byte más de lo que dice el catálogo", File(here, "NIDO.apk").length() == 1000L)
  try {
    client.fetch("NIDO.apk", 4_000_000, here, { false }) {}
    check("uno más corto no cuela", false)
  } catch (_: IOException) {
    check("uno más corto no cuela", File(here, "NIDO.apk").length() == 1000L)
  }
  try {
    client.fetch("../fuera", 10, here, { false }) {}
    check("un nombre con ruta no vale", false)
  } catch (_: IllegalArgumentException) {
    check("un nombre con ruta no vale", true)
  }
  server.close()
  // Quien entra justo al cerrar puede encontrar la puerta cerrada o que le cuelguen
  // sin decir nada: las dos son «no contesta». Solo valía la primera, y a veces fallaba.
  check("al cerrar, deja de contestar", runCatching { raw(port, "GET / HTTP/1.1\r\n\r\n") }.getOrDefault("").isEmpty())
  // Y una descarga a medias se corta: «deja de pasar NIDO» es ya.
  val cut = HandoffServer(mapOf("es" to ""), mapOf("modelo.gguf" to File(dir, "grande").apply { RandomAccessFile(this, "rw").use { it.setLength(400_000_000) } }), "{}")
  val cutPort = cut.start(loop)
  Socket(loop, cutPort).use { c ->
    c.soTimeout = 5_000
    c.getOutputStream().write("GET /modelo.gguf HTTP/1.1\r\n\r\n".toByteArray())
    val buffer = ByteArray(64 * 1024)
    var got = c.getInputStream().read(buffer).toLong()
    cut.close()
    runCatching { while (true) { val n = c.getInputStream().read(buffer); if (n < 0) break; got += n } }
    check("al cerrar, una descarga a medias se corta", got < 400_000_000)
  }
  var crashed = 0
  var waiting = 0
  Thread.setDefaultUncaughtExceptionHandler { _, _ -> crashed++ }
  repeat(600) {
    val s = HandoffServer(mapOf("es" to ""), emptyMap(), "{}")
    val p = s.start(loop)
    if (it % 2 == 0) Thread.sleep(1)
    s.close()
    try {
      Socket(loop, p).use { c ->
        c.soTimeout = 500
        c.getInputStream().read()
      }
    } catch (_: SocketTimeoutException) {
      waiting++
    } catch (_: IOException) {
      // Cerrado: es lo que se espera.
    }
  }
  // De vez en cuando Java acepta una y dice «cerrado» sin dar el socket: esa no la
  // puede colgar NIDO, y quien entró tiene su propio límite de espera.
  check("entrar justo al cerrar no tira la app ($crashed caídas)", crashed == 0)
  check("y casi nadie se queda esperando ($waiting de 600)", waiting < 30)
  dir.deleteRecursively()
  here.deleteRecursively()
  println(if (bad == 0) "check-handoff: PASS" else "check-handoff: $bad mal")
  if (bad > 0) kotlin.system.exitProcess(1)
}
