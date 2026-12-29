/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * who.ts: la persona cuenta algo y pregunta por ello.
 *
 *   «Mi suegra me invitó a comer. ¿Quién invitó a quién?»
 *   «Perdí las llaves en casa de mi tía. Resume lo que te conté.»
 *   «Mi casero me escribió: «Me debes…». ¿Qué quiere?»
 *
 * La respuesta ya está en lo que contó: basta con decírsela a ella, con las
 * personas en su sitio. Se contesta solo si la pregunta usa las palabras de lo
 * contado y pide algo que lo contado dice (un quién, un dónde, un cuándo). Si
 * pide sacar otra cosa en claro, null, y va al modelo con lo contado ya dicho a
 * la persona (`toldHint`).
 */
import { readVerb } from "../../lang/persons";
import { gerundEn, participleEn, pastEn, thirdEn, VERBS_EN } from "../../lang/verbsEn";
import type { PersonLang } from "../loop/secondPerson";
import { tellQuote } from "./quote";
import { tellBack } from "./tellBack";

const bare = (s: string): string => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const wordsOf = (s: string): string[] => s.toLowerCase().normalize("NFC").match(/\p{L}+/gu) ?? [];

/** Lo contado y lo que pregunta, separados. */
export function splitTold(query: string): { told: string; ask: string } | null {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length > 500 || q.length < 12) return null;
  const m = /^(.+?[.!;…»”"])\s*([¿]?[^.!?¿»”"]{4,140}[?.]?)$/su.exec(q) ?? /^(.+[.!»]\s+(?:[Ss]egún|[Ee]ntonces|[Pp]ero|[Yy])(?:\s[^.,]{1,30})?,)\s*(¿[^.!?¿]{4,140}\?)$/su.exec(q) ?? /^(.{12,}?),?\s+((?:¿|(?<=,\s))(?:(?:de |a |con |para )?(?:quién(?:es)?|quien(?:es)?)|who(?:m|se)?|(?:de |para |com |a )?quem)\s[^.!?¿]{3,120}\??)$/isu.exec(q);
  // «Beto dice que ronco. Según Beto, ¿quién ronca?»: eso ya es la pregunta.
  return m ? { told: m[1]!.trim().replace(/(?<=[.!»]\s)(?:según|entonces|y|pero|para|de acuerdo con)(?:\s+[^.,]{1,30})?,$/iu, "").trim(), ask: m[2]!.trim() } : null;
}

const SUM_UP: Record<PersonLang, RegExp> = {
  es: /^¿?(?:(?:me\s+)?(?:resume|resumes|resúmeme|resumeme|repite|repíteme|dime|di|puedes resumir|puedes repetir|haz un resumen de)(?:\s+(?:en|con)\s+(?:una|1|pocas|dos)\s+(?:sola\s+)?(?:frases?|oración|oraciones|palabras|línea))?[,:]?\s+(?:lo\s+que\s+(?:te\s+)?(?:acabo de\s+)?(?:cont(?:é|e|ar|arte)|dij[eo]|decir|decirte|dije))|qué\s+(?:es\s+lo\s+que\s+)?te\s+(?:acabo de\s+)?(?:conté|dije|contar|decir|he contado|he dicho))\??\.?$/iu,
  en: /^(?:(?:can you |please )?(?:sum up|summarize|repeat|recap)(?: in (?:one|a) (?:single )?sentence)?(?: what)(?: i)(?: just)? (?:told you|said)(?: in (?:one|a) sentence)?|what did i (?:just )?tell you)\??\.?$/iu,
  pt: /^(?:(?:me )?(?:resuma|resume|repita|repete|diga)(?: em (?:uma|1|poucas) (?:frases?|palavras|linha))?,? o que (?:eu )?(?:te |lhe )?(?:contei|disse|falei)|o que (?:eu )?(?:acabei de )?(?:te )?(?:contei|disse|falei|contar|dizer))\??\.?$/iu,
};

const SKIP_ES = new Set("ser estar haber tener ir poder querer deber hacer decir".split(" "));
const lemmas = (s: string): Set<string> => new Set(wordsOf(s).flatMap((w) => readVerb(w, "es").concat(readVerb(w.replace(/(?:me|te|se|lo|la|le|nos|los|las|les)$/u, ""), "es")).map((f) => f.inf).concat(readVerb(w, "es").length === 0 && /[aei]r$/.test(w) ? [w] : [])));
const FUNCTION_ES = new Set("a al de del en el la los las lo le les un una unos unas y o que qué quien quién quienes quiénes cuando cuándo donde dónde como cómo cuanto cuánto cuantos cuántos cuanta cuánta cuantas cuántas cual cuál por para con sin se me te nos mi mis tu tus su sus es son fue era está estaba ha he han no yo tú él ella ahora entonces hora día sí ya exactamente hoy ayer".split(" "));

const PERSON_THERE = /(?<!\p{L})(?:[Mm]is?|[Ee]l|[Ll]a|al|un|una)\s+\p{L}+|(?<!^)(?<![.»]\s)\p{Lu}\p{Ll}+/u;
/** ¿Dice lo contado lo que se pregunta? */
const ANSWERED: Array<[RegExp, RegExp]> = [
  [/^¿?(?:a |con |de |para |por )?qui[eé]n(?:es)?(?!\p{L})/iu, PERSON_THERE],
  [/^¿?(?:a |de |para |hacia )?d[oó]nde(?!\p{L})/iu, /(?<!\p{L})(?:en|a|al|desde|hacia|hasta|por|de)\s+(?:el|la|los|las|mi|un|una|casa|\p{Lu})/u],
  [/^¿?a qu[eé] hora(?!\p{L})/iu, /(?<!\p{L})(?:a|para|desde|hasta) las? (?:\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)/iu],
  [/^¿?(?:cu[aá]ndo|qu[eé] d[ií]a)(?!\p{L})/iu, /(?<!\p{L})(?:hoy|ayer|mañana|anoche|lunes|martes|miércoles|jueves|viernes|sábado|domingo|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|a las? (?:\d|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)|hace)(?!\p{L})/iu],
  [/^¿?por qu[eé](?!\p{L})/iu, /(?<!\p{L})(?:porque|por|ya que|como)(?!\p{L})/iu],
  [/^¿?para qu[eé](?!\p{L})/iu, /(?<!\p{L})para(?!\p{L})/iu],
];

/** «le prestó 50 dólares»: quien los recibió es quien debe. */
const MONEY = "((?:\\$\\s?)?\\d[\\d.,]*(?:\\s+mil)?(?:\\s*(?:dólares|pesos|euros|soles|reales|bolívares|quetzales|lempiras|colones|córdobas))?|dinero|plata|una lana|unos pesos)";
const LENT_ES: Array<[RegExp, (m: RegExpExecArray) => string]> = [
  [new RegExp(`^(tus?\\s.+?|(?:el|la)\\s.+?|\\p{Lu}\\p{Ll}+)\\s+le\\s+prest(?:ó|a)\\s+${MONEY}\\s+(?:a|al)\\s+(.+)$`, "iu"), (m) => `${m[3]} le debe ${m[2]} a ${m[1]!.charAt(0).toLowerCase()}${m[1]!.slice(1)}`],
  [new RegExp(`^(tus?\\s.+?|(?:el|la)\\s.+?|\\p{Lu}\\p{Ll}+)\\s+te\\s+prest(?:ó|a)\\s+${MONEY}$`, "iu"), (m) => `Tú le debes ${m[2]} a ${m[1]!.charAt(0).toLowerCase()}${m[1]!.slice(1)}`],
  [new RegExp(`^(?:le\\s+)?prest(?:aste|as)\\s+${MONEY}\\s+(?:a|al)\\s+(.+)$`, "iu"), (m) => `${m[2]} te debe ${m[1]}`],
];

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string): string => (/^\p{Lu}\p{Ll}+\s+(?:y|e)?\s*\p{Lu}|^\p{Lu}\p{Ll}+$/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** «Mi casero me escribió: «…». ¿Qué quiere mi casero?» */
const QUOTED = /^(?:(?:hoy|ayer|anoche|esta mañana|hace un rato),?\s+)?(mi\s+[^«"“,.:]{2,40}?|\p{Lu}\p{Ll}+(?:\s\p{Lu}\p{Ll}+)?|(?:el|la)\s+[^«"“,.:]{2,40}?)\s+me\s+(?:acaba de\s+)?(?:escrib(?:ió|e|ir)|mand(?:ó|a|ar)|dij(?:o)|dice|puso|pone|envi(?:ó|a|ar)|dej(?:ó|a)|pregunt(?:ó|a)|contest(?:ó|a)|respond(?:ió|e))[^«"“]{0,30}[«"“]([^»"”]{4,300})[»"”][.\s]*$/isu;
const WHAT_THEY_WANT = /^¿?(?:(?:me\s+)?(?:explicas?|explícame|dime|resume|resúmeme)\s+)?(?:y\s+)?(?:qué|que)\s+(?:es\s+lo\s+que\s+)?(?:(?:me|te)\s+)?(?:quiere|quieren|dice|dijo|pide|pidió|necesita|quiso decir|quiere decir|escribió|quería)(?:\s+(?:que haga|de mí))?(?:\s+(?:mi\s+\p{L}+|el\s+\p{L}+|la\s+\p{L}+|\p{Lu}\p{Ll}+|él|ella))?\??$/iu;

function aboutQuote(told: string, ask: string): string | null {
  const m = QUOTED.exec(told);
  if (!m || !WHAT_THEY_WANT.test(ask)) return null;
  return tellQuote(m[1]!.replace(/^mi(?=\s)/iu, "tu"), m[2]!);
}

const WHO_WHOM = {
  en: /^who(?:\s+(?:didn['’]?t|did\s+not|doesn['’]?t|did|is|was|has|is\s+going\s+to|will))?\s+(?:not\s+)?(\p{L}+)(?:\s+(?:at|to|for|about))?\s+(?:whom?|whose\s+\p{L}+)\??$/iu,
  pt: /^quem\s+(?:(?:não|nunca|foi que|é que|vai)\s+)?(\p{L}+)(?:\s+(?:a|em|para|de|com|por))?\s+quem\??$/iu,
};
/** «Who invited whom?», «quem convidou quem?», con el verbo de lo contado. */
function bothPeople(s: { told: string; ask: string }, lang: "en" | "pt"): boolean {
  const v = WHO_WHOM[lang].exec(s.ask)?.[1]?.toLowerCase();
  if (!v) return false;
  if (lang === "pt") {
    const asked = new Set(readVerb(v, "pt").map((f) => f.inf));
    return wordsOf(s.told).some((x) => readVerb(x, "pt").some((f) => asked.has(f.inf)));
  }
  const base = [...VERBS_EN].filter((b) => [b, pastEn(b), thirdEn(b), gerundEn(b), participleEn(b)].includes(v));
  return base.some((b) => [b, pastEn(b), thirdEn(b), gerundEn(b), participleEn(b)].some((f) => wordsOf(s.told).includes(f)));
}

/** La respuesta a algo que la persona acaba de contar, o null. */
export function whoAnswer(query: string, lang: PersonLang): string | null {
  const s = splitTold(query);
  if (!s) return null;
  if (lang === "es") {
    const quoted = aboutQuote(s.told, s.ask);
    if (quoted) return quoted;
  }
  const back = tellBack(s.told, lang);
  if (!back) return null;
  if (SUM_UP[lang].test(s.ask)) {
    if (/[.;!]\s+\S/.test(back)) return back;
    const head = { es: "Me contaste que ", en: "You told me that ", pt: "Você me contou que " }[lang];
    return `${head}${low(back)}`;
  }
  if (lang !== "es") return bothPeople(s, lang) ? back : null;
  // «¿Quién le debe a quién?», cuando uno le prestó al otro.
  if (/^¿?qui[eé]n(?:es)?\s+(?:le\s+)?debe(?:n)?(?!\p{L})/iu.test(s.ask) && !/(?<!\p{L})deb/iu.test(s.told)) {
    const line = back.replace(/\.$/, "").replace(/^(?:(?:ayer|hoy|anoche|el \p{L}+|la semana pasada),?\s+)/iu, "");
    for (const [re, say] of LENT_ES) {
      const m = re.exec(line);
      if (m) return `${cap(say(m))}.`;
    }
    return null;
  }
  // «¿Quién es más alto?»: la comparación ya está dicha entera.
  const than = /^¿?qui[eé]n\s+(?:es|era|está|corre|trabaja|gana|come|habla)\s+(?:el\s+|la\s+)?((?:más|menos)\s+\p{L}+|mayor|menor|mejor|peor)\??$/iu.exec(s.ask);
  if (than && !/(?<!\p{L})(?:pero|y)(?!\p{L})/iu.test(s.told) && new RegExp(`(?<!\\p{L})${than[1]!.replace(/s$/u, "s?")}\\s+que(?!\\p{L})`, "iu").test(s.told)) return back;
  const kind = ANSWERED.find(([q]) => q.test(s.ask));
  if (!kind || !kind[1].test(s.told)) return null;
  // Los verbos de la pregunta tienen que ser de lo contado, y las demás palabras también.
  const inTold = lemmas(s.told);
  const toldWords = new Set(wordsOf(s.told).map(bare));
  const asked = wordsOf(s.ask).filter((x) => !FUNCTION_ES.has(x));
  const both = /qui[eé]n(?:es)?.*(?<!\p{L})qui[eé]n(?:es)?(?!\p{L})/iu.test(s.ask);
  const times = (inf: string): number => wordsOf(s.told).filter((x) => x === inf || readVerb(x, "es").some((f) => f.inf === inf)).length;
  let verb = false;
  for (const x of asked) {
    const f = readVerb(x, "es").map((y) => y.inf).concat(/[aei]r$/.test(x) ? [x] : []);
    const same = f.find((y) => inTold.has(y));
    if (same) {
      // «Luis invitó a Marta y Marta invitó a Jorge. ¿Quién invitó a Jorge?»: hay que elegir.
      if (!both && !SKIP_ES.has(same) && times(same) > 1) return null;
      // «¿De quién es la casa?»: «casa» también es de «casar», y ahí es una cosa.
      const thing = new RegExp(`(?<!\\p{L})(?:el|la|los|las|un|una|mis?|tus?|sus?|del|al|de)\\s+${x}(?!\\p{L})`, "iu").test(s.ask);
      if (!SKIP_ES.has(same) && !thing) verb = true;
      continue;
    }
    if (!toldWords.has(bare(x))) return null;
  }
  if (!verb) return null;
  // «¿Quién enseñó a quién?»: fue la persona, y se dice.
  const first = /^(?:(?:no|ya|le|les|lo|la|los|las|se|me|te)\s+)*(\p{L}+)/iu.exec(back)?.[1] ?? "";
  const main = new Set(readVerb(first, "es").map((f) => f.inf));
  const about = asked.some((x) => readVerb(x, "es").some((f) => main.has(f.inf)));
  const you = about && /^¿?qui[eé]n/iu.test(s.ask) && readVerb(first, "es").length > 0 && readVerb(first, "es").every((f) => f.person === 1);
  return you ? `Tú ${low(back)}` : back;
}

/**
 * Lo contado, dicho a la persona, para dárselo al modelo cuando la pregunta
 * pide pensar: «¿De quién es el perro?» con «Tu vecino se quejó de que tu perro
 * ladra». null si no hay nada contado o no se sabe decir.
 */
export function toldHint(query: string, lang: PersonLang): { told: string; ask: string } | null {
  const s = splitTold(query);
  if (!s) return null;
  const quoted = lang === "es" ? QUOTED.exec(s.told) : null;
  const told = (quoted ? tellQuote(quoted[1]!.replace(/^mi(?=\s)/iu, "tu"), quoted[2]!) : null) ?? tellBack(s.told, lang);
  return told && told.replace(/\.$/, "") !== s.told.replace(/[.\s]+$/, "") ? { told, ask: s.ask } : null;
}
