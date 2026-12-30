/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * persons.ts: de quién habla un verbo, y cómo se dice lo mismo de otra persona.
 *
 * Al revés que verbsEs.ts y verbsPt.ts: de «perdí» saca «perder, pretérito,
 * yo», y con eso «perdiste».
 */
import { conjugateEs, VERBS_ES, type EsTense } from "./verbsEs";
import { conjugatePt, VERBS_PT, type PtTense } from "./verbsPt";

export interface VerbForm {
  inf: string;
  tense: EsTense | PtTense;
  /** 0 yo · 1 tú/tu · 2 él, ella, usted/você · 3 nosotros · 4 vosotros/vós · 5 ellos, ustedes/vocês */
  person: number;
}

const TENSES_ES: EsTense[] = ["pres", "pret", "impf", "fut", "cond", "subj", "subjImpf", "imper"];
const TENSES_PT: PtTense[] = ["pres", "pret", "impf", "fut", "cond", "subj", "subjImpf", "subjFut"];

function build<T extends EsTense | PtTense>(verbs: ReadonlySet<string>, tenses: T[], conj: (v: string, t: T) => string[]): Map<string, VerbForm[]> {
  const out = new Map<string, VerbForm[]>();
  for (const inf of verbs) for (const tense of tenses) conj(inf, tense).forEach((f, person) => {
    if (!f) return;
    const at = out.get(f);
    if (at) at.push({ inf, tense, person });
    else out.set(f, [{ inf, tense, person }]);
  });
  return out;
}

/** Los que cambian de letra inicial: «ir» → «voy», «ser» → «eres», «oler» → «huelo». */
const ODD = { es: ["ir", "ser", "haber", "oler", "errar", "caber"], pt: ["ir", "ser", "haver"] };
const byLetter = new Map<string, Map<string, VerbForm[]>>();

/**
 * Todo lo que puede ser esa palabra como verbo; vacío si no es ninguna forma
 * conocida. Se conjugan solo los verbos que empiezan por su letra: hacerlos
 * todos de una vez se notaría en un teléfono lento.
 */
export function readVerb(word: string, lang: "es" | "pt"): readonly VerbForm[] {
  const w = word.toLowerCase().normalize("NFC");
  if (!w) return [];
  const key = `${lang}${w[0]}`;
  let forms = byLetter.get(key);
  if (!forms) {
    const all = lang === "es" ? VERBS_ES : VERBS_PT;
    const some = new Set([...ODD[lang], ...[...all].filter((v) => v[0] === w[0])]);
    forms = lang === "es" ? build(some, TENSES_ES, conjugateEs) : build(some, TENSES_PT, conjugatePt);
    byLetter.set(key, forms);
  }
  // «crié», «guió», «huí»: la tilde de antes de 2010, que se sigue usando.
  return forms.get(w) ?? (/^(?:cri|gui|li|fi|pi|hu|flu|fru)(?:é|ó|í)$/u.test(w) ? (forms.get(w.normalize("NFD").replace(/\u0301/g, "")) ?? []) : []);
}

export const conjugate = (inf: string, tense: VerbForm["tense"], person: number, lang: "es" | "pt"): string =>
  (lang === "es" ? conjugateEs(inf, tense as EsTense) : conjugatePt(inf, tense as PtTense))[person] ?? "";

/** «creo» es de creer y de crear: las tres que comparten dos verbos, con el que se usa. */
const USUAL: Record<string, string> = { creo: "creer", siento: "sentir", vengo: "venir" };

const INDICATIVE = new Set(["pres", "pret", "impf", "fut", "cond"]);

/**
 * «perdí» → «perdiste», «compro» → «compras»; en portugués, «perdi» → «perdeu».
 * null si no es primera persona, o si también es tercera («tenía») y no se
 * dijo «yo» (`sure`).
 */
export function firstToSecond(word: string, lang: "es" | "pt", sure = false): string | null {
  const all = readVerb(word, lang).filter((f) => INDICATIVE.has(f.tense));
  if (!sure && all.some((f) => f.person === 2)) return null;
  const usual = lang === "es" ? USUAL[word.toLowerCase()] : undefined;
  const mine = all.find((f) => f.person === 0 && (!usual || f.inf === usual)) ?? all.find((f) => f.person === 0);
  return mine ? conjugate(mine.inf, mine.tense, lang === "es" ? 1 : 2, lang) : null;
}

/** «viene» → «vienes», «quería» → «querías»: de él o ella a tú. En portugués, você ya va en tercera. */
export function thirdToSecond(word: string): string | null {
  const f = readVerb(word, "es").find((x) => x.person === 2 && INDICATIVE.has(x.tense));
  return f ? conjugate(f.inf, f.tense, 1, "es") : null;
}

/** «llame» → «llamar», «venga» → «venir»: lo que se pide con «que». */
export function wishInf(word: string, lang: "es" | "pt"): string | null {
  return readVerb(word, lang).find((x) => x.tense === "subj" && x.person === 2)?.inf ?? null;
}

const STRESSED: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
const NUCLEUS = /[iuü](?=[aeoáéó])[aeoáéó][iuy]?|[aeoáéó][iuy](?![aeiouáéíóú])|[iu](?=[iuíú])[iuíú]|[aeoáéóíúiuü]/g;

/** «llama» + «me» → «llámame», «di» + «me» → «dime»: imperativo afirmativo con pronombres. */
export function attachEs(form: string, ...clitics: string[]): string {
  const tail = clitics.filter(Boolean);
  if (tail.length === 0) return form;
  // La u de «que», «gui» no suena: no cuenta como vocal.
  const masked = form.replace(/(q|g)u(?=[eéií])/g, (_m, c: string) => `${c}#`);
  const nuclei = [...masked.matchAll(NUCLEUS)];
  const written = nuclei.findIndex((n) => /[áéíóú]/.test(n[0]));
  const at = written >= 0 ? written : nuclei.length === 1 || !/[aeiouns]$/.test(form) ? nuclei.length - 1 : nuclei.length - 2;
  const plain = (s: string) => s.replace(/[áéóú]/g, (c) => "aeou"["áéóú".indexOf(c)]!);
  const fromEnd = nuclei.length - at + tail.length;
  const n = nuclei[at]!;
  // «envía»: la tilde del hiato se queda siempre.
  if (/í|ú/.test(n[0]) && n[0].length === 1 && written >= 0 && fromEnd >= 3) return form + tail.join("");
  if (fromEnd < 3) return plain(form).replace(/í$/, "i") + tail.join("");
  if (written >= 0) return form + tail.join("");
  const strong = n[0].search(/[aeo]/);
  const pos = n.index + (strong >= 0 ? strong : n[0].length - 1);
  return form.slice(0, pos) + (STRESSED[form[pos]!] ?? form[pos]!) + form.slice(pos + 1) + tail.join("");
}
