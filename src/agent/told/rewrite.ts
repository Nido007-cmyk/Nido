/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * rewrite.ts: «Pasa esta frase al pasado: «Hoy voy al mercado y compro pan»».
 *
 * Solo cambian los verbos, y los verbos son reglas (src/lang). El modelo
 * pequeño cambiaba además la frase («Fue a comprar pan»). Si hay una palabra
 * que puede ser verbo y también otra cosa, o un subjuntivo que arrastra el
 * cambio, null y sigue su camino.
 */
import { attachEs, conjugate, readVerb } from "../../lang/persons";
import { readOrder } from "./quote";
import { genderWord, toPlural, toTu } from "./turn";

type To = { tense: "pres" | "pret" | "fut" | "impf" } | { person: number; poss: [string, string]; me: string; name: string };

const ASK = /^(?:(?:por favor|oye|nido)[,\s]+)*(?:(?:me\s+)?(?:puedes|podrías)\s+)?(?:pas(?:a|ar|ame)|p[aá]same|pon(?:er|me)?|cambi(?:a|ar|ame)|c[aá]mbiame|escrib(?:e|ir)|di|transforma(?:r)?|convierte|convertir)\s+(?:(?:esta|la|esto|est[ae])\s*(?:frase|oración|oracion)?\s*(?:siguiente\s+)?)?(.{2,60}?)\s*:\s*[«"“]?([^»"”]{3,240})[»"”]?[.\s]*$/isu;
const HOW: Array<[RegExp, To]> = [
  [/^(?:al|en|a)\s+(?:tiempo\s+)?(?:pasado|pretérito)(?:\s+simple)?$/iu, { tense: "pret" }],
  [/^(?:al|en|a)\s+(?:tiempo\s+)?(?:pretérito\s+)?imperfecto$/iu, { tense: "impf" }],
  [/^(?:al|en|a)\s+(?:tiempo\s+)?futuro$/iu, { tense: "fut" }],
  [/^(?:al|en|a)\s+(?:tiempo\s+)?presente$/iu, { tense: "pres" }],
];
const PERSONS: Record<string, { person: number; poss: [string, string]; me: string; name: string }> = {
  yo: { person: 0, poss: ["mi", "mis"], me: "me", name: "yo" },
  tú: { person: 1, poss: ["tu", "tus"], me: "te", name: "tú" },
  tu: { person: 1, poss: ["tu", "tus"], me: "te", name: "tú" },
  él: { person: 2, poss: ["su", "sus"], me: "se", name: "él" },
  el: { person: 2, poss: ["su", "sus"], me: "se", name: "él" },
  ella: { person: 2, poss: ["su", "sus"], me: "se", name: "ella" },
  usted: { person: 2, poss: ["su", "sus"], me: "se", name: "usted" },
  nosotros: { person: 3, poss: ["nuestro", "nuestros"], me: "nos", name: "nosotros" },
  nosotras: { person: 3, poss: ["nuestro", "nuestros"], me: "nos", name: "nosotras" },
  ellos: { person: 5, poss: ["su", "sus"], me: "se", name: "ellos" },
  ellas: { person: 5, poss: ["su", "sus"], me: "se", name: "ellas" },
  ustedes: { person: 5, poss: ["su", "sus"], me: "se", name: "ustedes" },
};
const PERSON_ASK = /^(?:de\s+[«"“]?(yo|tú|tu|él|el|ella|nosotr[oa]s|ell[oa]s|usted(?:es)?)[»"”]?\s+)?a\s+[«"“]?(yo|tú|tu|él|el|ella|nosotr[oa]s|ell[oa]s|usted(?:es)?)[»"”]?$/iu;

const DET = /(?<!\p{L})(?:el|la|los|las|un|una|unos|unas|mis?|tus?|sus?|nuestr[oa]s?|este|esta|ese|esa|del|al|de|en|por|para|con|sin|sobre|cada|mucho|mucha|poco|poca|otro|otra|gran|buen|muy|tan|más|menos)\s+$/iu;
/** Palabras que parecen verbo y casi nunca lo son. */
const NOT_VERB = new Set("para como entre sobre cerca nada bajo mañana tarde noche ayer hora junto solo cuenta fuera dentro casa mesa vino mercado pan ella este esta todo mucho poco".split(" "));
/** Estados: en pasado se dicen en imperfecto («tengo hambre» → «tenía hambre»). */
const STATE = /^(?:ser|estar|tener|haber|querer|saber|poder|gustar|vivir|creer|conocer|deber|soler|parecer|necesitar|odiar|amar)$/;
const FINITE = new Set(["pres", "pret", "impf", "fut", "cond"]);

interface Found { at: number; word: string; inf: string; tense: string; person: number }

/** Los verbos de la frase, o null si alguno no se sabe leer. */
function verbs(s: string): Found[] | null {
  const out: Found[] = [];
  let sure: number | null = null;
  for (const m of s.matchAll(/\p{L}+/gu)) {
    const w = m[0].toLowerCase();
    // «y la pinto»: ese «la» es la casa, no un artículo.
    const it = /(?<!\p{L})(?:y|e|o|pero|que|no|ya|me|te|se|nos)\s+(?:lo|la|los|las)\s+$/iu.test(s.slice(0, m.index)) && readVerb(w, "es").some((f) => f.person === sure);
    if (NOT_VERB.has(w) || (!it && DET.test(s.slice(0, m.index))) || (m.index > 0 && m[0] !== w)) continue;
    const all = readVerb(w, "es");
    if (all.length === 0) continue;
    if (/(?<!\p{L})que\s+(?:no\s+)?(?:(?:me|te|se|lo|la|le|nos|los|las|les)\s+)*$/iu.test(s.slice(0, m.index)) && all.some((f) => f.tense === "subj")) return null;
    if (all.every((f) => f.tense === "subj" || f.tense === "subjImpf" || f.tense === "imper")) return null;
    let f = all.filter((x) => FINITE.has(x.tense));
    if (sure !== null && f.some((x) => x.person === sure)) f = f.filter((x) => x.person === sure);
    const said = /(?<!\p{L})(yo|tú|él|ella|usted|nosotr[oa]s|ell[oa]s|ustedes)\s+(?:(?:no|ya|me|te|se|nos|lo|la|los|las|le|les|siempre|nunca|también)\s+)*$/iu.exec(s.slice(0, m.index))?.[1]?.toLowerCase();
    const p = said ? PERSONS[said]?.person : undefined;
    if (p !== undefined && f.some((x) => x.person === p)) f = f.filter((x) => x.person === p);
    const best = f.find((x) => x.tense === "pres") ?? f[0]!;
    out.push({ at: m.index, word: m[0], inf: best.inf, tense: best.tense, person: best.person });
    if (new Set(f.map((x) => x.person)).size === 1) sure = best.person;
  }
  return out;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const like = (from: string, to: string): string => (/^\p{Lu}/u.test(from) ? cap(to) : to);

function apply(s: string, found: Found[], to: (f: Found) => string | null): string | null {
  let out = "";
  let at = 0;
  for (const f of found) {
    const t = to(f);
    if (!t) return null;
    out += s.slice(at, f.at) + like(f.word, t);
    at = f.at + f.word.length;
  }
  return out + s.slice(at);
}

const PAST_DAY = /(?<!\p{L})(?:ayer|anteayer|anoche|antier|pasad[oa]s?|hace\s+(?:un|dos|tres|\p{L}+)\s+(?:días?|semanas?|mes(?:es)?|años?))(?!\p{L})/iu;
const NEXT_DAY = /(?<!\p{L})(?:^mañana|pasado mañana|(?<!(?:la|esta|de la|por la)\s)mañana|próxim[oa]s?|que viene)(?!\p{L})/iu;
/** «¿Cuál es el pasado de «yo traigo»?» */
const TENSE_OF = /^¿?(?:(?:cuál|cual|qué|que)\s+es\s+|cómo\s+es\s+|dime\s+)?el\s+(pasado|pretérito|futuro|presente|imperfecto)\s+de\s+[«"“]([^»"”]{3,80})[»"”]\??[.\s]*$/iu;

/** «Cámbialo a usted: «¿Puedes abrirme? Te espero afuera»». */
function toUsted(text: string): string | null {
  const out = text.replace(/(?<!\p{L})((?:(?:me|te|se|nos|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})/giu, (all, pre: string, v: string, at: number, whole: string) => {
    const w = v.toLowerCase();
    const before = whole.slice(0, at);
    if (!pre && DET.test(before)) return all;
    const f = readVerb(w, "es");
    const you = f.find((x) => x.person === 1 && x.tense !== "imper" && !f.some((y) => y.person === 2 && y.tense === x.tense));
    const kept = pre.replace(/(?<!\p{L})te(?!\p{L})/iu, (x) => like(x, you ? "se" : "le"));
    if (you) return `${kept}${like(v, conjugate(you.inf, you.tense, 2, "es"))}`;
    const starts = /(?:^|[.!?¡¿,:;]\s*|\s(?:y|pero|por favor)\s+)$/u.test(before);
    const order = starts && !pre ? readOrder(w) : null;
    if (order && !order.usted && !(order.clitics.length === 0 && f.some((x) => x.person === 0))) return like(v, attachEs(conjugate(order.inf, "subj", 2, "es"), ...order.clitics.map((c) => (c === "te" ? "se" : c))));
    return `${kept}${v}`;
  });
  const done = out.replace(/(?<!\p{L})contigo(?!\p{L})/giu, (x) => like(x, "con usted")).replace(/(?<!\p{L})(a|para|de|por|sin|en) ti(?!\p{L})/giu, "$1 usted").replace(/(?<!\p{L})tú(?!\p{L})/giu, (x) => like(x, "usted"))
    .replace(/(?<!\p{L})tus(?!\p{L})/giu, (x) => like(x, "sus")).replace(/(?<!\p{L})tu(?!\p{L})/giu, (x) => like(x, "su")).replace(/(?<!\p{L})(\p{L}+[aei]r)te(?!\p{L})/giu, "$1le");
  return done === text || /(?<!\p{L})(?:te|ti|contigo)(?!\p{L})/iu.test(done) ? null : done;
}

export function rewriteAnswer(query: string): string | null {
  const q = query.trim().replace(/\s+/g, " ");
  const pair = genderWord(q);
  if (pair) return pair;
  const of = TENSE_OF.exec(q);
  if (of) return rewriteAnswer(`Pasa al ${of[1]}: «${of[2]}»`);
  const m = ASK.exec(q);
  if (!m) return null;
  const how = m[1]!.trim();
  const s = m[2]!.trim().replace(/[.\s]+$/, "");
  if (/^(?:de\s+[«"“]?tú[»"”]?\s+)?a\s+[«"“]?usted[»"”]?$|^de usted$/iu.test(how)) {
    const u = toUsted(m[2]!.trim());
    return u && (/[.!?]$/.test(u) ? u : `${u}.`);
  }
  if (/^(?:de\s+[«"“]?usted[»"”]?\s+)?a\s+[«"“]?t[uú][»"”]?$/iu.test(how) && (/(?<!\p{L})(?:usted|sus?|le)(?!\p{L})/iu.test(s) || readOrder(s.split(/[\s,]/)[0]!)?.usted)) {
    const u = toTu(m[2]!.trim());
    return u && (/[.!?]$/.test(u) ? u : `${u}.`);
  }
  if (/^(?:al?|en)\s+plural$/iu.test(how)) return /[¿?¡!]/.test(s) ? null : toPlural(s);
  if (s.split(/\s+/).length > 30 || /[¿?¡!]/.test(s)) return null;
  const found = verbs(s);
  if (!found || found.length === 0) return null;

  const tense = HOW.find(([re]) => re.test(how))?.[1];
  if (tense && "tense" in tense) {
    const t = tense.tense;
    // «Ayer fui al cine» en futuro: el «ayer» ya no cuadra.
    if (t === "fut" ? PAST_DAY.test(s) : (t === "pret" || t === "impf") && NEXT_DAY.test(s)) return null;
    const out = apply(s, found, (f) => {
      if (f.tense === t) return null;
      const goal = t === "pret" && STATE.test(f.inf) ? "impf" : t;
      // «va a llover» en pasado: «iba a llover».
      const next = s.slice(f.at + f.word.length);
      return conjugate(f.inf, t === "pret" && f.inf === "ir" && /^\s+a\s+\p{L}+[aei]r(?:me|te|se|lo|la|le|nos|los|las|les)?(?!\p{L})/iu.test(next) ? "impf" : goal, f.person, "es") || null;
    });
    return out && `${cap(out)}.`;
  }

  const p = PERSON_ASK.exec(how);
  if (!p) return null;
  const goal = PERSONS[p[2]!.toLowerCase()]!;
  const main = found[0]!.person;
  const from = p[1] ? PERSONS[p[1].toLowerCase()]! : main === 2 && /(?<!\p{L})usted(?!\p{L})/iu.test(s) ? PERSONS.usted! : main === 5 && /(?<!\p{L})ustedes(?!\p{L})/iu.test(s) ? PERSONS.ustedes! : Object.values(PERSONS).find((x) => x.person === main)!;
  if (!from || from.person === goal.person) return null;
  // «Mi hermana viene el lunes» a tú: quien viene es ella.
  if (!p[1] && (from.person === 2 || from.person === 5) && /^(?:(?:el|la|los|las|mis?|tus?|sus?|un|una|unos|unas|nuestr[oa]s?)\s+\p{Ll}+|\p{Lu}\p{Ll}+\s+(?:y\s+\p{Lu}\p{Ll}+\s+)?(?:(?:no|ya|se|le|lo|la|me)\s+)*\p{Ll}+)/iu.test(s) && DET.test(`${/^\p{L}+/u.exec(s)![0]} `)) return null;
  let out = apply(s, found, (f) => (f.person === from.person ? conjugate(f.inf, f.tense as "pres", goal.person, "es") : f.word));
  if (!out) return null;
  // Los posesivos y los «me» de quien habla cambian con él.
  if (from.person === 2 || from.person === 5) {
    if (/(?<!\p{L})(?:le|les|lo|la|los|las)\s+\p{Ll}+(?:ó|aba|ía|a|e)(?!\p{L})/u.test(out) && /(?<!\p{L})(?:le|les)(?!\p{L})/iu.test(out)) return null;
  }
  const own = (many: boolean): RegExp => new RegExp(`(?<!\\p{L})${from.poss[many ? 1 : 0]}(?=\\s+(\\p{L}+))`, "giu");
  const poss = (many: boolean) => (x: string, noun: string): string => {
    const g = goal.poss[many ? 1 : 0]!;
    const fem = /(?:a|as|ción|dad|tad|madre|mujer)$/iu.test(noun) && !/(?:ma|día|mapa)$/iu.test(noun);
    return like(x, goal.person === 3 && fem ? g.replace(/o(s?)$/, "a$1") : g);
  };
  out = out.replace(own(true), poss(true)).replace(own(false), poss(false));
  // «me levanto» → «se levanta»; «me duele» → «le duele».
  out = out.replace(new RegExp(`(?<!\\p{L})${from.me}\\s+(\\p{L}+)`, "giu"), (x: string, v: string) => {
    const reflexive = readVerb(v, "es").some((f) => f.person === goal.person) && found.some((f) => f.person === from.person && readVerb(v, "es").some((g) => g.inf === f.inf));
    const to = reflexive ? goal.me : goal.person === 2 ? "le" : goal.person === 5 ? "les" : goal.me;
    return like(x, `${to} ${v}`);
  });
  const subject = new RegExp(`(?<!\\p{L})${from.name === "él" || from.name === "ella" ? "(?:él|ella)" : from.name}(?!\\p{L})`, "giu");
  out = subject.test(out) ? out.replace(subject, (x) => like(x, goal.name)) : goal.person === 2 || goal.person === 5 ? `${goal.name} ${out.charAt(0).toLowerCase()}${out.slice(1)}` : out;
  return `${cap(out)}.`;
}
