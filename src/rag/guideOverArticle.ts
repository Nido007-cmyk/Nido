/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La enciclopedia no le quita el sitio a una guía de primeros auxilios.
 *
 * Una guía se enseña tal como está escrita solo si es lo que más se parece a
 * la pregunta (pickGuideChunk). Con la enciclopedia dentro, «¿qué hago si
 * alguien se atraganta?» se parecía un poco más al artículo «Atragantamiento»
 * (0,884) que a la guía (0,869), y la guía no salía (tablet emulada,
 * 2026-12-22). El artículo cuenta qué es; la guía, qué hacer.
 *
 * Por eso la guía sigue en su sitio si va poco por detrás del artículo y la
 * pregunta es de las suyas: de salud, una de las que la guía lleva apuntadas, o
 * del mismo tema y sin pedir un dato. «¿Qué es la hipotermia?» y «¿a qué
 * distancia está la Luna?» son del artículo.
 *
 * Lo mismo pasa con las otras guías de NIDO, que desde el 2026-12-22 vienen todas
 * puestas: «Primeros auxilios para perros y gatos» no le quita el sitio a la de
 * atragantamiento de personas.
 *
 * Medido con las 1.261 preguntas de guideOverArticle.test.ts.
 */
import { readDefinition } from "../agent/instant/define";
import type { Lang } from "../agent/instant/text";
import { isEmergencySituation, isHealthQuestion } from "../routing/emergencyGate";
import { buildLexicalQuery, countExactMatchedTerms, countMatchedTerms, requiredTermMatches } from "./pure";
import type { RetrievedChunk } from "./retrieve.types";

/** Cuánto más puede parecerse el artículo sin quitarle el sitio a la guía. */
const LAG_HEALTH = 0.05;
const LAG_TOPIC = 0.04;
/** Lo que separa a dos guías que valen igual. */
const LAG_SISTER = 0.012;

/** Pide un dato («¿cuánto…?», «¿qué comen…?»), no qué hacer. */
const FACT_RE =
  /^[\s¿¡]*(?:(?:a|de|en|por|para|hasta|desde|con|em) )?(?:qu[eé] (?!hago|hacer|hacemos|se hace|puedo|podemos|debo|tomo|le doy|hay que)|cu[aá]l|cu[aá]nt[oa]|cu[aá]ndo|d[oó]nde|qui[eé]n|por qu[eé]|(?:o )?que (?!faço|fazer|fazemos|posso|podemos|devo|tomo|dou)|quais|qual|quant[oa]|quando|onde|quem|wh(?:at|ich) (?!(?:do|should|can|must|could) (?:i|we)\b|to )|when|where|who|why|how (?:long|many|much|far|old|big|tall|often|hot|cold))/iu;

type Chunk = Pick<RetrievedChunk, "title" | "body" | "keys" | "rawScore">;

const termsOf = (s: string) => buildLexicalQuery(s)?.terms ?? [];

export function guideOverArticle(query: string, guide: Chunk, article: Chunk, lang: Lang): boolean {
  const lag = (article.rawScore ?? 0) - (guide.rawScore ?? 0);
  if (lag > LAG_HEALTH) return false;
  const terms = termsOf(query);
  const keys = (guide.keys ?? "").split("\n").filter(Boolean);
  // La pregunta es, palabra por palabra, una de las que la guía lleva apuntadas.
  if (terms.length >= 2 && keys.some((k) => countExactMatchedTerms(k, terms) === terms.length)) return true;
  const asked = keys.map((k) => countMatchedTerms(k, terms));
  if (readDefinition(query, lang).some((d) => !d.bare)) return false;
  if (isHealthQuestion(query) || isEmergencySituation(query)) return true;
  // O casi, aunque pida un dato: «¿cada cuánto cambio el agua guardada?».
  if (terms.length >= 3 && asked.some((n) => n >= terms.length * 0.7)) return true;
  if (lag > LAG_TOPIC || FACT_RE.test(query)) return false;
  if (terms.length > 0 && asked.some((n) => n >= requiredTermMatches(terms.length))) return true;
  // El tema del artículo está en el título de la guía: «Esguince» en «Fracturas, esguinces y luxaciones».
  return [article.title, ...(article.keys ?? "").split("\n")].some((name) => {
    const words = termsOf(name.replace(/\s*\([^)]*\)/g, ""));
    return words.length > 0 && countMatchedTerms(guide.title, words) === words.length;
  });
}

/**
 * ¿Sigue en su sitio la guía aunque otra de NIDO, de las que no se enseñan tal
 * cual, se parezca un poco más? Por un pelo, sí. Por más, solo si la pregunta es
 * de las que la guía lleva apuntadas: a «huele a gas» no le contesta la del agua.
 */
export function guideOverSister(query: string, guide: Chunk, sister: Chunk): boolean {
  const lag = (sister.rawScore ?? 0) - (guide.rawScore ?? 0);
  if (lag <= LAG_SISTER) return true;
  const terms = termsOf(query);
  return lag <= LAG_HEALTH && terms.length > 0 && [guide.title, ...(guide.keys ?? "").split("\n")].some((k) => countMatchedTerms(k, terms) >= requiredTermMatches(terms.length));
}
