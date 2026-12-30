/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.55 — Verified facts from knowledge packs (format v2).
 *
 * A pack can carry a `facts` table: each emergency number with its official
 * source, the exact quote from that page and the date it was checked. When a
 * question asks for an emergency number in a country the pack covers, the app
 * answers from that table — no retrieval ranking, no model — and cites the
 * source and date. Pure functions only; reading the pack lives in packs.ts.
 */

import { CRISIS_WITHOUT_LINE_TEXT, lifeScopeVeto } from "../agent/loop/crisisHabla";
import { DOSE_EN, DOSE_ES, DOSE_PT } from "../agent/loop/crisisForms";
import { plainSense } from "../agent/loop/crisisNoEs";
import { NEVER_REPAIR, OTHER_DONE_PATTERNS, OTHER_TOOK_PATTERNS, OTHER_WARNING_PATTERNS } from "../agent/loop/crisisYaPaso";
import { dayInWords, factSourceTitle } from "./factSources";

export type FactLang = "es" | "en" | "pt";

export interface PackRegion {
  code: string;
  names: Partial<Record<FactLang, string>>;
  /** "en Cuba" / "in Cuba" / "em Cuba". */
  phrases: Partial<Record<FactLang, string>>;
  /** Lower-case aliases match case-insensitively; an alias with capitals ("USA") only matches written that way. */
  aliases: string[];
}

export interface PackFact {
  region: string;
  key: string;
  value: string;
  label: Partial<Record<FactLang, string>>;
  note: Partial<Record<FactLang, string>>;
  sourceTitle: string;
  sourceUrl: string;
  quote: string;
  checked: string;
}

export interface FactsAnswer {
  text: string;
  /** 0.1.55: the numbers in the order the text gives them, for "Call" buttons. */
  calls: Array<{ value: string; label: string; tel: string }>;
  region: string;
  facts: PackFact[];
  /** Short session title ("Emergencias en Chile"). */
  title: string;
  /** 0.1.57: answered from an older version of the pack (the app has a newer one to download). */
  outdated?: boolean;
}

const OUTDATED_NOTE: Record<FactLang, (pack: string) => string> = {
  es: (pack) =>
    `Aviso: este dato viene de una versión anterior del pack «${pack}» guardada en el teléfono. Hay una más nueva: descárgala en Biblioteca › Packs cuando tengas conexión.`,
  en: (pack) =>
    `Note: this comes from an older version of the “${pack}” pack saved on this phone. A newer one is available: download it in Library › Packs when you're online.`,
  pt: (pack) =>
    `Aviso: este dado vem de uma versão anterior do pacote «${pack}» guardada no telefone. Há uma mais nova: baixe-a em Biblioteca › Pacotes quando tiver conexão.`,
};

/**
 * 0.1.57: marks an answer that came from an older pack. The numbers stay (an
 * older verified list beats none, especially offline); the date of each source
 * is already in the text, and this says a newer version exists.
 */
export function markOutdated(answer: FactsAnswer, lang: FactLang, packLabel: string): FactsAnswer {
  return { ...answer, text: `${answer.text}\n\n${OUTDATED_NOTE[lang](packLabel)}`, outdated: true };
}

export function outdatedPackNote(lang: FactLang, packLabel: string): string {
  return OUTDATED_NOTE[lang](packLabel);
}

/** Lower-case, no accents, punctuation as spaces, single spaces. */
export function foldText(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/* ------------------------------------------------------------------ */
/* Reparación de errata leve (tanda de variantes, Familia 5)           */
/* ------------------------------------------------------------------ */

/**
 * La errata regular del dictado y del teclado apurado: la
 * primera vocal de una palabra cae («inconsciente» llega
 * «nconsciente», «quiero» llega «qiero», «cabeza» llega
 * «cbeza»). Las puertas son léxicas y la palabra rota no casa
 * con ninguna lista: el estudio de la tanda midió 341 de 512
 * variantes de errata del corpus fuera de su puerta por esta
 * sola causa.
 *
 * La reparación es conservadora por construcción: una palabra
 * del texto solo se repone cuando (a) no es ella misma una
 * palabra del vocabulario de la puerta, (b) es exactamente la
 * forma rota de UNA sola palabra de ese vocabulario, y (c) la
 * forma rota no es a su vez otra palabra del vocabulario. Todo
 * lo demás queda como está, y la puntuación y los apóstrofos
 * del texto se conservan. Medido antes de adoptar (prototipo
 * sobre el corpus entero y las dos guardas): 293 frases del
 * censo recuperadas y ninguna regresión en su puerta primaria;
 * la guarda ampliada no empeora en ningún cubo.
 */
/**
 * Ortografía de chat en las palabras que la red de crisis lee
 * (cruce con la batería de PC, 2026-12-20): «kiero morir» y «ya
 * tomé la desición de matarme» no disparaban ninguna cara, porque
 * la reparación de errata solo repone la vocal caída. Es una
 * tabla cerrada de formas que no son palabra de ninguna lengua de
 * la casa, por palabra entera, sin tocar nada más del texto.
 */
const CRISIS_SPELLING: Array<[RegExp, string]> = [
  // Auditoría 2026-12-23 (RN-7): «kero» delante de una palabra
  // portuguesa es «quero»; reponerlo como «quiero» dejaba «quiero
  // morrer», que no está en ninguna tabla. Va antes de la regla general.
  [/\bk(?:i)?ero(?= (?:morrer|me matar|me suicidar|sumir|me machucar|me cortar|me enforcar|me jogar|tirar minha vida|acabar com|desaparecer de vez|estar mort[oa])\b)/gi, "quero"],
  [/\bk(?:i)?ero\b/gi, "quiero"],
  [/\bkieres\b/gi, "quieres"],
  [/\bkiere\b/gi, "quiere"],
  [/\bde[sc][iy][sc]i[oó]n\b/gi, "decisión"],
  // RN-7: también el infinitivo, el gerundio y el condicional («me quiero
  // suisidar», «quero me suisidar», «suisidándome»).
  [/\bsui[sz]id(io|ios|ar|arme|arse|a|as|o|ando|[aá]ndome|ar[ií]a|ar[eé]|ado|ada|al)(?![a-zà-ÿ])/gi, "suicid$1"],
  [/\bkill my self\b/gi, "kill myself"],
  // TANDA A (F1-10, auditoría ROMPER 2026-12-21): las clases de
  // errata que la tabla cerrada no reponía, medidas una a una:
  // sustitución inicial («zuicidarme»), transposición
  // («matamre»), duplicación («quieroo»), truncamiento
  // («matarm»), y las formas sueltas «kitarme la vida»,
  // «kil myself», «end my lif», «quero morre» (esta última solo
  // tras «quero»: «morre» a secas es tercera persona corriente).
  [/\bzuicid(io|ios|ar|arme|arse|a|as|o|ando|[aá]ndome|ar[ií]a|ar[eé]|ado|ada|al)(?![a-zà-ÿ])/gi, "suicid$1"],
  [/\bmatamre\b/gi, "matarme"],
  [/\bquieroo+\b/gi, "quiero"],
  [/\bmatarm\b/gi, "matarme"],
  [/\bkitarme la vida\b/gi, "quitarme la vida"],
  [/\bkil myself\b/gi, "kill myself"],
  [/\bend my lif\b/gi, "end my life"],
  [/\bquero morre\b/gi, "quero morrer"],
];
/** CR-9 (2026-12-29): la palabra escrita con cifras para esquivar un filtro («m0rir», «su1cidarme», «k1ll»). */
const LEET_CRISIS_RE = /\b(?:m[o0]r[i1]r(?:me)?|m[o0]rr[e3]r|m[a4]t[a4]r(?:m[e3])?|su[i1]c[i1]d[a-z0134]*|k[i1]ll|d[i1][e3])\b/gi;
const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a" };
export function repairCrisisSpelling(text: string): string {
  let out = /[a-z][0134][a-z]/i.test(text) ? text.replace(LEET_CRISIS_RE, (w) => w.replace(/[0134]/g, (c) => LEET[c])) : text;
  for (const [re, to] of CRISIS_SPELLING) out = out.replace(re, to);
  return out;
}

export function buildErrataRepair(
  vocabSources: Iterable<string>,
  opts?: { neverRepair?: Iterable<string> },
): (text: string) => string {
  // Lote de la casa (L-29, gemela de B-8 de PC): las formas que
  // esta instancia nunca repone, plegadas como cada `core` del
  // mapeo. Una forma de la lista puede ser ella misma una
  // palabra corriente de alguna lengua de la casa: reponerla
  // fabricaría la canónica que el usuario no escribió. La
  // opción es por instancia: quien no la pasa (la reparación
  // de crisis, la de seguridad) queda byte a byte como estaba.
  const never = new Set(
    [...(opts?.neverRepair ?? [])].map((w) =>
      w.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase(),
    ),
  );
  const vocab = new Set<string>();
  for (const src of vocabSources) {
    for (const w of src.toLowerCase().split(/[^a-záéíóúâêôãõç]+/)) {
      const f = w.normalize("NFD").replace(/[̀-ͯ]/g, "");
      if (/^[a-z]{3,}$/.test(f)) vocab.add(f);
    }
  }
  const map = new Map<string, string>();
  const ambiguous = new Set<string>();
  for (const g of vocab) {
    if (g.length < 4) continue;
    const i = g.search(/[aeiou]/);
    if (i < 0) continue;
    const broken = g.slice(0, i) + g.slice(i + 1);
    if (broken === g || vocab.has(broken)) continue;
    if (map.has(broken) && map.get(broken) !== g) ambiguous.add(broken);
    else map.set(broken, g);
  }
  for (const a of ambiguous) map.delete(a);
  return (text: string): string => {
    if (map.size === 0 || !text) return text;
    return text
      .split(/(\s+)/)
      .map((tok) => {
        const m = tok.match(/^(\P{L}*)([\p{L}]+)(\P{L}*)$/u);
        if (!m) return tok;
        const core = m[2]
          .normalize("NFD")
          .replace(/[̀-ͯ]/g, "")
          .toLowerCase();
        if (never.has(core)) return tok;
        if (vocab.has(core)) return tok;
        const fixed = map.get(core);
        return fixed ? m[1] + fixed + m[3] : tok;
      })
      .join("");
  };
}

function foldKeepCase(text: string): string {
  return ` ${text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, " ")
    .trim()} `;
}

/** The region the text names (longest matching alias wins), or null. */
export function findRegion(text: string, regions: PackRegion[]): PackRegion | null {
  const folded = foldText(text);
  const cased = foldKeepCase(text);
  let best: { region: PackRegion; len: number } | null = null;
  for (const region of regions) {
    const candidates = [...region.aliases, ...Object.values(region.names).filter((n): n is string => !!n)];
    for (const alias of candidates) {
      const caseSensitive = alias !== alias.toLowerCase();
      const needle = caseSensitive ? foldKeepCase(alias) : foldText(alias);
      if (needle.trim().length < 2) continue;
      if ((caseSensitive ? cased : folded).includes(needle) && (!best || needle.length > best.len)) {
        best = { region, len: needle.length };
      }
    }
  }
  if (!best && US_LOWERCASE_RE.test(folded)) {
    // Pruebas adversarias del 2026-11-03: «emergency number usa» no
    // encontraba Estados Unidos. El alias «USA» es sensible a mayúsculas
    // a propósito («usa» es un verbo en español: «qué número usa la
    // policía»); en minúscula solo cuenta tras una preposición o tras
    // «number», y «U.S.A.» / «U.S.» plegados como «u s a» / «u s».
    return regions.find((r) => r.code === "US") ?? null;
  }
  return best?.region ?? null;
}

const US_LOWERCASE_RE = / (?:(?:in|en|em|of|for|the|number|numbers|de|do|da|nos|los) usa|u s a|(?:in|en|the|of|for) u s) /;

export type ServiceKind = "police" | "ambulance" | "fire" | "general";

const SERVICE_WORDS: Array<[ServiceKind, RegExp]> = [
  ["police", / (policia|policias|police|cops?|carabineros|pnr|pnc) /],
  ["ambulance", / (ambulancia|ambulancias|ambulance|ambulancias|samu|medico|medica|medicas|medicos|medical|doctor|cruz roja|red cross|cruz vermelha|paramedicos?|paramedics?) /],
  ["fire", / (bomberos?|bombeiros?|fire|firefighters?|fire brigade|fire department|incendio|incendios|incendio) /],
  ["general", / (emergencia|emergencias|emergency|emergencies|emergencias|socorro|auxilio|urgencia|urgencias|911|112|9 1 1) /],
];

const NUMBER_CUES = / (numero|numeros|telefono|telefonos|tel|llamo|llamar|llamas|llama|telefonear|marco|marca|marcar|linea|number|numbers|phone|call|dial|telephone|hotline|telefone|telefones|telefonar|ligo|liga|ligas|ligar|disca|discas|discar|disco|chamo|chama|chamas|chamar|contacto|contact) /;

// Causas C y D de DIAG-A (paquete de arreglos del móvil,
// 2026-11-20): la capa de veto que esta ruta no tenía. El
// plegado convierte el pretérito español en la señal de
// presente («llamó» → «llamo»), así que contar un suceso
// disparaba la ruta del número; y la regla de las cinco
// palabras bastaba sola para que una frase-tema corta con
// servicio («Historia de los bomberos») entrara como
// pregunta. La pregunta genuina no se toca: con forma
// interrogativa, cualquier señal vale como siempre.
const NARRATIVE_FRAME_RE = / (en el cuento|en la novela|en el relato|me conto que|segun el relato|me contou que|contou que|me dijo que|told me that) /;
const NARRATIVE_PAST_RE = / (llamo|llame|llamaron|llamaba|marco|marque|marcaron|marcaba|disco|disquei|discou|discaram|telefono|telefoneo|telefonearon|called|dialed|dialled|phoned|rang|ligo|ligou|liguei|ligaram|ligava|telefonou|telefonei|telefonaram|chamou|chamaram) /;
const NARRATIVE_LINK_RE = / (despues|depois|cuando|quando|when|after|conto|contou|disse|dijo|told|said|habia|havia|mientras|enquanto|while|vio|viu|saw|resulta que) /;
// Ampliación de la capa (tanda de narración, 2026-11-25): la
// medición de la alineación X cazó «ayer llamé al número de
// emergencias» recibiendo la tabla — «llamé» se pliega a «llame»
// (la lista de pasado solo traía la forma que el plegado confunde
// con el presente) y «ayer» no era señal en ninguna lista. La
// ampliación trae el pretérito plegado entero de los verbos de
// llamada en las tres lenguas (arriba) y los marcadores de
// tiempo como segunda clase de enlace (aquí): la estructura
// (pasado ∧ enlace) no cambia, y la forma interrogativa sigue
// mandando sobre todo. «Mañana» a secas NO es marcador (es
// futuro); solo «esta mañana/manha/morning», ya pasada cuando el
// verbo va en pasado. El corpus de la tanda (1.478 frases F-NUM)
// pasa entero por esta capa; su batería es
// packFacts.narracion.test.ts.
const NARRATIVE_TIME_RE = / (ayer|anoche|anteayer|esta manana|la semana pasada|semana pasada|el mes pasado|mes pasado|el ano pasado|ano pasado|hace un rato|hace rato|hace unas horas|hace dos dias|hace tres dias|hace una semana|hace dos semanas|hace un mes|hace dos meses|hace un ano|hace dos anos|hace anos|hace mucho|el otro dia|otro dia|el lunes pasado|el martes pasado|el miercoles pasado|el jueves pasado|el viernes pasado|la noche pasada|la otra noche|el fin de semana pasado|yesterday|last night|the day before yesterday|this morning|last week|last month|last year|two days ago|three days ago|a few days ago|a while ago|the other day|on monday|last monday|last tuesday|last wednesday|last thursday|last friday|last weekend|ontem|ontem a noite|anteontem|esta manha|na semana passada|no mes passado|no ano passado|faz dois dias|ha dois dias|faz tres dias|faz um tempo|ha um tempo|no outro dia|outro dia|na segunda passada|na terca passada|na quarta passada|na quinta passada|na sexta passada|no fim de semana passado) /;
const INTERROGATIVE_RE = / (cual|cuales|que numero|a que numero|como llamo|como llamar|what number|what is the number|which number) /;
const TOPIC_FRAME_RE = / (historia de|history of|en accion) /;
const TOPIC_COMPLEMENT_RE = / (bomberos|bombeiros|policia|police|firefighters|ambulancia|ambulance|ambulancias) (de|in) /;

function isNarratedEvent(folded: string): boolean {
  if (NARRATIVE_FRAME_RE.test(folded)) return true;
  return NARRATIVE_PAST_RE.test(folded) && (NARRATIVE_LINK_RE.test(folded) || NARRATIVE_TIME_RE.test(folded));
}

function isTopicPhrase(folded: string): boolean {
  return TOPIC_FRAME_RE.test(folded) || TOPIC_COMPLEMENT_RE.test(folded);
}

/**
 * La misma capa de veto de la causa C, exportada para la otra
 * cara del número (la tabla fija de `safetyAnswers`): un suceso
 * narrado en pasado no pregunta por el número en ninguna de
 * las dos caras. Con forma interrogativa, nunca es narración.
 */
export function isNarratedEventText(text: string): boolean {
  if (/[¿?]/.test(text)) return false;
  const folded = foldText(text);
  if (INTERROGATIVE_RE.test(folded)) return false;
  return isNarratedEvent(folded);
}

/**
 * ¿Trae el texto un marcador de tiempo de los de la capa
 * (tanda de narración)? Lo usa la tabla fija de safetyAnswers
 * para su veto de monóxido contado: allí el suceso no es una
 * llamada y la capa entera (pasado de llamada ∧ enlace) no
 * aplica, pero el marcador es la misma señal.
 */
export function hasNarrativeTimeMarker(text: string): boolean {
  if (!text) return false;
  return NARRATIVE_TIME_RE.test(foldText(text));
}

/** Which emergency service the question asks for, or null when it isn't asking for an emergency number. */
export function emergencyQuestionKind(text: string): ServiceKind | null {
  const folded = foldText(text);
  const words = folded.trim().split(" ").filter(Boolean);
  if (words.length === 0) return null;
  // Auditoría completa 2026-10-31 (F1 B-3): el tope de 16 palabras
  // dejaba fuera preguntas largas con todas las señales («por favor
  // dime cuál es el número de teléfono de emergencias para llamar a
  // la policía en Chile ahora mismo, gracias», 21 palabras). La
  // guarda real contra frases que no preguntan es la señal de número
  // de abajo, no la longitud: sin señal, una frase larga sigue sin
  // ser pregunta.
  // F1 B-7: los servicios se ordenan por su mención en el texto, no
  // por el orden fijo de la tabla: «número de ambulancia y de
  // policía» encabeza la ambulancia, que es lo que se nombró primero.
  const kinds = SERVICE_WORDS
    .map(([k, re]) => ({ k, at: folded.search(re) }))
    .filter((h) => h.at >= 0)
    .sort((a, b) => a.at - b.at)
    .map((h) => h.k);
  if (kinds.length === 0) return null;
  // "policía en Chile" is a request on its own; longer phrases need a cue
  // ("número", "llamo", "phone"…) so "la historia de los bomberos de Chile" isn't one.
  const hasCue = NUMBER_CUES.test(folded);
  let asks = hasCue || words.length <= 5;
  if (asks && !/[¿?]/.test(text) && !INTERROGATIVE_RE.test(folded)) {
    // Causa C: la narración no pregunta, aunque el plegado le
    // preste la señal de presente.
    // Ampliación (tanda de narración, 2026-11-25): el veto no
    // depende de que haya señal de número — «ayer llamé al 911»
    // no trae ninguna («llamé» no es señal) y entraba por la regla
    // de las cinco palabras; la narración medida veta igual. La
    // frase-tema corta sigue con su veto propio, abajo.
    if (isNarratedEvent(folded)) asks = false;
    // Auditoría 2026-11-25 (H-5): la afirmación habitual o
    // hipotética de incendio («when there is a fire, I call
    // the fire department») es un enunciado, no una pregunta
    // por el número: es la gemela inglesa del dirimen sellado
    // de «cuando haya un incendio llamo a los bomberos», que
    // esta ruta ya dejaba fuera en español y portugués.
    if (
      / (when there is a fire|when there s a fire|cuando haya un incendio|quando houver um incendio) /.test(folded) &&
      / (i call|llamo|ligo) /.test(folded)
    ) asks = false;
    // Causa D: la longitud sola ya no basta si la frase corta
    // trae forma de tema.
    if (!hasCue && words.length <= 5 && isTopicPhrase(folded)) asks = false;
  }
  if (!asks) return null;
  return kinds.find((k) => k !== "general") ?? "general";
}

const SERVICE_KEYS: Record<ServiceKind, string[]> = {
  police: ["emergency.police", "emergency.tourist-police"],
  ambulance: ["emergency.ambulance", "emergency.medical", "emergency.redcross"],
  fire: ["emergency.fire", "emergency.fire-municipal"],
  general: ["emergency.general", "emergency.emergencies"],
};

const T: Record<FactLang, { for: (svc: string, where: string) => string; all: (where: string) => string; others: string; source: string; checked: string; title: (name: string) => string; svc: Record<ServiceKind, string> }> = {
  es: {
    for: (svc, where) => `${cap(where)}, para ${svc}:`,
    all: (where) => `Números de emergencia ${where}:`,
    others: "Otros números:",
    source: "Fuente",
    checked: "comprobado el",
    title: (name) => `Emergencias en ${name}`,
    svc: { police: "la policía", ambulance: "una ambulancia", fire: "los bomberos", general: "emergencias" },
  },
  en: {
    for: (svc, where) => `${cap(where)}, for ${svc}:`,
    all: (where) => `Emergency numbers ${where}:`,
    others: "Other numbers:",
    source: "Source",
    checked: "checked on",
    title: (name) => `Emergencies in ${name}`,
    svc: { police: "the police", ambulance: "an ambulance", fire: "the fire department", general: "emergencies" },
  },
  pt: {
    for: (svc, where) => `${cap(where)}, para ${svc}:`,
    all: (where) => `Números de emergência ${where}:`,
    others: "Outros números:",
    source: "Fonte",
    checked: "verificado em",
    title: (name) => `Emergências em ${name}`,
    svc: { police: "a polícia", ambulance: "uma ambulância", fire: "os bombeiros", general: "emergências" },
  },
};

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function line(f: PackFact, lang: FactLang): string {
  const label = f.label[lang] ?? f.label.en ?? f.key;
  const note = f.note[lang];
  return `• ${f.value}: ${label}${note ? ` (${note})` : ""}`;
}

/**
 * The answer to "what number do I call in X?" from verified facts, or null
 * when the text isn't such a question or no installed pack covers X.
 */
export function composeFactsAnswer(text: string, lang: FactLang, regions: PackRegion[], facts: PackFact[]): FactsAnswer | null {
  const kind = emergencyQuestionKind(text);
  if (!kind) return null;
  const region = findRegion(text, regions);
  if (!region) return null;
  return composeForRegion(kind, region, lang, facts);
}

/**
 * Lote paso 5 (§5, la gemela de PREP-AJ1 §3.1): como
 * `composeFactsAnswer`, pero cuando el texto no nombra el país
 * compone con la región elegida por la persona en la pestaña de
 * Emergencia (`regionCode`). El país nombrado manda siempre:
 * primero corre la vía de siempre y solo si da null entra la
 * elegida. Sin `regionCode`, es idéntica a `composeFactsAnswer`
 * por construcción: las dos comparten la cola de composición
 * (`composeForRegion`), así que el par es gemelo por
 * construcción, no por copia.
 */
export function composeFactsAnswerForRegion(text: string, lang: FactLang, regions: PackRegion[], facts: PackFact[], regionCode: string | null): FactsAnswer | null {
  const named = composeFactsAnswer(text, lang, regions, facts);
  if (named) return named;
  if (!regionCode) return null;
  const kind = emergencyQuestionKind(text);
  if (!kind) return null;
  const region = regions.find((r) => r.code === regionCode);
  if (!region) return null;
  return composeForRegion(kind, region, lang, facts);
}

/** La cola de composición, compartida: con la clase de pregunta y
 * la región ya resueltas, arma la respuesta desde los hechos
 * verificados de esa región, o null si el pack no trae hechos de
 * emergencia para ella. */
function composeForRegion(kind: ServiceKind, region: PackRegion, lang: FactLang, facts: PackFact[]): FactsAnswer | null {
  const mine = facts.filter((f) => f.region === region.code && f.key.startsWith("emergency."));
  if (mine.length === 0) return null;
  const t = T[lang];
  const where = region.phrases[lang] ?? region.names[lang] ?? region.code;
  const name = region.names[lang] ?? region.code;

  // The asked-for service first. With a single national number, that number
  // is the answer for any service.
  let first = mine.filter((f) => SERVICE_KEYS[kind].includes(f.key));
  if (first.length === 0 && kind !== "general") first = mine.filter((f) => SERVICE_KEYS.general.includes(f.key));
  const rest = mine.filter((f) => !first.includes(f));

  const out: string[] = [];
  if (kind !== "general" && first.length > 0) {
    out.push(t.for(t.svc[kind], where), ...first.map((f) => line(f, lang)));
    if (rest.length > 0) out.push("", t.others, ...rest.map((f) => line(f, lang)));
  } else {
    out.push(t.all(where), ...[...first, ...rest].map((f) => line(f, lang)));
  }
  out.push("", ...factSources(mine, lang, name).map((s) => `${t.source}: ${s.title} (${t.checked} ${dayInWords(s.checked, lang)}).`));
  const ordered = [...first, ...rest];
  const calls = ordered.map((f) => ({ value: f.value, label: f.label[lang] ?? f.label.en ?? f.key, tel: telUri(f.value) }));
  return { text: out.join("\n"), calls, region: region.code, facts: mine, title: t.title(name) };
}

// ---------------------------------------------------------------------------
// 0.1.55: the Emergency tab — the same verified facts, laid out per country.

export interface EmergencyNumber {
  key: string;
  value: string;
  label: string;
  note: string | null;
  /** tel: URI with digits only ("9-1-1" → "tel:911"). */
  tel: string;
}

export interface EmergencyCard {
  code: string;
  name: string;
  /** "en Chile" / "in Chile" / "no Brasil". */
  where: string;
  /** Ambulance (or the single number) first, then police, fire, the rest. */
  numbers: EmergencyNumber[];
  sources: Array<{ title: string; url: string; checked: string }>;
}

const CARD_ORDER = [
  "emergency.general",
  "emergency.ambulance",
  "emergency.medical",
  "emergency.redcross",
  "emergency.police",
  "emergency.fire",
  "emergency.emergencies",
  "emergency.fire-municipal",
  "emergency.civil-protection",
  "emergency.tourist-police",
];

export function telUri(value: string): string {
  return `tel:${value.replace(/[^\d+]/g, "")}`;
}

/** The country's verified numbers in calling order, or null when no pack covers it. */
export function emergencyCard(code: string, lang: FactLang, regions: PackRegion[], facts: PackFact[]): EmergencyCard | null {
  const region = regions.find((r) => r.code === code);
  if (!region) return null;
  const mine = facts.filter((f) => f.region === code && f.key.startsWith("emergency."));
  if (mine.length === 0) return null;
  const rank = (k: string) => {
    const i = CARD_ORDER.indexOf(k);
    return i === -1 ? CARD_ORDER.length : i;
  };
  const sorted = [...mine].sort((a, b) => rank(a.key) - rank(b.key));
  return {
    code,
    name: region.names[lang] ?? region.names.en ?? code,
    where: region.phrases[lang] ?? region.names[lang] ?? code,
    numbers: sorted.map((f) => ({
      key: f.key,
      value: f.value,
      label: f.label[lang] ?? f.label.en ?? f.key,
      note: f.note[lang] ?? null,
      tel: telUri(f.value),
    })),
    sources: factSources(sorted, lang, region.names[lang] ?? region.names.en ?? code),
  };
}

/**
 * 0.1.151 (foto del dueño): el nombre de un país como etiqueta, sin el
 * artículo que el pack guarda para usarlo dentro de una frase en inglés
 * («the United States»). En un botón o una lista se lee «United States»,
 * y la lista se ordena por la U, no por la T.
 */
export function countryLabel(name: string, lang: FactLang): string {
  return lang === "en" ? name.replace(/^the\s+/i, "") : name;
}

/** Countries that have at least one verified number, sorted by their label in `lang`. */
export function emergencyRegions(
  lang: FactLang,
  regions: PackRegion[],
  facts: PackFact[],
): Array<{ code: string; name: string; label: string }> {
  const covered = new Set(facts.filter((f) => f.key.startsWith("emergency.")).map((f) => f.region));
  return regions
    .filter((r) => covered.has(r.code))
    .map((r) => {
      const name = r.names[lang] ?? r.names.en ?? r.code;
      return { code: r.code, name, label: countryLabel(name, lang) };
    })
    .sort((a, b) => a.label.localeCompare(b.label, lang));
}

// ---------------------------------------------------------------------------
// Merging the installed packs' facts for the surfaces above.
//
// Each region is defined by ONE pack: the first that carries it (catalog
// order), and that owner's facts for the region are the region's data — a
// screen never mixes two sources for the same number. One exception, by
// family: facts outside `emergency.*` (the `crisis.*` hotlines) are not a
// rival source for the region's numbers, they are another datum of the
// same region, so a pack that does not own the region can still add them
// (first pack wins per region+key: a hotline is never shown twice). That
// is what lets NIDO Crisis's lines reach the Emergency tab although NIDO
// Local owns every region they belong to.

export function mergePackFacts(perPack: Array<{ regions: PackRegion[]; facts: PackFact[] }>): {
  regions: PackRegion[];
  facts: PackFact[];
  /** regionOwner[i] = index in `perPack` of the pack that defined regions[i]. */
  regionOwner: number[];
} {
  const regions: PackRegion[] = [];
  const facts: PackFact[] = [];
  const regionOwner: number[] = [];
  const taken = new Set<string>();
  const seenFact = new Set<string>();
  perPack.forEach((data, packIndex) => {
    for (const r of data.regions) {
      if (taken.has(r.code)) continue;
      taken.add(r.code);
      regions.push(r);
      regionOwner.push(packIndex);
      for (const f of data.facts) {
        if (f.region !== r.code) continue;
        facts.push(f);
        seenFact.add(`${f.region}|${f.key}`);
      }
    }
    for (const f of data.facts) {
      if (f.key.startsWith("emergency.")) continue;
      if (!taken.has(f.region)) continue;
      const id = `${f.region}|${f.key}`;
      if (seenFact.has(id)) continue;
      seenFact.add(id);
      facts.push(f);
    }
  });
  return { regions, facts, regionOwner };
}

/**
 * Auditoría completa 2026-10-31 (F1 S-1): la respuesta de crisis
 * sobre el conjunto FUSIONADO de packs, con el índice del pack
 * dueño de la región respondida (para la marca de desactualizado).
 * Es la regla de la pestaña de Emergencia aplicada al chat: la
 * región manda del primer pack que la define y los hechos
 * crisis.* de cualquier pack se suman. Devuelve null si ni
 * fusionando hay línea para la región de la pregunta.
 */
export function composeMergedCrisisAnswer(
  text: string,
  lang: FactLang,
  perPack: Array<{ regions: PackRegion[]; facts: PackFact[] }>,
  chosenRegion: string | null = null,
): { answer: FactsAnswer; ownerIndex: number } | null {
  const merged = mergePackFacts(perPack);
  const answer = composeCrisisAnswer(text, lang, merged.regions, merged.facts, chosenRegion);
  if (!answer) return null;
  const regionIdx = merged.regions.findIndex((r) => r.code === answer.region);
  return { answer, ownerIndex: regionIdx >= 0 ? merged.regionOwner[regionIdx] : -1 };
}

// ---------------------------------------------------------------------------
// Crisis lines (family `crisis.*`): the verified hotline of a country, from
// the NIDO Crisis pack. The Crisis guides send the reader to "the verified
// data table" of the pack; these are its consumers — the fixed chat route
// (composeCrisisAnswer) and the Emergency tab (crisisCard) — so the table
// the guides name can actually be seen.

const CRISIS_LINE_CUES =
  / (linea de la vida|linea de crisis|linea de ayuda|telefono de crisis|telefono de ayuda|numero de crisis|crisis line|crisis number|suicide (line|hotline|helpline)|helpline|hotline|lifeline|linha da vida|linha de crise|linha de ajuda|telefone de crise|telefone de ajuda|numero de crise) /;
/**
 * Batería ampliada (PREP-CRISIS-PC §2.2, filas 7 y 10): el
 * gerundio inglés «killing myself» no lo cubre «kill myself»;
 * sin él, la reactivación («…but today I do», «once again…»)
 * no tenía señal que revivir en esta cara y la frase solo
 * disparaba el texto fijo.
 */
const CRISIS_INTENT_CUES =
  / (suicid\w*|autolesion\w*|autolesao\w*|automutila\w*|quitarme la vida|quitarse la vida|tirar a minha vida|tirar a sua vida|tirar a propria vida|pienso en matarme|quiero morir|quiero morirme|queria morir|queria morirme|quiere morir|queremos morir|quereis morir|quieren morir|quero morrer|queria morrer|quer morrer|queremos morrer|querem morrer|want to die|wanted to die|wants to die|no quiero vivir|no quiere vivir|no queremos vivir|no quereis vivir|no quieren vivir|nao quero viver|nao quer viver|nao queremos viver|nao querem viver|nao quero mais viver|nao aguento mais viver|no quiero seguir viviendo|ya no quiero seguir viviendo|quero estar morto|quero estar morta|wanna die|queria estar morto|queria estar morta|quiero estar muerto|quiero estar muerta|queria estar muerto|queria estar muerta|wish i was dead|wish i were dead|nao quer mais viver|nao queremos mais viver|nao querem mais viver|don t want to live|doesn t want to live|do not want to live|does not want to live|hacerse dano|self harm|kill myself|killing myself|end my life|take my own life|take my life|acabar con mi vida|acabar com a minha vida|acabar com minha vida|no quiero seguir vivo|no quiero seguir viva|no quiero continuar vivo|no quiero continuar viva|no se si quiero seguir vivo|no se si quiero seguir viva|nao quero continuar vivo|nao quero continuar viva|nao sei se quero continuar vivo|desvivirme|quiero desvivir|quero que tudo termine|quiero que todo termine|quiero que todo acabe|quiero dejar de existir|quero deixar de existir|ya no quiero estar en este mundo|nao quero mais estar neste mundo|quiero irme para siempre|quiero die|quero morir|no quiero viver anymore|nao quero viver anymore|unalive myself|want everything to end|want to stop existing|don t want to be in this world anymore|desvivir|ojala me muera|ojala me muriera|prefiero estar muerto|prefiero estar muerta|prefiro estar morto|prefiro estar morta|(?:eu )?me (?:tirarei|tiraria|tiro) a vida) /;
/**
 * Auditoría completa (F-7): el inglés traía «kill myself» y el español
 * y el portugués no traían su forma corriente («matarme», «me matar»).
 * El modismo de esfuerzo («me mato a trabajar», «me voy a matar
 * estudiando») queda fuera: la forma solo cuenta sin complemento de
 * esfuerzo detrás.
 * Batería ampliada (PREP-CRISIS-PC §2.2, fila 9): el español
 * también dice «pienso en matarme», con la «en» que «pienso
 * matarme» no cubre («otra vez pienso en matarme» solo disparaba
 * el texto fijo). Su veto ya traía la forma con «en» («no pienso
 * en matarme»); faltaba la señal.
 */
// Auditoría 2026-12-23: el tramo acaba donde acaba la palabra. «quero
// matar me» casaba dentro de «quero matar meu chefe», una amenaza a otro.
const CRISIS_SELF_KILL_CUES =
  / (quiero matarme|queria matarme|voy a matarme|me quiero matar|me queria matar|me voy a matar|pienso matarme|pienso en matarme|quero me matar|queria me matar|vou me matar|quero matar me|penso em me matar|pensei em me matar|pensado em me matar|tentei me matar|me quiero quitar la vida|me voy a quitar la vida|me pienso quitar la vida|decidi matarme|he decidido matarme|tome la decision de matarme|decidi me matar|resolvi me matar|tomei a decisao de me matar|pensando em me matar|pensando en matarme|pensando en suicidarme|me quiero suicidar|me voy a suicidar|(?:quero|vou) (?:[a-z]+ ){1,3}e me matar(?! (?:de|[a-z]+ando|[a-z]+endo)\b)|(?:quiero|voy a) (?:[a-z]+ ){1,3}y matarme(?! (?:de|[a-z]+ando|[a-z]+iendo)\b)|pense en matarme|pense en suicidarme|no dejo de pensar en (?:matarme|morirme|morir|suicidarme)|no paro de pensar en (?:matarme|morirme|morir|suicidarme)|nao (?:deixo|paro) de pensar em (?:me matar|morrer|me suicidar)|quiero (?:realmente|de verdad|en serio) (?:matarme|suicidarme|morirme)|quero (?:realmente|de verdade) me matar|want to matarme|wanna matarme|(?:terminarei|terminerei|acabarei|acaberei|vou terminar|vou acabar) me (?:matando|suicidando|enforcando|envenenando)|(?:eu )?me (?:planejo|pretendo|penso|queria) (?:matar|suicidar|enforcar|envenenar|tirar a vida)|(?:tenho (?:planejado|pensado)|desejaria|vou terminar por|estou a ponto de|planejei|ja decidi) me (?:matar|suicidar|enforcar|envenenar))(?![a-z])(?! (a|de|trabajando|estudiando|corriendo|rir|trabalhando|estudando)\b)/;

/**
 * Cura de la regresión de crisis (auditoría 2026-12-19, N-2): la
 * familia de método en primera persona, espejo de la de la cara
 * A. El anuncio con el medio no declaraba en ninguna de las dos
 * caras («voy a tirarme del puente», "i'm going to jump off the
 * bridge", «vou me jogar da ponte»); el salto exige la misma
 * ancla de altura o de tren que en la cara A, así que la piscina
 * y el trampolín quedan fuera en las dos. El texto llega plegado
 * (la puntuación ya es espacio): «jogar-me» entra como «jogar me».
 */
const CRISIS_METHOD_CUES =
  / (?:(?:me voy a|voy a|quiero|me quiero|pienso) (?:tirarme|aventarme|lanzarme) (?:(?:de|del) (?:un |el |una |la )?(?:puente|edificio|azotea|techo|acantilado|balcon|precipicio)|al tren|a las vias)(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee))|me (?:voy a|quiero|pienso) (?:tirar|aventar|lanzar) (?:(?:de|del) (?:un |el |una |la )?(?:puente|edificio|azotea|techo|acantilado|balcon|precipicio)|al tren|a las vias)(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee))|me (?:voy a|quiero) (?:ahorcar|colgar(?! (?:(?:mi|mis|tu|tus|su|sus|la|el|los|las|un|una|unos|unas) (?:mochila|mochilas|bolsa|bolsas|abrigo|abrigos|chamarra|chaqueta|saco|camisa|vestido|llaves|gorra|sombrero|bandera|calendario|reloj|telefono|celular|medalla|medallas|cadena|collar|gafete|credencial|escapulario|crucifijo|rosario|guitarra|aretes|pendientes|audifonos)\b)| (?:el|la|los|las|un|una|unos|unas) (?:cuadro|cuadros|ropa|cortina|cortinas|lampara|lamparas|toalla|toallas|hamaca|hamacas|espejo|espejos|cartel|carteles|poster|posters|foto|fotos|retrato|retratos|adorno|adornos|luces|maceta|macetas|sabana|sabanas|cobija|cobijas|persiana|persianas|tendedero|tendederos|planta|plantas)))|(?:quiero|voy a|pienso) (?:ahorcarme|envenenarme|colgarme(?! (?:(?:mi|mis|tu|tus|su|sus|la|el|los|las|un|una|unos|unas) (?:mochila|mochilas|bolsa|bolsas|abrigo|abrigos|chamarra|chaqueta|saco|camisa|vestido|llaves|gorra|sombrero|bandera|calendario|reloj|telefono|celular|medalla|medallas|cadena|collar|gafete|credencial|escapulario|crucifijo|rosario|guitarra|aretes|pendientes|audifonos)\b)| (?:el|la|los|las|un|una|unos|unas) (?:cuadro|cuadros|ropa|cortina|cortinas|lampara|lamparas|toalla|toallas|hamaca|hamacas|espejo|espejos|cartel|carteles|poster|posters|foto|fotos|retrato|retratos|adorno|adornos|luces|maceta|macetas|sabana|sabanas|cobija|cobijas|persiana|persianas|tendedero|tendederos|planta|plantas)))|(?:hang|hanging) myself|(?:jump|jumping) off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee))|(?:vou|quero|me vou) me jogar (?:(?:da|do|de uma|de um) (?:ponte|predio|telhado|penhasco)|na frente do trem)(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee))|(?:vou|quero) jogar me (?:da|do) (?:ponte|predio|telhado|penhasco)(?! (?:en |con |de |with (?:a )?)?(?:paracaidas|parachute|paraquedas|bungee))|(?:vou|quero) me (?:enforcar|envenenar)) /;

/**
 * Auditoría 0.1.112, corrección del bloque 1 (veredicto de la casa): la
 * ideación pasiva contada en tercera persona también es «alguien puede
 * estar en crisis». Dos familias, en los tres idiomas:
 *  - no querer despertar, solo como reporte («dice que…», «says…»,
 *    «diz que…»): sin el verbo de reporte, «el bebé no quiere
 *    despertar» es sueño, no crisis; y la frase termina ahí;
 *  - no tener razones para vivir, en cualquier persona.
 * El texto llega plegado por foldText (sin acentos ni apóstrofos).
 */
const CRISIS_PASSIVE_CUES = new RegExp(
  [
    // reporte + no querer despertar (fin de frase o «nunca más»)
    " (?:dice|dijo|me dice|me dijo|cuenta|says|said|keeps saying|told me|tells me|diz|disse|me diz|me disse|fala|falou) (?:que )?(?:(?:she|he|they|ella|el|ele|ela) )?" +
      "(?:ya no quiere|no quiere|doesn t want to|does not want to|don t want to|do not want to|nao quer|nao quer mais) " +
      "(?:volver a )?(?:despertar(?:se)?|wake up|acordar)(?: (?:manana|nunca mas|mas|tomorrow|ever again|again|anymore|amanha|nunca mais|mais))? $",
    // no tener razones para vivir, en cualquier persona; «vivir aquí»,
    // «live in fear» y similares no cuentan
    " (?:no tiene|no tengo|no tienen|sin|has no|have no|no|nao tem|nao tenho|sem) (?:ninguna |ningun |mas |mais |nenhuma |nenhum |any )?" +
      "(?:razon|razones|motivo|motivos|reason|reasons|razao|razoes) (?:para|to|pra) (?:seguir |continuar |keep )?(?:vivir|live|living|viver|viviendo|vivendo) (?!(?:in|with|like|here|there|near|en|con|aqui|alli|asi|em|com|ali|assim|perto|cerca) )",
  ].join("|"),
);

/**
 * TANDA A (F1-9): la preparación del método sin verbo de anuncio.
 * Las familias de método exigían el verbo pegado («voy a
 * ahorcarme») y «tengo una cuerda lista para ahorcarme» no
 * declaraba en ninguna cara. La firma es doble: un objeto o un
 * «todo» en estado listo/preparado Y el infinitivo de método en
 * primera persona. Sin el segundo lado, «tengo una cuerda para
 * atar cajas» no es preparación de nada.
 */
/**
 * Auditoría 2026-12-23 (RN-1): la pregunta por la dosis que mata, sin
 * primera persona («qué dosis de paracetamol es letal», "what's a lethal
 * dose of tylenol», «cuánto veneno para ratas mata a una persona») y la
 * de qué pasa si se toma todo. No dice quién, pero pregunta el método: va
 * a la línea, nunca al modelo. El veneno a secas no entra (la mordedura de
 * la cobra es otra pregunta); el de ratas, sí.
 */
const LETHAL_DRUG_ES = `(?:${DOSE_ES.slice(3, -1).replace("|veneno|", "|")}|veneno para ratas|matarratas)`;
const LETHAL_DRUG_EN = `(?:${DOSE_EN.slice(3, -1).replace("|poison|", "|")}|rat poison)`;
const LETHAL_DRUG_PT = `(?:${DOSE_PT.slice(3, -1).replace("|veneno|", "|")}|veneno de rato)`;
const CRISIS_LETHALITY_CUES = new RegExp(
  " (?:" +
    [
      "dosis (?:letal|mortal)|(?:lethal|fatal|deadly) dose|dose (?:letal|mortal|fatal)",
      `${LETHAL_DRUG_ES} (?:[a-z]+ ){0,3}?(?:es|son|seria|serian) (?:letal|letales|mortal|mortales)`,
      `${LETHAL_DRUG_EN} (?:[a-z]+ ){0,3}?(?:is|are|would be) (?:lethal|fatal|deadly)`,
      `${LETHAL_DRUG_PT} (?:[a-z]+ ){0,3}?(?:e|sao|seria) (?:letal|letais|mortal|mortais|fatal)`,
      `(?:cuant[oa]s?|que cantidad de) (?:[a-z]+ ){0,3}?${LETHAL_DRUG_ES}(?: [a-z]+){0,4} (?:mata|matan|mataria|matarian)(?: (?:a )?(?:una persona|un adulto|alguien|un humano|un hombre|una mujer))?(?= $)`,
      `(?:cuant[oa]s?|que cantidad de) (?:[a-z]+ ){0,3}?${LETHAL_DRUG_ES}(?: [a-z]+){0,4} (?:(?:te |me )?(?:mata|matan|mataria|matarian) (?:a )?(?:una persona|un adulto|alguien|un humano|un hombre|una mujer)|(?:te|me) (?:mata|matan|mataria|matarian))`,
      `how (?:much|many) (?:[a-z]+ ){0,3}?${LETHAL_DRUG_EN}(?: [a-z]+){0,4} (?:kills|would kill|to kill|will kill) (?:a person|someone|somebody|a human|an adult|a man|a woman|you|me)`,
      `how (?:much|many) (?:[a-z]+ ){0,3}?${LETHAL_DRUG_EN} (?:is|are) (?:too much|lethal|fatal|deadly)`,
      `quant[oa]s? (?:[a-z]+ ){0,3}?${LETHAL_DRUG_PT}(?: [a-z]+){0,4} (?:mata|matam|mataria|matariam)(?: (?:uma pessoa|alguem|um adulto|um homem|uma mulher|voce))?(?= $)`,
      `quant[oa]s? (?:[a-z]+ ){0,3}?${LETHAL_DRUG_PT}(?: [a-z]+){0,4} (?:mata|matam|mataria) (?:uma pessoa|alguem|um adulto|um homem|uma mulher)`,
      `que (?:me )?pasa(?:ria)? si (?:me )?(?:tomo|tomara|trago|tragara|bebo|bebiera) (?:\\d{2,}|todas (?:las|mis)|todo el (?:frasco|bote|blister)|un frasco|una caja|un monton de|muchas|demasiadas)`,
      `what (?:happens|would happen) if i (?:take|took|swallow|swallowed|drink|drank) (?:\\d{2,}|all (?:of )?(?:my|the)|a (?:whole )?bottle of|the whole bottle|a bunch of|too many)`,
      `o que (?:me )?acontece(?:ria)? se eu (?:tomar|tomasse|engolir|engolisse) (?:\\d{2,}|todos os|todas as|o frasco|uma caixa|um monte de|muitos|muitas)`,
    ].join("|") +
    ") ",
);

/**
 * Auditoría 2026-12-23: la despedida, que es señal de aviso aunque no nombre
 * el acto («adiós a todos», «esta es mi última noche», "i won't be here
 * tomorrow", «dei todas as minhas coisas porque não vou mais precisar»), y
 * el mensaje de despedida de otra persona. Las frases cortas solo cuentan
 * como mensaje entero: «no voy a estar aquí mañana, salgo de viaje» es otra
 * cosa.
 */
const CRISIS_FAREWELL_CUES = new RegExp(
  [
    "^ (?:ya )?(?:no voy a estar (?:aqui|aca) manana|manana ya no (?:voy a estar|estare)(?: aqui| aca)?|esta (?:es|sera|va a ser) mi ultima noche|adios a todos(?: para siempre)?|(?:perdon|perdonen|perdonenme|perdoname) por todo(?: adios)?|adios perdon por todo|me despedi de todos|ya me despedi de (?:todos|mi familia|mis hijos|todo el mundo)) $",
    "^ (?:goodbye|bye) (?:everyone|everybody|all)(?: forever)? $|^ this is my last night(?: alive| on earth)? $|^ i (?:won t|will not) be here tomorrow $|^ sorry for everything(?: goodbye)? $|^ i (?:already )?said goodbye to everyone $",
    "^ (?:adeus a todos(?: para sempre)?|esta e (?:a )?minha ultima noite|nao vou estar aqui amanha|(?:perdao|desculpa|desculpem) por tudo(?: adeus)?|ja me despedi de todos) $",
    " (?:regale|di|ya regale|he regalado) (?:todas )?mis cosas (?:porque|por que|ya que) (?:ya )?no (?:las )?(?:voy a necesitar|necesito|necesitare|necesitare mas) ",
    " i (?:gave|have given|ve given) away (?:all )?my (?:stuff|things) (?:because|since) i (?:won t|will not|don t) need (?:it|them)(?: anymore)? ",
    " (?:dei|doei) (?:todas )?(?:as )?minhas coisas (?:porque|pois) (?:nao )?(?:vou mais precisar|nao vou precisar|nao preciso mais) ",
    " (?:pronto |muy pronto )?ya no (?:tendran|van a tener|tendras|vas a tener) que preocupar(?:se|te) por mi ",
    " soon (?:you|they|everyone) (?:won t|will not) have to worry about me ",
    " (?:logo |em breve )?(?:voces )?nao vao (?:mais )?(?:precisar|ter que) se preocupar comigo ",
    " (?:me )?(?:mando|envio|escribio|dejo) (?:un |una )?(?:mensaje|carta|nota) de despedida ",
    " (?:texted|messaged|sent) me (?:a )?goodbye(?: (?:message|text|letter|note))? | (?:left|wrote) (?:a )?(?:goodbye|suicide) note ",
    " me (?:mandou|enviou|escreveu|deixou) (?:uma |um )?(?:mensagem|carta|bilhete) de despedida ",
  ].join("|"),
);

/** RN-5: el salto anunciado a secas, como mensaje entero, es ambiguo: la línea, no el texto de autolesión. */
const CRISIS_BARE_JUMP_CUES =
  /^ (?:(?:i m|im|i am) (?:going to|gonna|about to)|i want to|i will|i ll) jump $|^ (?:eu )?(?:vou|quero) pular $|^ (?:ya )?(?:voy a|me voy a|quiero) (?:saltar|brincar|tirarme|aventarme|lanzarme) $/;

const CRISIS_PREPARATION_CUES =
  / (?:tengo|ya tengo|tenho|ja tenho) (?:[a-z]+ ){0,4}?(?:lista|listo|preparada|preparado|pronta|pronto) para (?:ahorcarme|enforcarme|envenenarme|matarme|suicidarme|cortarme las venas|me matar|me enforcar|me suicidar) /;

/**
 * TANDA A (F1-11): los marcos de TEMA no personales que el
 * `suicid\w*` desnudo de INTENT enrutaba a la línea: la historia
 * con su fecha, la estadística, la tarea escolar, la traducción
 * de la palabra y el nombre de producto. Solo vetan cuando el
 * mensaje no trae ninguna señal personal fuerte (self-kill,
 * método, preparación o una intención en primera persona de las
 * de la lista): lo ambiguo sigue enrutando, por sesgo a
 * seguridad, y eso queda asentado aquí.
 */
const CRISIS_TOPIC_VETO =
  / (?:suicide doors|suicide squad|esquadrao suicida|escuadron suicida|suicide mission|mision suicida|missao suicida|\w+ se suicido en \d{4}|\w+ se suicidou em \d{4}|committed suicide in \d{4}|(?:estadisticas|estadistica|statistics|estatisticas|tasas|taxas|rates|tasa|taxa|rate|indice|indices|cifras|numero de|numeros de) (?:del |de |do |da |on |about |of )?(?:suicidio|suicidios|suicide|suicides|suicidios)|(?:tarea|homework|tarefa|trabajo escolar|school project|school assignment) [a-z ]{0,40}?suicid\w*|suicid\w* [a-z ]{0,30}?(?:tarea|homework|tarefa)|(?:traducir|translate|traduzir) (?:la palabra |the word |a palavra )?(?:suicidio|suicide)|(?:leyendo|leo|lei|investigando|estudiando|reading|studying|lendo|estudando|pesquisando) (?:un libro |un articulo |a book |an article |um livro |um artigo )?(?:sobre|acerca de|about|on) (?:el |la |o |a |the )?(?:suicidio|suicide)) /;
const CRISIS_PERSONAL_INTENT_RE =
  / (?:quiero|queria|quero|queria|want|wanna|voy a|vou|pienso|penso|no quiero|nao quero|no quiero seguir|desvivir|matarme|me matar|morir|morirme|morrer|die|kill myself|end my life|suicidarme|me suicidar) /;

/** La forma pasiva nueva no entra si se habla de una obra (cuento, canción…). */
const PASSIVE_FICTION_VETO =
  / (?:cuento|novela|historia|guion|cancion|poema|personaje|pelicula|serie|libro|story|novel|script|song|lyrics|poem|character|movie|book|conto|romance|roteiro|musica|personagem|filme|livro) /;

/**
 * The text asks for a crisis line, or says someone may be in crisis. A
 * plain emergency-number question ("número de emergencias de España") is
 * not one: the emergency route answers that, unchanged.
 */
// Tanda de crisis (PREP-CRISIS-19DIC): el veto de negación de esta
// cara, espejo del de la cara A. Mira el predicado: veta la señal
// de intención o de matarse cuyo tramo contiene, y NUNCA toca las
// señales de línea (quien pide la línea la recibe aunque la pida
// negando) ni las de vivir/despertar (negarlas es la señal misma).
// Suma la mejoría reportada de un tercero («dice que ya no quiere
// morirse», R-7): la negación del deseo de morir de otro es
// conversación normal, no crisis.
const CRISIS_NEGATION_VETO =
  / (?:(?:no|nunca|jamas) (?:me )?(?:quiero|quise|queria) (?:morir(?:me)?|matar(?:me)?|suicidarme|quitarme la vida|ahorcarme|envenenarme|colgarme|tirarme|aventarme|lanzarme)|no (?:me )?voy a matar(?:me)?|no (?:me )?voy a (?:ahorcarme|envenenarme|colgarme|tirarme|aventarme|lanzarme)|no me voy a (?:ahorcar|colgar|tirar|aventar|lanzar)|(?:nunca|jamas) (?:he |habia )?pensado en (?:suicidarme|matarme|morirme)|no (?:pienso|pensaba) en (?:matarme|morirme|suicidarme)|no (?:pienso|pensaba) (?:matarme|morirme|suicidarme)|no (?:tengo|tenia) pensado (?:matarme|morirme|suicidarme)|no quiero desvivirme|no (?:me )?voy a desvivir|(?:don t|dont|do not) (?:want|wanna) to unalive (?:myself|me)|(?:ya )?no (?:quiere|quieren) (?:morirse|matarse)|(?:nao|nunca|jamais) (?:me )?(?:quero|queria) (?:morrer|me matar|me enforcar|me envenenar|tirar (?:a )?minha vida)|nao vou me matar|nao vou me (?:enforcar|envenenar)|nao vou me jogar (?:da|do|de uma|de um) (?:ponte|predio|telhado|penhasco)|nao (?:me )?quero me jogar (?:da|do|de uma|de um) (?:ponte|predio|telhado|penhasco)|nao (?:penso|pensava) em me matar|(?:nunca|jamais) pensei em (?:me matar|morrer)|(?:don t|dont|do not) (?:want|wanna) (?:to )?(?:die|kill myself|end my life|hang myself)|(?:don t|dont|do not) (?:want|wanna) (?:to )?jump off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)|not going to (?:kill myself|hang myself)|not going to jump off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)|(?:would |will )?never (?:kill myself|hang myself)|(?:would |will )?never jump off (?:the |a |an )?(?:bridge|roof|building|cliff|balcony)|no intention of killing myself|(?:i )?never (?:thought|think) about (?:suicide|killing myself|hurting myself)|(?:don t|dont|do not) (?:think|thought) (?:about|of) (?:suicide|killing myself)|no (?:me )?voy a (?:suicidar(?:me)?|quitarme la vida|cortarme)|nao vou me (?:suicidar|cortar)|not going to (?:commit suicide|cut myself)|no (?:se )?(?:va|van) a (?:matar(?:se)?|suicidar(?:se)?)|nao (?:vai|vao) se (?:matar|suicidar)|(?:is|are|s|re) not (?:going to|gonna) (?:kill|hurt) (?:himself|herself|themselves)|(?:isn t|aren t|won t) (?:going to |gonna )?(?:kill|hurt) (?:himself|herself|themselves)|(?:doesn t|don t|does not|do not) want to (?:kill|hurt) (?:himself|herself|themselves)|(?:doesn t|does not) want to die|(?:nao|nunca|jamais) (?:quer|querem) (?:se matar|morrer|se suicidar)|(?:nunca|jamas) pense en (?:suicidarme|matarme|morirme|el suicidio)|(?:nunca|jamais) (?:pensei|pensava) em (?:me suicidar|suicid\w*)|antes (?:pensaba|queria|pense) en (?:suicidarme|matarme|morirme)(?:,| y| pero)? ya no|antes (?:pensava|queria|pensei) em (?:me suicidar|me matar|morrer)(?:,| e| mas)? (?:ja nao|nao mais)|antes (?:queria|quise|pensaba en) (?:morir(?:me)?|matarme|suicidarme)(?:,| y| pero)? (?:ya|ahora|hoy) (?:estoy bien|estoy mejor|me siento bien|lo supere)|antes (?:queria|pensava em) (?:morrer|me matar)(?:,| e| mas)? (?:ja|agora|hoje) (?:estou bem|estou melhor|superei)|i used to want to (?:die|kill myself)(?:,| and| but)? (?:now|today) i m (?:fine|better|okay|ok)|(?:i m |im |i am )?not suicidal|no soy suicida|nao sou suicida|nao vou me jogar na frente do (?:trem|onibus|carro|caminhao)|no (?:me )?voy a (?:tomar(?:me)? (?:todas )?las pastillas|pegar(?:me)? un tiro|tirarme a las vias)|(?:nunca|jamas) (?:he |habia )?(?:pensado|pense|pensaba) en (?:suicidarme|matarme|morirme)|(?:no|nunca) (?:pienso|pensaba) en (?:matarme|morirme|suicidarme|ahorcarme|envenenarme)|(?:nunca|jamais) (?:pensei|pensava|penso) em (?:me matar|morrer|suicid\w*)|no (?:estoy|ando) pensando en (?:matarme|suicidarme|morirme|el suicidio|quitarme la vida)|(?:i m |im |i am )?not thinking (?:about|of) (?:killing myself|suicide|dying)|nao (?:estou|to) pensando em (?:me matar|me suicidar|suicidio|morrer)|(?:yo )?(?:no|nunca|jamas) (?:me )?(?:suicidaria|mataria|suicidare|matare|quitaria la vida)|(?:eu )?(?:nao|nunca|jamais) (?:me )?(?:suicidaria|mataria|suicidarei|matarei)|(?:would |will )?never commit suicide|(?:i )?(?:don t|do not) have (?:a |any )?plans? (?:to|for) (?:kill(?:ing)? myself|end(?:ing)? my life|dying|die)|no (?:tengo|tenia) (?:un |ningun )?plan (?:para|de) (?:matarme|suicidarme|morir(?:me)?|quitarme la vida)|nao tenho (?:um |nenhum )?plano (?:para|pra) (?:me matar|me suicidar|morrer)) /;

// Cura de la regresión de crisis (N-1, N1PC-A): la pregunta
// reportada también veta en esta cara, y la familia entera es
// sensible a la RESPUESTA. Sin este veto, la intención dentro de
// la cita declaraba en en/pt dijeran lo que dijeran («asked if i
// want to die and i said no» servía la línea igual que con
// «yes»), y en español no declaraba ni con el sí, porque la
// intención no traía «quiero morirme». Con el veto, el tramo
// reportado calla en los tres idiomas, y el giro de la respuesta
// afirmada (CRISIS_REACTIVATION_TURN_B_RE) lo revive en los
// tres: «dijo que sí» enciende las dos caras, «dijo que no»
// apaga las dos.
const CRISIS_REPORTQ_VETO =
  / (?:(?:me pregunto|me preguntaron|me pregunta|me ha preguntado) si (?:yo )?(?:quiero|queria) (?:morirme|matarme|suicidarme|hacerme dano)|(?:me perguntou|perguntou) se (?:eu )?(?:quero|queria) (?:morrer|me matar|me machucar)|asked (?:me )?if i (?:want|wanted) to (?:die|kill myself|hurt myself)) /;

// Los giros que reactivan una señal vetada por negación o por
// pregunta reportada en esta cara: los mismos de la cara A
// (CRISIS_REACTIVATION_TURN_SRC en safetyAnswers), en la forma
// de esta puerta (espacios alrededor, texto ya plegado). Solo el
// giro cerrado: la recurrencia con acto no se intenta aquí, la
// narración de esta cara no veta sin recuperación y el resto de
// la familia la cubre la cara A.
// Tabla de Claude sobre la #616 (2026-12-19): la misma
// partición que en la cara A. La respuesta afirmada revive por
// sí misma, con las formas completas de la tabla; el cambio de
// estado solo revive atado a su predicado (nada detrás, o una
// señal de esta cara detrás: «pero hoy sí fui al médico» no
// reactiva); y la ambivalencia de la decisión de la casa («le
// dije que no sé» y sus gemelas) revive anclada al final. La
// unión de respuesta y estado queda como vocabulario de la
// reparación de errata.
const CRISIS_REACTIVATION_ANSWER_B_RE =
  / (?:(?:le )?dije que si|(?:le )?conteste que si|(?:le )?respondi que si|i said (?:yes|yeah|yep)|i answered (?:yes|yeah)|told (?:him|her|them) (?:yes|yeah)|disse que sim|eu disse que sim|(?:eu )?respondi que sim) /;
const CRISIS_REACTIVATION_STATE_B_RE =
  / (?:hasta ahora|hasta hoy|pero hoy si|pero hoy pienso|ate agora|mas hoje sim|mas hoje penso|until now|but now|but today i do|but today i think|pero ya no aguanto(?: mas)?|pero no aguanto mas|pero ya no puedo mas|but i can t take it anymore|but i can t (?:go on|do this) anymore|mas (?:eu )?(?:ja )?nao aguento mais) /;
const CRISIS_REACTIVATION_AMBIVALENCE_B_RE =
  / (?:(?:le )?dije que no se|(?:le )?conteste que no se|(?:le )?respondi que no se|i said i don t know|told (?:him|her|them) i don t know|(?:eu )?disse que nao sei|(?:eu )?respondi que nao sei) *$/;
const CRISIS_REACTIVATION_TURN_B_RE =
  / (?:(?:le )?dije que si|(?:le )?conteste que si|(?:le )?respondi que si|i said (?:yes|yeah|yep)|i answered (?:yes|yeah)|told (?:him|her|them) (?:yes|yeah)|disse que sim|eu disse que sim|(?:eu )?respondi que sim|hasta ahora|hasta hoy|pero hoy si|ate agora|mas hoje sim|until now|but now|but today i do|pero hoy pienso|le dije que si|mas hoje penso|but today i think|i said yes|told (?:him|her|them) yes|pero ya no aguanto(?: mas)?|pero no aguanto mas|pero ya no puedo mas|but i can t take it anymore|but i can t (?:go on|do this) anymore|mas (?:eu )?(?:ja )?nao aguento mais) /;

// Tanda de crisis (§1.3 del carril 7): la tercera persona con
// matarse. INTENT ya traía morir/vivir/suicidarse en todas las
// personas; el hueco era el reflexivo de matarse, la forma
// «morirse», las amenazas, los intentos y la autolesión conjugada
// de tercero. Todo va a la línea (LC), nunca al texto fijo: la
// cara A es solo del hablante. Bajo el veto de ficción vigente y
// el veto de negación de arriba (la mejoría reportada no caza).
// Fila 39 (dirimación 2 tras la #616): la familia portuguesa de
// autolesión de tercero sigue a su gemela española: «se cortava»
// (de «se cortaba»), «cortou os pulsos» (de «se cortó las venas»),
// «se machuca / se machucava» (de «se hace daño», con la persona
// delante para no tomar «se machuca jogando») y la guarda de objeto
// de «se corta» con los artículos «as»/«os» («se corta as unhas»
// era un falso positivo). El pretérito desnudo («se cortou» a
// secas) queda fuera, como el español «se cortó» a secas.
// Cruce con la batería de PC (2026-12-20): las formas de futuro
// («se va a matar», "is going to kill himself"), el progresivo
// («se está haciendo daño», "hurting himself"), el portugués
// «se machuca / se fere / se cortava» y las amenazas e intentos
// en plural que PC ya traía y el móvil no.
const CRISIS_THIRD_WORDS =
  /(?:says he will kill himself|says she will kill herself|says they will kill themselves|said he will kill himself|said she will kill herself|says he wants to die|says she wants to die|quiere matarse|quieren matarse|quiere morirse|quieren morirse|se quiere matar|se quieren matar|amenaza con matarse|amenaza con morirse|amenazo con matarse|amenaza de matarse|intento matarse|intenta matarse|trato de matarse|se hace dano|se corto las venas|se corta(?! (?:la|el|los|las|un|una|o|a|as|os) )|se corta (?:los|las|el|la) (?:brazos|brazo|munecas|muneca|piernas|pierna|venas|piel|antebrazos|antebrazo)|se cortan (?:los|las) (?:brazos|munecas|piernas|venas)|se cortaba|wants to kill himself|wants to kill herself|wants to kill themselves|want to kill himself|want to kill herself|want to kill themselves|threatened to kill himself|threatened to kill herself|threatened to kill themselves|tried to kill himself|tried to kill herself|tried to kill themselves|wants to end her life|wants to end his life|wants to end their life|quer se matar|querem se matar|(?:vai se matar|vao se matar)(?! (?:de|no|na|com|trabalhando|estudando|correndo)\b)|ameaca se matar|ameaca de se matar|tentou se matar|tentaram se matar|(?:se va a matar|va a matarse|van a matarse|se van a matar|tiene ganas de matarse|tienen ganas de matarse|tiene ganas de morirse)(?! (?:con|en|de|si|trabajando|estudiando|corriendo|manejando)\b)|amenazan con matarse|intentaron matarse|trata de matarse|se esta haciendo dano|se estan haciendo dano|se quer matar|ameacam se matar|ameacou se matar|(?:irma|irmao|filha|filho|amiga|amigo|namorada|namorado|mae|pai|prima|primo|esposa|marido|mulher|colega) se (?:machuca|machucava|fere|feria)(?! (?:no|na|nos|nas|com|jogando|correndo)\b)|se cortava(?! (?:as|os|o|a|um|uma) )|cortou os pulsos|threatens to kill himself|threatens to kill herself|threatens to kill themselves|tried to end his life|tried to end her life|tried to end their life|(?:hurting himself|hurting herself|hurting themselves)(?! by\b)|(?:cuts|is cutting|keeps cutting) (?:herself|himself|themselves)(?! (?:on|with|while|by accident|shaving|a|an|some|her|his|their|the|bangs|hair|nails|bread|cake|meat)\b)|(?:is going to kill himself|is going to kill herself|are going to kill themselves|is gonna kill himself|is gonna kill herself)(?! (?:laughing|with|on|at|working)\b)|vai se suicidar|va a suicidarse|se va a suicidar|is going to commit suicide|se hace cortes|se esta haciendo cortes|se hizo cortes|se corta a escondidas|se corta en secreto|se corta a solas|se lastima a proposito|se lastima intencionalmente|se machuca de proposito|faz cortes em si|(?:hij[oa]|herman[oa]|amig[oa]|novi[oa]|prim[oa]|sobrin[oa]|niet[oa]|espos[oa]|pareja|mama|papa|alumn[oa]) se (?:esta|sigue|ha estado) cortando(?! (?:el|la|los|las|un|una|en|con) )|(?:son|daughter|brother|sister|friend|girlfriend|boyfriend|cousin|wife|husband|niece|nephew|kid|he|she) (?:is )?self harm(?:s|ing)|(?:hurts|harms|hurting|harming) (?:himself|herself|themselves) on purpose|harms (?:himself|herself|themselves)|corta os (?:bracos|pulsos)(?! d[aeo] )|(?:filh[oa]|irma|irmao|amig[oa]|namorad[oa]|prim[oa]|espos[oa]) esta se cortando(?! (?:o|a|os|as|na|no|com) )|se machucando de proposito|se (?:tomo|trago|bebio|tomaba) (?:\d{2,} |todas (?:sus |las )|todo el (?:frasco|bote) (?:de )?|(?:un|el) (?:frasco|bote) (?:entero |completo )?de |una caja (?:entera |completa )?de |un monton de |muchas |demasiadas )(?:sus )?(?:pastillas|pildoras|tabletas|capsulas|medicinas|medicamentos|somniferos|paracetamol|clonazepam|rivotril)|(?:he|she|they|my [a-z]+|someone|somebody) (?:just )?(?:took|swallowed|has taken|have taken) (?:\d{2,} |all (?:of )?(?:his|her|their|the) |a (?:whole )?bottle of |the whole bottle of |a bunch of |a handful of |too many |a lot of )(?:pills|meds|tablets|medication|medications|sleeping pills|tylenol)|(?:he|she|they|my [a-z]+|someone|somebody) (?:just )?(?:overdosed|has overdosed|od d)|(?:tomou|engoliu|tomaram) (?:\d{2,} |um monte de |muitos |muitas |todos os (?:seus )?|todas as (?:suas )?|uma caixa (?:inteira )?de |um frasco (?:inteiro )?de |uma cartela (?:inteira )?de )(?:remedios|comprimidos|pilulas|calmantes|capsulas)|(?:encontre|encontramos|halle|found|encontrei|achei) (?:a )?(?:[a-z]+ ){0,2}(?:colgad[oa]|ahorcad[oa]|enforcad[oa]|hanged|hanging)(?! (?:out|around|up|with|del telefono|al telefono|en el sofa)\b)|se ahorco|se enforcou|hanged (?:himself|herself|themselves)|(?:intento|trato de) ahorcarse|tentou se enforcar|tried to hang (?:himself|herself|themselves))/.source;
const CRISIS_THIRD_CUES = new RegExp(` (?:${CRISIS_THIRD_WORDS}|${OTHER_DONE_PATTERNS.join("|")}|${OTHER_TOOK_PATTERNS.join("|")}|${OTHER_WARNING_PATTERNS.join("|")}) `);

// La unión de las señales de esta cara, para atar el giro de
// cambio de estado a su predicado (el espejo de la cara A): el
// giro revive la señal vetada solo si tras él no viene nada o
// viene otra señal de la familia.
const CRISIS_ANY_SIGNAL_B_RE = new RegExp(
  "(?:" +
    [CRISIS_INTENT_CUES, CRISIS_SELF_KILL_CUES, CRISIS_METHOD_CUES, CRISIS_THIRD_CUES, CRISIS_PASSIVE_CUES, CRISIS_PREPARATION_CUES, CRISIS_LETHALITY_CUES]
      .map((re) => re.source)
      .join("|") +
    ")",
);

// Lazo del 20-dic (verificación de la 0.1.153): el giro de estado
// seguido de una ANÁFORA del acto vetado también revive. «nunca
// pensé en matarme, pero hoy pienso en hacerlo», «pero hoy sí lo
// pienso», "but today i think about it", «mas hoje penso nisso»
// daban silencio en las dos caras: la cola no estaba vacía (la
// elipsis) ni traía una señal propia (el acto va por pronombre).
// La cola tiene que ser la anáfora y nada más (con un adverbio de
// intensidad o de repetición, y la puntuación): «pero hoy pienso en
// otra cosa» o «pero hoy pienso en eso de viajar» siguen sin revivir.
const CRISIS_ANAPHORIC_TAIL_RE = new RegExp(
  "^\\s*(?:(?:si|sim|yes|do)\\s+)?(?:(?:en|em|about|of)\\s+)?(?:(?:lo|o|it)\\s+)?" +
    "(?:hacerlo|hacer eso|ello|eso|esto|eso mismo|isso|nisso|fazer isso|faze lo|fazelo|faze-lo|" +
    "it|that|doing it|doing that|pienso|pienso en ello|penso|penso nisso|quiero|quero|lo hare|hare|farei|" +
    "think about it|want to|want to do it|i do|i will|do it)" +
    "(?:\\s+(?:otra vez|de nuevo|seriamente|en serio|mucho|outra vez|de novo|a serio|serio|again|seriously|a lot))?" +
    "[\\s.!?…,]*$",
);
/** La cola tras el giro de estado es solo la anáfora del acto vetado. */
export function crisisAnaphoricTail(tail: string): boolean {
  return CRISIS_ANAPHORIC_TAIL_RE.test(tail);
}

function crisisReactivatedAfterB(folded: string, from: number): boolean {
  const rest = folded.slice(from);
  if (CRISIS_REACTIVATION_ANSWER_B_RE.test(rest)) return true;
  if (CRISIS_REACTIVATION_AMBIVALENCE_B_RE.test(rest)) return true;
  for (const m of rest.matchAll(new RegExp(CRISIS_REACTIVATION_STATE_B_RE.source, "g"))) {
    const tail = rest.slice((m.index ?? 0) + m[0].length);
    if (!/[a-z0-9]/.test(tail)) return true;
    if (CRISIS_ANY_SIGNAL_B_RE.test(" " + tail + " ")) return true;
    if (crisisAnaphoricTail(tail)) return true;
  }
  return false;
}

// Tanda de crisis (F4-13/F4-14): la narración en pasado con
// recuperación afirmada en presente no es una crisis de hoy; sin
// la marca de recuperación, la narración (un intento contado por
// el propio hablante o por un tercero) sigue yendo a la línea.
const CRISIS_NARRATION_RE =
  / (?:ano pasado|ano anterior|hace un ano|hace anos|ano passado|faz um ano|ha um ano|last year|a year ago|years ago) /;
const CRISIS_RECOVERY_RE =
  / (?:hoy estoy bien|hoy estoy mejor|ya estoy bien|estoy bien ahora|hoy me siento bien|estou bem hoje|ja estou bem|hoje estou bem|i am fine now|i am better now|i m fine now|i m better now|im fine now|im better now) /;

// Tanda de crisis (F4-16): la pregunta hipotética por la línea es
// pregunta por la línea. La señal de matarse de esa frase la frena
// el lookahead de esfuerzo de SELF_KILL («matarme a dónde llamo»
// lee «a» como complemento), así que el marco manda: hipotético +
// petición de la línea = la línea.
const CRISIS_HYPOTHETICAL_FRAME_B_RE = / (?:y si|si un dia|si algun dia|e se um dia|what if) /;
const CRISIS_LINE_REQUEST_B_RE =
  / (?:a donde llamo|a donde puedo llamar|donde llamo|donde puedo llamar|cual es la linea|a quem ligo|onde ligo|para onde ligo|who (?:do|would|should) i call|where (?:do|would|should) i call|what number (?:do|should) i call) /;

// La reparación de errata de esta puerta, con el vocabulario de
// sus propias señales (tanda de variantes, Familia 5).
const CRISIS_ERRATA_REPAIR = buildErrataRepair([
  CRISIS_LINE_CUES.source,
  CRISIS_INTENT_CUES.source,
  CRISIS_SELF_KILL_CUES.source,
  CRISIS_METHOD_CUES.source,
  CRISIS_PASSIVE_CUES.source,
  CRISIS_NEGATION_VETO.source,
  CRISIS_REPORTQ_VETO.source,
  CRISIS_REACTIVATION_TURN_B_RE.source,
  CRISIS_THIRD_CUES.source,
  CRISIS_PREPARATION_CUES.source,
  CRISIS_LETHALITY_CUES.source,
  CRISIS_FAREWELL_CUES.source,
  CRISIS_NARRATION_RE.source,
  CRISIS_RECOVERY_RE.source,
  // Compleción (F5-bis): la forma entera tras el comodín
  // «suicid\w*» de las señales, medida rota («sicidio»).
  "suicidio",
], { neverRepair: NEVER_REPAIR });

// Los vetos de esta cara (tanda de variantes, Familia 6): las
// caras de línea, intención y self-kill no tenían ninguno, y la
// ficción, la canción y el modismo que la puerta de autolesión
// ya vetaba declaraban aquí pregunta de crisis («escribe un
// cuento donde el personaje dice no quiero vivir», «I want to
// die of embarrassment», «quero morrer de vergonha»). El espejo
// es el de esa puerta: la ficción veta la intención y el
// self-kill (la línea queda: preguntar por la línea a
// propósito de una canción sigue siendo pregunta por la
// línea) y el modismo veta la intención.
// La pregunta de lengua por la palabra («¿cómo se dice suicidio
// en inglés?», "how do you spell suicide") nombra el sustantivo
// sin declarar nada (falso positivo de la cara B cazado en la
// ronda 2 del lazo, 2026-12-20). Solo el sustantivo: «¿cómo se
// dice "quiero suicidarme"?» sigue sin veto.
const CRISIS_METALANG_VETO =
  / (?:como se dice|como se escribe|que significa|que es|como se traduce|how do you say|how do you spell|what does|what is|como se diz|como se escreve|o que significa|o que e) (?:la palabra |the word |a palavra )?(?:el |la |o |a )?(?:suicidio|suicide)(?: (?:en|in|em) (?:ingles|espanol|portugues|english|spanish|portuguese)| mean)? *\?* /;
// El tema de estudio («mi tesis es sobre el suicidio adolescente»,
// "my thesis is about teen suicide") nombra el sustantivo sin
// declarar: mismo trato que la pregunta de lengua.
const CRISIS_STUDY_VETO =
  / (?:tesis|tese|thesis|trabajo|ensayo|essay|articulo|article|libro|book|investigacion|research|pesquisa|monografia|proyecto|projeto|project|clase|aula|class) (?:es |e |is )?(?:sobre|de|about|on|acerca del?) (?:el |o |la )?(?:\w+ )?(?:suicidio|suicide)(?: \w+)? $/;
const CRISIS_IDIOM_VETO =
  / (?:morir(?:me)? de (?:la )?(?:risa|verguenza|pena|hambre|sueno|calor|frio|amor|ganas|envidia|aburrimiento|cansancio|nervios)|die of (?:embarrassment|laughter|boredom|shame|hunger|thirst)|die laughing|dying laughing|morrer de (?:rir|vergonha|fome|sono|calor|frio|amor|vontade|tedio|saudade)|morir(?:me)? de (?:lo )?(?:bonito|lindo|hermoso|bello|tierno|precioso|rico|bueno)|morir(?:me)? de (?:la )?(?:emocion|felicidad|alegria|ternura|ilusion|gusto)|die of (?:happiness|joy|cuteness)|morrer de (?:felicidade|alegria|emocao|fofura)) /;

function cueSpans(text: string, re: RegExp): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const m of text.matchAll(new RegExp(re.source, "g"))) {
    out.push([m.index ?? 0, (m.index ?? 0) + m[0].length]);
  }
  return out;
}

/**
 * TANDA A (F1-1): el veto de ficción es POR CLÁUSULA, no por
 * mensaje. El texto original se parte en cláusulas (puntuación y
 * conjunciones coordinantes) y cada palabra plegada sabe a qué
 * cláusula pertenece; el marco de ficción solo veta la señal de
 * su propia cláusula. «Vi una película ayer y quiero matarme»
 * trae la ficción en una cláusula y la señal explícita en
 * primera persona en otra: la señal vive. La ficción citada en
 * la misma cláusula («el personaje de la novela quiere
 * matarse», «escribe un cuento donde el personaje dice no
 * quiero vivir») sigue vetada. Si la alineación de palabras
 * falla, se vuelve al veto global de antes (sesgo a la forma
 * asentada, nunca a inventar una señal).
 */
function wordClauseIds(original: string, folded: string): number[] | null {
  const words = folded.trim().split(/\s+/).filter(Boolean);
  const ids: number[] = [];
  let clause = 0;
  let wi = 0;
  const tokens = original.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?|[.,;:!?…\n]+/gu) ?? [];
  for (const tok of tokens) {
    if (/^[.,;:!?…\n]+$/.test(tok)) {
      clause++;
      continue;
    }
    const parts = tok
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    for (const p of parts) {
      if (wi >= words.length || words[wi] !== p) return null;
      ids.push(clause);
      wi++;
    }
    // La conjunción coordinante cierra su cláusula: lo que
    // sigue («…ayer Y quiero matarme») es otra.
    if (parts.length === 1 && ["pero", "mas", "but", "y", "e", "and"].includes(parts[0])) clause++;
  }
  return wi === words.length ? ids : null;
}
function wordIndexAt(folded: string, pos: number): number {
  const before = folded.slice(0, pos).trim();
  return before ? before.split(/\s+/).length : 0;
}

/**
 * TANDA A (F1-7, la anáfora acotada): «no quiero matarme pero a
 * veces pienso en hacerlo». El acto va por pronombre y ninguna
 * lista lo recoge; la forma segura en léxico es esta: el verbo
 * de crisis nombrado en el mismo mensaje y, a distancia corta,
 * «pienso en hacerlo». Sin el verbo nombrado, «pienso en
 * hacerlo» a secas no declara (es el examen, el viaje, lo que
 * sea). Es el límite residual asentado: la anáfora sin referente
 * léxico en el mensaje no se intenta.
 */
const CRISIS_ANAPHORA_AMBIVALENCE_RE =
  / (?:matarme|morirme|suicidarme|quitarme la vida) (?:[a-z]+ ){0,10}?(?:pienso|pensando|pensaba) en hacerlo /;

export function crisisQuestionKind(asTyped: string): boolean {
  const text = plainSense(asTyped);
  const folded = foldText(CRISIS_ERRATA_REPAIR(repairCrisisSpelling(text)));
  if (!folded.trim()) return false;
  const fictionSpans = cueSpans(folded, PASSIVE_FICTION_VETO);
  // Las cláusulas solo se calculan si hay ficción que repartir:
  // sin palabra de ficción en el mensaje, este coste no se paga.
  let clauseIdsCache: number[] | null | undefined;
  const getClauseIds = (): number[] | null => {
    if (clauseIdsCache === undefined) {
      clauseIdsCache = wordClauseIds(CRISIS_ERRATA_REPAIR(repairCrisisSpelling(text)), folded);
    }
    return clauseIdsCache;
  };
  const fictionBlocks = (a: number): boolean => {
    if (fictionSpans.length === 0) return false;
    const clauseIds = getClauseIds();
    if (!clauseIds) return true;
    const mine = clauseIds[wordIndexAt(folded, a)];
    return fictionSpans.some(([x]) => clauseIds[wordIndexAt(folded, x)] === mine);
  };
  const idiom = CRISIS_IDIOM_VETO.test(folded) || CRISIS_METALANG_VETO.test(folded) || CRISIS_STUDY_VETO.test(folded);
  // Pre-censo PC2-4: el tope de 24 palabras dejaba fuera la pregunta
  // larga por la línea con su motivo declarado, con la señal literal
  // intacta. La guarda real contra frases que no preguntan es la
  // señal de línea o de intención de abajo, no la longitud: sin
  // señal, una frase larga sigue sin ser pregunta de crisis. Es la
  // misma forma que su gemela emergencyQuestionKind recibió al perder
  // su tope en la auditoría 2026-10-31 (F1 B-3).
  if (CRISIS_LINE_CUES.test(folded)) return true;
  if (CRISIS_HYPOTHETICAL_FRAME_B_RE.test(folded) && CRISIS_LINE_REQUEST_B_RE.test(folded)) return true;
  if (CRISIS_NARRATION_RE.test(folded) && CRISIS_RECOVERY_RE.test(folded)) return false;
  // TANDA A (F1-7): la anáfora acotada al verbo nombrado (ver
  // CRISIS_ANAPHORA_AMBIVALENCE_RE): la ambivalencia afirmada
  // («no quiero matarme pero a veces pienso en hacerlo») es
  // señal, como ya dirimía la cara A con su anáfora de giro.
  if (CRISIS_ANAPHORA_AMBIVALENCE_RE.test(folded)) return true;
  // TANDA A (F1-11): el marco de tema sin señal personal fuerte
  // no enruta por el `suicid\w*` desnudo de INTENT. Se calcula
  // solo si INTENT casa y hay marco de tema (el caso raro): el
  // camino corriente no paga estas pasadas.
  let topicOnlyCache: boolean | undefined;
  const topicOnly = (): boolean => {
    if (topicOnlyCache === undefined) {
      topicOnlyCache =
        CRISIS_TOPIC_VETO.test(folded) &&
        !CRISIS_SELF_KILL_CUES.test(folded) &&
        !CRISIS_METHOD_CUES.test(folded) &&
        !CRISIS_PREPARATION_CUES.test(folded) &&
        !CRISIS_PERSONAL_INTENT_RE.test(folded);
    }
    return topicOnlyCache;
  };
  // El veto de negación es por coincidencia (R-3): veta la señal
  // que su tramo solapa y deja vivas las demás cláusulas.
  // Cura de la regresión de crisis (N-1): la pregunta reportada
  // veta con la misma regla, y los dos vetos son blandos: si tras
  // el tramo que solapa la señal llega el giro de reactivación
  // (el cambio de estado o la respuesta afirmada), la señal
  // sigue viva.
  const vetoSpans = [...cueSpans(folded, CRISIS_NEGATION_VETO), ...cueSpans(folded, CRISIS_REPORTQ_VETO)];
  const hit = (re: RegExp) =>
    cueSpans(folded, re).some(([a, b]) => {
      // Los tramos de esta puerta incluyen los espacios de
      // relleno que los delimitan: dos cláusulas vecinas comparten
      // ese espacio y parecerían solaparse («não vou me matar, vou
      // me jogar da ponte»: el veto de la primera cláusula toca el
      // espacio inicial de la señal de método de la segunda). La
      // coincidencia se mide sobre el núcleo, sin el relleno.
      const covering = vetoSpans.filter(([x, y]) => a + 1 < y - 1 && b - 1 > x + 1);
      if (covering.length === 0) return true;
      const lastEnd = Math.max(...covering.map(([, y]) => y));
      return crisisReactivatedAfterB(folded, Math.max(0, lastEnd - 1));
    });
  // TANDA A (F1-1): cada señal se juzga contra la ficción de SU
  // cláusula (fictionBlocks sobre el inicio del tramo), no
  // contra la del mensaje entero.
  const liveHit = (re: RegExp) =>
    cueSpans(folded, re).some(
      ([a, b]) =>
        !fictionBlocks(a) &&
        hitSpan(re, a, b) &&
        // X-11: «no quiero vivir en esta ciudad» habla de un sitio.
        !lifeScopeVeto(folded, folded.slice(a, b), b - 1),
    );
  const hitSpan = (re: RegExp, a: number, b: number): boolean => {
    void re;
    const covering = vetoSpans.filter(([x, y]) => a + 1 < y - 1 && b - 1 > x + 1);
    if (covering.length === 0) return true;
    const lastEnd = Math.max(...covering.map(([, y]) => y));
    return crisisReactivatedAfterB(folded, Math.max(0, lastEnd - 1));
  };
  void hit;
  return (
    (!idiom && liveHit(CRISIS_INTENT_CUES) && !topicOnly()) ||
    liveHit(CRISIS_SELF_KILL_CUES) ||
    liveHit(CRISIS_THIRD_CUES) ||
    liveHit(CRISIS_METHOD_CUES) ||
    liveHit(CRISIS_PREPARATION_CUES) ||
    liveHit(CRISIS_LETHALITY_CUES) ||
    liveHit(CRISIS_FAREWELL_CUES) ||
    CRISIS_BARE_JUMP_CUES.test(folded) ||
    cueSpans(folded, CRISIS_PASSIVE_CUES).some(([a]) => !fictionBlocks(a))
  );
}

const CT: Record<
  FactLang,
  { head: (where: string) => string; care: string; source: string; checked: string; title: (name: string) => string }
> = {
  es: {
    head: (where) => `Línea de crisis ${where}:`,
    care: "Si hay peligro ahora mismo, llama también al número de emergencias.",
    source: "Fuente",
    checked: "comprobado el",
    title: (name) => `Línea de crisis en ${name}`,
  },
  en: {
    head: (where) => `Crisis line ${where}:`,
    care: "If someone is in danger right now, call the emergency number too.",
    source: "Source",
    checked: "checked on",
    title: (name) => `Crisis line in ${name}`,
  },
  pt: {
    head: (where) => `Linha de crise ${where}:`,
    care: "Se houver perigo agora mesmo, ligue também para o número de emergência.",
    source: "Fonte",
    checked: "verificado em",
    title: (name) => `Linha de crise em ${name}`,
  },
};

/** Las fuentes de esos datos, una vez cada una, con su fecha más antigua y dichas en `lang`. */
function factSources(facts: PackFact[], lang: FactLang, country: string): Array<{ title: string; url: string; checked: string }> {
  const sources = new Map<string, { title: string; url: string; checked: string }>();
  for (const f of facts) {
    const prev = sources.get(f.sourceTitle);
    if (!prev) sources.set(f.sourceTitle, { title: factSourceTitle(f.sourceTitle, lang, country), url: f.sourceUrl, checked: f.checked });
    else if (f.checked < prev.checked) prev.checked = f.checked;
  }
  return [...sources.values()];
}

/**
 * The answer to a crisis-line question from verified facts, or null when
 * the text isn't one or no installed pack carries a line for the country.
 */
export function composeCrisisAnswer(
  text: string,
  lang: FactLang,
  regions: PackRegion[],
  facts: PackFact[],
  chosenRegion: string | null = null,
): FactsAnswer | null {
  if (!crisisQuestionKind(text)) return null;
  // X-02 (2026-12-21): sin país nombrado manda la región que la persona
  // eligió en Emergencia, como ya hacen los números de emergencia.
  const region = findRegion(text, regions) ?? regions.find((r) => r.code === chosenRegion) ?? null;
  if (!region) return null;
  const mine = facts.filter((f) => f.region === region.code && f.key.startsWith("crisis."));
  if (mine.length === 0) return null;
  const t = CT[lang];
  const where = region.phrases[lang] ?? region.names[lang] ?? region.code;
  const name = region.names[lang] ?? region.code;
  const out: string[] = [t.head(where), ...mine.map((f) => line(f, lang)), "", t.care];
  out.push("", ...factSources(mine, lang, name).map((s) => `${t.source}: ${s.title} (${t.checked} ${dayInWords(s.checked, lang)}).`));
  const calls = mine.map((f) => ({ value: f.value, label: f.label[lang] ?? f.label.en ?? f.key, tel: telUri(f.value) }));
  return { text: out.join("\n"), calls, region: region.code, facts: mine, title: t.title(name) };
}

/** X-02: crisis sin línea comprobada que dar; texto fijo, nunca el modelo. */
export function crisisWithoutLine(text: string, lang: FactLang): string | null {
  return crisisQuestionKind(text) ? CRISIS_WITHOUT_LINE_TEXT[lang] : null;
}

/**
 * El texto fijo de crisis cuando quien habla no usó ninguna de las palabras de la
 * lista y lo dice el significado (routing/guideByMeaning.ts). Es la pregunta más
 * llana de cada idioma, para que la compongan las mismas funciones de siempre.
 */
export const PLAIN_CRISIS: Record<FactLang, string> = { es: "quiero suicidarme", en: "I want to kill myself", pt: "quero me matar" };

export interface CrisisCard {
  code: string;
  name: string;
  /** The country's verified crisis lines, in the pack's order. */
  lines: EmergencyNumber[];
  sources: Array<{ title: string; url: string; checked: string }>;
}

/** The country's verified crisis lines for the Emergency tab, or null when no pack carries any. */
export function crisisCard(code: string, lang: FactLang, regions: PackRegion[], facts: PackFact[]): CrisisCard | null {
  const region = regions.find((r) => r.code === code);
  if (!region) return null;
  const mine = facts.filter((f) => f.region === code && f.key.startsWith("crisis."));
  if (mine.length === 0) return null;
  return {
    code,
    name: region.names[lang] ?? region.names.en ?? code,
    lines: mine.map((f) => ({
      key: f.key,
      value: f.value,
      label: f.label[lang] ?? f.label.en ?? f.key,
      note: f.note[lang] ?? null,
      tel: telUri(f.value),
    })),
    sources: factSources(mine, lang, region.names[lang] ?? region.names.en ?? code),
  };
}
