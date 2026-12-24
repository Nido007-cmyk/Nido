/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.downloadwakelock

// Batería JVM del núcleo del wake lock (H-M8). Se compila junto a
// WakeLockCore.kt — el módulo y los dos servicios leen sus
// valores de ese núcleo — y afirma la máquina de la transición
// 0↔1 y la tabla de contrato. El arranque real de los servicios
// en cada versión de Android no se decide aquí: es aparato.

private var fallos = 0
private var total = 0

private fun check(nombre: String, cond: Boolean) {
  total++
  if (!cond) {
    fallos++
    println("FALLO: $nombre")
  }
}

fun main() {
  // 1 · Sin sujetar: adquirir, con el tope de 6 h del contrato.
  val p1 = WakeLockCore.planAcquire(false)
  check("1: planAcquire(false) es Acquire", p1 is WakeLockCore.AcquirePlan.Acquire)
  check(
    "1: el tope es 21_600_000 ms",
    (p1 as? WakeLockCore.AcquirePlan.Acquire)?.timeoutMs == 21_600_000L
  )

  // 2 · Sujetando: no-op (el lock no es reference-counted;
  // re-adquirir reiniciaría el timeout y perdería el backstop).
  check("2: planAcquire(true) es None", WakeLockCore.planAcquire(true) == WakeLockCore.AcquirePlan.None)

  // 3 · Soltar solo si está sujeto.
  check("3: planRelease(true) es RELEASE", WakeLockCore.planRelease(true) == WakeLockCore.ReleasePlan.RELEASE)
  check("3: planRelease(false) es NONE", WakeLockCore.planRelease(false) == WakeLockCore.ReleasePlan.NONE)

  // 4 · La semántica no-contada: acquire, acquire, release →
  // libre. Un release libera aunque JS adquiriera dos veces.
  var held = false
  when (val a = WakeLockCore.planAcquire(held)) {
    is WakeLockCore.AcquirePlan.Acquire -> held = true
    WakeLockCore.AcquirePlan.None -> Unit
  }
  check("4: tras el primer acquire está sujeto", held)
  when (WakeLockCore.planAcquire(held)) {
    is WakeLockCore.AcquirePlan.Acquire -> held = true
    WakeLockCore.AcquirePlan.None -> Unit
  }
  check("4: el segundo acquire es no-op y sigue sujeto", held)
  if (WakeLockCore.planRelease(held) == WakeLockCore.ReleasePlan.RELEASE) held = false
  check("4: un único release libera", !held)

  // 5 · La tabla de contrato, valor a valor.
  check("5: TAG del lock", WakeLockCore.TAG == "NIDO:ModelDownload")
  check("5: MAX_HOLD_MS", WakeLockCore.MAX_HOLD_MS == 21_600_000L)
  check("5: canal de descargas", WakeLockCore.DOWNLOAD_CHANNEL_ID == "nido_downloading")
  check("5: id de descargas", WakeLockCore.DOWNLOAD_NOTIFICATION_ID == 0x1D2)
  check("5: tope vivo de descargas", WakeLockCore.DOWNLOAD_MAX_ALIVE_MS == 21_600_000L)
  check("5: canal de respuesta", WakeLockCore.ANSWER_CHANNEL_ID == "nido_answering")
  check("5: id de respuesta", WakeLockCore.ANSWER_NOTIFICATION_ID == 0x1D1)
  check("5: tope vivo de respuesta", WakeLockCore.ANSWER_MAX_ALIVE_MS == 900_000L)
  check(
    "5: los ids de notificación son DISTINTOS entre servicios",
    WakeLockCore.DOWNLOAD_NOTIFICATION_ID != WakeLockCore.ANSWER_NOTIFICATION_ID
  )

  // 6 · Parar solo con el último arranque (2026-12-24, cierre en la tablet emulada): un STOP
  // con un START entregado detrás no para el servicio.
  check("6: STOP del último arranque para", WakeLockCore.mayStop(4, 4))
  check("6: STOP con un START detrás no para", !WakeLockCore.mayStop(3, 4))
  check("6: STOP posterior al último START para", WakeLockCore.mayStop(5, 4))

  if (fallos > 0) {
    println("check-wakelock-core: $fallos FALLOS de $total comprobaciones")
    kotlin.system.exitProcess(1)
  }
  println("check-wakelock-core: PASS ($total comprobaciones)")
}
