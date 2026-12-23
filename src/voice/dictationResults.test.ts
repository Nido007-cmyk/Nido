/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * eval/dictation/results.json es la medición de lo que la app lleva puesto, no de
 * otra cosa: misma guía, mismos modelos y el ancho que mejor salió. Los errores se
 * vuelven a contar aquí desde lo que se dijo y lo que se escribió.
 *
 * El error es el de palabras (WER): de cada cien palabras dichas, cuántas salen
 * mal (cambiadas, de menos o de más).
 */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MODEL_CATALOG } from "../models/manifest";
import { WHISPER_BEAM, WHISPER_GUIDE } from "./whisperDictation";

type Lang = "es" | "en" | "pt";
interface Run {
  lang: Lang;
  set: "personas" | "frases a NIDO";
  model: string;
  guide: boolean;
  beam: number;
  wer: number;
  words: number;
  recordings: number;
  exact: number;
  rows: Array<{ file: string; said: string; heard: string }>;
}
const results = JSON.parse(readFileSync("eval/dictation/results.json", "utf8")) as { modelRevision: string; guide: Record<Lang, string>; results: Run[] };
const phrases = JSON.parse(readFileSync("eval/dictation/phrases.json", "utf8")) as Record<Lang, { phrases: string[]; same: Array<[string, string]> }>;
const script = readFileSync("scripts/dictation-bench.py", "utf8");
const LANGS: Lang[] = ["es", "en", "pt"];
const run = (lang: Lang, set: Run["set"], model: string, guide: boolean, beam: number) =>
  results.results.find((r) => r.lang === lang && r.set === set && r.model === model && r.guide === guide && r.beam === beam)!;

/** Como words() del script: sin mayúsculas ni puntuación, y «cinco» es «5». */
function words(s: string, lang: Lang): string[] {
  let t = ` ${s.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}_\s]/gu, " ").split(/\s+/).filter(Boolean).join(" ")} `;
  for (const [a, b] of phrases[lang].same) t = t.split(` ${a} `).join(` ${b} `);
  return t.split(/\s+/).filter(Boolean);
}
function distance(a: string[], b: string[]): number {
  let d = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(d[j] + 1, next[j - 1] + 1, d[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    d = next;
  }
  return d[b.length];
}

describe("la medición del dictado", () => {
  it("se hizo con la frase guía y el modelo que lleva la app", () => {
    expect(results.guide).toEqual(WHISPER_GUIDE);
    const sha = MODEL_CATALOG.find((m) => m.id === "whisper-base")!.sha256;
    expect(script).toContain(`"base": ("ggml-base.bin", "${sha}")`);
    expect(script).toContain(`MODEL_REV = "${results.modelRevision}"`);
    const precise = MODEL_CATALOG.find((m) => m.id === "whisper-small-q5")!;
    expect(script).toContain(`"small-q5_1": ("ggml-small-q5_1.bin", "${precise.sha256}")`);
    expect(precise.revision).toBe(results.modelRevision);
  });

  it("están los tres idiomas, con gente y con frases a NIDO, y las cuentas salen", () => {
    expect(results.results).toHaveLength(30);
    for (const r of results.results) {
      const pairs = r.rows.map((x) => [words(x.said, r.lang), words(x.heard, r.lang)] as const);
      const total = pairs.reduce((n, [s]) => n + s.length, 0);
      const wrong = pairs.reduce((n, [s, h]) => n + distance(s, h), 0);
      const name = `${r.lang} ${r.set} ${r.model} ${r.beam}`;
      expect(r.recordings, name).toBe(r.set === "personas" ? 40 : 120);
      expect(r.rows, name).toHaveLength(r.recordings);
      expect(total, name).toBe(r.words);
      expect((100 * wrong) / total, name).toBeCloseTo(r.wer, 0);
      expect(pairs.filter(([s, h]) => distance(s, h) === 0).length, name).toBe(r.exact);
    }
  });

  it("la app usa en cada idioma el ancho que menos se equivoca con las frases a NIDO", () => {
    for (const lang of LANGS) {
      const wer = (beam: number) => run(lang, "frases a NIDO", "base", true, beam).wer;
      expect(wer(WHISPER_BEAM[lang]), lang).toBe(Math.min(wer(1), wer(5)));
    }
  });

<<<<<<< HEAD
  it("el preciso se equivoca menos que el normal en los tres idiomas, con gente y con frases a NIDO", () => {
    for (const lang of LANGS)
      for (const set of ["personas", "frases a NIDO"] as const)
        expect(run(lang, set, "small-q5_1", true, WHISPER_BEAM[lang]).wer, `${lang} ${set}`).toBeLessThan(run(lang, set, "base", true, WHISPER_BEAM[lang]).wer);
=======
  // Las mismas grabaciones, puestas en el fichero que la app acaba de grabar y
  // leídas del cuadro de texto, en una tablet emulada.
  it.each(readdirSync("eval/dictation").filter((f) => f.startsWith("in-app-")))("dentro de la app escribe lo mismo que fuera: %s", (file) => {
    const inApp = JSON.parse(readFileSync(`eval/dictation/${file}`, "utf8")) as { model: string; results: Array<{ lang: Lang; set: Run["set"]; beam: number; wer: number; outsideWer: number; words: number; recordings: number; sameText: number; rows: Array<{ file: string; said: string; app: string }> }> };
    expect(inApp.results).toHaveLength(6);
    for (const r of inApp.results) {
      const name = `${r.lang} ${r.set}`;
      const outside = new Map(run(r.lang, r.set, inApp.model, true, r.beam).rows.map((x) => [x.file, x.heard]));
      const count = (text: (x: { file: string; app: string }) => string) => r.rows.reduce((n, x) => n + distance(words(x.said, r.lang), words(text(x), r.lang)), 0);
      const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}_]+/gu, " ").trim();
      expect(r.beam, name).toBe(WHISPER_BEAM[r.lang]);
      expect(r.rows, name).toHaveLength(40);
      expect(r.recordings, name).toBe(40);
      expect((100 * count((x) => x.app)) / r.words, name).toBeCloseTo(r.wer, 0);
      expect((100 * count((x) => outside.get(x.file)!)) / r.words, name).toBeCloseTo(r.outsideWer, 0);
      expect(r.rows.filter((x) => plain(x.app) === plain(outside.get(x.file)!)).length, name).toBe(r.sameText);
      expect(r.sameText, name).toBeGreaterThanOrEqual(35);
    }
>>>>>>> origin/voz/dictado-mas-preciso
  });

  it("la guía ayuda en los tres", () => {
    for (const lang of LANGS) {
      expect(run(lang, "frases a NIDO", "base", true, 1).wer, lang).toBeLessThan(run(lang, "frases a NIDO", "base", false, 1).wer);
    }
  });
});
