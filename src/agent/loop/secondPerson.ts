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
 * Solo se cambia lo que se sabe cambiar bien: el verbo que abre la frase, los
 * posesivos y los pronombres. Si dentro queda otra primera persona que no
 * está en la tabla, se devuelve null y se cita la frase tal cual.
 */
export type PersonLang = "es" | "en" | "pt";

/** Verbo en primera persona → segunda. Solo formas que no son otra palabra al empezar una frase. */
const ES: Record<string, string> = {
  soy: "eres", vivo: "vives", tengo: "tienes", trabajo: "trabajas", nací: "naciste", naci: "naciste", estoy: "estás", estudio: "estudias",
  prefiero: "prefieres", odio: "odias", uso: "usas", hablo: "hablas", manejo: "manejas", conduzco: "conduces", tomo: "tomas", bebo: "bebes",
  como: "comes", juego: "juegas", toco: "tocas", peso: "pesas", mido: "mides", calzo: "calzas", quiero: "quieres", necesito: "necesitas",
  dejé: "dejaste", deje: "dejaste", guardé: "guardaste", guarde: "guardaste", estacioné: "estacionaste", estacione: "estacionaste",
  aparqué: "aparcaste", aparque: "aparcaste", puse: "pusiste", escondí: "escondiste", escondi: "escondiste", presté: "prestaste", preste: "prestaste",
  compré: "compraste", compre: "compraste", viví: "viviste", vivi: "viviste", trabajé: "trabajaste", estudié: "estudiaste", conocí: "conociste",
  puedo: "puedes", debo: "debes", colecciono: "coleccionas", crecí: "creciste", creci: "creciste", voy: "vas", llevo: "llevas", cumplo: "cumples",
  practico: "practicas", entreno: "entrenas", duermo: "duermes", pago: "pagas", gano: "ganas", cocino: "cocinas", sé: "sabes",
};
const PT: Record<string, string> = {
  sou: "é", moro: "mora", vivo: "vive", tenho: "tem", trabalho: "trabalha", nasci: "nasceu", estou: "está", estudo: "estuda", prefiro: "prefere",
  odeio: "odeia", uso: "usa", falo: "fala", dirijo: "dirige", tomo: "toma", bebo: "bebe", como: "come", jogo: "joga", toco: "toca", peso: "pesa",
  meço: "mede", calço: "calça", quero: "quer", preciso: "precisa", deixei: "deixou", guardei: "guardou", estacionei: "estacionou", coloquei: "colocou",
  pus: "pôs", escondi: "escondeu", emprestei: "emprestou", comprei: "comprou", morei: "morou", trabalhei: "trabalhou", estudei: "estudou", gosto: "gosta",
  posso: "pode", devo: "deve", coleciono: "coleciona", cresci: "cresceu", vou: "vai", faço: "faz", pratico: "pratica", treino: "treina", cozinho: "cozinha",
};
const ES_FIRST = /(?<!\p{L})(?:yo|nosotr[oa]s|nuestr[oa]s?)(?!\p{L})/iu;
/** «mía» es un posesivo y «Mía», un nombre: aquí las mayúsculas cuentan. */
const ES_MINE = /(?<!\p{L})m[ií][oa]s?(?!\p{L})/u;
const PT_FIRST = /(?<!\p{L})(?:eu|nós|nosso|nossa)(?!\p{L})/iu;

const word = (w: string) => new RegExp(`(?<!\\p{L})${w}(?!\\p{L})`, "giu");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function spanish(fact: string): string | null {
  let t = fact.replace(/^yo\s+/iu, "");
  let changed = false;
  // «me llamo», «no me gusta», «mi…», o un verbo de la tabla.
  t = t.replace(/^(no\s+)?me\s+(llamo|gustan?|encantan?|duelen?|molestan?|interesan?|dedico|levanto|acuesto|despierto|caen?|siento|preocupan?)(?!\p{L})/iu, (_m, no: string | undefined, v: string) => {
    changed = true;
    const verbs: Record<string, string> = { llamo: "llamas", dedico: "dedicas", levanto: "levantas", acuesto: "acuestas", despierto: "despiertas", siento: "sientes" };
    return `${no ?? ""}te ${verbs[v.toLowerCase()] ?? v.toLowerCase()}`;
  });
  if (!changed) {
    const m = /^(no\s+)?(\p{L}+)(?!\p{L})/iu.exec(t);
    const v = m && ES[m[2]!.toLowerCase()];
    if (m && v) {
      t = `${m[1] ?? ""}${v}${t.slice(m[0].length)}`;
      changed = true;
    } else if (/^mis?\s/iu.test(t)) changed = true;
  }
  if (!changed) return null;
  // Otro verbo en primera persona, unido con «y» o «pero».
  t = t.replace(/(?<!\p{L})(y|e|pero|o)\s+(no\s+)?(\p{L}+)(?!\p{L})/giu, (all, c: string, no: string | undefined, v: string) => {
    const to = ES[v.toLowerCase()];
    return to && (!NOT_ONLY_VERBS.has(v.toLowerCase()) || v.toLowerCase() === "tomo") ? `${c} ${no ?? ""}${to}` : all;
  });
  t = t.replace(word("mis"), "tus").replace(word("mi"), "tu").replace(word("conmigo"), "contigo").replace(/(?<!\p{L})(a|para|de|por|sin)\s+m[ií](?!\p{L})/giu, "$1 ti").replace(word("me"), "te");
  if (ES_FIRST.test(t) || ES_MINE.test(t)) return null;
  // Queda alguna primera persona suelta («que tengo en casa»): mejor citar.
  if ([...t.matchAll(/(?<=\bque\s|\bdonde\s|\bcuando\s)(\p{L}+)/giu)].some((x) => ES[x[1]!.toLowerCase()])) return null;
  return cap(t);
}

function portuguese(fact: string): string | null {
  let t = fact.replace(/^eu\s+/iu, "");
  let changed = false;
  t = t.replace(/^(?:me chamo|chamo-me)(?!\p{L})/iu, () => {
    changed = true;
    return "você se chama";
  });
  if (!changed) {
    const m = /^(não\s+|nao\s+)?(\p{L}+)(?!\p{L})/iu.exec(t);
    const v = m && PT[m[2]!.toLowerCase()];
    if (m && v) {
      t = `você ${m[1] ?? ""}${v}${t.slice(m[0].length)}`;
      changed = true;
    } else if (/^(?:o\s+|a\s+|os\s+|as\s+)?(?:meus?|minhas?)\s/iu.test(t)) changed = true;
  }
  if (!changed) return null;
  t = t.replace(/(?<!\p{L})(e|mas)\s+(não\s+)?(\p{L}+)(?!\p{L})/giu, (all, c: string, no: string | undefined, v: string) => {
    const to = PT[v.toLowerCase()];
    return to && !NOT_ONLY_VERBS.has(v.toLowerCase()) ? `${c} ${no ?? ""}${to}` : all;
  });
  t = t.replace(word("minhas"), "suas").replace(word("minha"), "sua").replace(word("meus"), "seus").replace(word("meu"), "seu").replace(word("comigo"), "com você").replace(/(?<!\p{L})(para|de|por|sem)\s+mim(?!\p{L})/giu, "$1 você");
  if (PT_FIRST.test(t)) return null;
  if ([...t.matchAll(/(?<=\bque\s|\bonde\s|\bquando\s)(\p{L}+)/giu)].some((x) => PT[x[1]!.toLowerCase()])) return null;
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
  const verbs = lang === "es" ? ES : PT;
  return !words.some((w) => w in verbs && !NOT_ONLY_VERBS.has(w));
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
