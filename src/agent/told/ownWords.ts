/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ownWords.ts: lo que hace falta para contestar ya viene en el mensaje.
 *
 * «Dejé a mis hijos con mi suegra. ¿Dónde están?» recibía «no tengo acceso a
 * esa información». Lo pedían las instrucciones: sin fuentes, di que no lo
 * sabes. Eso protege de inventar un dato, y aquí el dato lo acaba de dar la
 * persona. Lo mismo al escribirle un mensaje o corregirle una frase.
 *
 * Para esos turnos hay unas instrucciones cortas. Un consejo («¿qué hago?»,
 * «¿qué le doy?») o un dato del mundo no son de aquí, y siguen con las de
 * siempre; quien llama deja fuera lo de salud.
 */
import { ASKS_WRITING } from "../../rag/personExamples";
import { turnLanguage } from "../../rag/pure";
import { splitTold } from "./who";

type Lang = "es" | "en" | "pt";

/** Pide consejo o un hecho: ahí las instrucciones de siempre hacen falta. */
const ADVICE: Record<Lang, RegExp> = {
  es: /(?<!\p{L})(?:qué (?:hago|puedo|debo|debería|tomo|le doy|me recomiendas|opinas|significa que|pasa si|hacer)|cómo (?:puedo|hago|debo|se (?:hace|cura|quita|trata|arregla))|debo|debería|es (?:normal|peligroso|legal|malo|bueno|grave)|recomiend\p{L}+|por qué (?:me|le|se|no) \p{L}+ (?:el|la|los|las))(?!\p{L})/iu,
  en: /(?<!\p{L})(?:what (?:should|can|do) i (?:do|take|give|say)|how (?:do|can|should) i|should i|is (?:it|this|that) (?:normal|safe|legal|bad|good|ok|dangerous)|recommend)(?!\p{L})/iu,
  pt: /(?<!\p{L})(?:o que (?:eu )?(?:faço|posso|devo|tomo|dou)|como (?:eu )?(?:posso|faço|devo)|devo|deveria|é (?:normal|perigoso|legal|ruim|bom|grave)|recomenda)(?!\p{L})/iu,
};
/** Trabajo sobre una frase o una palabra: corregir, cambiar, completar, explicar. */
const ON_WORDS: Record<Lang, RegExp> = {
  es: /^¿?(?:por favor,?\s+)?(?:me\s+)?(?:puedes\s+)?(?:corr[ií]ge(?:me|lo|la)?|corregir|pon(?:er|me|le)?|p[aá]sa(?:me|lo|la|r)?|c[aá]mbia(?:me|lo|la|r)?|completa(?:r)?|conjuga|qu[ií]ta(?:le|r|rle)?|reescribe|resume|res[uú]meme|expl[ií]ca(?:me)?\s+con\s+palabras|d[ií](?:lo|me|melo)?\s+(?:con|en|de|lo)|escribe\s+una\s+(?:frase|oración|oracion)|(?:qué|que)\s+(?:significa|quiere\s+decir)\s+[«"“]|cu[aá]l\s+es\s+el\s+(?:contrario|sin[oó]nimo|ant[oó]nimo|plural|femenino|masculino|pasado|futuro|gerundio|participio)|c[oó]mo\s+se\s+(?:dice|escribe|conjuga)|(?:se\s+dice|est[aá]\s+bien\s+dicho|es\s+correcto)\s+[«"“])/iu,
  en: /^(?:please\s+)?(?:can you\s+)?(?:fix|correct|rewrite|rephrase|change|complete|conjugate|summari[sz]e|sum up|put|say it|write a sentence|what does\s+[«"“]|what is the (?:opposite|plural|past|synonym))/iu,
  pt: /^(?:por favor,?\s+)?(?:me\s+)?(?:pode\s+)?(?:corri[jg][aei]|reescreva|reescreve|mude|muda|passe|passa|complete|completa|conjugue|resuma|resume|escreva uma frase|o que (?:significa|quer dizer)\s+[«"“]|qual é o (?:contrário|plural|sinônimo|passado))/iu,
};

/** «Pon», «cambia», «resume» son de aquí si llevan la frase delante. */
const HAS_TEXT = /[«"“:]|(?<!\p{L})(?:frase|oraci[oó]n|palabras?|verbos?|sentence|words?|phrase|palavras?|ora[cç][aã]o|esto|este texto|this|isto)(?!\p{L})/iu;
/** «¿Cómo la salvo?», «¿cuánto tarda?»: no lo dice lo contado. */
const HOW = /^¿?(?:c[oó]mo\s+(?!se\s+llama)|how\s+(?!many|much|old|long)|como\s+(?!se\s+chama))/iu;
const HOW_MUCH = /^¿?(?:cu[aá]nt|how\s+(?:many|much|old|long)|quant)/iu;
const A_NUMBER = /\d|(?<!\p{L})(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|docena|veinte|treinta|cien|one|two|three|four|five|six|seven|eight|nine|ten|dozen|dois|duas|três|quatro|sete|oito|nove|dez)(?!\p{L})/iu;

export function inOwnWords(query: string, uiLang?: Lang): Lang | null {
  const q = (query ?? "").trim();
  if (q.length < 8 || q.length > 700) return null;
  const lang = turnLanguage(q) ?? uiLang;
  if (!lang) return null;
  if (ASKS_WRITING.test(q) || (ON_WORDS[lang].test(q) && HAS_TEXT.test(q))) return lang;
  const s = splitTold(q);
  if (!s || !/\?\s*$/u.test(s.ask) || ADVICE[lang].test(s.ask)) return null;
  // «Mi madre me enseñó a coser. ¿Cómo aprendí?»: solo si es algo que ya pasó.
  if (HOW.test(s.ask) && !(lang === "es" && /(?:í|é|aste|iste)(?!\p{L})/u.test(s.ask))) return null;
  return HOW_MUCH.test(s.ask) && !A_NUMBER.test(s.told) ? null : lang;
}

const SHORT: Record<Lang, string> = {
  es: "Eres NIDO, un asistente privado en el teléfono de la persona. Te cuenta algo, te hace una pregunta sobre lo que cuenta o te pide un texto. Todo lo que necesitas está en su mensaje. Contesta directo, en español, en una o dos frases, y conserva los nombres, las cantidades y las fechas. Háblale de tú. Si te pide un mensaje, escribe solo el mensaje, en su nombre.",
  en: "You are NIDO, a private assistant on this person's phone. They tell you something, ask about what they told you, or ask you for a text. Everything you need is in their message. Answer directly, in English, in one or two sentences, and keep the names, amounts and dates. If they ask for a message, write only the message, in their name.",
  pt: "Você é o NIDO, um assistente privado no telefone da pessoa. Ela conta algo, pergunta sobre o que contou ou pede um texto. Tudo o que você precisa está na mensagem dela. Responda direto, em português, em uma ou duas frases, e mantenha os nomes, as quantias e as datas. Se ela pedir uma mensagem, escreva só a mensagem, em nome dela.",
};
export const shortInstructions = (lang: Lang): string => SHORT[lang];
