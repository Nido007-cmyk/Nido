/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * En qué idioma escucha el dictado del teléfono (0.1.157).
 *
 * Hasta la 0.1.156 no se le decía ninguno y Android usaba el del teléfono: con el
 * teléfono en inglés y NIDO en español, «recuérdame comprar pan» se escribía con
 * palabras inglesas. Ahora se pide el idioma de NIDO, en la variante que el
 * reconocedor del teléfono tenga descargada: un teléfono en español de México
 * suele tener «es-US», no «es-MX», y pedir la que falta es un fallo.
 *
 * Android solo sabe decir qué tiene descargado desde la versión 13; antes se pide
 * la variante preferida y, si falta, el aviso sale con su error (dictationProblem).
 */

/** Las variantes que los reconocedores de Android traen más a menudo. */
const USUAL: Record<string, string> = { es: "es-US", en: "en-US", pt: "pt-BR" };

const norm = (tag: string) => tag.replace(/_/g, "-").toLowerCase();
const languageOf = (tag: string) => norm(tag).split("-")[0];

export interface SpeechLanguage {
  /** La variante que se pide, por ejemplo «es-US». */
  tag: string;
  /** El reconocedor del teléfono no tiene descargado este idioma. */
  missing: boolean;
}

/**
 * @param app       el idioma de NIDO: es, en o pt
 * @param device    el del teléfono: «es-MX», «en-US»…
 * @param installed lo que el reconocedor tiene descargado; null si no se puede saber
 */
export function chooseSpeechLanguage(app: string, device: string, installed: readonly string[] | null): SpeechLanguage {
  const lang = languageOf(app);
  const usual = USUAL[lang] ?? app;
  const preferred = languageOf(device) === lang ? device.replace(/_/g, "-") : usual;
  if (installed === null) return { tag: preferred, missing: false };
  const same = installed.filter((t) => languageOf(t) === lang);
  const tag = [preferred, usual].flatMap((want) => same.filter((t) => norm(t) === norm(want)))[0] ?? same[0];
  return tag === undefined ? { tag: preferred, missing: true } : { tag, missing: false };
}

/** Qué contarle a la persona cuando el dictado no devuelve nada. */
export type DictationProblem = "permission" | "silence" | "language" | "busy" | "failed";

/** El código con el que VoiceInput dice que falta el idioma. */
export const LANGUAGE_NOT_INSTALLED = "E_LANGUAGE_NOT_INSTALLED";

/** Los números son los de SpeechRecognizer.ERROR_* de Android. */
export function dictationProblem(code: string): DictationProblem {
  switch (code) {
    case "E_PERMISSION_DENIED":
    case "9":
      return "permission";
    case "6":
    case "7":
      return "silence";
    case "12":
    case "13":
    case LANGUAGE_NOT_INSTALLED:
      return "language";
    case "8":
      return "busy";
    default:
      return "failed";
  }
}
