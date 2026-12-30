/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Conjuga el verbo poder en subjuntivo», «what's the past tense of buy?»,
 * «qual é o particípio de escrever?».
 *
 * Medido el 2026-12-29 con los modelos de la app: conjugando, Qwen 1.5B
 * acertó 5 de 21 en español y Qwen 0.5B, 2 de 21. Los verbos son reglas y una
 * lista de irregulares, así que se contestan con src/lang y sin modelo.
 *
 * Como en el resto de la carpeta, la regla casa el mensaje COMPLETO: cada
 * palabra tiene que ser de la pregunta, un tiempo, una persona o un verbo de
 * la lista. De un verbo que no está, null, y sigue su camino.
 */
import { attachEs } from "../../lang/persons";
import { conjugateEn, gerundEn, participleEn, pastEn, VERBS_EN, type EnTense } from "../../lang/verbsEn";
import { conjugateEs, gerundEs, participleEs, VERBS_ES, type EsTense } from "../../lang/verbsEs";
import { conjugatePt, gerundPt, participlePt, VERBS_PT, type PtTense } from "../../lang/verbsPt";
import { LANGS, plain, tr, type Lang } from "./text";

type Tense =
  | "pres" | "pret" | "impf" | "fut" | "cond" | "subj" | "subjImpf" | "subjFut" | "infPess" | "imper"
  | "part" | "ger" | "perf" | "plus" | "futPerf" | "presCont" | "pastCont";

/** Del más largo al más corto: «pretérito imperfecto de subjuntivo» antes que «pretérito». */
const TENSES: Record<Lang, Array<[RegExp, Tense, string]>> = {
  es: [
    [/(?:preterito )?(?:imperfecto|pasado) (?:de |del )?(?:modo )?subjuntivo|subjuntivo (?:imperfecto|pasado)/, "subjImpf", "imperfecto de subjuntivo"],
    [/(?:presente (?:de |del )?(?:modo )?)?subjuntivo(?: presente)?/, "subj", "presente de subjuntivo"],
    [/(?:preterito )?pluscuamperfecto|antecopreterito/, "plus", "pluscuamperfecto"],
    [/futuro (?:perfecto|compuesto)|antefuturo/, "futPerf", "futuro perfecto"],
    [/(?:preterito |pasado )?perfecto(?: compuesto)?|preterito compuesto|antepresente/, "perf", "pretérito perfecto"],
    [/(?:preterito |pasado )?imperfecto|copreterito/, "impf", "pretérito imperfecto"],
    [/(?:modo )?(?:condicional|pospreterito)(?: simple)?/, "cond", "condicional"],
    [/(?:modo )?imperativo/, "imper", "imperativo"],
    [/participio(?: pasado)?/, "part", "participio"],
    [/gerundio/, "ger", "gerundio"],
    [/(?:preterito|pasado)(?: (?:indefinido|perfecto simple|simple))?/, "pret", "pretérito"],
    [/futuro(?: simple)?/, "fut", "futuro"],
    [/presente(?: simple)?/, "pres", "presente"],
  ],
  en: [
    [/past participles?/, "part", "past participle"],
    [/present participles?|gerunds?|ing form/, "ger", "-ing form"],
    [/present (?:continuous|progressive)/, "presCont", "present continuous"],
    [/past (?:continuous|progressive)/, "pastCont", "past continuous"],
    [/past perfect/, "plus", "past perfect"],
    [/present perfect/, "perf", "present perfect"],
    [/conditional/, "cond", "conditional"],
    [/(?:simple )?past(?: simple)?/, "pret", "past tense"],
    [/(?:simple )?future(?: simple)?/, "fut", "future"],
    [/(?:simple )?present(?: simple)?/, "pres", "present tense"],
  ],
  pt: [
    [/(?:preterito )?(?:imperfeito|passado) (?:do |de )?(?:modo )?subjuntivo/, "subjImpf", "imperfeito do subjuntivo"],
    [/futuro (?:do |de )(?:modo )?subjuntivo/, "subjFut", "futuro do subjuntivo"],
    [/(?:presente (?:do |de )?(?:modo )?)?subjuntivo(?: presente)?/, "subj", "presente do subjuntivo"],
    [/futuro do preterito|(?:modo )?condicional/, "cond", "futuro do pretérito"],
    [/(?:preterito )?mais[- ]que[- ]perfeito(?: composto)?/, "plus", "mais-que-perfeito composto"],
    [/infinitivo pessoal/, "infPess", "infinitivo pessoal"],
    [/(?:preterito |passado )?imperfeito/, "impf", "pretérito imperfeito"],
    [/(?:modo )?imperativo/, "imper", "imperativo"],
    [/participio(?: passado)?/, "part", "particípio"],
    [/gerundio/, "ger", "gerúndio"],
    [/(?:preterito|passado)(?: (?:perfeito(?: simples)?|simples))?/, "pret", "pretérito perfeito"],
    [/futuro(?: (?:do presente|simples))?/, "fut", "futuro do presente"],
    [/presente(?: simples)?/, "pres", "presente"],
  ],
};

const FILLER: Record<Lang, Set<string>> = {
  es: new Set("conjuga conjugame conjugar conjugacion conjugaciones conjugue conjugo conjugas conjugado se el la los las del de en verbo verbos estos este esos tiempo tiempos para como cual cuales es son que dame dime todas personas y e a con modo indicativo quiero escribe pon tabla forma formas to siguientes cada uno puedes me lo dice".split(" ")),
  en: new Set("conjugate conjugation conjugations of the verb verbs a to in tense tenses for these this following whats what is are give me show form forms all persons and simple indicative each".split(" ")),
  pt: new Set("conjuga conjugue conjugar conjugacao conjugacoes conjugo conjugado se o a os as do da dos de em no na verbo verbos estes esses este tempo tempos para como qual quais e sao que me diga de mostre todas pessoas to com modo indicativo quero escreva forma formas seguintes cada um voce pode".split(" ")),
};

/** Persona pedida → posiciones de la tabla. */
const PERSON: Record<Lang, Record<string, number>> = {
  es: { yo: 0, tu: 1, vos: 6, el: 2, ella: 2, usted: 2, nosotros: 3, nosotras: 3, vosotros: 4, vosotras: 4, ellos: 5, ellas: 5, ustedes: 5 },
  en: { i: 0, you: 1, he: 2, she: 2, it: 2, we: 3, they: 4 },
  pt: { eu: 0, tu: 1, voce: 2, ele: 2, ela: 2, nos: 3, vos: 4, voces: 5, eles: 5, elas: 5 },
};
const LABEL: Record<Lang, string[]> = {
  es: ["yo", "tú", "él, ella, usted", "nosotros", "vosotros", "ellos, ellas, ustedes", "vos"],
  en: ["I", "you", "he, she, it", "we", "they"],
  pt: ["eu", "tu", "você, ele, ela", "nós", "vós", "vocês, eles, elas"],
};

interface Verb {
  inf: string;
  lang: Lang;
  reflexive?: boolean;
}

const LISTS: Record<Lang, ReadonlySet<string>> = { es: VERBS_ES, en: VERBS_EN, pt: VERBS_PT };
const byPlain: Partial<Record<Lang, Map<string, string>>> = {};
function findVerb(w: string, l: Lang): Verb | null {
  const all = (byPlain[l] ??= new Map([...LISTS[l]].map((v) => [plain(v), v])));
  const inf = all.get(w);
  if (inf) return { inf, lang: l };
  if (l === "es" && /[aei]rse$/.test(w)) {
    const base = all.get(w.slice(0, -2));
    if (base) return { inf: base, lang: l, reflexive: true };
  }
  return null;
}

const HABER: Partial<Record<Tense, EsTense>> = { perf: "pres", plus: "impf", futPerf: "fut" };

function vos(inf: string, tense: EsTense): string {
  if (inf === "ser" && tense === "pres") return "sos";
  if (inf === "ir" && tense === "imper") return "andá";
  if (/^(?:ir|dar|ver|haber|prever)$/.test(inf) && tense === "pres") return conjugateEs(inf, tense)[1]!;
  if (tense !== "pres" && tense !== "imper") return conjugateEs(inf, tense)[1]!;
  const v = inf.slice(0, -2) + { a: "á", e: "é", i: "í", í: "í" }[inf.slice(-2, -1)]!;
  const out = tense === "pres" ? `${v}s` : v;
  return /^(?:reís|reí)$/.test(out) || !/^[^aeiou]*[áéí]s?$/.test(out) ? out : out.replace(/[áéí]/, (c) => "aei"["áéí".indexOf(c)]!);
}

/** Las personas de un verbo español, con sus pronombres si es reflexivo. */
function spanishForms(v: Verb, tense: Tense): string[] {
  const me = ["me", "te", "se", "nos", "os", "se", "te"];
  const aux = HABER[tense];
  if (aux) return [...conjugateEs("haber", aux), conjugateEs("haber", aux)[1]!].map((h, i) => `${v.reflexive ? `${me[i]} ` : ""}${h} ${participleEs(v.inf)}`);
  const forms = [...conjugateEs(v.inf, tense as EsTense), vos(v.inf, tense as EsTense)];
  if (!v.reflexive) return forms;
  if (tense !== "imper") return forms.map((f, i) => `${me[i]} ${f}`);
  return forms.map((f, i) => {
    if (!f) return "";
    if (i === 3) return attachEs(f, "nos").replace("snos", "nos");
    if (i === 4) return v.inf === "ir" ? "idos" : f.replace(/ad$/, "aos").replace(/ed$/, "eos").replace(/id$/, "íos");
    return attachEs(f, me[i]!);
  });
}

function forms(v: Verb, tense: Tense): string[] | null {
  if (v.lang === "es") return tense in { subjFut: 1, infPess: 1, presCont: 1, pastCont: 1 } ? null : spanishForms(v, tense);
  if (v.lang === "pt") {
    if (tense === "plus") return conjugatePt("ter", "impf").map((h) => `${h} ${participlePt(v.inf)}`);
    return tense in { perf: 1, futPerf: 1, presCont: 1, pastCont: 1 } ? null : conjugatePt(v.inf, tense as PtTense);
  }
  const map: Partial<Record<Tense, EnTense>> = { pres: "present", pret: "past", fut: "future", cond: "conditional", perf: "presentPerfect", plus: "pastPerfect", presCont: "presentContinuous", pastCont: "pastContinuous" };
  const t = map[tense];
  return t ? conjugateEn(v.inf, t) : null;
}

/** Participio, gerundio y el pasado inglés: una sola palabra para todas las personas. */
function single(v: Verb, tense: Tense): string | null {
  if (tense === "part") return v.lang === "es" ? participleEs(v.inf) : v.lang === "pt" ? participlePt(v.inf) : participleEn(v.inf);
  if (tense === "ger") {
    if (v.lang === "es") return v.reflexive ? `${gerundEs(v.inf).replace(/ndo$/, "ndose").replace(/([aei])ndose$/, (_m, x: string) => `${{ a: "á", e: "é", i: "í" }[x]}ndose`)}` : gerundEs(v.inf);
    return v.lang === "pt" ? gerundPt(v.inf) : gerundEn(v.inf);
  }
  if (tense === "pret" && v.lang === "en" && v.inf !== "be") return pastEn(v.inf);
  return null;
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const nameOf = (v: Verb): string => (v.reflexive ? `${v.inf}se` : v.inf);

function table(v: Verb, tense: Tense, people: number[]): string[] | null {
  const f = forms(v, tense);
  if (!f) return null;
  const base = v.lang === "es" ? [0, 1, 2, 3, 4, 5] : v.lang === "en" ? [0, 1, 2, 3, 4] : [0, 1, 2, 3, 5];
  const show = people.length > 0 ? people : base;
  return show.filter((i) => f[i]).map((i) => `• ${LABEL[v.lang][i]}: ${f[i]}`);
}

function answer(l: Lang, verbs: Verb[], tense: Tense | null, name: string, people: number[], conjugating: boolean): string | null {
  // «Conjuga tener», sin decir el tiempo: los tres de todos los días.
  if (!tense) {
    if (verbs.length !== 1) return null;
    const v = verbs[0]!;
    const parts = (["pres", "pret", "fut"] as const).map((t) => {
      const rows = table(v, t, people);
      return rows && `${cap(TENSES[l].find((x) => x[1] === t)![2])}:\n${rows.join("\n")}`;
    });
    const more = tr(l, `Para otro tiempo, dime por ejemplo «conjuga ${nameOf(v)} en condicional».`, `For another tense, say for example “conjugate ${v.inf} in the past perfect”.`, `Para outro tempo, diga por exemplo «conjugue ${nameOf(v)} no imperfeito».`);
    return parts.every(Boolean) ? `${cap(nameOf(v))}\n\n${parts.join("\n\n")}\n\n${more}` : null;
  }
  // «Conjugate these verbs for she in the present: have, do, go».
  if (verbs.length > 1) {
    const rows = verbs.map((v) => {
      const one = single(v, tense);
      if (one) return `• ${nameOf(v)}: ${one}`;
      if (people.length !== 1) return null;
      const f = forms(v, tense)?.[people[0]!];
      return f ? `• ${nameOf(v)}: ${f}` : null;
    });
    if (rows.every(Boolean)) return `${cap(name)}${people.length === 1 && !single(verbs[0]!, tense) ? ` (${LABEL[verbs[0]!.lang][people[0]!]})` : ""}:\n${rows.join("\n")}`;
    const tables = verbs.map((v) => { const t = table(v, tense, people); return t && `${cap(nameOf(v))}, ${name}:\n${t.join("\n")}`; });
    return verbs.length <= 4 && tables.every(Boolean) ? tables.join("\n\n") : null;
  }
  const v = verbs[0]!;
  const one = single(v, tense);
  if (one && !(conjugating && tense === "pret")) {
    return tr(l, `El ${name} de «${nameOf(v)}» es «${one}».`, `The ${name} of “${v.inf}” is “${one}”.`, `O ${name} de «${nameOf(v)}» é «${one}».`);
  }
  const rows = table(v, tense, people);
  return rows && `${tr(l, `${cap(nameOf(v))}, en ${name}`, `${cap(v.inf)}, ${name}`, `${cap(nameOf(v))}, no ${name}`)}:\n${rows.join("\n")}`;
}

/** `s`: el mensaje ya pasado por plain() y strip(). */
export function conjugateAnswer(s: string, l: Lang): string | null {
  const conjugating = /\bconjug/.test(s);
  if (l === "en") s = s.replace(/^(?:how (?:do|can|would) (?:you|i)|(?:can|could) you|i (?:want|need) to) /, "");
  if (!conjugating && !/\b(?:de|del|do|da|dos|of|for|en|in|no)\b/.test(s)) return null;
  let rest = ` ${s.replace(/[:,.;()/]+/g, " ").replace(/\s+/g, " ")} `;
  // «en inglés»: de qué lengua es el verbo.
  let asked: Lang | null = null;
  rest = rest.replace(/ (?:en|in|em) (?:el )?(espanol|spanish|espanhol|ingles|english|portugues|portuguese) /, (_m, x: string) => {
    asked = /^(?:esp|spa)/.test(x) ? "es" : /^(?:ing|eng)/.test(x) ? "en" : "pt";
    return " ";
  });
  let tense: Tense | null = null;
  let name = "";
  for (const [re, t, n] of TENSES[l]) {
    const m = new RegExp(` (?:${re.source}) `).exec(rest);
    if (!m) continue;
    tense = t;
    name = n;
    rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
    break;
  }
  if (!tense && !conjugating) return null;
  const words = rest.split(/\s+/).filter(Boolean);
  if (words.length > 24) return null;
  const verbs: Verb[] = [];
  const people: number[] = [];
  for (const w of words) {
    const langs: Lang[] = asked ? [asked] : [l, ...LANGS.filter((x) => x !== l)];
    const isFiller = FILLER[l].has(w);
    // «para el»: artículo. «yo, tú, él»: persona, que viene detrás de otra.
    const p = PERSON[l][w];
    if (p !== undefined && (!isFiller || people.length > 0)) {
      if (!people.includes(p)) people.push(p);
      continue;
    }
    if (isFiller) continue;
    const v = langs.map((x) => findVerb(w, x)).find((x) => x !== null);
    if (!v || verbs.length >= 12) return null;
    verbs.push(v);
  }
  if (verbs.length === 0 || (people.length > 0 && !conjugating)) return null;
  if (new Set(verbs.map((v) => v.lang)).size > 1) return null;
  const vl = verbs[0]!.lang;
  // «The future of work», «el futuro del poder»: ahí el verbo es una cosa.
  const named = /\b(?:verb\w*|tenses?|forms?|tiempos?|tempos?)\b/.test(s);
  if (!conjugating && !named && (tense === "fut" || tense === "pres" || tense === "pret")) {
    if (l === "en" ? tense !== "pret" || pastEn(verbs[0]!.inf).endsWith("ed") : /\b(?:del|do|da) /.test(s) || /^(?:ser|poder|deber|dever|haber|haver)$/.test(verbs[0]!.inf)) return null;
  }
  if (tense === "pret" && vl === "en" && l !== "en") name = tr(l, "pasado", "past tense", "passado");
  // Las personas se piden en la lengua de la pregunta: solo valen si es la del verbo.
  return answer(l, verbs, tense, name, vl === l ? people : [], conjugating);
}

