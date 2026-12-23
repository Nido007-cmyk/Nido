/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
package expo.modules.nidonotify

/**
 * Batería JVM del núcleo del motor de avisos (H-M5). Cobra las
 * decisiones que NotifyEngine sirve en el teléfono y que no
 * dependen de Android: el plan al programar (mostrar ya, cancelar
 * o armar), el plan al sonar una alarma según su entrada guardada,
 * si la alarma puede ser exacta y las dos tablas de importancia y
 * visibilidad de expo. Lo que depende del teléfono (Context,
 * SharedPreferences, AlarmManager, el pintado) no se prueba aquí.
 */
private var failures = 0
private var checks = 0

private fun check(name: String, ok: Boolean) {
  checks++
  if (!ok) {
    failures++
    println("FALLO: $name")
  }
}

fun main() {
  val C = NotifyEngineCore

  // 1 · planSchedule: sin trigger se muestra ya; con trigger y sin
  // próxima vez se cancela el anterior; con próxima vez se arma.
  check("sin trigger → PostNow", C.planSchedule(false, null) == NotifyEngineCore.SchedulePlan.PostNow)
  check("sin trigger, con hora → PostNow", C.planSchedule(false, 12345L) == NotifyEngineCore.SchedulePlan.PostNow)
  check("con trigger y sin próxima vez → Cancel", C.planSchedule(true, null) == NotifyEngineCore.SchedulePlan.Cancel)
  check(
    "con trigger y próxima vez → Arm con su hora",
    C.planSchedule(true, 12345L) == NotifyEngineCore.SchedulePlan.Arm(12345L),
  )

  // 2 · planOnAlarm: sin entrada nada; la que no se puede leer avisa sin
  // texto y se olvida; sana se muestra y se reprograma solo si se repite.
  check("sin entrada → NOOP", C.planOnAlarm(false, false, false) == NotifyEngineCore.AlarmPlan.NOOP)
  check("sin entrada (da igual lo demás) → NOOP", C.planOnAlarm(false, true, true) == NotifyEngineCore.AlarmPlan.NOOP)
  for (repeats in listOf(false, true)) {
    check(
      "entrada ilegible (repite: $repeats) → suena sin texto",
      C.planOnAlarm(true, false, repeats) == NotifyEngineCore.AlarmPlan.POST_WITHOUT_TEXT_AND_FORGET,
    )
  }
  check(
    "sana y se repite → POST_AND_RESCHEDULE",
    C.planOnAlarm(true, true, true) == NotifyEngineCore.AlarmPlan.POST_AND_RESCHEDULE,
  )
  check(
    "sana y no se repite → POST_AND_FORGET",
    C.planOnAlarm(true, true, false) == NotifyEngineCore.AlarmPlan.POST_AND_FORGET,
  )

  // Al encender el teléfono: lo de una vez cuya hora ya pasó se enseña, no se cancela.
  check("de una vez y vencido → perdido", C.missed(true, 1_000L, 2_000L))
  check("de una vez, justo ahora → perdido", C.missed(true, 2_000L, 2_000L))
  check("de una vez y por llegar → se programa", !C.missed(true, 3_000L, 2_000L))
  check("el que se repite → se programa la siguiente", !C.missed(false, 0L, 2_000L))

  // 3 · planExactAlarm: antes de API 31 el permiso no existe y la
  // alarma exacta siempre se puede; desde 31 manda el permiso.
  check("API 30 sin permiso → exacta", C.planExactAlarm(30, false))
  check("API 31 con permiso → exacta", C.planExactAlarm(31, true))
  check("API 35 sin permiso → inexacta", !C.planExactAlarm(35, false))
  check("API 35 con permiso → exacta", C.planExactAlarm(35, true))

  // 4 · expoImportance: la tabla 1..7 y el suelo DEFAULT.
  check("importancia 1 → UNSPECIFIED (-1000)", C.expoImportance(1) == -1000)
  check("importancia 2 → NONE (0)", C.expoImportance(2) == 0)
  check("importancia 3 → MIN (1)", C.expoImportance(3) == 1)
  check("importancia 4 → LOW (2)", C.expoImportance(4) == 2)
  check("importancia 5 → DEFAULT (3)", C.expoImportance(5) == 3)
  check("importancia 6 → HIGH (4)", C.expoImportance(6) == 4)
  check("importancia 7 → MAX (5)", C.expoImportance(7) == 5)
  check("importancia 0 → DEFAULT", C.expoImportance(0) == 3)
  check("importancia 99 → DEFAULT", C.expoImportance(99) == 3)

  // 5 · expoVisibility: la tabla 0..3 y el resto sin traducir.
  check("visibilidad 0 → PUBLIC (1)", C.expoVisibility(0) == 1)
  check("visibilidad 1 → PUBLIC (1)", C.expoVisibility(1) == 1)
  check("visibilidad 2 → PRIVATE (0)", C.expoVisibility(2) == 0)
  check("visibilidad 3 → SECRET (-1)", C.expoVisibility(3) == -1)
  check("visibilidad 99 → null", C.expoVisibility(99) == null)

  // 6 · los botones: solo en los recordatorios, y posponer no pisa el aviso que se repite.
  check("un recordatorio lleva botones", C.hasButtons("nido-reminder-r1"))
  check("el pospuesto también", C.hasButtons("nido-snooze-r1"))
  check("el resumen del día, no", !C.hasButtons("nido-daily-briefing-0"))
  check("un mensaje de otro NIDO, no", !C.hasButtons("nido-incoming"))
  check("posponer cambia de identificador", C.snoozedIdentifier("nido-reminder-r1") == "nido-snooze-r1")
  check("posponer lo pospuesto es el mismo aviso", C.snoozedIdentifier("nido-snooze-r1") == "nido-snooze-r1")
  check("lo demás no se pospone", C.snoozedIdentifier("nido-daily-briefing-0") == null)
  check("diez minutos", C.snoozeUntil(1_000L) == 601_000L)

  if (failures == 0) println("check-notify-engine: PASS ($checks comprobaciones)")
  else println("check-notify-engine: FAIL ($failures de $checks)")
}
