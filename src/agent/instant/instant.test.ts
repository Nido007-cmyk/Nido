/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las respuestas al momento, palabra por palabra. La tabla
 * (__fixtures__/answers.json) son preguntas hechas a la tablet emulada el
 * 2026-12-22 y la respuesta que se leyó y se dio por buena. Si una frase
 * cambia a propósito, se cambia aquí también, leyéndola.
 */
process.env.TZ = "America/Phoenix";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setPhoneFormat } from "../../utils/phoneFormat";
import { instantAnswer, resetInstant } from "./index";
import { nodeOffset } from "./testkit";
import type { InstantCtx, Lang } from "./text";

const NOW = new Date("2026-12-22T13:10:00Z"); // 6:10 de la mañana en Phoenix
const REGION: Record<Lang, string> = { es: "MX", en: "US", pt: "BR" };
const ctx = (l: Lang, over: Partial<InstantCtx> = {}): InstantCtx => ({ now: NOW, uiLang: l, region: REGION[l], zone: "America/Phoenix", offset: nodeOffset, random: () => 0.42, ...over });
const TABLE = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "answers.json"), "utf8")) as Record<Lang, Array<[string, string, string]>>;

beforeEach(() => {
  resetInstant();
  setPhoneFormat({ region: "MX", clock24: false });
});

for (const l of ["es", "en", "pt"] as const) {
  describe(`preguntas de todos los días (${l})`, () => {
    it.each(TABLE[l])("%s", (question, kind, text) => {
      const hit = instantAnswer(question, ctx(l));
      expect(hit?.kind).toBe(kind);
      expect(hit?.text).toBe(text);
    });
  });
}

describe("lo que no es una pregunta de estas sigue su camino", () => {
  const CALM = [
    "tiempo en familia", "Tempo em família", "What is the Moon?", "temperatura del sol", "¿Cuánto cuesta?", "la ruta mide 3 km",
    "convierte mi idea en un plan", "recuérdame llamar a mamá mañana a las 5", "cuánto falta para que llegues", "háblame de la segunda guerra mundial y sus causas",
    "escribe un correo a mi jefe", "el niño tiene fiebre", "me duele el pecho", "quiero morirme", "mi papá se cayó y no despierta",
    "cuántos dólares son 500 pesos", "resume este texto", "qué opinas del amor", "dame ideas para una fiesta", "ayúdame",
    "my chest hurts", "I have never thought about killing myself", "help me write a letter", "the weather was nice yesterday", "explain gravity",
    "meu filho está com febre", "me ajude com a redação", "o tempo passa rápido",
  ];
  it.each(CALM)("«%s»", (q) => {
    for (const l of ["es", "en", "pt"] as const) expect(instantAnswer(q, ctx(l)), `${l}: ${q}`).toBeNull();
  });
});

describe("azar", () => {
  it("la contraseña trae de todo, sin caracteres que se confunden, y no se queda girando con un azar roto", () => {
    for (const random of [Math.random, () => 0, () => 0.42, () => 0.999999]) {
      const pass = instantAnswer("genera una contraseña de 20 caracteres", ctx("es", { random }))!.text.split("\n")[0];
      expect(pass).toHaveLength(20);
      for (const re of [/[a-z]/, /[A-Z]/, /[2-9]/, /[!#%+\-=?@_]/]) expect(pass).toMatch(re);
      expect(pass).not.toMatch(/[01OlI]/);
    }
  });
  it("sin el generador seguro no inventa una contraseña", () => {
    expect(instantAnswer("genera una contraseña", ctx("es", { random: undefined }))).toBeNull();
  });
  it("dado, moneda y número caen dentro de lo pedido", () => {
    for (let i = 0; i < 200; i++) {
      expect(instantAnswer("tira un dado", ctx("es", { random: Math.random }))!.text).toMatch(/[1-6]/);
      const n = Number(/\d+/.exec(instantAnswer("un número entre 10 y 20", ctx("es", { random: Math.random }))!.text)![0]);
      expect(n).toBeGreaterThanOrEqual(10);
      expect(n).toBeLessThanOrEqual(20);
    }
  });
});

describe("adivinanzas", () => {
  const ask = () => instantAnswer("dime una adivinanza", ctx("es"))!;
  it("«me rindo» da la respuesta", () => {
    ask();
    expect(instantAnswer("me rindo", ctx("es"))?.kind).toBe("riddleReply");
  });
  it("pedir otra cosa con una adivinanza abierta no es fallarla", () => {
    ask();
    expect(instantAnswer("un dato curioso", ctx("es"))?.kind).toBe("fact");
    ask();
    expect(instantAnswer("uma curiosidade", ctx("pt"))?.kind).toBe("fact");
  });
});

describe("la hora se escribe como en el teléfono", () => {
  it("24 horas", () => {
    setPhoneFormat({ region: "ES", clock24: true });
    expect(instantAnswer("qué hora es en Tokio", ctx("es"))!.text).toContain("22:10");
  });
  it("con 12 horas, la una va en singular y sin dos puntos seguidos", () => {
    const at = new Date("2026-12-22T12:05:00Z");
    const t = instantAnswer("qué hora es en Madrid", ctx("es", { now: at }))!.text;
    expect(t).toContain("es la 1:05 p. m.");
    expect(t).not.toContain("..");
  });
});
