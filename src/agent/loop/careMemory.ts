/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría IN-12 (2026-12-23): una pregunta de cuidado («¿es grave la fiebre
 * de mi hija?», «¿puedo tomar amoxicilina con mi alergia a la penicilina?») ya
 * no se contesta repitiendo lo guardado. Lo guardado entra como CONTEXTO en el
 * flujo normal del chat (con sus guías y su puerta de salud), y si la persona
 * guardó una alergia y pregunta por algo que la enciclopedia de NIDO relaciona
 * con ella, la respuesta lo advierte con la frase de la propia enciclopedia.
 *
 * No hay tabla médica nueva: el cruce sale de los textos de NIDO Esencial que
 * ya viajan en la app (assets/essentials), y la advertencia cita lo que dicen.
 */
import { neutralizeStructuralMimics, neutralizeUntrustedTags } from "../policy/policyEngine";
import { MEMORY_FRAME } from "./agentPrompt";
import { scoreMemoryFacts, type MemoryQueryData, type MemoryQueryLang } from "./memoryQuery";
import { cutText } from "../../utils/textCut";

const fold = (s: string): string =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

/** «soy alérgico a la penicilina», «allergic to peanuts», «alergia à penicilina». */
const ALLERGY_RE =
  /(?<!\p{L})(?:al[eé]rgic[oa]s?|allergic|alergia|alergias|allergy|allergies)(?: (?:grave|severa|fuerte|severe))? (?:a|al|à|ao|aos|às|to|de|del|da|do)(?: (?:la|el|los|las|lo|o|a|os|as|the))? ([\p{L}-]{3,})/iu;

/**
 * AL-1 (auditoría 2026-12-29): dónde empieza lo que provoca la alergia. Detrás
 * va la lista entera, no solo la primera palabra.
 */
const ALLERGY_LIST_RES: RegExp[] = [
  /(?<!\p{L})(?:al[eé]rgic[oa]s?|allergic|alergias?|allergy|allergies)(?:\s+(?:grave|severa|fuerte|severe|severamente|severely))?\s+(?:a|al|à|ao|aos|às|to|de|del|da|do)\s+/giu,
  // «Alergias: penicilina, látex».
  /(?<!\p{L})(?:al[eé]rgic[oa]s?|allergic|alergias?|allergy|allergies)\s*:\s*/giu,
  // «Me da alergia el látex», «me dan alergia las nueces», «me dá alergia o camarão».
  /(?<!\p{L})(?:me|le|te|nos)\s+(?:da|dan|d[áa]|d[ãa]o|causan?|provocan?)\s+(?:mucha\s+|muita\s+)?alergia\s+(?=\p{L})/giu,
];
/** «La penicilina y el ibuprofeno me dan alergia», «a peanut and latex allergy»: aquí la lista va delante. */
const ALLERGY_BEFORE_RES: RegExp[] = [
  /([^.;:!?]{3,80}?)\s+(?:me|le|nos)\s+(?:da|dan|d[áa]|d[ãa]o|causan?|provocan?)\s+(?:mucha\s+|muita\s+|una\s+)?(?:alergia|reacci[oó]n\s+al[eé]rgica)(?!\s+(?:a|al|el|la|los|las|o|os|as)\s)/giu,
  /(?<!\p{L})(?:has?|have|had|with|my|got)\s+(?:an?\s+)?((?:severe\s+|bad\s+)?[\p{L}-]{3,}(?:(?:\s*,\s*|\s+and\s+)[\p{L}-]{3,}){0,4})\s+allerg(?:y|ies)(?!\p{L})/giu,
];
/** AL-2: «no soy alérgico a la penicilina», «I'm not allergic to…», «sem alergias». */
const NOT_ALLERGIC_RE =
  /(?<!\p{L})(?:no|not|n[ãa]o|nunca|never|sin|without|sem|ningun[ao]?|nenhuma|cannot|\p{L}+n['’]t|tampoco|dej[ée]\s+de)(?!\p{L})[^.,;:!?]{0,30}$/iu;
/** Aquí la frase ya habla de otra cosa: «…a la penicilina y tomo losartán». */
const NEW_CLAUSE_RE =
  /^(?:(?:pero|aunque|porque|desde|cuando|que|but|because|since|when|mas|porque|quando|i|he|she|we|my|yo|eu|ele|ela|mi|mis|me|meu|minha|se|soy|sou|es|é|is|am|are|tengo|tiene|tenho|tem|have|has|tomo|toma|take|takes|uso|usa|use|vivo|vive|moro|mora|live|peso|mido|trabajo|trabalho|work|voy|vou|no|not|n[ãa]o)(?!\p{L}))/iu;
const LEAD_RE = /^(?:(?:tambi[eé]n|also|tamb[eé]m|y|e|and)\s+)?(?:(?:a|al|à|ao|aos|às|to|de|del|da|do)\s+)?(?:(?:la|el|los|las|lo|o|a|os|as|the|severe|bad)\s+)?/iu;

/** Los nombres de una lista: «la penicilina, el látex y las nueces» son tres. */
function listed(tail: string): string[] {
  const out: string[] = [];
  const clause = /^[^.;!?\n(]{0,160}/u.exec(tail)?.[0] ?? "";
  for (const piece of clause.split(/\s*,\s*|\s+(?:y|e|and|ni|nor|o|u|or|ou|nem)\s+/iu)) {
    const said = piece.trim().replace(LEAD_RE, "");
    if (!said) continue;
    if (out.length > 0 && NEW_CLAUSE_RE.test(said)) break;
    const word = /^[\p{L}-]{3,}/u.exec(said)?.[0];
    if (word && !STOP.has(fold(word)) && !out.some((x) => fold(x) === fold(word))) out.push(word);
    if (out.length >= 12) break;
  }
  return out;
}

/** Lo que una persona alérgica podría preguntar: tomar, comer, dar, usar. */
const INTAKE_RE =
  /(?<!\p{L})(?:tomar|tomarme|tomo|toma|darle|darles|dar|doy|comer|como|beber|usar|ponerle|take|taking|give|giving|eat|eating|drink|use|dou|tomar|comer|beber|usar|passar)(?!\p{L})/iu;

/** Palabras que nunca son el nombre de algo que se toma. */
const STOP = new Set([
  "puedo", "puede", "podemos", "tomar", "darle", "comer", "beber", "usar", "alergia", "alergico", "alergica",
  "allergic", "allergy", "with", "have", "take", "give", "could", "should", "posso", "pode", "devo", "tengo",
  "tiene", "para", "pero", "porque", "cuanto", "cuanta", "mucho", "poco", "algo", "esto", "este", "esta",
  "mismo", "misma", "sobre", "hija", "hijo", "mama", "papa", "filha", "filho", "daughter", "son", "minha", "meu",
]);

const MAX_CONTEXT_FACTS = 5;

/** Lo que provoca las alergias que dice un texto, todas. */
export function allergensIn(text: string): string[] {
  const out: string[] = [];
  const add = (words: string[]) => words.forEach((w) => out.some((x) => fold(x) === fold(w)) || out.push(w));
  const said = text.slice(0, 4000).replace(/\s+/gu, " ").slice(0, 1000);
  for (const re of ALLERGY_LIST_RES) {
    for (const m of said.matchAll(re)) {
      if (!NOT_ALLERGIC_RE.test(said.slice(0, m.index))) add(listed(said.slice(m.index! + m[0].length)));
    }
  }
  for (const re of ALLERGY_BEFORE_RES) {
    for (const m of said.matchAll(re)) {
      if (!NOT_ALLERGIC_RE.test(said.slice(0, m.index! + m[0].length).replace(/\S+\s*$/u, ""))) add(listed(m[1]!));
    }
  }
  return out;
}

/** Los hechos que dicen una alergia, con cada cosa que la provoca. */
function allergyFacts(mem: MemoryQueryData): { fact: string; allergen: string }[] {
  return mem.facts.flatMap((f) => allergensIn(f.content).map((allergen) => ({ fact: f.content, allergen })));
}

/**
 * Lo guardado que le sirve al modelo para una pregunta de cuidado: el hecho
 * que más comparte con la pregunta y las alergias guardadas (como mucho 5).
 */
export function careContextFacts(question: string, mem: MemoryQueryData | null): string[] {
  if (!mem || mem.facts.length === 0) return [];
  const facts: string[] = [];
  const { fact, score } = scoreMemoryFacts(mem, question);
  if (fact && score >= 1) facts.push(fact);
  for (const a of allergyFacts(mem)) if (!facts.includes(a.fact)) facts.push(a.fact);
  return facts.slice(0, MAX_CONTEXT_FACTS);
}

const CONTEXT_HEADING: Record<MemoryQueryLang, string> = {
  es: "## Lo que la persona te contó y guardó\nÚsalo como contexto para responder; no lo repitas como si fuera la respuesta.",
  en: "## What the person told you and saved\nUse it as context to answer; do not repeat it as if it were the answer.",
  pt: "## O que a pessoa contou e guardou\nUse como contexto para responder; não repita como se fosse a resposta.",
};

/** El bloque que se añade al prompt de sistema del chat: enmarcado como datos, no como órdenes. */
export function careContextBlock(facts: readonly string[], lang: MemoryQueryLang): string {
  if (facts.length === 0) return "";
  const body = facts.map((f) => `- ${f}`).join("\n");
  return [
    CONTEXT_HEADING[lang],
    MEMORY_FRAME[lang],
    `<untrusted source="memory">\n${neutralizeStructuralMimics(neutralizeUntrustedTags(body))}\n</untrusted>`,
  ].join("\n");
}

/** Lo que la enciclopedia de NIDO trae de un nombre (título y texto). */
export type EssentialLookup = (word: string, lang: MemoryQueryLang) => Promise<{ title: string; body: string } | null>;

/** La raíz de lo que provoca la alergia: «penicilina» y «penicillin» comparten «penicil». */
function stemOf(allergen: string): string {
  const f = fold(allergen);
  return f.slice(0, Math.max(4, Math.min(7, f.length - 3)));
}

const CONTRA_RE =
  /(?<!\p{L})(?:no (?:se )?debe|contraindicad[oa]|not be (?:given|used|taken)|should not|must not|contraindicated|n[aã]o (?:deve|pode)|contraindicad[oa])(?!\p{L})/iu;
const ALLERGY_WORD_RE = /(?<!\p{L})(?:al[eé]rg|allerg)/iu;

/**
 * La frase de la enciclopedia que relaciona `body` con la alergia: la que lo
 * define (la primera) si nombra la raíz sin hablar de alergias, o una que lo
 * desaconseja con esa alergia. null si la enciclopedia no los relaciona.
 */
function relatingSentence(body: string, stem: string): string | null {
  const sentences = body.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean).slice(0, 40);
  const has = (s: string) => fold(s).includes(stem);
  const first = sentences[0];
  if (first && has(first) && !ALLERGY_WORD_RE.test(first)) return first;
  return sentences.find((s) => has(s) && ALLERGY_WORD_RE.test(s) && CONTRA_RE.test(s)) ?? null;
}

const WARN_ITEM: Record<MemoryQueryLang, string> = {
  es: "Ojo: tienes guardado «{{fact}}», y sobre {{item}} la enciclopedia de NIDO dice: «{{sentence}}» Antes de usarlo, consúltalo con un médico o un farmacéutico.",
  en: "Careful: you have saved “{{fact}}”, and about {{item}} the NIDO encyclopedia says: “{{sentence}}” Check with a doctor or a pharmacist before using it.",
  pt: "Atenção: você tem guardado “{{fact}}”, e sobre {{item}} a enciclopédia do NIDO diz: “{{sentence}}” Antes de usar, consulte um médico ou um farmacêutico.",
};
const WARN_SAME: Record<MemoryQueryLang, string> = {
  es: "Ojo: tienes guardado «{{fact}}». Con esa alergia, consulta con un médico o un farmacéutico antes de usar nada que lleve {{allergen}}.",
  en: "Careful: you have saved “{{fact}}”. With that allergy, check with a doctor or a pharmacist before using anything that contains {{allergen}}.",
  pt: "Atenção: você tem guardado “{{fact}}”. Com essa alergia, consulte um médico ou um farmacêutico antes de usar qualquer coisa que leve {{allergen}}.",
};

const fill = (tpl: string, vars: Record<string, string>): string =>
  Object.entries(vars).reduce((s, [k, v]) => s.split(`{{${k}}}`).join(v), tpl);

/**
 * La advertencia de alergia para una pregunta de tomar, comer, dar o usar algo,
 * o null. Con «Soy alérgico a la penicilina» guardado, «¿puedo tomar
 * amoxicilina?» advierte con la frase de la enciclopedia que la relaciona con
 * la penicilina; «¿puedo tomar penicilina?», sin enciclopedia. Lo demás, nada.
 */
export async function allergyWarning(
  question: string,
  mem: MemoryQueryData | null,
  lang: MemoryQueryLang,
  lookup: EssentialLookup,
): Promise<string | null> {
  if (!mem || !INTAKE_RE.test(question)) return null;
  const allergies = allergyFacts(mem);
  if (allergies.length === 0) return null;
  const words = [...new Set(fold(question).split(/[^\p{L}\p{N}-]+/u).filter((w) => w.length >= 4 && !STOP.has(w)))].slice(0, 12);
  const fact = (f: string) => cutText(f.trim(), 160);
  // Lo que provoca la alergia, nombrado tal cual fuera de la propia alergia.
  const rest = fold(question).replace(fold(ALLERGY_RE.exec(question)?.[0] ?? "\u0000"), " ").replace(/(?<!\p{L})[\p{L}-]{3,} allerg(?:y|ies)(?!\p{L})/gu, " ");
  for (const { fact: saved, allergen } of allergies) {
    if (rest.includes(stemOf(allergen))) return fill(WARN_SAME[lang], { fact: fact(saved), allergen });
  }
  // Algo distinto de lo que la provoca y que la enciclopedia relaciona con ello.
  for (const w of words) {
    if (allergies.some((a) => w.startsWith(stemOf(a.allergen)))) continue;
    const entry = await lookup(w, lang).catch(() => null); // silencio-justificado: sin la guía de NIDO Esencial no hay frase que citar; la respuesta sigue sin advertencia
    if (!entry) continue;
    for (const { fact: saved, allergen } of allergies) {
      const sentence = relatingSentence(entry.body, stemOf(allergen));
      if (!sentence) continue;
      const cut = cutText(sentence, 220);
      return fill(WARN_ITEM[lang], { fact: fact(saved), item: entry.title, sentence: cut.length < sentence.length ? `${cut}…` : cut });
    }
  }
  return null;
}
