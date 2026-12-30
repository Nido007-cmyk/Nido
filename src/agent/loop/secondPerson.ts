/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * secondPerson.ts — devolver un recuerdo como lo diría una persona.
 *
 * A «¿dónde vivo?» NIDO contestaba «Según lo que me contaste: «Vivo en
 * Valencia»». Es exacto y suena a máquina. Aquí «Vivo en Valencia» se vuelve
 * «Vives en Valencia», y «Mi color favorito es el verde», «Tu color favorito
 * es el verde».
 *
 * Solo se cambia lo que se sabe cambiar bien: los verbos de src/lang, los
 * posesivos y los pronombres. Si dentro queda otra primera persona, se
 * devuelve null y se cita la frase tal cual.
 */
import { firstToSecond, readVerb } from "../../lang/persons";
import { VERBS_ES } from "../../lang/verbsEs";

export type PersonLang = "es" | "en" | "pt";

/**
 * Verbo en primera persona → segunda. La tabla solo lleva lo que src/lang no
 * da: las formas escritas sin tilde y las que en portugués o en español son
 * también otra cosa y aquí se quieren así.
 */
const ES_LOOSE: Record<string, string> = {
  naci: "naciste", deje: "dejaste", guarde: "guardaste", estacione: "estacionaste", aparque: "aparcaste", escondi: "escondiste", preste: "prestaste",
  compre: "compraste", vivi: "viviste", creci: "creciste",
};
/** Al empezar una frase, sin «yo», pueden ser una cosa: «Regalo para Ana», «Juego de llaves». */
const THING_AFTER = /^\s*(?:de|del|para|do|da|dos|das|:|en el|na|no)(?!\p{L})/iu;
const THINGS = new Set(
  "regalo pago cuento canto baño dibujo gasto corte cargo aviso cambio apoyo aumento abrazo beso abandono acuerdo almuerzo anuncio castigo cobro control descanso encanto entierro ensayo envío insulto juego paro paseo peso recibo recuerdo reparto rezo trato uso voto vuelo desayuno estudio como traje cocina toco marco cuido saco pico roto estudo jogo treino aviso canto corte custo gasto pagamento presente passeio começo choro conserto encontro uso voto apoio caso conto desenho controle ensino erro espero gravo grito jantar sonho troco vento seguro".split(" "),
);
/** «Trabajo del colegio» es una cosa; «trabajo de noche» y «trabajo para una empresa», no. */
const JOB_THING = /^\s*(?::|del |do |da |dos |das |de (?:la|los|las|mi|tu|minha|meu) |de \p{Lu})/u;
/** «Tenía un perro», sin decir quién: si lo contó de sí mismo, es «yo». */
const OWN_STORY = new Set("tener vivir trabajar estudiar querer jugar tocar ir poder ter morar viver trabalhar estudar jogar gostar querer usar".split(" "));
type Two = "es" | "pt";
function second(word: string, lang: Two, sure = false, after = ""): string | null {
  const w = word.toLowerCase();
  if (!sure && (/^traba(?:jo|lho)$/.test(w) ? JOB_THING.test(after) : THINGS.has(w) && THING_AFTER.test(after))) return null;
  return (lang === "es" ? ES_LOOSE[w] : undefined) ?? firstToSecond(w, lang, sure);
}
/** «se lo», «me la», «le», «no te»: lo que puede ir entre la negación y el verbo. */
const ES_CLITICS = "(?:(?:se|me|te|nos|lo|la|los|las|le|les)\\s+){0,2}";
const PT_CLITICS = "(?:(?:se|me|te|nos|o|a|os|as|lhe|lhes)\\s+){0,2}";
const NEG_ES = "(?:(?:ya no|todavía no|aún no|casi no|también|casi siempre|casi nunca|no|ya|también|tampoco|siempre|nunca|solo|sólo|antes|aún|todavía)\\s+)?";
const NEG_PT = "(?:(?:já não|ainda não|quase não|quase sempre|quase nunca|não|nao|já|também|sempre|nunca|só|antes|ainda)\\s+)?";
const HEAD: Record<Two, RegExp> = {
  es: new RegExp(`^(${NEG_ES}${ES_CLITICS})(\\p{L}+)(?!\\p{L})`, "iu"),
  pt: new RegExp(`^(${NEG_PT}${PT_CLITICS})(\\p{L}+)(?!\\p{L})`, "iu"),
};
/** Donde empieza otra parte de la frase: «y lo hago bien», «que tengo en casa». */
const INNER: Record<Two, RegExp> = {
  es: new RegExp(`(?<!\\p{L})(y|e|o|pero|que|donde|cuando|porque|si|aunque|mientras|como|cuanto)(\\s+)((?:yo\\s+)?)(${NEG_ES}${ES_CLITICS})(\\p{L}+)(?!\\p{L})`, "giu"),
  pt: new RegExp(`(?<!\\p{L})(e|ou|mas|que|onde|quando|porque|se|embora|enquanto|como|quanto)(\\s+)((?:eu\\s+)?)(${NEG_PT}${PT_CLITICS})(\\p{L}+)(?!\\p{L})`, "giu"),
};
/** Queda un verbo que solo puede ser «yo»: la frase no se cambió entera. */
const leftover = (t: string, lang: Two): boolean =>
  // «el pelo», «un negocio»: detrás de un artículo es una cosa.
  (t.replace(/(?<!\p{L})(?:el|la|los|un|una|del|al|tus?|sus?|cada|o|do|no|ao|um|uma|seu|sua)\s+\p{Ll}+/gu, " ").match(/\p{L}+/gu) ?? []).some((w) => !THINGS.has(w.toLowerCase()) && !NOT_ONLY_VERBS.has(w.toLowerCase()) && w === w.toLowerCase() && !/^(?:vi|di|vivo|sou|vou)$/.test(w) && firstToSecond(w, lang) !== null && !readVerb(w, lang).some((f) => f.person !== 0));

const ES_FIRST = /(?<!\p{L})(?:yo|nosotr[oa]s|nuestr[oa]s?)(?!\p{L})/iu;
/** «mía» es un posesivo y «Mía», un nombre: aquí las mayúsculas cuentan. */
const ES_MINE = /(?<!\p{L})m[ií][oa]s?(?!\p{L})/u;
const PT_FIRST = /(?<!\p{L})(?:eu|nós|nosso|nossa)(?!\p{L})/iu;

const word = (w: string) => new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, "giu");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const theirs = (w: string, lang: Two): boolean => readVerb(w, lang).some((f) => f.person === 2 || f.person === 5);
/** Empieza por alguien o algo («Ana», «la contraseña») y su verbo no puede ser «yo». */
const saysTheirs = (t: string, lang: Two): boolean =>
  /^(?:\p{Lu}|(?:el|la|los|las|un|una|o|a|os|as|um|uma)\s)/u.test(t) && (t.match(/\p{L}+/gu) ?? []).slice(1, 6).some((w) => theirs(w, lang) && firstToSecond(w, lang) === null && !THINGS.has(w.toLowerCase()));

function spanish(fact: string): string | null {
  const sure = /^yo\s/iu.test(fact);
  let t = fact.replace(/^yo\s+/iu, "");
  let changed = /^(?:a mí\s|mis?\s)/iu.test(t);
  if (!changed) {
    const m = HEAD.es.exec(t);
    if (!m) return null;
    const own = readVerb(m[2]!, "es").some((f) => f.tense === "impf" && OWN_STORY.has(f.inf));
    const to = second(m[2]!, "es", sure || own, t.slice(m[0].length));
    const about = /(?<!\p{L})me\s+$/iu.test(m[1]!);
    if (to) t = `${m[1]}${to}${t.slice(m[0].length)}`;
    // «me duele la espalda», «me operaron»: el verbo es de otro; solo cambia el «me».
    // «Ana tiene mi cargador»: habla de otra persona, y solo cambian los «mi».
    else if (!(about ? theirs(m[2]!, "es") : saysTheirs(t, "es"))) return null;
    changed = true;
  }
  t = t.replace(INNER.es, (all, c: string, gap: string, yo: string, pre: string, v: string, at: number, whole: string) => {
    if (!yo && NOT_ONLY_VERBS.has(v.toLowerCase()) && !(v.toLowerCase() === "tomo" || /me\s+$/iu.test(pre))) return all;
    const to = second(v, "es", !!yo, whole.slice(at + all.length));
    return to ? `${c}${gap}${pre}${to}` : all;
  });
  t = t.replace(word("mis"), "tus").replace(word("mi"), "tu").replace(word("conmigo"), "contigo").replace(/(?<!\p{L})(a|para|de|por|sin)\s+m[ií](?!\p{L})/giu, "$1 ti").replace(word("me"), "te")
    // «voy a verme con mi amigo», «lavándome»; «firme» no viene de un verbo.
    .replace(/(?<!\p{L})(\p{L}+?(?:[aeií]r|ándo|éndo))me(?!\p{L})/giu, (all, v: string) => (/do$/iu.test(v) || VERBS_ES.has(v.toLowerCase().replace(/ír$/u, "ir")) || VERBS_ES.has(v.toLowerCase()) ? `${v}te` : all));
  if (ES_FIRST.test(t) || ES_MINE.test(t) || leftover(t, "es")) return null;
  return cap(t);
}

function portuguese(fact: string): string | null {
  const sure = /^eu\s/iu.test(fact);
  let t = fact.replace(/^eu\s+/iu, "").replace(/^chamo-me(?!\p{L})/iu, "me chamo");
  const owned = /^(?:o\s+|a\s+|os\s+|as\s+)?(?:meus?|minhas?)\s/iu.test(t);
  if (!owned) {
    const m = HEAD.pt.exec(t);
    if (!m) return null;
    const own = readVerb(m[2]!, "pt").some((f) => f.tense === "impf" && OWN_STORY.has(f.inf));
    const to = second(m[2]!, "pt", sure || own, t.slice(m[0].length));
    const pre = m[1]!.charAt(0).toLowerCase() + m[1]!.slice(1);
    // «me chamo» es de uno mismo: «você se chama». «me operaram», de otros: «te operaram».
    if (to) t = `você ${pre.replace(word("me"), "se")}${to}${t.slice(m[0].length)}`;
    else if (!(/(?<!\p{L})me\s+$/iu.test(pre) ? theirs(m[2]!, "pt") : saysTheirs(t, "pt"))) return null;
  }
  t = t.replace(INNER.pt, (all, c: string, gap: string, eu: string, pre: string, v: string, at: number, whole: string) => {
    if (!eu && NOT_ONLY_VERBS.has(v.toLowerCase())) return all;
    const to = second(v, "pt", !!eu, whole.slice(at + all.length));
    // «onde você guardou»: tras «que», «onde», «quando» el português pide el sujeto.
    const who = eu || !/^(?:e|ou|mas)$/iu.test(c) ? "você " : "";
    return to ? `${c}${gap}${who}${pre.replace(word("me"), "se")}${to}` : all;
  });
  t = t.replace(word("minhas"), "suas").replace(word("minha"), "sua").replace(word("meus"), "seus").replace(word("meu"), "seu").replace(word("comigo"), "com você").replace(/(?<!\p{L})(para|de|por|sem|em|a)\s+mim(?!\p{L})/giu, "$1 você").replace(word("me"), "te");
  if (PT_FIRST.test(t) || leftover(t, "pt")) return null;
  return cap(t);
}

function english(fact: string): string | null {
  if (!/^(?:i\s|i['’](?:m|ve|ll|d)\s|my\s)/iu.test(fact)) return null;
  if (/(?<!\p{L})(?:we|us|our|ours)(?!\p{L})/iu.test(fact)) return null;
  const t = fact
    .replace(/(?<!\p{L})i['’]m(?!\p{L})/giu, "you're")
    .replace(/(?<!\p{L})i['’]ve(?!\p{L})/giu, "you've")
    .replace(/(?<!\p{L})i['’]ll(?!\p{L})/giu, "you'll")
    .replace(/(?<!\p{L})i['’]d(?!\p{L})/giu, "you'd")
    .replace(/(?<!\p{L})i am(?!\p{L})/giu, "you are")
    .replace(/(?<!\p{L})i was(?!\p{L})/giu, "you were")
    .replace(/(?<!\p{L})am i(?!\p{L})/giu, "are you")
    .replace(/(?<!\p{L})myself(?!\p{L})/giu, "yourself")
    .replace(/(?<!\p{L})mine(?!\p{L})/giu, "yours")
    .replace(/(?<!\p{L})my(?!\p{L})/giu, "your")
    .replace(/(?<!\p{L})(?:me|i)(?!\p{L})/giu, "you");
  return cap(t);
}

/** Palabras que son verbo en primera persona y también otra cosa («el trabajo», «como siempre»). */
const NOT_ONLY_VERBS = new Set(["como", "uso", "peso", "trabajo", "estudio", "juego", "deje", "guarde", "compre", "practico", "trabalho", "estudo", "jogo", "gosto", "vivo", "treino", "tomo", "toco", "pago", "gano", "voy", "vou", "sé", "llevo"]);

/** ¿Habla la frase de otra cosa que no sea quien la dijo? («el código del gimnasio es 4521») */
function aboutSomethingElse(f: string, lang: PersonLang): boolean {
  const words = f.toLowerCase().match(/[\p{L}'’]+/gu) ?? [];
  const mine = {
    es: new Set(["yo", "mi", "mis", "me", "mí", "conmigo", "mío", "mía", "míos", "mías", "nosotros", "nosotras", "nuestro", "nuestra", "nos"]),
    en: new Set(["i", "i'm", "i’m", "i've", "i’ve", "my", "me", "mine", "myself", "we", "our", "us"]),
    pt: new Set(["eu", "meu", "minha", "meus", "minhas", "me", "mim", "comigo", "nós", "nosso", "nossa", "nos"]),
  }[lang];
  if (words.some((w) => mine.has(w))) return false;
  if (lang === "en") return true;
  return !words.some((w) => !NOT_ONLY_VERBS.has(w) && !THINGS.has(w) && second(w, lang) !== null);
}

/** El recuerdo dicho a la persona, o null si no se puede cambiar con seguridad. */
export function toSecondPerson(fact: string, lang: PersonLang): string | null {
  const f = fact.trim().replace(/[.\s]+$/, "");
  if (!f || f.length > 200 || /[«»“”"\n]/.test(f)) return null;
  const say: Record<PersonLang, (x: string) => string | null> = { es: spanish, en: english, pt: portuguese };
  const out = say[lang](f);
  if (out) return `${out}.`;
  // Guardado en otra lengua («Vivo en Tucson», preguntado en inglés): se cita.
  for (const other of ["es", "en", "pt"] as const) if (other !== lang && (say[other](f) || !aboutSomethingElse(f, other))) return null;
  return aboutSomethingElse(f, lang) ? `${cap(f)}.` : null;
}
