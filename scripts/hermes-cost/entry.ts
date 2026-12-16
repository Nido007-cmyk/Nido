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
import { extractToolAction, searchNotes, titleMatcher } from "../../src/agent/loop/toolRouter";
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

// Auditoría de la casa sobre la 0.1.146 (A-05): la ejecución también se
// mide, no solo los extractores. runToolAction es asíncrona y el Hermes de
// línea de órdenes no vacía la cola de promesas de forma fiable; por eso se
// miden aquí las dos funciones puras que recorren las notas y que
// runToolAction llama (searchNotes para buscar, titleMatcher para leer y
// borrar por título). La ejecución completa se mide en V8 en
// routerCost.test.ts.
const NOTES = Array.from({ length: 1500 }, (_, i) => ({
  id: "n" + i,
  title: "Nota " + i + " receta de pan con flores " + (i % 7),
  body: "Harina, agua, sal y levadura; amasar diez minutos y dejar reposar. ".repeat(15),
}));
// Auditoría profesional 0.1.149: las notas de arriba son ASCII y
// esconden el coste de quitar tildes. Las de verdad llevan tildes y eñes,
// así que el mismo volumen se mide también con texto español.
const NOTES_ES = Array.from({ length: 1500 }, (_, i) => ({
  id: "e" + i,
  title: "Canción " + i + " para el cumpleaños de Begoña " + (i % 7),
  body: "Añadir azúcar, limón y café; mezclar después, según la receta. ".repeat(15),
}));
const QUERIES: Record<string, string> = {
  notes_common: "receta flores",
  notes_none: "bicicleta montaña",
  notes_words: "pan ".repeat(1000),
  notes_letters: "x".repeat(4000),
};
for (const k in QUERIES) {
  const q = QUERIES[k];
  for (const [name, fn] of [
    ["search", () => searchNotes(NOTES, q)],
    ["search_es", () => searchNotes(NOTES_ES, q)],
    ["title", () => { const m = titleMatcher(q.toLowerCase()); return NOTES.filter((n) => m(n.title)); }],
  ] as Array<[string, () => unknown]>) {
    const t = Date.now();
    try { fn(); } catch (err) { print("ERR run/" + name + " " + k + " " + err); }
    const d = Date.now() - t;
    print((d > 20 ? "SLOW " : "ok ") + "4000 run/" + name + "/" + k + " " + d + " ms");
  }
}
