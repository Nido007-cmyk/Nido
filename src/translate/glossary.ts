/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * glossary.ts: las palabras que el modelo de traducir se inventa.
 *
 * Son pocas a propósito. Medido el 2026-12-29: con ciento veinte palabras de
 * salud, trámites y dinero acertaba menos en frases que no había visto, porque
 * se empeñaba en la palabra dada («Ella es mi abogado») y soltaba otra («warfarina»).
 * Quedan las que de verdad falla: «venció» salía «ganó», «pila de botón», «un
 * montón de botones», y «pasado mañana», «mañana». Cada lengua lleva primero la
 * palabra que se quiere ver escrita y después otras formas de decirla.
 */
import type { TalkLang } from "./translate";

export interface Term {
  es: readonly string[];
  en: readonly string[];
  pt: readonly string[];
  /** Solo cuenta si en la frase hay algo de esto. */
  near?: RegExp;
}

/** «=» delante: se puede escribir al traducir, pero no se reconoce al oírla, porque también dice otra cosa («tip», «cold»). */
const term = (es: string, en: string, pt: string, near?: RegExp): Term => ({ es: es.split("|"), en: en.split("|"), pt: pt.split("|"), ...(near ? { near } : {}) });

/** «Venció» es ganar o caducar: caduca lo que tiene fecha. */
const LAPSES = /medic|remedi|pastill|comprimid|pill|jarabe|xarope|vacun|vacin|permis|licen|carteira|visa|visto|pasaport|passaport|passport|document|contrat|lease|segur|insurance|tarjet|cartao|card|leche|leite|milk|comida|food|lata|plazo|prazo|pago|pagamento|payment|factura|fatura|bill|renta|aluguel/;

export const GLOSSARY: readonly Term[] = [
  term("pasado mañana", "the day after tomorrow|day after tomorrow", "depois de amanhã"),
  term("anteayer|antier|antes de ayer", "the day before yesterday|day before yesterday", "anteontem|antes de ontem"),
  term("cita|cita médica", "appointment|doctor's appointment", "consulta|consulta médica|hora marcada"),
  term("citas", "appointments", "consultas"),
  term("medicina|medicamento", "medicine|medication", "remédio|medicamento"),
  term("medicinas|medicamentos", "medicines|medications", "remédios|medicamentos"),
  term("venció|caducó", "=expired", "venceu", LAPSES),
  term("vence|caduca", "expires", "vence", LAPSES),
  term("vencido|vencida|caducado|caducada", "expired", "vencido|vencida"),
  term("pila de botón|batería de botón", "button battery", "pilha botão|bateria botão|pilha tipo botão"),
  term("gotas para el oído|gotas para los oídos|gotas óticas", "ear drops", "gotas para o ouvido|gotas de ouvido"),
  term("gotas para los ojos|colirio", "eye drops", "colírio|gotas para os olhos"),
  term("está convulsionando|convulsionando", "having a seizure", "tendo uma convulsão|convulsionando"),
  term("convulsión", "seizure", "convulsão"),
  term("propina", "=tip|leave a tip|the tip is|tip included", "gorjeta"),
];

const flat = (s: string): string => ` ${s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** Las palabras del glosario que salen en lo dicho: primero las más largas, y sin repetir trozo. */
export function termsIn(text: string, from: TalkLang, to: TalkLang, max = 6): { said: string; wanted: string }[] {
  let left = flat(text);
  const whole = left;
  const out: { said: string; wanted: string }[] = [];
  const all = GLOSSARY.filter((g) => !g.near || g.near.test(whole))
    .flatMap((g) => g[from].filter((said) => !said.startsWith("=")).map((said) => ({ said, wanted: g[to][0]!.replace(/^=/, "") })))
    .sort((a, b) => b.said.length - a.said.length);
  for (const x of all) {
    const w = flat(x.said);
    if (!left.includes(w)) continue;
    left = left.replaceAll(w, " · ");
    out.push(x);
    if (out.length === max) break;
  }
  return out;
}
