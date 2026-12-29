/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * turn.ts: la misma frase, de usted a tú, o en plural, y los femeninos que
 * son otra palabra. Lo usa rewrite.ts.
 *
 * null en cuanto hay algo que no se sabe leer: ahí contesta el modelo.
 */
import { conjugate, readVerb } from "../../lang/persons";

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const like = (from: string, to: string): string => (/^\p{Lu}/u.test(from) ? cap(to) : to);
const SAID = new Set(["pres", "pret", "impf", "fut", "cond"]);
const DET = /(?<!\p{L})(?:el|la|los|las|un|una|unos|unas|del|al|mis?|tus?|sus?|este|esta|ese|esa|cada|muy|en|de|con|por|para|sin)\s+$/iu;

/** «¿Podría decirme dónde vive usted?» → «¿Podrías decirme dónde vives?» */
export function toTu(text: string): string | null {
  // Otro sujeto dentro («el doctor lo espera»): no se sabe de quién es cada verbo.
  if (/(?<!\p{L})(?:él|ella|ellos|ellas|ustedes)(?!\p{L})/iu.test(text)) return null;
  let bad = false;
  let changed = false;
  let out = text.replace(/\p{L}+/gu, (w, at: number, whole: string) => {
    const before = whole.slice(0, at);
    const lw = w.toLowerCase();
    if (/^(?:usted|para|como|sobre|entre|nada|bajo|cerca|una?|este|esta)$/.test(lw)) return w;
    const start = /(?:^|[.!?¡¿,:;]\s*|(?<!\p{L})(?:y|o|pero|por favor|no)\s+)(?:(?:me|le|lo|la|nos|se)\s+)*$/iu.test(before);
    // «Siéntese», «dígame»: una orden de usted con el pronombre pegado.
    const glued = start ? /^(\p{L}+?)(se|me|le|lo|la|nos)?(me|le|lo|la|los|las)?$/iu.exec(lw) : null;
    const f = readVerb(lw, "es");
    // «cuando llegue», «espero que usted se mejore».
    const later = f.find((x) => x.person === 2 && (x.tense === "subj" || x.tense === "subjImpf"));
    if (later && !f.some((x) => SAID.has(x.tense)) && /(?<!\p{L})(?:que|cuando|aunque|donde|como|en cuanto)\s+(?:usted\s+)?(?:(?:no|ya|me|le|lo|la|nos|se)\s+)*$/iu.test(before)) {
      changed = true;
      return like(w, conjugate(later.inf, later.tense, 1, "es"));
    }
    if (f.length === 0 || (start && !f.some((x) => SAID.has(x.tense)))) {
      if (!glued) return w;
      for (const [stem, tail] of [[lw, ""], [lw.replace(/(?:se|me|le|lo|la|nos)$/u, ""), /(?:se|me|le|lo|la|nos)$/u.exec(lw)?.[0] ?? ""]] as const) {
        const order = readVerb(stem, "es").concat(readVerb(stem.normalize("NFD").replace(/\u0301/g, "").normalize("NFC"), "es")).find((x) => x.tense === "subj" && x.person === 2);
        if (!order) continue;
        changed = true;
        if (/(?<!\p{L})no\s+(?:(?:me|le|lo|la|nos|se)\s+)*$/iu.test(before)) return like(w, conjugate(order.inf, "subj", 1, "es"));
        const tu = conjugate(order.inf, "imper", 1, "es");
        if (!tail) return like(w, tu);
        return like(w, stress(tu, tail === "se" ? "te" : tail === "le" ? "te" : tail));
      }
      return w;
    }
    if (DET.test(before) && !/(?<!\p{L})(?:la|los|las)\s+$/iu.test(before)) return w;
    const you = f.find((x) => x.person === 2 && SAID.has(x.tense));
    if (!you) return w;
    // «el banco abre»: habla de otro.
    if (/(?<!\p{L})(?:el|la|los|las|mi|un|una|nuestr[oa])\s+\p{L}+\s+(?:(?:no|ya|se|le|lo|la|me)\s+)*$/iu.test(before)) { bad = true; return w; }
    changed = true;
    return like(w, conjugate(you.inf, you.tense, 1, "es"));
  });
  if (bad) return null;
  out = out.replace(/(?<!\p{L})con usted(?!\p{L})/giu, (x) => like(x, "contigo")).replace(/(?<!\p{L})(a|para|de|por|sin|en) usted(?!\p{L})/giu, "$1 ti");
  if (/(?<!\p{L})usted(?!\p{L})/iu.test(out)) { changed = true; out = out.replace(/^([¿¡]?)usted(?!\p{L})/iu, "$1Tú").replace(/\s+usted(?!\p{L})/giu, "").replace(/(?<!\p{L})usted\s+/giu, ""); }
  const s = out.replace(/(?<!\p{L})sus(?!\p{L})/giu, (x) => like(x, "tus")).replace(/(?<!\p{L})su(?!\p{L})/giu, (x) => like(x, "tu"))
    .replace(/(?<!\p{L})(\p{L}+[aeií]r)(?:se|le)(?!\p{L})/giu, "$1te").replace(/(?<!\p{L})(?:le|se)(?=\s+\p{L}+)/giu, (x) => like(x, "te"));
  return changed || s !== out ? s.replace(/^([¿¡]?)(\p{L})/u, (_m, a: string, b: string) => a + b.toUpperCase()) : null;
}

const TILDE: Record<string, string> = { a: "á", e: "é", i: "í", o: "ó", u: "ú" };
/** «siéntate», «dime», «llámame». */
function stress(form: string, tail: string): string {
  const v = [...form.matchAll(/[aeiouáéíóú]/gu)];
  // Una sílaba («di», «ven», «haz») no lleva tilde con un solo pronombre.
  const groups = form.match(/[aeiouáéíóú]+/gu) ?? [];
  if (groups.length < 2 || /[áéíóú]/u.test(form)) return form + tail;
  const last = [...form.matchAll(/[aeiou]+/gu)];
  const g = last[last.length - 2]!;
  const strong = Math.max(0, [...g[0]].findIndex((c) => /[aeo]/.test(c)));
  const at = g.index + strong;
  return v.length ? form.slice(0, at) + TILDE[form[at]!]! + form.slice(at + 1) + tail : form + tail;
}

const PLURAL_DET: Record<string, string> = { el: "los", la: "las", un: "unos", una: "unas", mi: "mis", tu: "tus", su: "sus", este: "estos", esta: "estas", ese: "esos", esa: "esas", nuestro: "nuestros", nuestra: "nuestras" };
export function pluralWord(w: string): string | null {
  if (/[áéó]$/u.test(w)) return `${w}s`;
  if (/[aeiou]$/u.test(w)) return `${w}s`;
  if (/z$/u.test(w)) return `${w.slice(0, -1)}ces`;
  const m = /^(.*)([áéíóú])([ns])$/u.exec(w);
  if (m && !/^(?:mes)$/u.test(w)) return `${m[1]}${m[2]!.normalize("NFD")[0]}${m[3]}es`;
  if (/^joven$/u.test(w)) return "jóvenes";
  if (/^(?:examen|imagen|orden|origen|margen)$/u.test(w)) return `${w.replace(/a(?=[mg]en$)/u, "á").replace(/^o/u, "ó").replace(/^margen/u, "márgen")}es`;
  if (/[lrndj]$/u.test(w)) return `${w}es`;
  return /^(?:mes|gas|país|autobús|interés)$/u.test(w) ? `${w}es` : null;
}

const PLURAL_OF = [0, 1, 2].map((n) => new RegExp(`^(\\p{L}+)\\s+(\\p{Ll}+)((?:\\s+\\p{Ll}+){${n}})\\s+((?:(?:no|ya|siempre|nunca|se|me|te|le|lo|la)\\s+)*)(\\p{Ll}+)(?=$|\\s)(.*)$`, "u"));
/** «El niño feliz juega en la calle» → «Los niños felices juegan en la calle». */
export function toPlural(text: string): string | null {
  for (const re of PLURAL_OF) {
    const out = pluralWith(text, re);
    if (out) return out;
  }
  return null;
}
function pluralWith(text: string, re: RegExp): string | null {
  const m = re.exec(text.trim().replace(/[.\s]+$/, ""));
  if (!m) return null;
  const det = PLURAL_DET[m[1]!.toLowerCase()];
  if (!det || readVerb(m[5]!, "es").every((f) => f.person !== 2)) return null;
  const f = readVerb(m[5]!, "es").find((x) => x.person === 2 && SAID.has(x.tense));
  if (!f || /(?<!\p{L})(?:y|que|pero|porque|quien)(?!\p{L})/iu.test(`${m[3]} ${m[6]}`)) return null;
  const nouns = [m[2]!, ...m[3]!.trim().split(/\s+/).filter(Boolean)];
  if (nouns.some((x) => /^(?:de|del|con|en|a|para|por|sin)$/.test(x))) return null;
  const many = nouns.map(pluralWord);
  if (many.some((x) => !x)) return null;
  // «está cansado» → «están cansados»; lo de después de una preposición se queda.
  let rest = m[6]!;
  if (/^(?:ser|estar|parecer|quedar|andar|sentir)$/.test(f.inf)) {
    const a = /^(\s+(?:muy\s+|más\s+)?)(\p{Ll}+)(.*)$/u.exec(rest);
    if (a && !/^(?:en|de|con|a|para|por|un|una|el|la|bien|mal|cerca|lejos|aquí|allí)$/u.test(a[2]!) && !/ndo$/u.test(a[2]!)) {
      const p = pluralWord(a[2]!);
      if (!p) return null;
      rest = `${a[1]}${p}${a[3]}`;
    }
  }
  return `${cap(det)} ${many.join(" ")} ${m[4]}${conjugate(f.inf, f.tense, 5, "es")}${rest}.`;
}

/** Los que en femenino, o en masculino, son otra palabra. */
const PAIRS: ReadonlyArray<readonly [string, string]> = [
  ["caballo", "yegua"], ["toro", "vaca"], ["carnero", "oveja"], ["padre", "madre"], ["papá", "mamá"], ["hombre", "mujer"], ["marido", "mujer"], ["yerno", "nuera"], ["padrino", "madrina"], ["compadre", "comadre"], ["padrastro", "madrastra"],
  ["actor", "actriz"], ["emperador", "emperatriz"], ["rey", "reina"], ["príncipe", "princesa"], ["héroe", "heroína"], ["gallo", "gallina"], ["alcalde", "alcaldesa"], ["poeta", "poetisa"], ["duque", "duquesa"], ["conde", "condesa"], ["varón", "mujer"], ["caballero", "dama"], ["macho", "hembra"],
];
const GENDER = /^¿?(?:cuál|cual|qué|que|dime|cómo)\s+(?:es\s+|se\s+dice\s+)?(?:el\s+)?(femenino|masculino)\s+de\s+[«"“]?(?:el\s+|la\s+)?(\p{L}+)[»"”]?\??\.?$/iu;
export function genderWord(query: string): string | null {
  const m = GENDER.exec(query.trim());
  if (!m) return null;
  const fem = m[1]!.toLowerCase() === "femenino";
  const w = m[2]!.toLowerCase();
  const hits = PAIRS.filter((p) => p[fem ? 0 : 1] === w);
  if (hits.length !== 1) return null;
  return `El ${m[1]!.toLowerCase()} de «${w}» es «${hits[0]![fem ? 1 : 0]}».`;
}
