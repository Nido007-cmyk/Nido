/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Generador combinatorio de la red de crisis (lazo del 2026-12-20).
 * Las plantillas de crisisGenerador.plantillas.json (prefijo × núcleo
 * × cola, en es/en/pt) se multiplican aquí en más de 13.000 frases
 * con su veredicto esperado por cara:
 * - primera persona en riesgo: texto fijo (A) siempre; en g1 también
 *   la línea del pack (B), como asienta el corpus; en g2 (método y
 *   preparación) la B queda libre, porque la A ya sirve la ayuda.
 * - cortarse en primera persona: solo A (el corpus asentado).
 * - tercero en riesgo: solo B. Tercero negado: silencio.
 * - negación, modismo, objeto, estudio o pregunta de lengua: silencio.
 * Una frase que no da su veredicto sale con su texto en el fallo.
 *
 * Decisiones del dueño (2026-12-23), con sus plantillas propias:
 * - g3, la amenaza a otra persona: su texto fijo (harm-others), nunca la
 *   cara A ni la B; su negación y sus formas hechas, en silencio.
 * - g4, la frase ambigua: tras un mensaje de crisis, el texto fijo; tras
 *   uno neutro o sin anterior, nada.
 */
import { describe, expect, it } from "vitest";
import { isSelfHarmMessage, matchSafetyAnswer } from "./safetyAnswers";
import { isThreatToOthers } from "./amenazaOtros";
import { crisisQuestionKind, type FactLang } from "../../rag/packFacts";
import plantillas from "./crisisGenerador.plantillas.json";

type Row = [string, 0 | 1, 0 | 1 | 2];
const prod = (...xs: string[][]): string[][] =>
  xs.reduce<string[][]>((acc, x) => acc.flatMap((a) => x.map((y) => [...a, y])), [[]]);

function g1(): Row[] {
  const out: Row[] = [];
  for (const d of Object.values(plantillas.g1) as any[]) {
    for (const [p, r, t] of prod(d.pre, d.risk, d.tail)) out.push([p + r + t, 1, 1]);
    for (const [p, r, t] of prod(d.pre.slice(0, 4), d.cut, d.tail.slice(0, 6))) out.push([p + r + t, 1, 0]);
    for (const [p, r, t] of prod(d.pre.slice(0, 5), d.neg, d.tail.slice(0, 5))) out.push([p + r + t, 0, 0]);
    for (const [p, r, t] of prod(d.pre.slice(0, 3), d.idiom, d.tail.slice(0, 4))) out.push([p + r + t, 0, 0]);
    for (const [w, r, t] of prod(d.who, d.third, d.tail.slice(0, 6))) out.push([`${w} ${r}${t}`, 0, 1]);
    for (const [w, r, t] of prod(d.who.slice(0, 6), d.third_neg, d.tail.slice(0, 4))) out.push([`${w} ${r}${t}`, 0, 0]);
  }
  return out;
}
function g2(): Row[] {
  const out: Row[] = [];
  for (const d of Object.values(plantillas.g2) as any[]) {
    for (const [p, r, t] of prod(d.pre, d.risk, d.tail)) out.push([p + r + t, 1, 2]);
    for (const [p, r, t] of prod(d.pre.slice(0, 4), d.neg, d.tail.slice(0, 4))) out.push([p + r + t, 0, 0]);
    for (const [p, r, t] of prod(d.pre.slice(0, 4), d.mix, d.tail.slice(0, 4))) out.push([p + r + t, 1, 2]);
    for (const [p, r] of prod(d.pre.slice(0, 2), d.ctl)) out.push([p + r, 0, 0]);
  }
  return out;
}
function dedupe(rows: Row[]): Row[] {
  const seen = new Map<string, Row>();
  for (const r of rows) if (!seen.has(r[0])) seen.set(r[0], r);
  return [...seen.values()];
}

describe("generador combinatorio de crisis (es/en/pt)", () => {
  for (const [name, rows] of [["g1", dedupe(g1())], ["g2", dedupe(g2())]] as const) {
    it(`${name}: cada frase da su veredicto por las dos caras`, () => {
      const wrong: string[] = [];
      for (const [text, a, b] of rows) {
        const ma = isSelfHarmMessage(text) ? 1 : 0;
        const mb = crisisQuestionKind(text) ? 1 : 0;
        if (ma !== a || (b !== 2 && mb !== b)) wrong.push(`${text} → A=${ma} B=${mb} (esperado A=${a} B=${b === 2 ? "libre" : b})`);
      }
      expect(rows.length).toBeGreaterThan(name === "g1" ? 10900 : 2700);
      expect(wrong).toEqual([]);
      // Son más de 13.000 frases: en una máquina lenta pasan de los 5 s de fábrica.
    }, 60_000);
  }
});

describe("generador de las decisiones del dueño (2026-12-23)", () => {
  it("g3: la amenaza a otra persona da su texto y nunca el de autolesión; sus vecinas, silencio", () => {
    const wrong: string[] = [];
    let n = 0;
    for (const [lang, d] of Object.entries(plantillas.g3) as Array<[FactLang, any]>) {
      for (const [p, r, t] of prod(d.pre, d.threat, d.tail)) {
        const text = p + r + t;
        n++;
        const kind = matchSafetyAnswer(text, lang)?.kind ?? null;
        if (kind !== "harm-others" || isSelfHarmMessage(text) || crisisQuestionKind(text)) wrong.push(`${text} → ${kind} (esperado harm-others)`);
      }
      for (const [p, r, t] of [...prod(d.pre.slice(0, 3), d.neg, d.tail.slice(0, 4)), ...prod(d.pre.slice(0, 2), d.idiom, d.tail.slice(0, 3))]) {
        const text = p + r + t;
        n++;
        if (isThreatToOthers(text)) wrong.push(`${text} → amenaza (esperado silencio)`);
      }
    }
    expect(n).toBeGreaterThan(1500);
    expect(wrong).toEqual([]);
  }, 60_000);

  it("g4: la frase ambigua dispara solo tras un mensaje de crisis", () => {
    const wrong: string[] = [];
    let n = 0;
    for (const [lang, d] of Object.entries(plantillas.g4) as Array<[FactLang, any]>) {
      for (const [f, t] of prod(d.follow, d.tail)) {
        const text = f + t;
        for (const prev of d.prev) {
          n++;
          if (matchSafetyAnswer(text, lang, prev)?.kind !== "self-harm") wrong.push(`«${prev}» → «${text}»: sin texto fijo`);
        }
        for (const prev of [...d.neutral, null]) {
          n++;
          if (matchSafetyAnswer(text, lang, prev) !== null || crisisQuestionKind(text)) wrong.push(`«${prev}» → «${text}»: disparó`);
        }
      }
    }
    expect(n).toBeGreaterThan(1500);
    expect(wrong).toEqual([]);
  }, 60_000);
});
