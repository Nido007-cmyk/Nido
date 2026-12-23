/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que la gente pregunta todos los días no espera al modelo. Son frases
 * escritas como se escriben en el teléfono, sin acentos y sin signos: la
 * batería final de la 0.1.157 encontró que «cuántos planetas hay» o «quince
 * por cuarenta y siete» tardaban más de un minuto. Aquí solo cuenta que las
 * conteste algo de NIDO; lo que dice cada una se lee en answers.json.
 */
process.env.TZ = "America/Phoenix";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { answerKnowledgeQueryWithCategory } from "../../rag/selfKnowledge";
import { setPhoneFormat } from "../../utils/phoneFormat";
import { extractCalcAction, extractReminderAction, extractTimerAction } from "../loop/actionRouter";
import { matchSmallTalk } from "../loop/smallTalk";
import { extractToolAction } from "../loop/toolRouter";
import { instantAnswer, resetInstant } from "./index";
import { extractListAction } from "./lists";
import { readMapQuestion } from "./mapQuestion";
import { extractPhoneAction } from "./phone";
import { readReminderEdit } from "./reminderEdit";
import { stopwatchTurn } from "./stopwatch";
import { nodeOffset } from "./testkit";
import type { InstantCtx, Lang } from "./text";

const NOW = new Date("2026-12-22T13:10:00Z"); // 6:10 de la mañana en Phoenix
const PHRASES = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "everyday.json"), "utf8")) as Record<Lang, string[]>;

function whoAnswers(q: string, l: Lang): string | null {
  const ctx: InstantCtx = { now: NOW, uiLang: l, region: "MX", zone: "America/Phoenix", offset: nodeOffset, random: () => 0.42 };
  if (matchSmallTalk(q, l)) return "charla";
  if (answerKnowledgeQueryWithCategory(q, l)) return "NIDO";
  if (stopwatchTurn(q, ctx)) return "cronómetro";
  const hit = instantAnswer(q, ctx);
  if (hit) return hit.kind;
  if (extractPhoneAction(q, ctx)) return "teléfono";
  if (readMapQuestion(q, l)) return "mapa";
  if (extractListAction(q, l)) return "lista";
  if (readReminderEdit(q, l)) return "aviso";
  if (extractReminderAction(q, NOW) || extractTimerAction(q)) return "aviso";
  if (extractToolAction(q, NOW, { peek: true })) return "orden";
  return extractCalcAction(q) ? "cuenta" : null;
}

beforeEach(() => {
  resetInstant();
  setPhoneFormat({ region: "MX", clock24: false });
});

describe.each(["es", "en", "pt"] as const)("frases de todos los días (%s)", (l) => {
  it.each(PHRASES[l])("%s", (q) => expect(whoAnswers(q, l), q).not.toBeNull());
});
