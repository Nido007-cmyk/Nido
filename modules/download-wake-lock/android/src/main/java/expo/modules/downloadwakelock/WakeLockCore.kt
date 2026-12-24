/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.downloadwakelock

/**
 * La máquina del lock compartido y la tabla de contrato de los
 * dos servicios en primer plano, sin Android (partida H-M8 del
 * censo de huecos de pruebas).
 *
 * El módulo sostiene UN solo PARTIAL_WAKE_LOCK y NO es
 * reference-counted por diseño (setReferenceCounted(false)): la
 * cuenta por activo vive en TS (src/services/
 * downloadWakeLock.ts, con su batería) y el nativo obedece solo
 * la transición 0↔1 — adquirir sujetando es no-op (re-adquirir
 * reiniciaría el timeout y la descarga larga perdería su
 * backstop) y un único release libera, aunque JS hubiera
 * adquirido dos veces. Este núcleo decide esa transición y
 * guarda los valores del contrato (etiqueta, topes y canales e
 * ids de los dos servicios) como única fuente: el módulo y los
 * servicios los leen de aquí, y la CI los afirma en la JVM
 * (jvm-check/WakeLockCoreCheck.kt). Los ids de notificación de
 * los dos servicios son DISTINTOS a propósito: si colisionaran,
 * un servicio pisaría el aviso del otro.
 *
 * El arranque real de los servicios en cada versión de Android
 * no se decide aquí y no se prueba en JVM: es pasada de aparato.
 */
internal object WakeLockCore {
  /** El plan al adquirir: hacerlo con su tope, o nada si ya está sujeto. */
  sealed interface AcquirePlan {
    object None : AcquirePlan
    data class Acquire(val timeoutMs: Long) : AcquirePlan
  }

  /** El plan al soltar: soltar, o nada si no está sujeto. */
  enum class ReleasePlan { RELEASE, NONE }

  fun planAcquire(held: Boolean): AcquirePlan =
    if (held) AcquirePlan.None else AcquirePlan.Acquire(MAX_HOLD_MS)

  fun planRelease(held: Boolean): ReleasePlan =
    if (held) ReleasePlan.RELEASE else ReleasePlan.NONE

  /**
   * ¿Puede esta orden de parar parar el servicio? Solo si ningún arranque se ha entregado
   * después de ella. Android añade su propia comprobación con stopSelfResult(id), que también
   * ve los arranques pedidos y aún no entregados.
   */
  fun mayStop(stopStartId: Int, lastDeliveredStartId: Int): Boolean = stopStartId >= lastDeliveredStartId

  // La tabla de contrato: única fuente de los valores que el
  // módulo y los dos servicios usan.
  const val TAG = "NIDO:ModelDownload"
  const val MAX_HOLD_MS = 6L * 60 * 60 * 1000

  const val DOWNLOAD_CHANNEL_ID = "nido_downloading"
  const val DOWNLOAD_NOTIFICATION_ID = 0x1D2
  const val DOWNLOAD_MAX_ALIVE_MS = 6L * 60 * 60 * 1000

  const val ANSWER_CHANNEL_ID = "nido_answering"
  const val ANSWER_NOTIFICATION_ID = 0x1D1
  const val ANSWER_MAX_ALIVE_MS = 15L * 60 * 1000
}
