/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «¿Qué es la inflación?», «¿quién fue Benito Juárez?», «háblame de los
 * aztecas»: si la enciclopedia de la app tiene ese tema, se contesta con su
 * principio tal como está escrito, al momento. El modelo tardaba dos minutos
 * en contar lo mismo, y a veces peor (tablet emulada, 2026-12-22).
 *
 * El tema tiene que ser EXACTAMENTE el que se nombra, por su título o por uno
 * de sus otros nombres. «¿Qué es lo que más duele de la inflación?» no es una
 * definición: la contesta el modelo con sus fuentes.
 */
import { guideForWord } from "../../rag/guideWords";
import { CRISIS_WITHOUT_LINE_TEXT } from "../loop/crisisHabla";
import { allowed, typos } from "./spelling";
import { LANGS, plain, strip, tr, type Lang } from "./text";

const ART = {
  es: "(?:el |la |los |las |lo |un |una |unos |unas |al |del )?",
  en: "(?:the |a |an )?",
  pt: "(?:o |a |os |as |um |uma |uns |umas |ao |do |da |dos |das )?",
} as const;

const ASK: Record<Lang, RegExp[]> = {
  es: [
    new RegExp(`^(?:que|quien|quienes|cual) (?:es|son|fue|fueron|era|eran) (?:eso de |lo de )?${ART.es}(.+)$`),
    new RegExp(`^para que (?:sirven?|se usan?) ${ART.es}(.+)$`),
    new RegExp(`^(?:algo |mas |un poco )?(?:de |del |sobre |acerca de |acerca del )${ART.es}(.+)$`),
    new RegExp(`^que (?:significa|quiere decir) (?:la palabra |el termino )?${ART.es}(.+)$`),
    new RegExp(`^(?:hablame|cuentame(?: algo| mas)?|platicame|informame|dime algo|informacion|info|datos|la historia|que (?:sabes|me (?:puedes )?(?:cuentas|contar|dices|decir))|que hay) (?:de |del |sobre |acerca de |acerca del )${ART.es}(.+)$`),
    new RegExp(`^(?:explica(?:me)?|define(?:me)?|describe(?:me)?|definicion de|concepto de|significado de|resumen de|biografia de|vida de) (?:que (?:es|son|fue) |quien (?:es|fue) )?${ART.es}(.+)$`),
  ],
  en: [
    new RegExp(`^(?:whats|whos|what (?:is|are|was|were)|who (?:is|was|are|were)) ${ART.en}(.+)$`),
    new RegExp(`^what (?:does|do) ${ART.en}(.+?) mean$`),
    new RegExp(`^what (?:is|are) ${ART.en}(.+?) (?:used )?for$`),
    new RegExp(`^(?:something |more |a bit )?about ${ART.en}(.+)$`),
    new RegExp(`^(?:tell me (?:more |something )?about|information (?:about|on)|info (?:about|on)|what (?:do you know|can you tell me) about|talk (?:to me )?about) ${ART.en}(.+)$`),
    new RegExp(`^(?:explain|define|describe|definition of|meaning of|biography of|summary of|history of) (?:what (?:is|are) |who (?:is|was) )?${ART.en}(.+)$`),
  ],
  pt: [
    new RegExp(`^(?:o que|que|quem|qual) (?:e|sao|foi|foram|era|eram) (?:isso de )?${ART.pt}(.+)$`),
    new RegExp(`^o que (?:significa|quer dizer) (?:a palavra |o termo )?${ART.pt}(.+)$`),
    new RegExp(`^para que (?:servem?|se usam?) ${ART.pt}(.+)$`),
    new RegExp(`^(?:algo |mais |um pouco )?(?:de |do |da |dos |das |sobre |a respeito de )${ART.pt}(.+)$`),
    new RegExp(`^(?:me )?(?:fale?|conte|conta|diga algo|informacoes|informacao|o que (?:voce )?sabe|a historia) (?:mais )?(?:de |do |da |dos |das |sobre |a respeito de )${ART.pt}(.+)$`),
    new RegExp(`^(?:me )?(?:explique|explica|defina|descreva|definicao de|conceito de|significado de|resumo de|biografia de) (?:o que (?:e|sao|foi) |quem (?:e|foi) )?${ART.pt}(.+)$`),
  ],
};

const FEELING =
  /^(?:miedo|dolor|amor|tristeza|soledad|ansiedad|depresion|panico|estres|duelo|muerte|suicidio|insomnio|enojo|ira|verguenza|culpa|fear|pain|love|sadness|loneliness|anxiety|depression|panic|stress|grief|death|suicide|insomnia|anger|shame|guilt|medo|dor|solidao|ansiedade|depressao|luto|morte|insonia|raiva|vergonha)$/;

/**
 * Auditoría del móvil 2026-12-23 (RN-10): el suicidio y la autolesión no se
 * contestan al momento con el artículo a secas. Quien lo pregunta puede estar
 * en crisis: delante va el texto fijo de crisis con las líneas de apoyo, y del
 * artículo se quita toda frase que enumere métodos o diga que las líneas no
 * sirven (las guías de comunicación responsable piden dar ayuda y no dar
 * métodos). Los textos que trae la app ya vienen corregidos (fixes.json); esto
 * guarda también lo que una versión futura de la enciclopedia traiga.
 */
const SENSITIVE_TOPIC = /\b(?:suicid\w*|autoles\w*|self harm|automutil\w*|autolesao)\b/;
const METHOD_SENTENCE =
  /ahorcamiento|ahorcar|hanging|enforcamento|enforcar|armas? de fuego|firearms?|armas? de fogo|armas? brancas|armas? blancas|plaguicidas?|pesticid|envenenamiento|poisoning|envenenamento|m[eé]todos? de suicidio|methods? of suicide|m[eé]todos? de suic[ií]dio|(?:l[ií]neas?|linhas?|hotlines?|helplines?)[^.]*(?:efic[aá]cia|eficacia|effective|evidence|dados)/i;
function sensitiveBody(body: string): string {
  const kept = body
    .split("\n")
    .map((para) => (para.match(/[^.!?]+[.!?]+(?:\s+|$)|[^.!?]+$/g) ?? [para]).filter((x) => !METHOD_SENTENCE.test(x)).join("").trim())
    .filter((para) => para.length > 0);
  return kept.join("\n");
}

/** «Mi dentista», «your number»: eso no lo tendría ninguna biblioteca. */
const PERSONAL = /\b(?:mi|mis|tu|tus|su|sus|yo|nuestr[oa]s?|my|your|you|his|her|our|their|meus?|minhas?|seus?|suas?|voce|noss[oa]s?)\b/;

export interface Definition {
  /** El tema, plegado. */
  topic: string;
  lang: Lang;
  /** Solo el nombre, sin pregunta. */
  bare: boolean;
  /** «¿Quién…?»: se espera una persona. */
  who: boolean;
}

/** Las lecturas posibles de la pregunta, de la más probable a la menos; ninguna si no pide una definición. */
export function readDefinition(query: string, uiLang: Lang): Definition[] {
  const raw = (query ?? "").trim();
  if (raw.length < 2 || raw.length > 90 || raw.includes("\n")) return [];
  const p = plain(raw);
  const out: Definition[] = [];
  for (const lang of [uiLang, ...LANGS.filter((l) => l !== uiLang)]) {
    for (const s of new Set([strip(p, lang), p]))
      for (const re of ASK[lang]) {
        const topic = re.exec(s)?.[1];
        if (topic && !out.some((d) => d.topic === foldName(topic))) out.push({ topic: foldName(topic), lang, bare: false, who: /^(?:quien|quienes|who|whos|quem)\b/.test(s) });
      }
    if (out.length > 0) return out;
  }
  // El nombre a secas: «fotosíntesis», «Frida Kahlo». Una palabra que también
  // puede ser cómo está la persona («miedo») no se contesta con una enciclopedia.
  const words = p.split(" ");
  return words.length <= 4 && p.length >= 4 && !/\d/.test(p) && !FEELING.test(p) ? [{ topic: foldName(p), lang: uiLang, bare: true, who: false }] : [];
}

/** Un nombre sin acentos, signos ni lo que va entre paréntesis: como se compara. */
export function foldName(s: string): string {
  return s
    .replace(/\s*\([^)]*\)/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export interface LibraryTopic {
  id: string;
  title: string;
  /** El título y los otros nombres. */
  names: string[];
  body: string;
}

export interface DefineDeps {
  /** Los temas de la enciclopedia en ese idioma cuyo título o nombres traen todas esas palabras. */
  topics: (words: string[], lang: Lang) => Promise<LibraryTopic[]>;
  /** ¿Hablan de esto los documentos de la persona? Entonces contesta el modelo con ellos. */
  inOwnDocuments: (words: string[]) => Promise<boolean>;
  /** ¿Aparece esta palabra en algún texto de ese idioma, o en los documentos de la persona? */
  known: (word: string, lang: Lang) => Promise<boolean>;
  /** Todos los temas de ese idioma con sus nombres. */
  names: (lang: Lang) => Promise<Array<Omit<LibraryTopic, "body">>>;
  /** Las guías de NIDO en ese idioma. */
  guideTitles: (lang: Lang) => Promise<string[]>;
  /** Cuándo se tomaron los textos. */
  date: string;
  now?: Date;
}

const MONTHS: Record<Lang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};
/** El crédito que pide la licencia: de dónde es el texto, su dirección y la licencia. */
function source(lang: Lang, iso: string, title: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const when = lang === "en" ? `${MONTHS.en[m - 1]} ${d}, ${y}` : `${d} de ${MONTHS[lang][m - 1]} de ${y}`;
  // Con las letras a la vista («Benito_Juárez»): los navegadores la entienden igual.
  const page = title.replace(/ /g, "_").replace(/[%?#"<>]/g, encodeURIComponent);
  return `Wikipedia, ${when} (CC BY-SA 4.0)\nhttps://${lang}.wikipedia.org/wiki/${page}`;
}

/** Un plural o un singular que la enciclopedia no trae como otro nombre. */
function variants(topic: string, lang: Lang): string[] {
  const out = [topic];
  if (lang === "en") out.push(topic.replace(/ies$/, "y"), topic.replace(/es$/, ""), topic.replace(/s$/, ""));
  else out.push(topic.replace(/ces$/, lang === "es" ? "z" : "ces"), topic.replace(/([^aeiou])es$/, "$1"), topic.replace(/s$/, ""), ...(lang === "pt" ? [topic.replace(/oes$/, "ao"), topic.replace(/ns$/, "m")] : []));
  return [...new Set(out)].filter((t) => t.length > 1);
}

/** 0: el título; 1: el título sin su paréntesis; 2: otro de sus nombres. */
function closeness(t: LibraryTopic, topic: string): number {
  if (foldName(t.title) === topic) return /\(/.test(t.title) ? 1 : 0;
  return t.names.some((n) => foldName(n) === topic) ? 2 : 9;
}

interface Hit {
  t: LibraryTopic;
  near: number;
  /** El nombre venía con una errata. */
  misspelled?: boolean;
}

/** Las palabras del tema que ningún texto de ese idioma trae: una errata, o algo que no está. */
async function unknownWords(topic: string, lang: Lang, deps: DefineDeps): Promise<Set<string>> {
  const out = new Set<string>();
  for (const w of new Set(topic.split(" "))) if (w.length > 3 && !/\d/.test(w) && !(await deps.known(w, lang))) out.add(w);
  return out;
}

/**
 * «Frida Khalo», «fotocintesis»: el único tema que se llama así salvo erratas.
 * Solo se perdona en las palabras que no salen en ningún texto: «casa» no es
 * una errata de «caza». Si dos temas quedan igual de cerca, ninguno.
 */
async function misspelled(topic: string, unknown: ReadonlySet<string>, lang: Lang, deps: DefineDeps): Promise<Hit | null> {
  const typed = topic.split(" ");
  let best = Infinity;
  let winners = new Map<string, string>();
  for (const t of await deps.names(lang))
    for (const raw of t.names) {
      if (Math.abs(raw.length - topic.length) > 3) continue;
      const n = foldName(raw);
      const real = n.split(" ");
      const cost =
        real.length !== typed.length
          ? n.replace(/ /g, "") === topic.replace(/ /g, "") ? 0 : Infinity
          : typed.reduce((sum, w, i) => {
              if (w === real[i]) return sum;
              if (!unknown.has(w) || sum === Infinity) return Infinity;
              const k = allowed(w);
              const c = typos(w, real[i], k, typed.length > 1 || w.length > 6);
              return c > k ? Infinity : sum + c;
            }, 0);
      if (cost > best || cost === Infinity) continue;
      if (cost < best) winners = new Map();
      best = cost;
      winners.set(t.id, n);
    }
  if (winners.size !== 1) return null;
  const [[id, name]] = winners;
  const t = (await deps.topics(name.split(" "), lang)).find((x) => x.id === id);
  return t ? { t, near: 2, misspelled: best > 0 } : null;
}

/** Los temas que se llaman así. Si se pregunta «quién», una persona: «¿quién fue Juárez?» no es la ciudad. */
async function find(topic: string, lang: Lang, who: boolean, deps: DefineDeps): Promise<Hit[]> {
  let hits: Hit[] = [];
  let around: LibraryTopic[] = [];
  for (const name of variants(topic, lang)) {
    const found = await deps.topics(name.split(" "), lang);
    if (around.length === 0) around = found;
    hits = found.map((t) => ({ t, near: closeness(t, name) })).filter((h) => h.near < 9);
    if (hits.length > 0) break;
  }
  hits.sort((a, b) => a.near - b.near || a.t.title.length - b.t.title.length);
  if (hits.length === 0) {
    const unknown = await unknownWords(topic, lang, deps);
    // Sin palabras raras solo puede faltar o sobrar un espacio: «Leonardo Davinci».
    const meant = unknown.size > 0 || topic.includes(" ") ? await misspelled(topic, unknown, lang, deps) : null;
    if (meant) hits = [meant];
  }
  if (!who) return hits;
  const people = hits.filter((h) => life(h.t.body, lang) !== null);
  if (people.length > 0) return people;
  // Por el apellido, si solo hay una persona que lo lleve en el título.
  const byLastName = around.filter((t) => ` ${foldName(t.title)} `.includes(` ${topic} `) && life(t.body, lang) !== null);
  return byLastName.length === 1 ? [{ t: byLastName[0], near: 2 }] : hits;
}

/** El artículo que se llama así, para quien ya sabe qué nombre busca (rag/comparison.ts). */
export async function topicNamed(name: string, lang: Lang, deps: DefineDeps): Promise<LibraryTopic | null> {
  const topic = foldName(name);
  return topic.length > 1 ? ((await find(topic, lang, false, deps))[0]?.t ?? null) : null;
}

export async function define(query: string, uiLang: Lang, deps: DefineDeps): Promise<{ text: string; title: string; lang: Lang } | null> {
  // «Infarto», a secas: primero qué hacer (rag/guideWords.ts). Sin guías en el teléfono, qué es.
  const guides = guideForWord(query) ? await deps.guideTitles(uiLang).catch(() => []) : []; // silencio-justificado: sin poder leer las guías, contesta qué es
  if (guides.length > 0) return null;
  const dates = await lifeAnswer(query, uiLang, deps);
  if (dates) return dates;
  let q: Definition | null = null;
  let hits: Hit[] = [];
  for (const reading of readDefinition(query, uiLang)) {
    if (!reading.topic) continue;
    hits = await find(reading.topic, reading.lang, reading.who, deps);
    q = reading;
    if (hits.length > 0) break;
  }
  if (!q || hits.length === 0) return null;
  // A secas, solo el nombre de verdad: «sal» puede ser una orden a medias.
  if (q.bare && hits[0].near === 2) return null;
  if (await deps.inOwnDocuments(q.topic.split(" "))) return null;
  const [{ t: best, near, misspelled: guessed }] = hits;
  const called = best.title.replace(/\s*\([^)]*\)$/, "");
  const sensitive = SENSITIVE_TOPIC.test(foldName(best.title));
  const body = sensitive ? sensitiveBody(best.body) : best.body;
  const out = [guessed ? `${tr(q.lang, `Creo que preguntas por ${called}.`, `I think you mean ${called}.`, `Acho que você quer saber de ${called}.`)}\n\n${body}` : body];
  if (sensitive) out.unshift(CRISIS_WITHOUT_LINE_TEXT[q.lang]);
  // «Mercurio»: el planeta y el elemento se llaman igual.
  const others = hits.slice(1).filter((h) => h.near <= Math.max(1, near) && foldName(h.t.title) === foldName(best.title));
  if (others.length > 0) {
    const names = others.slice(0, 3).map((h) => `«${h.t.title}»`).join(", ");
    out.push(tr(q.lang, `También está ${names}.`, `There is also ${names.replace(/«/g, "“").replace(/»/g, "”")}.`, `Também há ${names}.`));
  }
  // Una guía de NIDO dice qué hacer; la enciclopedia, qué es.
  const guide = (await deps.guideTitles(q.lang).catch(() => [] as string[])).find((g) => q.topic.length >= 4 && ` ${foldName(g)} `.includes(` ${q.topic} `));
  if (guide) out.push(tr(q.lang, `NIDO tiene además una guía con lo que hay que hacer: «${guide}», en Biblioteca.`, `NIDO also has a guide on what to do: “${guide}”, in Library.`, `O NIDO também tem um guia com o que fazer: «${guide}», em Biblioteca.`));
  out.push(source(q.lang, deps.date, best.title));
  return { text: out.join("\n\n"), title: called, lang: q.lang };
}

/**
 * Lo que se le dice al modelo, pegado a la pregunta, cuando preguntan por algo
 * de lo que la biblioteca no trae ni el nombre. Un modelo pequeño contesta con
 * seguridad quién fue alguien que no existe; con el nombre delante, casi nunca.
 * Idea y medida de BOAR (rferrari/boar-app, MIT).
 */
export async function absentNote(query: string, uiLang: Lang, deps: DefineDeps): Promise<string | null> {
  for (const { topic, lang, bare } of [...lifeSubjects(query, uiLang), ...readDefinition(query, uiLang)]) {
    if (bare || topic.split(" ").length > 4 || PERSONAL.test(topic) || (await unknownWords(topic, lang, deps)).size === 0) continue;
    const name = asWritten(query, topic);
    return tr(
      lang,
      `La biblioteca de NIDO no tiene nada sobre «${name}»: puede que no exista o que esté mal escrito. Si no lo sabes con certeza, di que no lo sabes. No inventes nombres, números ni fechas.`,
      `NIDO's library has nothing on “${name}”: it may not exist, or be misspelled. If you don't know it for certain, say you don't know. Never invent names, numbers or dates.`,
      `A biblioteca do NIDO não tem nada sobre «${name}»: pode não existir ou estar escrito errado. Se não souber com certeza, diga que não sabe. Não invente nomes, números nem datas.`,
    );
  }
  return null;
}

/** El tema con las letras de la pregunta: «Zorbinho Kastrelli», no «zorbinho kastrelli». */
function asWritten(query: string, topic: string): string {
  const words = query.match(/[\p{L}\p{N}]+/gu) ?? [];
  const n = topic.split(" ").length;
  for (let i = 0; i + n <= words.length; i++) if (foldName(words.slice(i, i + n).join(" ")) === topic) return words.slice(i, i + n).join(" ");
  return topic;
}

// ───────────────────────── cuándo y dónde nació ─────────────────────────

const DATE: Record<Lang, string> = {
  es: "\\d{1,2}\\.?[ºo]? de \\p{L}+ de \\d{3,4}",
  en: "(?:\\d{1,2} \\p{L}+ \\d{3,4}|\\p{L}+ \\d{1,2}, \\d{3,4})",
  pt: "\\d{1,2}\\.?[ºo]? de \\p{L}+ de \\d{3,4}",
};

export interface Life {
  born: string;
  bornIn: string | null;
  died: string | null;
  diedIn: string | null;
}

/**
 * Las fechas del primer paréntesis de una biografía, solo si está escrito como
 * se espera: «(Lugar, fecha-Lugar, fecha)». La primera fecha tiene que ser lo
 * primero: en «(¿1451?–Valladolid, 20 de mayo de 1506)» la que hay es la de la
 * muerte, y darla como nacimiento sería inventar. Ante la duda, null.
 */
export function life(body: string, lang: Lang): Life | null {
  // Una guerra también trae dos fechas, y no nació ni murió.
  if (/^[^(]{0,90}(?<!\p{L})(?:guerra|war|revolución|revolução|revolution|batalla|batalha|battle)(?!\p{L})/iu.test(body)) return null;
  const inside = parenWithDate(body.slice(0, 520), lang);
  if (!inside) return null;
  const d = DATE[lang];
  const pieces = inside.split(/\s*;\s*/);
  const at = pieces.findIndex((x) => new RegExp(d, "u").test(x));
  const spot = "[^\\d?¿:–—()]{2,90}?";
  const m = new RegExp(`^(?:(?:born|nacid[oa]|nascid[oa])\\s+(?:en |em |in |el |on )?)?(?:(${spot}),\\s*)?(${d})(?:\\s*[-‐‑–—]\\s*(?:(${spot}),\\s*)?(${d}))?(?=$|[,\\s])`, "u").exec(pieces[at]);
  if (!m) return null;
  // Otra fecha, otro año u «a. C.» que no se leyó: no se adivina.
  const rest = inside.slice(inside.indexOf(m[0]) + m[0].length);
  if (/\d{3,4}|a\. ?C\.|\bB\.?C/.test(rest)) return null;
  const before = at > 0 ? pieces[at - 1] : null;
  const bornIn = m[1] ?? (before && new RegExp(`^${spot}$`, "u").test(before) && /^\p{Lu}/u.test(before) && lang !== "en" ? before : null);
  const from = parseDate(m[2], lang);
  const to = m[4] ? parseDate(m[4], lang) : null;
  if (!from || (m[4] && (!to || to.y < from.y || to.y - from.y > 125))) return null;
  return { born: m[2], bornIn: bornIn?.trim() ?? null, died: m[4] ?? null, diedIn: m[3] && /^(?:ib[ií]d|[ií]dem|[ií]d\b)/i.test(m[3]) ? (bornIn?.trim() ?? null) : (m[3]?.trim() ?? null) };
}

/** Lo que hay dentro del primer paréntesis que trae una fecha, con los suyos dentro. */
function parenWithDate(s: string, lang: Lang): string | null {
  const re = new RegExp(DATE[lang], "u");
  for (let i = s.indexOf("("); i >= 0; i = s.indexOf("(", i + 1)) {
    let depth = 0;
    for (let k = i; k < s.length; k++) {
      if (s[k] === "(") depth++;
      else if (s[k] === ")" && --depth === 0) {
        const inside = s.slice(i + 1, k);
        if (re.test(inside)) return inside;
        break;
      }
    }
  }
  return null;
}

type LifeAsk = "born" | "died" | "bornIn" | "diedIn" | "age";
const LIFE: Record<Lang, Array<[LifeAsk, RegExp]>> = {
  es: [
    ["born", /^(?:cuando|en que ano|que dia|en que fecha) nacio (.+)$/],
    ["died", /^(?:cuando|en que ano|que dia|en que fecha) (?:murio|fallecio) (.+)$/],
    ["bornIn", /^(?:donde|en que (?:pais|ciudad|lugar)) nacio (.+)$/],
    ["diedIn", /^(?:donde|en que (?:pais|ciudad|lugar)) (?:murio|fallecio) (.+)$/],
    ["age", /^(?:cuantos anos tiene|que edad tiene|a que edad murio|cuantos anos tenia|que edad tenia|cuantos anos vivio) (.+?)(?: (?:cuando murio|al morir))?$/],
  ],
  en: [
    ["born", /^(?:when|what year|what day) was (.+) born$/],
    ["died", /^(?:when|what year|what day) did (.+) die$/],
    ["bornIn", /^where was (.+) born$/],
    ["diedIn", /^where did (.+) die$/],
    ["age", /^how old (?:is|was) (.+?)(?: when (?:he|she|they) died)?$/],
  ],
  pt: [
    ["born", /^(?:quando|em que ano|que dia|em que data) nasceu (?:o |a )?(.+)$/],
    ["died", /^(?:quando|em que ano|que dia|em que data) (?:morreu|faleceu) (?:o |a )?(.+)$/],
    ["bornIn", /^(?:onde|em que (?:pais|cidade|lugar)) nasceu (?:o |a )?(.+)$/],
    ["diedIn", /^(?:onde|em que (?:pais|cidade|lugar)) (?:morreu|faleceu) (?:o |a )?(.+)$/],
    ["age", /^(?:quantos anos tem|qual (?:e )?a idade d[eoa]|com quantos anos morreu|que idade tinha) (?:o |a )?(.+?)(?: quando morreu| ao morrer)?$/],
  ],
};

function parseDate(s: string, lang: Lang): { y: number; m: number; d: number } | null {
  const m = MONTHS[lang].findIndex((n) => new RegExp(`(?<!\\p{L})${n}(?!\\p{L})`, "iu").test(s));
  const nums = (s.match(/\d+/g) ?? []).map(Number);
  return m < 0 || nums.length < 2 ? null : { d: nums[0], m, y: nums[1] };
}

/** De quién se preguntan las fechas. */
function lifeSubjects(query: string, uiLang: Lang): Definition[] {
  const p = plain((query ?? "").trim());
  if (p.length > 90) return [];
  for (const lang of [uiLang, ...LANGS.filter((l) => l !== uiLang)])
    for (const [, re] of LIFE[lang]) {
      const who = re.exec(strip(p, lang))?.[1];
      if (who) return [{ topic: foldName(who), lang, bare: false, who: true }];
    }
  return [];
}

/** «¿Cuándo nació Frida Kahlo?», «¿qué edad tiene Messi?», con las fechas de su artículo. */
async function lifeAnswer(query: string, uiLang: Lang, deps: DefineDeps): Promise<{ text: string; title: string; lang: Lang } | null> {
  const p = plain((query ?? "").trim());
  if (p.length > 90) return null;
  for (const lang of [uiLang, ...LANGS.filter((l) => l !== uiLang)]) {
    const s = strip(p, lang);
    for (const [ask, re] of LIFE[lang]) {
      const who = re.exec(s)?.[1];
      if (!who) continue;
      const hit = (await find(foldName(who), lang, true, deps))[0];
      const l = hit && life(hit.t.body, lang);
      if (!hit || !l) return null;
      const name = hit.t.title.replace(/\s*\([^)]*\)$/, "");
      const text = lifeText(ask, name, l, lang, deps.now ?? new Date());
      return text === null ? null : { text: `${text}\n\n${source(lang, deps.date, hit.t.title)}`, title: name, lang };
    }
  }
  return null;
}

function lifeText(ask: LifeAsk, name: string, l: Life, lang: Lang, now: Date): string | null {
  // En portugués el lugar va entre paréntesis: «em Rio de Janeiro» no se dice.
  const at = (x: string | null) => (x ? tr(lang, ` en ${x}`, ` in ${x}`, ` (${x})`) : "");
  if (ask === "born" || ask === "bornIn") {
    if (ask === "bornIn" && !l.bornIn) return null;
    return tr(lang, `${name} nació el ${l.born}${at(l.bornIn)}.`, `${name} was born on ${l.born}${at(l.bornIn)}.`, `${name} nasceu em ${l.born}${at(l.bornIn)}.`);
  }
  if (ask === "died" || ask === "diedIn") {
    if (!l.died || (ask === "diedIn" && !l.diedIn)) return null;
    return tr(lang, `${name} murió el ${l.died}${at(l.diedIn)}.`, `${name} died on ${l.died}${at(l.diedIn)}.`, `${name} morreu em ${l.died}${at(l.diedIn)}.`);
  }
  const from = parseDate(l.born, lang);
  const to = l.died ? parseDate(l.died, lang) : { y: now.getFullYear(), m: now.getMonth(), d: now.getDate() };
  if (!from || !to) return null;
  const years = to.y - from.y - (to.m < from.m || (to.m === from.m && to.d < from.d) ? 1 : 0);
  if (years < 0 || years > 125) return null;
  return l.died
    ? tr(lang, `${name} murió con ${years} años: nació el ${l.born} y murió el ${l.died}.`, `${name} died at ${years}: born on ${l.born}, died on ${l.died}.`, `${name} morreu com ${years} anos: nasceu em ${l.born} e morreu em ${l.died}.`)
    : tr(lang, `${name} tiene ${years} años: nació el ${l.born}.`, `${name} is ${years}: born on ${l.born}.`, `${name} tem ${years} anos: nasceu em ${l.born}.`);
}
