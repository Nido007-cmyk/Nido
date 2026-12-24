/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La tabla de seguridad (safetyAnswers.matchSafetyAnswer), calculada una vez por
 * texto e idioma (IN-15). El envío, la puerta de Investigar y el botón de
 * emergencia del compositor la piden sobre el mismo texto; con un mensaje largo
 * pegado, cada pasada costaba decenas de milisegundos. Devuelve una copia, para
 * que nadie cambie la respuesta que recuerda.
 */
import { matchSafetyAnswer as matchSafetyAnswerEachTime, type SafetyHit, type SafetyLang } from "./safetyAnswers";
import { sameTextOnce } from "../../routing/sameText";

const once = sameTextOnce((text: string, lang: SafetyLang) => matchSafetyAnswerEachTime(text, lang));

/**
 * Con el mensaje anterior de la persona (la frase ambigua que sigue a una
 * crisis, crisisSeguimiento.ts) la respuesta depende también de ese mensaje, así
 * que no se recuerda por texto: se calcula entera. Solo el envío lo pasa, una
 * vez por turno; la puerta de Investigar y el compositor siguen con la copia.
 */
export function matchSafetyAnswer(userText: string, lang: SafetyLang, previousUserText: string | null = null): SafetyHit | null {
  if (previousUserText) return matchSafetyAnswerEachTime(userText, lang, previousUserText);
  const hit = once(userText, lang);
  return hit ? { ...hit } : null;
}
