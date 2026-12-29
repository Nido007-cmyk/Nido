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
 * persona.
 *
 * Para esos turnos hay una nota breve en su lugar. Los mensajes por escribir y
 * las frases por corregir salen mejor con las de siempre. Tampoco son de aquí un
 * consejo («¿qué hago?», «¿qué le doy?») ni un dato del mundo; quien llama deja
 * fuera lo de salud.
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
/** «¿Cómo la salvo?», «¿cuánto tarda?»: no lo dice lo contado. */
const HOW = /^¿?(?:c[oó]mo\s+(?!se\s+llama)|how\s+(?!many|much|old|long)|como\s+(?!se\s+chama))/iu;
const HOW_MUCH = /^¿?(?:cu[aá]nt|how\s+(?:many|much|old|long)|quant)/iu;
const A_NUMBER = /\d|(?<!\p{L})(?:dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|doce|docena|veinte|treinta|cien|one|two|three|four|five|six|seven|eight|nine|ten|dozen|dois|duas|três|quatro|sete|oito|nove|dez)(?!\p{L})/iu;

export function inOwnWords(query: string, uiLang?: Lang): Lang | null {
  const q = (query ?? "").trim();
  if (q.length < 8 || q.length > 700) return null;
  const lang = turnLanguage(q) ?? uiLang;
  if (!lang) return null;
  if (ASKS_WRITING.test(q)) return null;
  const s = splitTold(q);
  if (!s || !/\?\s*$/u.test(s.ask) || ADVICE[lang].test(s.ask)) return null;
  // «Mi madre me enseñó a coser. ¿Cómo aprendí?»: solo si es algo que ya pasó.
  if (HOW.test(s.ask) && !(lang === "es" && /(?:í|é|aste|iste)(?!\p{L})/u.test(s.ask))) return null;
  return HOW_MUCH.test(s.ask) && !A_NUMBER.test(s.told) ? null : lang;
}

/**
 * Los modelos a los que la nota les sirvió. A Gemma 4 E2B no le ayudó (en
 * español, 83 y 79 de cada 100 con ella; 85 y 82 sin ella), así que los demás
 * siguen como estaban hasta medirlos.
 */
const HELPED = /^qwen2\.5-(?:0\.5|1\.5)b-/i;
export const takesOwnWordsNote = (modelId: string | undefined): boolean => modelId !== undefined && HELPED.test(modelId);

/**
 * Va al final, donde iba el estilo, y quita la orden de «no encontré fuentes,
 * di que no lo sabes». Es el texto que se midió, entero, el 2026-12-29
 * (scripts/idiomas/README.md).
 */
export const OWN_WORDS_NOTE =
  "Everything you need is in this message. Answer directly in 1 or 2 sentences and keep the names, amounts and dates. If you are asked for a message, write only the message.";
