/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que la persona cuenta, y quién le hace qué a quién (2026-12-29).
 *
 * Con las frases de src/eval/lang, el modelo de serie acertaba 58 de cada 100
 * en español. Casi todos los fallos eran de personas: «mi tía» por «tu tía»,
 * quién debe a quién, y mensajes que hablaban de quien los pide. Eso no hay
 * que adivinarlo: son verbos y pronombres, y aquí se hace con src/lang.
 *
 * Lo que no se sabe leer entero va al modelo, como siempre.
 */
import type { InstantHit, Lang } from "../instant/text";
import { extractContactAction } from "../loop/contactRouter";
import { extractToolAction } from "../loop/toolRouter";
import { turnLanguage } from "../../rag/pure";
import { composeMessage, tonedAsk } from "./message";
import { composeOther } from "./messageOther";
import { rewriteAnswer } from "./rewrite";
import { sumAnswer } from "./sums";
import { toldHint, whoAnswer } from "./who";

export { fixPersons } from "./fix";

/** «escribe un mensaje pa mi novia q la extraño». */
const spelled = (s: string): string =>
  s.replace(/(?<![\p{L}\d])(q|k|pa|xq|pq|xfa|tb|tmb)(?![\p{L}\d.])/gu, (x) => ({ q: "que", k: "que", pa: "para", xq: "porque", pq: "porque", xfa: "por favor", tb: "también", tmb: "también" })[x]!);

export function toldAnswer(query: string, uiLang: Lang): InstantHit | null {
  const q = spelled((query ?? "").trim());
  if (!q || q.length > 500 || q.includes("\n")) return null;
  const lang = turnLanguage(q) ?? uiLang;
  if (lang !== "es") {
    const message = composeOther(q, lang);
    if (message && !extractContactAction(q) && !extractToolAction(q, new Date(), { peek: true })) return { kind: "message", lang, text: message };
  } else {
    // «Manda un SMS a Ana…», «guarda una nota»: eso es una orden, y tiene su sitio.
    const message = composeMessage(q);
    if (message && !extractContactAction(q) && !extractToolAction(q, new Date(), { peek: true })) return { kind: "message", lang, text: message };
    const said = rewriteAnswer(q);
    if (said) return { kind: "rewrite", lang, text: said };
    const sum = sumAnswer(q);
    if (sum) return { kind: "told", lang, text: sum };
  }
  const who = whoAnswer(q, lang);
  return who ? { kind: "told", lang, text: who } : null;
}

/**
 * La pregunta como se la damos al modelo: lo contado, ya dicho a la persona.
 * «Mi vecino se quejó de que mi perro ladra. ¿De quién es el perro?» → «Tu
 * vecino se quejó de que tu perro ladra. ¿De quién es el perro?». Así no tiene
 * que cambiar las personas, solo contestar.
 */
export function forModel(query: string, how: "in-place" | "beside" = "in-place"): string {
  const q = (query ?? "").trim();
  if (!q || q.length > 500 || q.includes("\n")) return query;
  const lang = turnLanguage(q);
  if (!lang) return query;
  const toned = lang === "es" ? tonedAsk(q) : null;
  if (toned) return toned;
  const hint = toldHint(q, lang);
  if (!hint) return query;
  return how === "in-place" ? `${hint.told} ${hint.ask}` : `${q}\n(${{ es: "Dicho a la persona", en: "Said to the person", pt: "Dito à pessoa" }[lang]}: «${hint.told}»)`;
}
