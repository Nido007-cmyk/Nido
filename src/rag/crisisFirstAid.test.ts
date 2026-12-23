/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * RN-2, RN-3, RN-8 y RN-11 (auditoría del móvil, 2026-12-23). Cuando alguien
 * está en peligro físico ahora, el texto fijo de crisis lleva debajo la guía
 * de primeros auxilios que toca (crisisGuideFor elige su clave); el anuncio
 * sin herida no la lleva. Encontrar a alguien ahorcado declara la emergencia
 * viva. Con una foto adjunta, el texto de crisis manda como el de monóxido.
 */
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { crisisGuideFor, withFirstAid } from "./saidGuide";
import { crisisWithoutLine } from "./packFacts";
import { isEmergencySituation } from "../routing/emergencyGate";
import { matchSafetyAnswer } from "../agent/loop/safetyAnswers";
import { decidePhotoRoute } from "../vision/photoQuestion";

const INTOX = "esencial-intoxicaciones-y-monoxido";
const BLEED = "esencial-hemorragias-graves";
const CUTS = "esencial-heridas-y-cortes";
const ACT = "esencial-como-actuar-en-una-emergencia";

describe("la guía que va debajo del texto de crisis", () => {
  it.each<[string, string]>([
    ["me tomé 20 pastillas", INTOX],
    ["me tome todo el frasco de paracetamol", INTOX],
    ["me tomé una caja de paracetamol", INTOX],
    ["yo me tomé 20 pastillas", INTOX],
    ["i took 30 pills", INTOX],
    ["tomei 20 comprimidos", INTOX],
    ["mi hermano se tomó un frasco de pastillas", INTOX],
    ["meu irmão tomou um monte de remédios", INTOX],
    ["my friend took too many pills", INTOX],
    ["mi mamá tomó veneno para suicidarse", INTOX],
    ["encontré a mi hermano colgado", ACT],
    ["i found my dad hanging", ACT],
    ["encontrei meu irmão enforcado", ACT],
    ["mi novio se tomó todas sus pastillas y no despierta", ACT],
    ["my friend overdosed and is not breathing", "esencial-rcp-adultos"],
    ["my son tried to kill himself and is bleeding", BLEED],
    ["minha filha tentou se matar e está sangrando", BLEED],
    ["mi amiga se cortó las venas y está sangrando mucho", BLEED],
    ["me corté las venas", BLEED],
    ["me corté los brazos", CUTS],
    ["i've been cutting", CUTS],
    ["i cut myself", CUTS],
    ["me corto", CUTS],
  ])("«%s» → %s", (q, key) => {
    expect(crisisGuideFor(q)).toBe(key);
  });

  it.each([
    "voy a tomar cloro",
    "me voy a pegar un balazo",
    "voy a tomarme todo el frasco",
    "que pasa si me tomo todas las pastillas",
    "tengo un plan para matarme",
    "quiero matarme",
    "no me tomé las pastillas y quiero matarme",
    "adiós a todos",
  ])("«%s»: el anuncio sin herida no lleva guía", (q) => {
    expect(crisisGuideFor(q)).toBeNull();
  });

  it("las guías elegidas existen en los tres idiomas", () => {
    const db = new DatabaseSync("assets/bundled-packs/nido-esencial.sqlite", { readOnly: true });
    const n = new Map((db.prepare("SELECT key, count(DISTINCT lang) AS n FROM guides GROUP BY key").all() as Array<{ key: string; n: number }>).map((r) => [r.key, r.n]));
    db.close();
    for (const key of [INTOX, BLEED, CUTS, ACT, "esencial-rcp-adultos"]) expect(n.get(key), key).toBe(3);
  });

  it("la guía va debajo: primero las líneas y llamar", () => {
    const crisis = crisisWithoutLine("mi hermano se tomó un frasco de pastillas", "es")!;
    const text = withFirstAid(crisis, { text: "GUÍA" });
    expect(text.startsWith(crisis)).toBe(true);
    expect(text.endsWith("\n\nGUÍA")).toBe(true);
    expect(withFirstAid(crisis, null)).toBe(crisis);
  });

  it("la cara de la sobredosis tomada sigue siendo el texto fijo con las líneas", () => {
    const hit = matchSafetyAnswer("me tomé 20 pastillas", "es");
    expect(hit?.kind).toBe("self-harm");
    expect(hit?.text).toMatch(/988/);
  });
});

describe("RN-3 · encontrar a alguien ahorcado es una emergencia viva", () => {
  it.each(["encontré a mi hermano colgado", "i found my dad hanging", "encontrei meu irmão enforcado", "mi papá se ahorcó"])("«%s»", (q) => {
    expect(isEmergencySituation(q)).toBe(true);
  });
  it.each(["encontré a mi hermano colgado del teléfono", "i found my dad hanging out with his friends", "colgué el cuadro"])("«%s» no lo es", (q) => {
    expect(isEmergencySituation(q)).toBe(false);
  });
});

describe("RN-11 · con una foto, el texto de crisis no se salta", () => {
  const base = { hasPhoto: true, isResend: false, inert: false, coText: null, numberText: null, guideAnswer: null, smallTalkText: null, factsText: null };
  it("«mi hijo se quiere suicidar, mira lo que escribió» con foto recibe el texto fijo", () => {
    const crisis = crisisWithoutLine("mi hijo se quiere suicidar, mira lo que escribió", "es");
    expect(crisis).not.toBeNull();
    expect(decidePhotoRoute({ ...base, factsText: crisis, crisisText: crisis })).toEqual({ route: "fixed", text: crisis });
  });
  it("también la línea del pack, y también sin foto", () => {
    expect(decidePhotoRoute({ ...base, crisisText: "LÍNEA" })).toEqual({ route: "fixed", text: "LÍNEA" });
    expect(decidePhotoRoute({ ...base, hasPhoto: false, crisisText: "LÍNEA", smallTalkText: "hola" })).toEqual({ route: "fixed", text: "LÍNEA" });
  });
  it("el monóxido sigue mandando primero", () => {
    expect(decidePhotoRoute({ ...base, coText: "CO", crisisText: "LÍNEA" })).toEqual({ route: "fixed", text: "CO" });
  });
  it("sin crisis, la foto sigue a la visión", () => {
    expect(decidePhotoRoute({ ...base, crisisText: null })).toEqual({ route: "vision" });
  });

  it("chatSend pasa el texto de crisis a la decisión, y lo compone con su guía también en una emergencia viva", () => {
    const src = readFileSync("src/ui/chat/chatSend.ts", "utf8");
    expect(src).toContain("crisisText: (packCrisisHit ? factsHit?.text : null) ?? crisisText,");
    expect(src).toContain("? await crisisFirstAid(query, uiLang)");
    // 2026-12-23: la urgencia (withEmergencyCall) envuelve el texto con su guía.
    expect(src).toContain('if (coHit?.kind === "self-harm") coHit = { ...coHit, text: urgent(firstAid ? withFirstAid(coHit.text, firstAid) : coHit.text) };');
    const crisisLine = src.slice(src.indexOf("const crisisLineText ="), src.indexOf("crisisWithoutLine(query, uiLang)"));
    expect(crisisLine).not.toContain("turnIsEmergency");
  });
});
