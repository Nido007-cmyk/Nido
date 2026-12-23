/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// «Reportar esta respuesta» (Google Play, política de contenido generado
// por IA: el usuario puede señalar una respuesta ofensiva o dañina desde la
// app). NIDO no envía nada: se abre el correo del usuario con un borrador
// que él lee, edita y decide enviar. Puro, sin React, para poder probarlo.

export const REPORT_ADDRESS = "arsrs91@gmail.com";
/** Tope por campo: un enlace mailto demasiado largo no abre en algunos clientes. */
export const REPORT_FIELD_MAX = 1200;

import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";
import pt from "../i18n/locales/pt.json";

export type Lang = "es" | "en" | "pt";

// Mejora de la auditoría 0.1.146: los textos del borrador viven en los
// locales (reportMail.answer), como el resto de la app, en vez de en una
// tabla aparte en este archivo.
const LOCALES = { es, en, pt } as const;

export function reportMailText<K extends "answer" | "peer">(lang: Lang, kind: K): (typeof es)["reportMail"][K] {
  return LOCALES[lang].reportMail[kind] as (typeof es)["reportMail"][K];
}

function clip(s: string): string {
  const t = s.trim();
  return t.length <= REPORT_FIELD_MAX ? t : `${t.slice(0, REPORT_FIELD_MAX)}…`;
}

export function langOf(code: string | undefined): Lang {
  const c = (code ?? "").slice(0, 2).toLowerCase();
  return c === "es" || c === "pt" ? c : "en";
}

export function buildAnswerReportMailto(args: {
  question: string | undefined;
  answer: string;
  lang: string | undefined;
  version: string;
}): string {
  const L = reportMailText(langOf(args.lang), "answer");
  const body = [
    L.intro,
    "",
    `${L.why}:`,
    "",
    "",
    `${L.q}:`,
    clip(args.question ?? "—"),
    "",
    `${L.a}:`,
    clip(args.answer),
    "",
    `${L.foot}: ${args.version}`,
  ].join("\n");
  return `mailto:${REPORT_ADDRESS}?subject=${encodeURIComponent(L.subject)}&body=${encodeURIComponent(body)}`;
}

/**
 * Auditoría de Claude sobre el cierre Play (tanda 2): el orden de una
 * denuncia (respuesta de la IA o contacto del relevo). Primero se abre el
 * borrador de correo; la marca local («Reportada» / «Denunciado») solo se
 * pone si se abrió. Antes se marcaba primero: sin app de correo el botón
 * quedaba en «Reportada» y no dejaba volver a intentarlo. Devuelve si se
 * abrió. Un fallo al guardar la marca no cuenta como «no se abrió».
 */
export async function openReportThenMark(args: {
  open: () => Promise<unknown>;
  mark: () => unknown | Promise<unknown>;
  onNoMail: () => void;
}): Promise<boolean> {
  try {
    await args.open();
  } catch {
    args.onNoMail();
    return false;
  }
  await args.mark();
  return true;
}
