/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidonotify

/**
 * Las decisiones puras del motor de avisos, sin Android (partida
 * H-M5 del censo de huecos de pruebas):
 * qué hacer al programar (mostrar ya, cancelar o armar), qué hacer
 * cuando suena una alarma según el estado de su entrada guardada,
 * si la alarma puede ser exacta y las dos tablas que traducen la
 * importancia y la visibilidad de expo a los enteros de Android.
 * NotifyEngine delega en este núcleo sin cambio de valores; la CI
 * lo compila y lo prueba en la JVM
 * (jvm-check/NotifyEngineCoreCheck.kt). Lo que depende del
 * teléfono (Context, SharedPreferences, AlarmManager, el pintado
 * de la notificación) se queda en NotifyEngine y no se prueba
 * aquí.
 */
internal object NotifyEngineCore {
  /** Qué hacer al programar un aviso. */
  sealed interface SchedulePlan {
    /** Sin disparador: se muestra ahora y no se guarda nada. */
    object PostNow : SchedulePlan

    /** Con disparador pero sin próxima vez: se cancela el aviso anterior con el mismo identificador. */
    object Cancel : SchedulePlan

    /** Con disparador y próxima vez: se guarda y se arma a esa hora. */
    data class Arm(val atMillis: Long) : SchedulePlan
  }

  /**
   * El plan de schedule(): sin trigger se muestra ya; con trigger
   * y sin próxima vez (nextMillis null) se CANCELA el aviso
   * anterior — armar con una hora inexistente o dejar el aviso
   * viejo vivo serían los dos silencios malos.
   */
  fun planSchedule(hasTrigger: Boolean, nextMillis: Long?): SchedulePlan = when {
    !hasTrigger -> SchedulePlan.PostNow
    nextMillis == null -> SchedulePlan.Cancel
    else -> SchedulePlan.Arm(nextMillis)
  }

  /** Qué hacer cuando suena una alarma. */
  enum class AlarmPlan {
    /** No hay entrada guardada: nada que hacer. */
    NOOP,

    /**
     * La entrada está pero no se puede leer: se avisa sin texto y se olvida (si se
     * quedara, reintentaría en cada disparo). La persona pidió que sonara: callar no vale.
     */
    POST_WITHOUT_TEXT_AND_FORGET,

    /** Decodifica y se repite: se muestra y se programa la siguiente. */
    POST_AND_RESCHEDULE,

    /** Decodifica y no se repite: se muestra y se olvida. */
    POST_AND_FORGET,
  }

  /** El plan de onAlarm() según el estado de la entrada guardada. */
  fun planOnAlarm(entryPresent: Boolean, entryDecodes: Boolean, repeats: Boolean): AlarmPlan = when {
    !entryPresent -> AlarmPlan.NOOP
    !entryDecodes -> AlarmPlan.POST_WITHOUT_TEXT_AND_FORGET
    repeats -> AlarmPlan.POST_AND_RESCHEDULE
    else -> AlarmPlan.POST_AND_FORGET
  }

  /**
   * Al volver a programar (teléfono encendido, app actualizada, hora cambiada):
   * ¿es un aviso de una sola vez cuya hora pasó sin que sonara? Se enseña ya:
   * hasta la 0.1.156 se cancelaba, y lo de las 8:00 se perdía si el teléfono
   * estaba apagado a las 8:00.
   */
  fun missed(once: Boolean, atMillis: Long, nowMillis: Long): Boolean = once && atMillis <= nowMillis

  /**
   * ¿La alarma puede ser exacta? Antes de Android 12 (API 31) el
   * permiso de alarmas exactas no existe y siempre se puede; desde
   * 31 manda canScheduleExactAlarms(). El llamador NO debe
   * consultar canScheduleExactAlarms() por debajo de 31 (el método
   * no existe): le pasa el valor solo cuando el nivel lo permite.
   */
  fun planExactAlarm(sdkInt: Int, canScheduleExact: Boolean): Boolean =
    sdkInt < 31 || canScheduleExact

  // Los enteros de Android como constantes nombradas del núcleo
  // (NotificationManager.IMPORTANCE_* y Notification.VISIBILITY_*),
  // para que la JVM los afirme sin el framework.
  const val IMPORTANCE_UNSPECIFIED = -1000
  const val IMPORTANCE_NONE = 0
  const val IMPORTANCE_MIN = 1
  const val IMPORTANCE_LOW = 2
  const val IMPORTANCE_DEFAULT = 3
  const val IMPORTANCE_HIGH = 4
  const val IMPORTANCE_MAX = 5

  const val VISIBILITY_PUBLIC = 1
  const val VISIBILITY_PRIVATE = 0
  const val VISIBILITY_SECRET = -1

  /** La tabla de importancia de expo (1..7); cualquier otro valor cae a DEFAULT. */
  fun expoImportance(v: Int): Int = when (v) {
    1 -> IMPORTANCE_UNSPECIFIED
    2 -> IMPORTANCE_NONE
    3 -> IMPORTANCE_MIN
    4 -> IMPORTANCE_LOW
    5 -> IMPORTANCE_DEFAULT
    6 -> IMPORTANCE_HIGH
    7 -> IMPORTANCE_MAX
    else -> IMPORTANCE_DEFAULT
  }

  /** La tabla de visibilidad de expo; cualquier otro valor no se traduce (null). */
  fun expoVisibility(v: Int): Int? = when (v) {
    1 -> VISIBILITY_PUBLIC
    2 -> VISIBILITY_PRIVATE
    3 -> VISIBILITY_SECRET
    0 -> VISIBILITY_PUBLIC
    else -> null
  }
}
