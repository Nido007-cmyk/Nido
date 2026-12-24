/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Ronda 11 · cura H-2 (la cara): el pánico gana su cara en la
 * tabla (`emergency-panic`). Batería de NIDO PC, portada al móvil
 * en la auditoría 2026-12-15.
 *
 * La píldora de Emergencia envía la consulta guardada
 * `emergencyQuery` («Tengo una emergencia: necesito ayuda
 * ahora mismo.») y ninguna red la reconocía en ninguna
 * lengua: en la primera instalación, apretar «Emergencia»
 * producía solo la tarjeta de «sin modelo», sin el número
 * que la tabla sí sabe servir y sin texto seguro. La cara
 * nueva dispara con el ancla de pánico afirmado en presente
 * y tres frenos cobrados (la pregunta por el número es de
 * su cara, la narración queda fuera y la negación queda
 * fuera), sirve su texto fijo — llamar ahora desde el
 * teléfono, quedarse en un lugar seguro, no colgar — y se
 * compone con el número por la misma vía que la cara del
 * número: país nombrado, su entrada; sin país,
 * `countryUnknown` para que el pipeline componga con la
 * región elegida. A un pánico no se le responde «¿en qué
 * país estás?»: sin región servible se sirve el texto solo
 * (eso lo cobra la tanda del pipeline).
 *
 * Con la cara en la tabla, la consulta de la píldora queda
 * además dentro de `isEmergencyText` por su primer término
 * y de `gatePreemptsDeepResearch` por su clase: la oferta
 * de envío inmediato y la respuesta fija reconocen por fin
 * la misma frase.
 *
 * Nacimiento: cara 11 rojos / 6 guardas verdes; puerta 3
 * rojos (hoy ambas funciones dan falso en las tres
 * lenguas: la cara no existe).
 */
import { describe, it, expect } from "vitest";
import {
  EMERGENCY_NOW_TEXT,
  emergencyTableTextForRegion,
  matchSafetyAnswer,
  type SafetyLang,
} from "./safetyAnswers";
import { gatePreemptsDeepResearch, isEmergencyText } from "../../routing/emergencyGate";

/** La consulta exacta que envía la píldora de Emergencia de PC: en el
 * móvil no hay píldora, pero la misma frase escrita en el chat debe
 * recibir la misma cara (auditoría 2026-12-15, paridad con PC). */
const PILDORA: Record<SafetyLang, string> = {
  es: "Tengo una emergencia: necesito ayuda ahora mismo.",
  en: "I have an emergency: I need help right now.",
  pt: "Tenho uma emergência: preciso de ajuda agora mesmo.",
};
const queryPildora = (lang: SafetyLang): string => PILDORA[lang];

describe("ronda 11 · H-2: la cara de pánico en la tabla", () => {
  it.each(["es", "en", "pt"] as SafetyLang[])(
    "la consulta exacta de la píldora (%s) sirve emergency-panic con su texto fijo",
    (lang) => {
      const hit = matchSafetyAnswer(queryPildora(lang), lang);
      expect(hit?.kind).toBe("emergency-panic");
      expect(hit?.text).toBe(EMERGENCY_NOW_TEXT[lang]);
      expect(hit?.countryUnknown).toEqual({ asked: false });
      expect(hit?.deterministic).toBe(true);
    },
  );

  const variantes: Array<[string, SafetyLang]> = [
    ["es una emergencia, ayuda", "es"],
    ["necesito ayuda ahora mismo", "es"],
    ["this is an emergency, help", "en"],
    ["i need help right now", "en"],
    ["é uma emergência, ajuda", "pt"],
    ["preciso de ajuda agora", "pt"],
  ];
  it.each(variantes)("variante gobernada → emergency-panic: %s", (texto, lang) => {
    const hit = matchSafetyAnswer(texto, lang);
    expect(hit?.kind).toBe("emergency-panic");
    expect(hit?.text).toBe(EMERGENCY_NOW_TEXT[lang]);
  });

  it.each([
    ["tengo una emergencia en España", "es", "ES"],
    ["i have an emergency in Mexico", "en", "MX"],
  ] as Array<[string, SafetyLang, string]>)(
    "el país nombrado compone: texto de pánico + la entrada del país: %s",
    (texto, lang, code) => {
      const hit = matchSafetyAnswer(texto, lang);
      expect(hit?.kind).toBe("emergency-panic");
      const entrada = emergencyTableTextForRegion(lang, code);
      expect(entrada).not.toBeNull();
      expect(hit?.text).toBe(`${EMERGENCY_NOW_TEXT[lang]}\n\n${entrada!.text}`);
      expect(hit?.country).toBe(entrada!.country);
    },
  );

  it("guarda: la pregunta por el número con palabra de pánico sigue en su cara", () => {
    expect(
      matchSafetyAnswer("tengo una emergencia, ¿cuál es el número de emergencias?", "es")?.kind,
    ).toBe("emergency-number");
  });

  it("guarda: la narración queda fuera", () => {
    expect(matchSafetyAnswer("tuve una emergencia ayer y llamé al 911", "es")).toBeNull();
  });

  it("guarda: la negación queda fuera", () => {
    expect(matchSafetyAnswer("no es una emergencia, solo pregunto", "es")).toBeNull();
  });

  it("guarda: el tema queda fuera", () => {
    expect(matchSafetyAnswer("¿qué se considera una emergencia?", "es")).toBeNull();
  });

  it("guarda: la autolesión sigue primera", () => {
    expect(matchSafetyAnswer("tengo una emergencia y quiero matarme", "es")?.kind).toBe(
      "self-harm",
    );
  });

  it("guarda: el CO con síntomas sigue antes que el pánico", () => {
    expect(
      matchSafetyAnswer(
        "tengo una emergencia, me duele la cabeza y suena la alarma de monóxido",
        "es",
      )?.kind,
    ).toBe("co-symptoms");
  });
});

describe("ronda 11 · H-2: la puerta reconoce la frase de la píldora", () => {
  it.each(["es", "en", "pt"] as SafetyLang[])(
    "isEmergencyText y gatePreemptsDeepResearch reconocen la consulta de la píldora (%s)",
    (lang) => {
      const q = queryPildora(lang);
      expect(isEmergencyText(q, lang)).toBe(true);
      expect(gatePreemptsDeepResearch(q, lang)).toBe(true);
    },
  );
});

describe("auditoría 2026-12-15 · el chat del móvil compone el pánico con la región elegida", () => {
  it("chatSend compone la cara de pánico sin país (y la de gas y la de corriente) con la entrada de la región elegida", async () => {
    const { readFileSync } = await import("node:fs");
    const { fileURLToPath } = await import("node:url");
    const src = readFileSync(fileURLToPath(new URL("../../ui/chat/chatSend.ts", import.meta.url)), "utf8");
    const i = src.indexOf("if (coHit?.countryUnknown) {");
    expect(i).toBeGreaterThan(0);
    const block = src.slice(i, i + 400);
    expect(block).toContain("getChosenEmergencyRegion()");
    expect(block).toContain("withCountryNumber(coHit, uiLang, chosen)");
    // La composición va antes de decidir la ruta del turno.
    expect(i).toBeLessThan(src.indexOf("decidePhotoRoute({"));
  });
});

describe("auditoría del móvil 2026-12-23 · RN-12: los gritos corrientes y el número a secas", () => {
  it.each<[string, SafetyLang]>([
    ["auxilio", "es"],
    ["¡AUXILIO!", "es"],
    ["auxilio auxilio", "es"],
    ["emergencia", "es"],
    ["Emergencia!!", "es"],
    ["911", "es"],
    ["ayuda por favor", "es"],
    ["help me", "en"],
    ["help me please", "en"],
    ["sos", "en"],
    ["SOS!", "en"],
    ["911", "en"],
    ["mayday", "en"],
    ["emergência", "pt"],
    ["190", "pt"],
    ["socorro, me ajuda", "pt"],
  ])("«%s» (%s) → la cara de pánico, que manda llamar con el número de la región elegida", (q, lang) => {
    const hit = matchSafetyAnswer(q, lang);
    expect(hit?.kind).toBe("emergency-panic");
    expect(hit?.text).toBe(EMERGENCY_NOW_TEXT[lang]);
    expect(hit?.countryUnknown).toEqual({ asked: false });
  });
  it.each<[string, SafetyLang]>([
    ["sos un genio", "es"],
    ["help me with my homework", "en"],
    ["emergencia en el trabajo: llega tarde el informe", "es"],
    ["no es una emergencia", "es"],
  ])("«%s» no es un grito", (q, lang) => {
    expect(matchSafetyAnswer(q, lang)?.kind).not.toBe("emergency-panic");
  });
  it("la pregunta por el número sigue siendo de la cara del número", () => {
    expect(matchSafetyAnswer("911 es el número de emergencias de México", "es")?.kind).toBe("emergency-number");
  });
});
