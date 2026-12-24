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

export function matchSafetyAnswer(userText: string, lang: SafetyLang): SafetyHit | null {
  const hit = once(userText, lang);
  return hit ? { ...hit } : null;
}
