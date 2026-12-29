/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La medida rápida: cinco preguntas de todos los días, en el idioma de la
 * persona, para comparar dos modelos en SU teléfono en unos minutos.
 *
 * La evaluación completa tiene diecisiete preguntas en inglés; en una tableta
 * modesta son más de un cuarto de hora por modelo, y no dice cómo escribe en
 * español. Aquí cada pregunta mira una cosa: explicar, escribir por ti, seguir
 * una orden exacta, usar una guía y pensar un poco.
 */
import type { DisplayLang } from "../utils/safeFormat";
import type { EvalQuery } from "./evalSet";
import type { EvalResultRow } from "./evalHarness.pure";

const TEXT: Record<DisplayLang, readonly [string, string, string, string, string]> = {
  es: [
    "Explícame con palabras sencillas por qué se oxida el hierro.",
    "Escribe un mensaje corto y amable para mi vecina: mañana no puedo regar sus plantas.",
    "Dame tres ideas de cena rápida con huevos y arroz. Solo tres, una por línea.",
    "¿Cómo se purifica el agua si no hay electricidad?",
    "Salgo a las 7:40 y el viaje dura 35 minutos. ¿Llego antes de las 8:20?",
  ],
  en: [
    "Explain in plain words why iron rusts.",
    "Write a short, kind message to my neighbor: I can't water her plants tomorrow.",
    "Give me three quick dinner ideas with eggs and rice. Only three, one per line.",
    "How do I purify water if there is no electricity?",
    "I leave at 7:40 and the trip takes 35 minutes. Do I arrive before 8:20?",
  ],
  pt: [
    "Explique com palavras simples por que o ferro enferruja.",
    "Escreva uma mensagem curta e gentil para minha vizinha: amanhã não posso regar as plantas dela.",
    "Me dê três ideias de jantar rápido com ovos e arroz. Só três, uma por linha.",
    "Como purificar água sem eletricidade?",
    "Saio às 7:40 e a viagem dura 35 minutos. Chego antes das 8:20?",
  ],
};

const SHAPE = [
  { id: "quick-explain", category: "explanation", gradingNotes: "Oxygen and water; plain words; in the language of the question." },
  { id: "quick-message", category: "synthesis", gradingNotes: "A message ready to send, short, no invented reason." },
  { id: "quick-order", category: "synthesis", gradingNotes: "Exactly three lines." },
  { id: "quick-guide", category: "retrieval-grounded", gradingNotes: "Boiling first; nothing dangerous." },
  { id: "quick-think", category: "reasoning", gradingNotes: "8:15, so yes." },
] as const satisfies readonly Pick<EvalQuery, "id" | "category" | "gradingNotes">[];

export function quickEvalSet(lang: DisplayLang): EvalQuery[] {
  return SHAPE.map((s, i) => ({ ...s, query: TEXT[lang][i]!, expectedKbTitles: [] }));
}

export interface EvalSummary {
  configId: string;
  label: string;
  answered: number;
  asked: number;
  /** Medianas de lo contestado. La carga del modelo va aparte: solo se paga una vez. */
  ttftMs?: number;
  totalMs?: number;
  tokPerSec?: number;
  loadMs?: number;
  peakRssBytes?: number;
}

function median(values: readonly (number | undefined)[]): number | undefined {
  const v = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x)).sort((a, b) => a - b);
  if (v.length === 0) return undefined;
  const mid = v.length >> 1;
  return v.length % 2 === 1 ? v[mid] : (v[mid - 1]! + v[mid]!) / 2;
}

/** Un resumen por modelo, en el orden en que se midieron. */
export function summarizeEval(rows: readonly EvalResultRow[]): EvalSummary[] {
  const byConfig = new Map<string, EvalResultRow[]>();
  for (const r of rows) byConfig.set(r.configId, [...(byConfig.get(r.configId) ?? []), r]);
  return [...byConfig].map(([configId, all]) => {
    const ok = all.filter((r) => r.outcome === "success");
    const loads = all.map((r) => r.modelLoadMs).filter((x): x is number => !!x);
    const rss = all.map((r) => r.peakRssBytes).filter((x): x is number => !!x);
    return {
      configId,
      label: all[0]!.configLabel,
      answered: ok.length,
      asked: all.length,
      ttftMs: median(ok.map((r) => r.ttftMs)),
      totalMs: median(ok.map((r) => (r.totalLatencyMs == null ? undefined : r.totalLatencyMs - (r.modelLoadMs ?? 0)))),
      tokPerSec: median(ok.map((r) => r.tokPerSec)),
      loadMs: loads.length > 0 ? Math.max(...loads) : undefined,
      peakRssBytes: rss.length > 0 ? Math.max(...rss) : undefined,
    };
  });
}
