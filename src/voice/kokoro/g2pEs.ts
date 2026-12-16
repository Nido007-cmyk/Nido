/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pronunciación del español para la voz Kokoro: de una palabra escrita
 * a sus fonemas, con las reglas del español de América (seseo: «z» y
 * «ce», «ci» suenan /s/; yeísmo: «ll» y «y» suenan igual).
 *
 * El español se escribe casi como se pronuncia, así que unas reglas
 * bastan: las letras que cambian según la vecina (c, g, r, y, x), las
 * consonantes suaves entre vocales (b, d, g se relajan), la «n» que se
 * acomoda a la consonante que sigue y el acento según la norma escrita
 * (tilde, o llana si acaba en vocal, n o s; aguda si no).
 *
 * La salida usa los símbolos que el modelo aprendió para el español
 * (los de espeak-ng, con la marca de acento delante de la vocal):
 * «hola, ¿cómo estás?» → «ˈola, kˈomo estˈas?».
 */

type Unit =
  | { kind: "C"; p: string }
  | { kind: "V"; v: "a" | "e" | "i" | "o" | "u"; accent: boolean; diaeresis?: boolean };

const ACCENTED: Record<string, "a" | "e" | "i" | "o" | "u"> = { á: "a", é: "e", í: "i", ó: "o", ú: "u" };
const PLAIN_VOWELS = new Set(["a", "e", "i", "o", "u"]);
const FRONT = new Set(["e", "i", "é", "í"]);
const isVowelLetter = (c: string | undefined) => c !== undefined && (PLAIN_VOWELS.has(c) || c in ACCENTED || c === "ü");

/** Palabras que se dicen sin acento propio dentro de la frase. */
const UNSTRESSED = new Set([
  "el", "la", "los", "las", "lo", "le", "les", "un", "de", "del", "al", "a", "en", "con", "por", "para",
  "sin", "y", "e", "o", "u", "ni", "que", "se", "me", "te", "nos", "os", "su", "sus", "mi", "mis", "tu",
  "tus", "si", "como", "cuando", "donde", "mas", "pero",
]);

/** Palabras donde la «x» suena como «j». */
const X_AS_J = /^(m[eé]xic|oaxac|texas|xalap|xavier)/;

function toUnits(word: string): Unit[] {
  const w = word;
  const units: Unit[] = [];
  const xAsJ = X_AS_J.test(w);
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const next = w[i + 1];
    const prev = i > 0 ? w[i - 1] : undefined;
    if (c in ACCENTED) {
      units.push({ kind: "V", v: ACCENTED[c], accent: true });
      continue;
    }
    if (PLAIN_VOWELS.has(c)) {
      units.push({ kind: "V", v: c as "a" | "e" | "i" | "o" | "u", accent: false });
      continue;
    }
    switch (c) {
      case "ü":
        units.push({ kind: "V", v: "u", accent: false, diaeresis: true });
        break;
      case "c":
        if (next === "h") {
          units.push({ kind: "C", p: "ʧ" });
          i++;
        } else if (next !== undefined && FRONT.has(next)) units.push({ kind: "C", p: "s" });
        else units.push({ kind: "C", p: "k" });
        break;
      case "q":
        units.push({ kind: "C", p: "k" });
        if (next === "u") i++;
        break;
      case "g":
        if (next !== undefined && FRONT.has(next)) units.push({ kind: "C", p: "x" });
        else {
          units.push({ kind: "C", p: "G" });
          if (next === "u" && w[i + 2] !== undefined && FRONT.has(w[i + 2])) i++;
        }
        break;
      case "j":
        units.push({ kind: "C", p: "x" });
        break;
      case "h":
        break;
      case "l":
        if (next === "l") {
          units.push({ kind: "C", p: "ʝ" });
          i++;
        } else units.push({ kind: "C", p: "l" });
        break;
      case "y":
        if (isVowelLetter(next)) units.push({ kind: "C", p: "ʝ" });
        else units.push({ kind: "V", v: "i", accent: false });
        break;
      case "ñ":
        units.push({ kind: "C", p: "ɲ" });
        break;
      case "r":
        if (next === "r") {
          units.push({ kind: "C", p: "r" });
          i++;
        } else if (prev === undefined || prev === "n" || prev === "l" || prev === "s") units.push({ kind: "C", p: "r" });
        else units.push({ kind: "C", p: "ɾ" });
        break;
      case "z":
        units.push({ kind: "C", p: "s" });
        break;
      case "x":
        if (xAsJ) units.push({ kind: "C", p: "x" });
        else if (prev === undefined) units.push({ kind: "C", p: "s" });
        else {
          units.push({ kind: "C", p: "k" });
          units.push({ kind: "C", p: "s" });
        }
        break;
      case "v":
      case "b":
        units.push({ kind: "C", p: "B" });
        break;
      case "d":
        units.push({ kind: "C", p: "D" });
        break;
      case "w":
        units.push({ kind: "C", p: "w" });
        break;
      case "k":
      case "f":
      case "m":
      case "n":
      case "p":
      case "s":
      case "t":
        units.push({ kind: "C", p: c });
        break;
      default:
        // Letras de otros alfabetos: se intenta con la letra tal cual.
        if (/\p{L}/u.test(c)) units.push({ kind: "C", p: c });
    }
  }
  return units;
}

/** Las consonantes que cambian según lo que tienen al lado. */
function applyAllophones(units: Unit[]): void {
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.kind !== "C") continue;
    const prev = i > 0 ? units[i - 1] : undefined;
    const prevP = prev?.kind === "C" ? prev.p : undefined;
    const next = units[i + 1];
    const nextP = next?.kind === "C" ? next.p : undefined;
    const nasal = prevP === "m" || prevP === "n" || prevP === "ŋ";
    if (u.p === "B") u.p = i === 0 || nasal ? "b" : "β";
    else if (u.p === "D") u.p = i === 0 || nasal || prevP === "l" ? "d" : "ð";
    else if (u.p === "G") u.p = i === 0 || nasal ? "ɡ" : "ɣ";
    else if (u.p === "n" && nextP !== undefined) {
      if (nextP === "B" || nextP === "b" || nextP === "p" || nextP === "m") u.p = "m";
      else if (nextP === "k" || nextP === "G" || nextP === "ɡ" || nextP === "x") u.p = "ŋ";
    }
  }
}

interface Nucleus {
  /** Índices (en `units`) de las vocales del núcleo. */
  idx: number[];
  /** La vocal que lleva el peso del núcleo. */
  peak: number;
  accent: boolean;
}

const strong = (u: Unit) => u.kind === "V" && (u.v === "a" || u.v === "e" || u.v === "o" || u.accent);

/** Agrupa las vocales en sílabas: diptongos juntos, hiatos separados. */
function nuclei(units: Unit[]): Nucleus[] {
  const out: Nucleus[] = [];
  let cur: number[] = [];
  const flush = () => {
    if (cur.length === 0) return;
    const peakIdx = cur.find((k) => strong(units[k])) ?? cur[cur.length - 1];
    out.push({ idx: cur, peak: peakIdx, accent: cur.some((k) => (units[k] as { accent?: boolean }).accent) });
    cur = [];
  };
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (u.kind !== "V") {
      flush();
      continue;
    }
    if (cur.length > 0) {
      const last = units[cur[cur.length - 1]];
      // Dos vocales fuertes seguidas, o una débil con tilde: hiato.
      if ((strong(last) && strong(u)) || (u.kind === "V" && u.accent && (u.v === "i" || u.v === "u")) ||
        (last.kind === "V" && last.accent && (last.v === "i" || last.v === "u"))) {
        flush();
      }
    }
    cur.push(k);
  }
  flush();
  return out;
}

/** ¿Qué sílaba lleva el acento? (índice en la lista de núcleos) */
function stressedNucleus(word: string, ns: Nucleus[]): number {
  const marked = ns.findIndex((n) => n.accent);
  if (marked >= 0) return marked;
  if (ns.length <= 1) return 0;
  const last = word[word.length - 1];
  return isVowelLetter(last) || last === "n" || last === "s" ? ns.length - 2 : ns.length - 1;
}

/** Una palabra en minúsculas → fonemas de Kokoro. */
export function spanishWordToPhonemes(raw: string): string {
  const word = raw.toLowerCase().replace(/['’]/g, "");
  if (!word) return "";
  if (word === "y") return "i";
  const units = toUnits(word);
  applyAllophones(units);
  const ns = nuclei(units);
  if (ns.length === 0) return units.map((u) => (u.kind === "C" ? u.p : u.v)).join("");
  const stressed = UNSTRESSED.has(word) ? -1 : stressedNucleus(word, ns);
  const peakOf = new Map<number, { stressed: boolean; peak: boolean }>();
  ns.forEach((n, ni) => {
    for (const k of n.idx) peakOf.set(k, { stressed: ni === stressed, peak: k === n.peak });
  });
  let out = "";
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (u.kind === "C") {
      out += u.p;
      continue;
    }
    const info = peakOf.get(k)!;
    if (!info.peak && (u.v === "i" || u.v === "u")) {
      // Vocal débil pegada a otra: antes del núcleo es una «y» o «w»
      // breve («bueno» bwˈeno); después, una i o u relajada («aire» ˈaiɾe).
      const beforePeak = ns.some((n) => n.idx.includes(k) && n.idx.indexOf(k) < n.idx.indexOf(n.peak));
      out += beforePeak ? (u.v === "i" ? "j" : "w") : u.v;
      continue;
    }
    out += info.stressed && info.peak ? `ˈ${u.v}` : u.v;
  }
  return out;
}
