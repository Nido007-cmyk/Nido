/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pronunciación del portugués de Brasil para la voz Kokoro: de una
 * palabra escrita a sus fonemas.
 *
 * Reglas del habla brasileña común: vocales nasales («mão», «bem»,
 * «tempo»), la «e» y la «o» finales sin acento suenan /i/ y /u/, la «t»
 * y la «d» delante de /i/ suenan «tch» y «dj» («noite», «cidade»), la
 * «l» al final de sílaba suena /w/ («Brasil»), la «s» entre vocales
 * suena /z/, «lh», «nh» y «ch» tienen su sonido propio y la «r» fuerte
 * (al empezar palabra, «rr», tras n, l, s) suena aspirada.
 *
 * El acento va por la tilde (á, é, ê, ó, ô, í, ú, ã, õ) o por la norma:
 * llana si acaba en a, e, o (con s), am, em o ens; aguda si no.
 * La salida usa los símbolos de espeak-ng que el modelo aprendió.
 */

type V = "a" | "e" | "i" | "o" | "u";
type Unit =
  | { kind: "C"; p: string }
  | { kind: "V"; v: V; mark: "acute" | "circ" | "tilde" | null; nasal: boolean };

const VOWEL_MAP: Record<string, { v: V; mark: "acute" | "circ" | "tilde" | null }> = {
  a: { v: "a", mark: null }, e: { v: "e", mark: null }, i: { v: "i", mark: null }, o: { v: "o", mark: null }, u: { v: "u", mark: null },
  á: { v: "a", mark: "acute" }, é: { v: "e", mark: "acute" }, í: { v: "i", mark: "acute" }, ó: { v: "o", mark: "acute" }, ú: { v: "u", mark: "acute" },
  â: { v: "a", mark: "circ" }, ê: { v: "e", mark: "circ" }, ô: { v: "o", mark: "circ" },
  ã: { v: "a", mark: "tilde" }, õ: { v: "o", mark: "tilde" }, à: { v: "a", mark: null }, ü: { v: "u", mark: null },
};
const isVowelLetter = (c: string | undefined) => c !== undefined && c in VOWEL_MAP;
const FRONT = new Set(["e", "i", "é", "ê", "í"]);

/** Palabras sin acento propio dentro de la frase. */
const UNSTRESSED = new Set([
  "o", "a", "os", "as", "de", "do", "da", "dos", "das", "em", "no", "na", "nos", "nas", "e", "que", "se",
  "me", "te", "lhe", "por", "com", "para", "pra", "ao", "aos", "um", "uns", "mas", "nem", "ou",
]);

/** Palabras donde la «x» no suena «ch». */
const X_EXCEPTIONS: Array<[RegExp, string]> = [
  [/^(t[aá]xi|t[oó]xic|fix|sex|complex|reflex|anex|f[eê]nix|l[eé]xic|ox[ií]g|nex)/, "ks"],
  [/^(m[aá]xim|pr[oó]xim|aux[ií]li|trouxe|sintax)/, "s"],
];

function toUnits(word: string): Unit[] {
  const w = word;
  const units: Unit[] = [];
  let xSound: string | null = null;
  for (const [re, snd] of X_EXCEPTIONS) if (re.test(w)) xSound = snd;
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const next = w[i + 1];
    const prev = i > 0 ? w[i - 1] : undefined;
    const vm = VOWEL_MAP[c];
    if (vm) {
      const last = units[units.length - 1];
      if (last?.kind === "V" && last.mark === "tilde" && (vm.v === "o" || vm.v === "e") && vm.mark === null) {
        // «ão», «ãe», «õe»: la segunda vocal es una semivocal nasal.
        units.push({ kind: "V", v: vm.v === "o" ? "u" : "i", mark: null, nasal: true });
        continue;
      }
      units.push({ kind: "V", v: vm.v, mark: vm.mark, nasal: vm.mark === "tilde" });
      continue;
    }
    switch (c) {
      case "c":
        if (next === "h") {
          units.push({ kind: "C", p: "ʃ" });
          i++;
        } else if (next !== undefined && FRONT.has(next)) units.push({ kind: "C", p: "s" });
        else units.push({ kind: "C", p: "k" });
        break;
      case "ç":
        units.push({ kind: "C", p: "s" });
        break;
      case "q":
        units.push({ kind: "C", p: "k" });
        if (next === "u") {
          // «que», «qui»: la u no suena; «qua», «quo»: suena /w/.
          if (w[i + 2] !== undefined && FRONT.has(w[i + 2])) i++;
          else {
            units.push({ kind: "C", p: "w" });
            i++;
          }
        }
        break;
      case "g":
        if (next !== undefined && FRONT.has(next)) units.push({ kind: "C", p: "ʒ" });
        else {
          units.push({ kind: "C", p: "ɡ" });
          if (next === "u" && w[i + 2] !== undefined && FRONT.has(w[i + 2])) i++;
        }
        break;
      case "j":
        units.push({ kind: "C", p: "ʒ" });
        break;
      case "h":
        break;
      case "l":
        if (next === "h") {
          units.push({ kind: "C", p: "ʎ" });
          i++;
        } else if (!isVowelLetter(next)) units.push({ kind: "C", p: "w" });
        else units.push({ kind: "C", p: "l" });
        break;
      case "n":
      case "m":
        if (c === "n" && next === "h") {
          units.push({ kind: "C", p: "ɲ" });
          i++;
        } else if (!isVowelLetter(next) && i > 0 && isVowelLetter(prev)) {
          // m o n al cerrar sílaba: la vocal de antes se vuelve nasal.
          const last = units[units.length - 1];
          if (last?.kind === "V") last.nasal = true;
          // «-am», «-em» finales: la nasal se oye como diptongo.
          if (next === undefined && (last as { v?: V })?.v === "e") units.push({ kind: "V", v: "i", mark: null, nasal: true });
          else if (next === undefined && c === "m" && (last as { v?: V })?.v === "a" && units.length > 1)
            units.push({ kind: "V", v: "u", mark: null, nasal: true });
          else if (next === "s" && w[i + 2] === undefined && (last as { v?: V })?.v === "e")
            units.push({ kind: "V", v: "i", mark: null, nasal: true });
        } else units.push({ kind: "C", p: c });
        break;
      case "r":
        if (next === "r") {
          units.push({ kind: "C", p: "x" });
          i++;
        } else if (prev === undefined || prev === "n" || prev === "l" || prev === "s") units.push({ kind: "C", p: "x" });
        else units.push({ kind: "C", p: "ɾ" });
        break;
      case "s":
        if (next === "s") {
          units.push({ kind: "C", p: "s" });
          i++;
        } else if (next === "c" && w[i + 2] !== undefined && FRONT.has(w[i + 2])) {
          units.push({ kind: "C", p: "s" });
          i++;
        } else if (prev !== undefined && isVowelLetter(prev) && isVowelLetter(next)) units.push({ kind: "C", p: "z" });
        else units.push({ kind: "C", p: "s" });
        break;
      case "z":
        units.push({ kind: "C", p: next === undefined ? "s" : "z" });
        break;
      case "x":
        if (xSound === "ks") {
          units.push({ kind: "C", p: "k" });
          units.push({ kind: "C", p: "s" });
        } else if (xSound === "s") units.push({ kind: "C", p: "s" });
        else if (i === 1 && prev === "e" && isVowelLetter(next)) units.push({ kind: "C", p: "z" });
        else if (i === 1 && prev === "e") units.push({ kind: "C", p: "s" });
        else units.push({ kind: "C", p: "ʃ" });
        break;
      case "y":
        units.push({ kind: "V", v: "i", mark: null, nasal: false });
        break;
      case "w":
        units.push({ kind: "C", p: "w" });
        break;
      case "b":
      case "d":
      case "f":
      case "k":
      case "p":
      case "t":
      case "v":
        units.push({ kind: "C", p: c });
        break;
      default:
        if (/\p{L}/u.test(c)) units.push({ kind: "C", p: c });
    }
  }
  return units;
}

interface Nucleus {
  idx: number[];
  peak: number;
}

const isStrong = (u: Unit) => u.kind === "V" && (u.v === "a" || u.v === "e" || u.v === "o" || u.mark !== null);

function nuclei(units: Unit[]): Nucleus[] {
  const out: Nucleus[] = [];
  let cur: number[] = [];
  const flush = () => {
    if (cur.length === 0) return;
    const peak = cur.find((k) => isStrong(units[k])) ?? cur[0];
    out.push({ idx: cur, peak });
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
      const weakAccented = (x: Unit) => x.kind === "V" && x.mark === "acute" && (x.v === "i" || x.v === "u");
      // En portugués solo se juntan los diptongos que caen (ai, ei, oi,
      // au, eu, ou, iu): una vocal fuerte tras otra vocal abre sílaba
      // («rio» ri-o, «dia» di-a, «pessoa» pes-so-a).
      if (isStrong(u) || weakAccented(last)) flush();
    }
    cur.push(k);
  }
  flush();
  return out;
}

function stressedNucleus(word: string, units: Unit[], ns: Nucleus[]): number {
  const byMark = (m: "acute" | "circ" | "tilde") =>
    ns.findIndex((n) => n.idx.some((k) => (units[k] as { mark?: string }).mark === m));
  const acute = byMark("acute");
  if (acute >= 0) return acute;
  const circ = byMark("circ");
  if (circ >= 0) return circ;
  const tilde = byMark("tilde");
  if (tilde >= 0) return tilde;
  if (ns.length <= 1) return 0;
  // Llana si acaba en a, e, o (con s), am, em, ens; aguda si no.
  return /([aeo]s?|am|em|ens)$/.test(word) ? ns.length - 2 : ns.length - 1;
}

const NASAL: Record<V, string> = { a: "ɐ̃", e: "ẽ", i: "ĩ", o: "õ", u: "ũ" };

/** Una palabra → fonemas de Kokoro (portugués de Brasil). */
export function portugueseWordToPhonemes(raw: string): string {
  const word = raw.toLowerCase().replace(/['’]/g, "");
  if (!word) return "";
  const units = toUnits(word);
  const ns = nuclei(units);
  if (ns.length === 0) return units.map((u) => (u.kind === "C" ? u.p : u.v)).join("");
  const stressed = UNSTRESSED.has(word) ? -1 : stressedNucleus(word, units, ns);
  const lastNucleus = ns.length - 1;
  // Cada vocal a su sonido.
  const sounds: string[] = units.map(() => "");
  ns.forEach((n, ni) => {
    for (const k of n.idx) {
      const u = units[k] as Extract<Unit, { kind: "V" }>;
      const isPeak = k === n.peak;
      if (!isPeak && (u.v === "i" || u.v === "u")) {
        sounds[k] = u.nasal ? (u.v === "i" ? "ɪ̃" : "ʊ̃") : u.v === "i" ? "j" : "w";
        continue;
      }
      let s: string;
      if (u.nasal) s = NASAL[u.v];
      else if (ni === stressed) {
        s = u.mark === "acute" && u.v === "e" ? "ɛ" : u.mark === "acute" && u.v === "o" ? "ɔ" : u.v;
      } else if (ni === lastNucleus && ni !== stressed) {
        // Final sin acento: a → ɐ, e → i, o → u.
        s = u.v === "a" ? "ɐ" : u.v === "e" ? "i" : u.v === "o" ? "ʊ" : u.v;
      } else s = u.v;
      sounds[k] = ni === stressed && isPeak ? `ˈ${s}` : s;
    }
    // «ou» suena /o/ en Brasil («sou», «outro»).
    if (n.idx.length === 2) {
      const [a, b] = n.idx;
      const ua = units[a] as Extract<Unit, { kind: "V" }>;
      const ub = units[b] as Extract<Unit, { kind: "V" }>;
      if (ua.v === "o" && ub.v === "u" && !ua.nasal && !ub.nasal && b === a + 1) sounds[b] = "-";
    }
  });
  let out = "";
  for (let k = 0; k < units.length; k++) {
    const u = units[k];
    if (u.kind === "V") {
      if (sounds[k] !== "-") out += sounds[k];
      continue;
    }
    // t y d delante de /i/ suenan «tch» y «dj».
    const nextSound = units[k + 1]?.kind === "V" ? sounds[k + 1].replace("ˈ", "") : "";
    const beforeI = nextSound.startsWith("i") || nextSound.startsWith("j");
    if (u.p === "t" && beforeI) out += "ʧ";
    else if (u.p === "d" && beforeI) out += "ʤ";
    else out += u.p;
  }
  return out;
}
