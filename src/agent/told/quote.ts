/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * quote.ts: «Mi casero me escribió: «Me debes 900 dólares. Págame antes del
 * viernes». ¿Qué quiere?».
 *
 * Quien escribió decía «me debes», y contado a quien lo recibió es «le
 * debes». Era la frase que los modelos volvían del revés («quiere que te
 * pagues») o contaban sin la cantidad ni la fecha. Aquí se conserva todo lo
 * que decía la nota y solo cambian las personas.
 *
 * De una frase que no se sabe leer entera, null.
 */
import { attachEs, conjugate, readVerb } from "../../lang/persons";

const strip = (s: string): string => s.replace(/[áéíóú]/g, (c) => "aeiou"["áéíóú".indexOf(c)]!);
const NOW = new Set(["pres", "pret", "fut", "impf", "cond"]);

/** «págame» → pagar + me; «mándamelo» → mandar + me, lo. */
export function readOrder(word: string): { inf: string; clitics: string[]; usted: boolean } | null {
  const v = word.toLowerCase();
  for (let cut = v.length; cut > 1; cut--) {
    const tail = v.slice(cut);
    if (tail && !/^(?:me|te|se|nos|les?|l[oa]s?)(?:l[oa]s?)?$/.test(tail)) continue;
    const stem = v.slice(0, cut);
    const clitics = tail ? (/^(me|te|se|nos|le|les)(l[oa]s?)?$/.exec(tail)?.slice(1).filter(Boolean) ?? [tail]) : [];
    for (const s of new Set([stem, strip(stem)])) {
      const f = readVerb(s, "es");
      // «paga» es una orden y también «él paga»: solo cuenta con pronombre detrás o al empezar.
      const tu = f.find((x) => x.tense === "imper" && x.person === 1);
      if (tu && (clitics.length === 0 || attachEs(conjugate(tu.inf, "imper", 1, "es"), ...clitics) === v)) return { inf: tu.inf, clitics, usted: false };
      const ud = f.find((x) => (x.tense === "imper" || x.tense === "subj") && x.person === 2);
      if (ud && (clitics.length === 0 || attachEs(conjugate(ud.inf, "subj", 2, "es"), ...clitics) === v)) return { inf: ud.inf, clitics, usted: true };
    }
  }
  return null;
}

/** De quien habla a «él»: «me» → «le», «mi» → «su». Lo de quien lee se queda en «tú». */
function hisWords(t: string): string | null {
  const out = t
    .replace(/(?<!\p{L})conmigo(?!\p{L})/giu, "con él o ella")
    .replace(/(?<!\p{L})(a|para|de|por|sin)\s+mí(?!\p{L})/giu, "$1 él o ella")
    .replace(/(?<!\p{L})mis(?!\p{L})/giu, "sus")
    .replace(/(?<!\p{L})mi(?!\p{L})/giu, "su")
    .replace(/(?<!\p{L})me\s+(?=l[oa]s?(?!\p{L}))/giu, "se ");
  return /(?<!\p{L})(?:yo|nosotr[oa]s|nuestr[oa]s?|usted(?:es)?|él o ella)(?!\p{L})/iu.test(out) ? null : out;
}

/** El verbo y los «me» de una frase contada por otro. */
function told(sentence: string): string | null {
  let lost = false;
  let any = false;
  const t = sentence.replace(/(?<!\p{L})((?:(?:me|te|se|le|les|nos|lo|la|los|las)\s+){0,2})(\p{L}+)(?!\p{L})/giu, (all, pre: string, v: string, at: number, whole: string) => {
    if (v !== v.toLowerCase() && at > 0) return all;
    // «estoy enfermo»: ahí es cómo está, no «yo enfermo».
    if (!pre && /(?<!\p{L})(?:soy|eres|es|somos|son|est\p{L}+|muy|tan|más|menos|bien|quedé|siento)\s+$/iu.test(whole.slice(0, at))) return all;
    const f = readVerb(v, "es").filter((x) => NOW.has(x.tense) || (x.tense === "subj" && x.person === 1 && /(?<!\p{L})(?:que|cuando)\s+(?:no\s+)?$/iu.test(whole.slice(0, at))));
    const mine = /(?<!\p{L})me\s/iu.test(pre);
    // «el pago», «la renta»: detrás de un artículo es una cosa.
    if (f.length === 0 || (!pre && /(?<!\p{L})(?:el|la|los|las|un|una|mi|tu|su|mis|tus|sus|de|del|al|por|para|en|con|sin|cada)\s+$/iu.test(whole.slice(0, at)))) {
      if (mine) {
        // «me vas a pagar», «no me has pagado» llegan por el verbo; «me» suelto no se sabe leer.
        lost = true;
      }
      return all;
    }
    if (f.some((x) => x.person === 1)) { any = true; return `${pre.replace(/(?<!\p{L})me\s/iu, "le ")}${v}`; }
    if (f.some((x) => x.person === 0) && !f.some((x) => x.person === 2)) {
      any = true;
      const own = f.find((x) => x.person === 0)!;
      return `${pre.replace(/(?<!\p{L})me\s/iu, "se ")}${conjugate(own.inf, own.tense, 2, "es")}`;
    }
    if (f.some((x) => x.person === 3)) lost = true;
    if (f.some((x) => x.person === 2 || x.person === 5)) { any = true; return `${pre.replace(/(?<!\p{L})me\s/iu, "le ")}${v}`; }
    return all;
  });
  return lost || !any ? null : hisWords(t);
}

/** «fírmalo y devuélvemelo pronto»: dos encargos en una frase. */
function orders(p: string): string[] | null {
  const out: string[] = [];
  for (const [i, piece] of p.split(/\s*(?:,\s*(?:y\s+)?|\s+y\s+)(?=\p{L}+(?:me|te|se|nos|les?|l[oa]s?)(?!\p{L}))/iu).entries()) {
    const m = /^(\p{L}+)(.*)$/su.exec(piece);
    const order = m && readOrder(m[1]!);
    if (!m || !order || (i > 0 && order.clitics.length === 0)) return null;
    const rest = hisWords(order.usted ? m[2]!.replace(/(?<!\p{L})su(s?)(?!\p{L})/giu, "tu$1") : m[2]!);
    if (rest === null) return null;
    const to = order.clitics.map((c) => (c === "me" ? (order.clitics.length > 1 ? "se" : "le") : c === "se" && order.usted ? "te" : c)).join(" ");
    out.push(`${to ? `${to} ` : ""}${conjugate(order.inf, "subj", 1, "es")}${rest}`);
  }
  return out;
}

const lower = (s: string): string => (/^\p{Lu}\p{Ll}*(?:\s+\p{Lu})/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export interface Reported {
  /** «quiere que le pagues antes del viernes» */
  wants: string[];
  /** «dice que le debes 900 dólares de renta» */
  says: string[];
  /** «pregunta si puedes ir» */
  asks: string[];
}

export function reportQuote(quote: string): Reported | null {
  const out: Reported = { wants: [], says: [], asks: [] };
  const parts = quote.trim().replace(/,\s+(?:(?:y|pero|porque|que)\s+)?(?=(?:necesito|quiero|tengo|estoy|voy|ya|no|me|te)\s)/giu, ". ").match(/¿[^?]+\?|¡[^!]+!|[^.!?¿¡]+/gu)?.map((x) => x.trim()).filter((x) => /\p{L}/u.test(x)) ?? [];
  if (parts.length === 0 || parts.length > 4) return null;
  // Quien escribe de usted dice «su cita»: es la de quien lo lee.
  const usted = parts.some((x) => { const o = readOrder(/\p{L}+/u.exec(x)![0]); return !!o?.usted; }) || /(?<!\p{L})usted(?!\p{L})/iu.test(quote);
  for (const raw of parts) {
    const question = raw.startsWith("¿");
    const p = raw.replace(/[¿?¡!.]/g, "").trim().replace(/^(?:hola|oye|buenas|por favor|porfa|gracias),?\s*/iu, "").replace(/,?\s*(?:por favor|porfa|gracias)$/iu, "");
    if (!p) continue;
    if (question) {
      const wh = /^(?:a |de |con |en |para |por )?(?:qué|quién|cuándo|cuánto|cuánta|cuántos|cuántas|dónde|cómo|cuál)(?!\p{L})/iu.test(p);
      const t = told(lower(p));
      if (!t) return null;
      out.asks.push(wh ? t : `si ${t}`);
      continue;
    }
    const no = /^no\s+((?:(?:me|te|se|le|les|nos|lo|la|los|las)\s+){0,2})(\p{L}+)(?!\p{L})(.*)$/isu.exec(p);
    const forbid = no && readVerb(no[2]!, "es").find((x) => x.tense === "subj" && (x.person === 1 || x.person === 2));
    if (no && forbid) {
      const rest = hisWords(no[3]!);
      if (rest === null) return null;
      out.wants.push(`no ${no[1]!.replace(/(?<!\p{L})me\s+(?=l[oa]s?\s)/iu, "se ").replace(/(?<!\p{L})me\s/iu, "le ")}${conjugate(forbid.inf, "subj", 1, "es")}${rest}`);
      continue;
    }
    const first = /^\p{L}+/u.exec(p)![0];
    const order = readOrder(first);
    if (order && (order.clitics.length > 0 || !readVerb(first, "es").some((x) => x.person === 0 && NOW.has(x.tense)))) {
      const all = orders(p);
      if (!all) return null;
      out.wants.push(...all);
      continue;
    }
    const t = told(lower(usted ? p.replace(/(?<!\p{L})(s)u(s?)(?!\p{L})/giu, (_m, c: string, n: string) => `${c === "S" ? "T" : "t"}u${n}`) : p));
    if (!t) return null;
    out.says.push(t);
  }
  return out;
}

const join = (xs: string[]): string => (xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`);

/** «Tu casero dice que le debes 900 dólares de renta y quiere que le pagues antes del viernes.» */
export function tellQuote(who: string, quote: string): string | null {
  const r = reportQuote(quote);
  if (!r) return null;
  const parts = [
    r.says.length > 0 ? `dice que ${join(r.says)}` : "",
    r.asks.length > 0 ? `pregunta ${join(r.asks)}` : "",
    r.wants.length > 0 ? `quiere que ${join(r.wants)}` : "",
  ].filter(Boolean);
  return parts.length > 0 ? `${who.charAt(0).toUpperCase()}${who.slice(1)} ${join(parts)}.` : null;
}
