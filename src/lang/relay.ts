/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * relay.ts: de «dile a Ana que me llame» al mensaje que Ana tiene que leer.
 *
 * Quien lo pide habla de Ana en tercera persona; el mensaje le habla a ella.
 * Antes se mandaba «me llame» tal cual. Aquí sale «Llámame», y de «que su
 * cita es el martes», «Tu cita es el martes».
 *
 * Solo se cambia lo que tiene una lectura. Si en la frase hay otra persona
 * («que Pedro perdió su cartera»), se deja como se dijo. Quien lo pide ve
 * siempre el texto antes de que salga.
 */
import { attachEs, conjugate, readVerb, thirdToSecond, wishInf } from "./persons";
import { contentToReader } from "./reader";
import { participleEn, pastEn, thirdEn, VERBS_EN } from "./verbsEn";
import { VERBS_PT } from "./verbsPt";

export type RelayLang = "es" | "en" | "pt";

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** A estas personas se les habla de usted. */
const FORMAL = /^(?:(?:mi|el|la|al)\s+)?(?:jef[ea]|patr[oó]na?|doctora?|dra?\.?|señora?|señorita|sra?\.?|don|doña|profesora?|maestr[oa]|licenciad[oa]|abogad[oa]|casera?o?|suegr[oa])(?!\p{L})/iu;

const OTHER_ES = /(?<!\p{L})(?:él|ella|ellos|ellas)(?!\p{L})/iu;
/** Un nombre propio dentro de la frase: ya no se sabe de quién es cada «su». */
const NAME_INSIDE = /(?<=\S\s)(?!(?:I|I'm|I'll|I've|God|Dios|Deus|WhatsApp|Navidad|Christmas|Natal|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Zoom|English|Spanish|Mom|Dad)\b)\p{Lu}\p{Ll}+/u;

const CLITIC_ES = "(?:se lo|se la|se los|se las|me lo|me la|me los|me las|te lo|te la|nos lo|nos la|me|nos|le|les|lo|la|los|las|se)";
const WISH_ES = new RegExp(`^(no\\s+)?((?:${CLITIC_ES}\\s+)?)(\\p{L}+)(?!\\p{L})(.*)$`, "isu");
const named = (t: string): boolean => /^(?!I(?:\b|'))\p{Lu}\p{Ll}+/u.test(t) || NAME_INSIDE.test(t);
/** Lo que se quiere, se extraña o se espera es a la persona, no a una cosa. */
const ABOUT_YOU = /^(?:quiero|amo|adoro|extraño|echo|espero|llamo|llamé|llamaré|veo|veré|recojo|recogeré|visito|visitaré|invito|acompaño|felicito|necesito|abrazo|busco|perdono|ayudo|ayudaré|admiro|odio)$/iu;
const FAMILY = /^(?:tener|poder|deber|venir|ir|estar|necesitar|querer|llegar|comer|salir|terminar|recibir|ser|saber|estudiar|trabajar|traer|comprar|pagar|hablar|llamar|pasar|vivir|dormir|tomar|manejar|haber|ver|leer|olvidar|encontrar)$/;

function yours(t: string): string {
  return t.replace(/(?<!\p{L})sus(?!\p{L})/giu, (m) => (m[0] === "S" ? "Tus" : "tus")).replace(/(?<!\p{L})su(?!\p{L})/giu, (m) => (m[0] === "S" ? "Tu" : "tu"));
}

/** «Llámame cuando pueda» → «cuando puedas»: quien recibe el encargo es quien puede. */
const whenYou = (rest: string): string =>
  rest.replace(/(?<!\p{L})(cuando|en cuanto|apenas|si)(\s+(?:no\s+|ya\s+)?(?:se\s+)?)(\p{L}+)(?!\p{L})(?!\s+(?:frío|calor|falta|sol|buen|mal|el|la|los|las|mi|un|una)(?!\p{L}))/giu, (all, c: string, mid: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 2 && ["pres", "subj", "fut"].includes(x.tense));
    return f && f.inf !== "haber" ? `${c}${mid.replace(/(?<!\p{L})se\s/iu, "te ")}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });
/** «Está su mamá», «viene el doctor»: detrás del verbo va quien lo hace. */
const SUBJECT_AFTER = /^\s+(?:sus?|mis?|tus?|el|la|los|las|un|una|tod[oa]s?)(?!\p{L})/iu;
const STATE = /^\s+(?:muy\s+|ya\s+)?(?:invitad|aceptad|aprobad|despedid|contratad|list|cansad|enferm|cit|atrasad|en la lista|en mi)/iu;

function spanish(text: string, to: string): string | null {
  const t = text.trim();
  if (OTHER_ES.test(t) || named(t)) return null;
  const formal = FORMAL.test(to.trim());
  const own = (x: string): string => (formal ? x : yours(x).replace(/(?<!\p{L})se (?=(?:te|le) )/iu, "se "));
  const m = WISH_ES.exec(t);
  if (!m) return null;
  const [, no, clitics, verb, rest] = m as unknown as [string, string | undefined, string, string, string];
  const inf = wishInf(verb, "es");
  // «que me llame», «que no venga», «que compre pan»: es un encargo.
  if (inf && !(clitics.trim() === "le" || clitics.trim() === "les")) {
    const said = verb.toLowerCase();
    const mine = clitics.trim().toLowerCase().split(/\s+/).filter(Boolean).map((c) => (c === "se" && !formal ? "te" : c));
    if (no) return cap(`no ${mine.length ? `${mine.join(" ")} ` : ""}${formal ? said : conjugate(inf, "subj", 1, "es")}${formal ? rest : whenYou(own(rest))}`);
    const order = formal ? said : conjugate(inf, "imper", 1, "es");
    return cap(attachEs(order, ...mine) + (formal ? rest : whenYou(own(rest))));
  }
  if (formal) return null;
  // «que la quiero mucho», «que le debo 20»: quien habla, a la persona.
  const first = readVerb(verb, "es").some((f) => f.person === 0 && ["pres", "pret", "fut"].includes(f.tense)) && !readVerb(verb, "es").some((f) => f.person === 2 && f.tense !== "imper");
  const c = clitics.trim().toLowerCase();
  if (first && (((c === "la" || c === "lo") && ABOUT_YOU.test(verb)) || (c === "le" && !/\sa(?:l)?\s+\p{L}/iu.test(rest)))) return cap(`${no ?? ""}te ${verb.toLowerCase()}${own(rest)}`);
  if (first && !c) {
    // «que ya no puedo ir con ella», «que estoy en su casa».
    const out = own(t);
    return out === t ? null : cap(out);
  }
  // «que tiene que venir», «que puede pasar mañana»: la persona hace algo.
  const f = readVerb(verb, "es").find((x) => x.person === 2 && ["pres", "pret", "fut", "impf"].includes(x.tense));
  if (f && (!c || c === "se") && FAMILY.test(f.inf) && !(f.inf === "ir" && /^\s+a\s+(?:llover|nevar|haber|hacer|ser)/iu.test(rest)) && !(f.inf === "ser" || f.inf === "haber")) {
    if (f.inf === "estar" ? !STATE.test(rest) : /^(?:venir|llegar|ir|salir|vivir|pasar|terminar)$/.test(f.inf) && SUBJECT_AFTER.test(rest)) return null;
    return cap(`${no ?? ""}${c === "se" ? "te " : ""}${thirdToSecond(verb)!}${own(rest)}`);
  }
  // «que su cita es el martes».
  if (/^sus?\s/iu.test(t)) return cap(own(t));
  return null;
}

const PRONOUN_EN = /(?<!\p{L})(?:she|he|her|him|his|hers|herself|himself)(?!\p{L})/iu;
const PEOPLE_EN = /(?<!\p{L})(?:my|the|a|our|her|his)\s+(?:mom|mother|dad|father|sister|brother|son|daughter|wife|husband|friend|boss|neighbor|cousin|aunt|uncle|grandma|grandpa|kids?|baby|teacher|doctor)(?!\p{L})/iu;
/** «pedro lost his keys», dictado en minúsculas: si no empieza por esto, puede hablar de otra persona. */
const START_EN = /^(?:she|he|her|his|i|we|it|there|that|this|if|when|the|my|please|don['’]t|today|tomorrow|tonight|all|everything|nobody|no)(?!\p{L})/iu;
const AFTER_OBJECT = "$|[.,;!?]|\\s+(?:and|but|or|at|in|on|for|when|very|so|to|tonight|tomorrow|today|now|soon|later|about|after|before|if|because|that|from|with|by|until|as|right|back|up|there|here|this|next|the|a|an|my|some|a lot|every|again)(?!\\p{L})";

function toYou(text: string): string {
  const s = text
    .replace(/(?<!\p{L})(she|he)['’]s(?!\p{L})(\s+)(\p{L}+)?/giu, (_m, _p, gap: string, next?: string) => `you${next && /(?:ed|en|been|got)$/iu.test(next) && [...VERBS_EN].some((v) => participleEn(v) === next.toLowerCase()) ? "'ve" : "'re"}${gap}${next ?? ""}`)
    .replace(/(?<!\p{L})(she|he)['’](ll|d)(?!\p{L})/giu, "you'$2")
    .replace(/(?<!\p{L})(?:she|he)\s+((?:\p{Ll}+ly|always|never|still|already|just)\s+)?(\p{L}+(?:['’]t)?)/giu, (_m, adv: string | undefined, v: string) => `you ${adv ?? ""}${baseOf(v)}`)
    .replace(/(?<!\p{L})(?:is|was)\s+(?:she|he)(?!\p{L})/giu, (x) => (/^is/i.test(x) ? "are you" : "were you"))
    .replace(/(?<!\p{L})(?:herself|himself)(?!\p{L})/giu, "yourself")
    .replace(/(?<!\p{L})hers(?!\p{L})/giu, "yours")
    .replace(/(?<!\p{L})him(?!\p{L})/giu, "you")
    .replace(/(?<!\p{L})his(?!\p{L})/giu, "your")
    .replace(new RegExp(`(?<!\\p{L})her(?=${AFTER_OBJECT})`, "giu"), "you")
    .replace(/(?<!\p{L})her(?!\p{L})/giu, "your");
  return s;
}
const KIN_EN = "(?:mom|mother|dad|father|sister|brother|son|daughter|wife|husband|friend|boss|neighbor|cousin|aunt|uncle|grandma|grandpa|kids?|children|baby|teacher|doctor|dog|cat)";
/**
 * Una frase sobre quien va a leerla: «I picked up his kids» → «I picked up
 * your kids». null si alguien más podría ser ese «he» o ese «her».
 */
export function englishToReader(text: string): string | null {
  const t = text.trim();
  const pron = /(?<!\p{L})(?:she|he|her|him|his|hers|herself|himself)(?!\p{L})/giu;
  if (!pron.test(t)) return t;
  pron.lastIndex = 0;
  if (NAME_INSIDE.test(t) || new RegExp(`(?<!\\p{L})(?:(?:my|the|an?|our)\\s+)${KIN_EN}(?!\\p{L})|(?<!\\p{L})(?:mom|dad|grandma|grandpa)(?!\\p{L})`, "iu").test(t)) return null;
  const kin = new RegExp(`(?<!\\p{L})(?:his|her)\\s+${KIN_EN}(?!\\p{L})`, "iu").exec(t);
  if (kin && pron.test(t.slice(kin.index + kin[0].length)) && !/kids|children/iu.test(kin[0])) return null;
  return toYou(t);
}

/** «needs» → «need», «is» → «are», «doesn't» → «don't»; el pasado queda igual. */
function baseOf(v: string): string {
  const w = v.toLowerCase().replace("’", "'");
  const odd: Record<string, string> = { is: "are", was: "were", has: "have", does: "do", "isn't": "aren't", "wasn't": "weren't", "hasn't": "haven't", "doesn't": "don't" };
  if (odd[w]) return odd[w]!;
  for (const b of VERBS_EN) if (thirdEn(b) === w) return b;
  return v;
}

function english(text: string, joint: string): string | null {
  const t = text.trim();
  if (named(t)) return null;
  // «tell Ana to call me», «tell her not to wait».
  if (joint === "to" || joint === "not to") {
    const said = toYou(t);
    return joint === "to" ? cap(said) : cap(`don't ${said}`);
  }
  if (!PRONOUN_EN.test(t) || PEOPLE_EN.test(t) || !START_EN.test(t)) return null;
  return cap(toYou(t));
}

const OTHER_PT = /(?<!\p{L})(?:eles|elas|deles|delas)(?!\p{L})/iu;
function portuguese(text: string, joint: string): string | null {
  let t = text.trim();
  if (OTHER_PT.test(t) || named(t)) return null;
  const before = t;
  // «para ela me ligar», «que ela me ligue»: es un encargo.
  if (joint === "para") {
    const m = /^(?:(?:ela|ele)\s+)?(não\s+)?((?:(?:me|nos|se|te|o|a|lhe)\s+)?)(\p{L}+)(?!\p{L})(.*)$/isu.exec(t);
    const inf = m && m[3]!.toLowerCase();
    if (!m || !inf || !VERBS_PT.has(inf)) return null;
    t = `${m[1] ?? ""}${m[2] ?? ""}${conjugate(inf, "subj", 2, "pt")}${m[4]}`;
  }
  t = t
    .replace(/^(?:ela|ele)\s+(?=(?:não\s+)?(?:me\s+|nos\s+)?(\p{L}+))/iu, (all, v: string) => (wishInf(v, "pt") ? "" : all))
    // «a consulta dela é na terça» → «sua consulta é na terça».
    .replace(/(?<!\p{L})(o|a|os|as)\s+(\p{L}+)\s+del[ea](?!\p{L})/giu, (_m, art: string, noun: string) => `${/s$/i.test(art) ? (/^a/i.test(art) ? "suas" : "seus") : /^a/i.test(art) ? "sua" : "seu"} ${noun}`)
    .replace(/(?<!\p{L})(no|na|nos|nas|do|da|dos|das|ao|à)\s+(\p{L}+)\s+del[ea](?!\p{L})/giu, (_m, art: string, noun: string) => {
      const fem = /^(?:na|nas|da|das|à)$/i.test(art);
      const pl = /s$/i.test(art);
      const prep = /^n/i.test(art) ? "na" : /^d/i.test(art) ? "da" : fem ? "à" : "ao";
      const shown = fem || prep === "à" || prep === "ao" ? (pl ? `${art}` : prep) : art;
      return `${shown} ${fem ? "sua" : "seu"}${pl ? "s" : ""} ${noun}`;
    })
    .replace(/(?<!\p{L})(amo|adoro|espero|quero|vejo|busco|levo|visito|ajudo|chamo)\s+(?:ela|ele)(?!\p{L})/giu, "$1 você")
    .replace(/(?<!\p{L})(com|para|de|por|sem)\s+(?:ela|ele)(?!\p{L})/giu, "$1 você")
    .replace(/(?<!\p{L})(?:ela|ele)(?!\p{L})/giu, "você")
    .replace(/(?<!\p{L})lhe(?!\p{L})/giu, "te")
    .replace(/^((?:eu\s+)?(?:não\s+)?)(?:a|o)\s+(?=(?:amo|adoro|espero|vejo|busco|visito)(?!\p{L}))/iu, "$1te ");
  const wish = /^(?:não\s+)?(?:(?:me|nos|se|te)\s+)?(\p{L}+)/iu.exec(t);
  return t === before && !(wish && wishInf(wish[1]!, "pt")) ? null : cap(t);
}

/**
 * El texto que recibe la persona. `joint` es la palabra que unía el encargo:
 * «que», «that», «to», «not to», «para». Sin una lectura clara, el texto como
 * se dijo.
 */
export function relayText(text: string, to: string, lang: RelayLang, joint: string): string {
  const j = joint.toLowerCase().replace(/\s+/g, " ").trim();
  if (!/^(?:que|that|to|not to|para)$/.test(j) || /[«»“”"\n]/.test(text)) return text.trim();
  if (lang === "es") {
    // Una frase sola la lee spanish(); lo demás («…y que traiga sus papeles»), reader.ts.
    const more = (): string | null => {
      const out = contentToReader({ to, content: text.trim().replace(/\.$/, ""), usted: false })?.replace(/, por favor(?=\.)/gu, "").replace(/\.$/, "");
      return out && out.toLowerCase() !== text.trim().toLowerCase() ? out : null;
    };
    return (/\sy\s+que\s/iu.test(text) ? (more() ?? spanish(text, to)) : (spanish(text, to) ?? more())) ?? text.trim();
  }
  const out = lang === "en" ? english(text, j) : portuguese(text, j);
  return out ?? text.trim();
}

/** La palabra que une el encargo con lo que se dice: «dile a Ana *que*…», «tell Ana *not to*…». */
export function jointBefore(whole: string, said: string): string {
  const head = whole.slice(0, whole.length - said.length);
  // «que diga: llego tarde», «saying…»: es el texto tal cual.
  if (/(?:que\s+diga|que\s+dice|saying|diciendo|dici[eé]ndole|dizendo|falando)\s*$/iu.test(head)) return "";
  const j = /(?<!\p{L})(que|that|not\s+to|to|para)\s*$/iu.exec(head)?.[1] ?? "";
  if (j) return j;
  // «diz para a Ana me ligar», sin nada en medio.
  return /^(?:n[ãa]o\s+)?(?:me\s+|nos\s+)?\p{L}+[aeio]r(?!\p{L})/iu.test(said) && /^(?:\S+\s+)?(?:diz|diga|fala|fale|pede|pe[çc]a|avis[ae])\s/iu.test(whole) ? "para" : "";
}

/** «pregúntale si viene mañana» → «¿Vienes mañana?». */
export function relayQuestion(text: string, to: string, lang: RelayLang, ask: string): string {
  const t = text.trim();
  const q = ask.trim().toLowerCase();
  const yesNo = /^(?:si|if|whether|se)$/.test(q);
  if (lang === "es") {
    let body = t;
    const m = /^((?:ya\s+|no\s+|ya\s+no\s+|también\s+)?(?:se\s+)?)(\p{L}+)(?!\p{L})(.*)$/isu.exec(t);
    const settled = m && SUBJECT_AFTER.test(m[3]!) && readVerb(m[2]!, "es").some((f) => /^(?:estar|ser|venir|llegar|ir|salir|vivir|pasar|terminar|empezar|haber)$/.test(f.inf));
    const you = m && !settled && !FORMAL.test(to) && !named(t) && thirdToSecond(m[2]!);
    if (m && you) body = `${m[1]!.replace(/(?<!\p{L})se\s/iu, "te ")}${you}${yours(m[3]!)}`;
    else if (!FORMAL.test(to) && !named(t)) body = yours(t);
    return `¿${cap(yesNo ? body : `${ask.trim()} ${body}`)}?`;
  }
  if (lang === "pt") {
    const body = (portuguese(t, "que") ?? t).replace(/^Você/, "você");
    const own = readVerb(body.split(/\s/)[0]!, "pt").some((f) => f.person === 2) ? `você ${body.charAt(0).toLowerCase()}${body.slice(1)}` : body;
    return `${cap(yesNo ? own : `${ask.trim()} ${own}`)}?`;
  }
  // Inglés: «if she is coming» → «Are you coming?», «if she wants» → «Do you want».
  const said = named(t) || PEOPLE_EN.test(t) ? t : toYou(t);
  const m = /^you(?:'(re|ve|ll|d)|\s+(\p{L}+))(.*)$/isu.exec(said);
  let body = said;
  if (m) {
    const aux: Record<string, string> = { re: "are", ve: "have", ll: "will", d: "would" };
    const v = (m[1] ? aux[m[1].toLowerCase()] : m[2])!.toLowerCase();
    if (/^(?:are|were|will|would|can|could|should|have|may|might)$/.test(v) && !(v === "have" && /^\s+(?:a|an|any|the|time|my|some|to)(?!\p{L})/iu.test(m[3]!))) body = `${v} you${m[3]}`;
    else {
      const past = [...VERBS_EN].find((b) => pastEn(b) === v && b !== v);
      body = past ? `did you ${past}${m[3]}` : `do you ${v}${m[3]}`;
    }
  }
  return `${cap(yesNo ? body : `${ask.trim()} ${body}`)}?`;
}

/**
 * El tropiezo que más hacen los modelos pequeños en español: «tu casero quiere
 * que te pagues». Tú pagas, y quien cobra es él: «que le pagues». «Que te
 * pagues un curso» sí es de uno mismo, y se queda.
 */
export const fixPaySlip = (text: string): string =>
  text.replace(/(?<!\p{L})((?:quiere|pide|exige|solicita|espera|necesita|reclama|demanda|requiere|insiste en)n?\s+que\s+(?:tú\s+)?)te(?=\s+pagues(?!\p{L})(?!\s+(?:un|una|unos|unas)(?!\p{L})))/giu, "$1le");
