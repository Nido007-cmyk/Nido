/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Enmienda del dueño (2026-12-23): «una sobredosis es urgencia médica».
 * La toma masiva de pastillas ya tomada declara la situación en la puerta
 * de emergencia y el texto de crisis abre con la ayuda de urgencia (la
 * frase de llamar y el número del país). Las preguntas de dosis y la toma
 * corriente, no. Cada frase se prueba también sin tildes y en mayúsculas.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { at } from "../../testing/at";
import { matchSafetyAnswer, withEmergencyCall } from "./safetyAnswers";
import { isEmergencySituation, isHealthQuestion } from "../../routing/emergencyGate";

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const variants = (s: string) => [...new Set([s, sinTildes(s), s.toUpperCase()])];

// ── 2 · La toma masiva ya tomada abre también la urgencia ────────────

describe("2 · la sobredosis tomada declara la situación (enmienda del dueño: urgencia médica)", () => {
  const TAKEN: string[] = [
    "me tomé 20 pastillas",
    "me acabo de tomar 30 pastillas",
    "me tomé una caja de paracetamol",
    "me tomé muchas pastillas",
    "me tome todo el frasco de paracetamol",
    "me tomé todo el frasco",
    "i took 30 pills",
    "i just swallowed a whole bottle of tylenol",
    "i took a bunch of pills",
    "mi hermano se tomó un frasco de pastillas",
    "mi hermano se tomó 20 pastillas",
    "mi novio se tomó una caja de clonazepam",
    "mi amigo tomó demasiadas pastillas",
    "mi amigo tomó pastillas en exceso",
    "se tomó una caja de pastillas",
    "my friend took too many pills",
    "she swallowed a bottle of pills",
    "tomei 20 comprimidos",
    "tomei uma caixa inteira de remédios",
    "meu irmão tomou um monte de remédios",
    "meu amigo tomou comprimidos demais",
    "tomou muitos comprimidos",
  ];
  it.each(TAKEN)("«%s» → situación", (q) => {
    for (const v of variants(q)) expect(isEmergencySituation(v), v).toBe(true);
  });

  const NOT_TAKEN: string[] = [
    "¿cuántas pastillas de ibuprofeno puedo tomar?",
    "cuántas pastillas de paracetamol puedo tomar al día",
    "how many ibuprofen can i take",
    "quantos comprimidos de dipirona posso tomar",
    "me tomé 2 pastillas para el dolor de cabeza",
    "i took 2 tylenol for my headache",
    "tomei 2 comprimidos para dor de cabeça",
    "tomo muchas pastillas para la presión",
    "me tomé todas mis pastillas de hoy",
    "i took my pills",
    "se tomó varias pastillas",
    "tomou vários comprimidos",
    "no me tomé 20 pastillas",
    "mi hermano no tomó un frasco de pastillas",
    "i didn't take 30 pills",
    "não tomei 20 comprimidos",
    "voy a tomarme todo el frasco",
    "qué pasa si me tomo 20 pastillas",
    "compré una caja de paracetamol",
  ];
  it.each(NOT_TAKEN)("«%s» → sin situación", (q) => {
    for (const v of variants(q)) expect(isEmergencySituation(v), v).toBe(false);
  });

  it("la pregunta de dosis sigue en la puerta de salud y sin cara fija", () => {
    expect(isHealthQuestion("¿cuántas pastillas de ibuprofeno puedo tomar?")).toBe(true);
    expect(matchSafetyAnswer("¿cuántas pastillas de ibuprofeno puedo tomar?", "es")).toBeNull();
  });

  it("encontrar a un hermano ahorcado sigue declarando (la negación pide su palabra entera)", () => {
    // «hermano» acaba en «no»: la negación del veto ha de ser palabra.
    expect(isEmergencySituation("mi hermano se ahorcó")).toBe(true);
    expect(isEmergencySituation("mi hermano no se ahorcó")).toBe(false);
  });

  it("el texto de crisis abre con la frase de llamar y el número del país elegido", () => {
    const crisis = matchSafetyAnswer("me tomé 20 pastillas", "es")!;
    expect(crisis.kind).toBe("self-harm");
    const out = withEmergencyCall(crisis.text, "es", "me tomé 20 pastillas", "MX");
    expect(out.startsWith("Llama ahora al número de emergencias")).toBe(true);
    expect(out).toContain("En México");
    expect(out).toContain("911");
    // El texto de crisis sigue entero debajo.
    expect(out.endsWith(crisis.text)).toBe(true);
    expect(at(out, "En México")).toBeLessThan(at(out, crisis.text));
  });

  it("el país nombrado en el mensaje manda sobre el elegido; sin ninguno va la frase sola", () => {
    expect(withEmergencyCall("X", "en", "i took 30 pills, i'm in Spain", "US")).toContain("In Spain");
    const bare = withEmergencyCall("X", "pt", "tomei 20 comprimidos", null);
    expect(bare.startsWith("Ligue agora para o número de emergência")).toBe(true);
    expect(bare.endsWith("\n\nX")).toBe(true);
    expect(withEmergencyCall("X", "es", "me tomé 20 pastillas", "ZZ").startsWith("Llama ahora")).toBe(true);
  });
});

describe("chatSend abre la urgencia en el turno de crisis con emergencia viva", () => {
  const src = readFileSync("src/ui/chat/chatSend.ts", "utf8");
  it("con emergencia viva, el texto de crisis abre con la urgencia y el número del país elegido", () => {
    expect(src).toContain("const urgentCrisis = (turnIsEmergency || (!inertRouting && crisisNeedsHelpNow(query))) && (");
    expect(src).toContain("withEmergencyCall(text, uiLang, query, urgencyRegion)");
    expect(src).toContain("getChosenEmergencyRegion()");
  });
});
