/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// Entrada de scripts/hermes-router-cost.mjs: corre los extractores de cada
// mensaje con formas hostiles de 4.000, 8.000 y 16.000 caracteres y
// escribe el tiempo de cada una. «SLOW» marca más de 20 ms.
import "./shim";
import { classifyIntent } from "../../src/agent/loop/intent";
import { extractToolAction } from "../../src/agent/loop/toolRouter";
import { extractCalcAction, extractReminderAction, extractTimerAction } from "../../src/agent/loop/actionRouter";
import { extractContactAction } from "../../src/agent/loop/contactRouter";
declare const print: (s: string) => void;
for (const N of [4000, 8000, 16000]) {
const shapes: Record<string, string> = {
  spaces: "recuérdame " + " ".repeat(N) + "x",
  newlines: "nota " + "\n".repeat(N) + "x",
  commas: "recuérdame " + ",".repeat(N) + "x",
  dots: "recuérdame " + ".".repeat(N) + "x",
  qmarks: "qué hora es " + "?".repeat(N) + "x",
  bangs: "pon una alarma " + "!".repeat(N) + "x",
  quotes: "llama a " + '"'.repeat(N) + "x",
  word_sp: "recuérdame " + "a ".repeat(N / 2) + "x",
  digits_sp: "cuánto es " + "1 ".repeat(N / 2) + "x",
  tabs: "busca " + "\t".repeat(N) + "x",
  dashes: "pon una alarma " + "-".repeat(N) + "x",
  colons: "manda a Ana " + ":".repeat(N) + "x",
  prose: "Estoy pensando en cambiar de trabajo porque me estresa, ".repeat(Math.floor(N / 57)),
};
const ex: Record<string, (s: string) => unknown> = {
  intent: (s) => classifyIntent(s), tool: (s) => extractToolAction(s), rem: (s) => extractReminderAction(s),
  calc: (s) => extractCalcAction(s), timer: (s) => extractTimerAction(s), contact: (s) => extractContactAction(s),
};
for (const k in shapes) for (const e in ex) {
  const t = Date.now();
  try { ex[e](shapes[k]); } catch (err) { print("ERR " + e + " " + k + " " + err); }
  const d = Date.now() - t;
  print((d > 20 ? "SLOW " : "ok ") + N + " " + e + "/" + k + " " + d + " ms");
}
}
