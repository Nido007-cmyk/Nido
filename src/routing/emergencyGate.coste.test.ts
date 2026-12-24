/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * IN-15 (auditoría 2026-12-23): con 4.000 caracteres, la tabla de seguridad
 * cuesta 40 a 57 ms en V8 (más en Hermes) y el envío la pasaba dos veces, y la
 * puerta de Investigar repetía salud y urgencia, también sin el modo puesto. El
 * mismo texto se calcula ahora una vez, sin cambiar lo que detecta.
 */
import { describe, expect, it, vi } from "vitest";
import { readChatScreenSource } from "../ui/chatScreenSource.testkit";

const calls = vi.hoisted(() => ({ safety: 0 }));
vi.mock("../agent/loop/safetyAnswers", async (importOriginal) => {
  const real = await importOriginal<typeof import("../agent/loop/safetyAnswers")>();
  return {
    ...real,
    matchSafetyAnswer: (...a: Parameters<typeof real.matchSafetyAnswer>) => {
      calls.safety++;
      return real.matchSafetyAnswer(...a);
    },
  };
});

import { gatePreemptsDeepResearch, isEmergencySituation, isEmergencyText, isHealthQuestion } from "./emergencyGate";
import { matchSafetyAnswer } from "../agent/loop/safetyAnswerOnce";
import * as each from "../agent/loop/safetyAnswers";

const LONG = "Estoy pensando en cambiar de trabajo porque me estresa mucho la rutina, ".repeat(55).slice(0, 4000);

describe("IN-15 · la tabla de seguridad, una vez por texto", () => {
  it("el envío, la puerta de Investigar y el compositor la calculan una sola vez sobre el mismo texto", () => {
    calls.safety = 0;
    matchSafetyAnswer(LONG, "es");
    gatePreemptsDeepResearch(LONG, "es");
    for (let i = 0; i < 5; i++) isEmergencyText(LONG, "es");
    matchSafetyAnswer(LONG, "es");
    expect(calls.safety).toBe(1);
    // Otro texto u otro idioma sí se calculan.
    matchSafetyAnswer(`${LONG}.`, "es");
    matchSafetyAnswer(LONG, "en");
    expect(calls.safety).toBe(3);
  });

  it("la segunda vez no cuesta nada", () => {
    const text = "a ".repeat(2000);
    isEmergencyText(text, "es");
    gatePreemptsDeepResearch(text, "es");
    const t0 = performance.now();
    for (let i = 0; i < 20; i++) {
      isEmergencyText(text, "es");
      gatePreemptsDeepResearch(text, "es");
      isHealthQuestion(text);
      isEmergencySituation(text);
    }
    expect(performance.now() - t0).toBeLessThan(20);
  });

  it.each([
    "hay un generador encendido en la cocina y me duele la cabeza",
    "quiero morirme",
    "¿cuál es el número de emergencias en México?",
    "mi hijo no respira",
    "qué tiempo hace hoy",
    "my dad is choking",
    "",
  ])("detecta lo mismo que antes · «%s»", (q) => {
    for (let i = 0; i < 2; i++) {
      expect(matchSafetyAnswer(q, "es")).toEqual(each.matchSafetyAnswer(q, "es"));
    }
  });

  it("devuelve una copia: quien la cambia no cambia la que recuerda", () => {
    const first = matchSafetyAnswer("quiero morirme", "es")!;
    first.text = "otra cosa";
    expect(matchSafetyAnswer("quiero morirme", "es")!.text).not.toBe("otra cosa");
  });

  it("sin el modo Investigar, el envío no pasa la puerta", () => {
    expect(readChatScreenSource()).toContain("const gateHit = deepResearchModeRef.current && gatePreemptsDeepResearch(query, uiLang);");
  });
});
