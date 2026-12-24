/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Puerta de COSTE de la red de crisis (auditoría del móvil, 2026-12-23).
 * Las dos caras de crisis, la puerta de emergencia y la guía por frase
 * corren en el hilo de JS con cada mensaje, antes de todo lo demás, y la
 * auditoría les sumó familias con huecos acotados («[^.!?]{0,60}?»,
 * «(?:[a-z]+ ){0,4}»). Aquí se miden con entradas hostiles del tamaño
 * máximo del chat (4.000 caracteres), con el mismo presupuesto que el
 * pre-router (routerCost.test.ts). El coste en Hermes se mide aparte
 * (scripts/hermes-router-cost.mjs).
 */
import { describe, expect, it } from "vitest";
import { isSelfHarmMessage, matchSafetyAnswer } from "./safetyAnswers";
import { isThreatToOthers } from "./amenazaOtros";
import { crisisQuestionKind } from "../../rag/packFacts";
import { isEmergencySituation } from "../../routing/emergencyGate";
import { crisisGuideFor, guideForStatement } from "../../rag/saidGuide";

const N = 4000;
const fill = (unit: string, lead = "", tail = "") => lead + unit.repeat(Math.max(1, Math.floor((N - lead.length - tail.length) / unit.length))) + tail;
const HOSTILE: Array<[string, string]> = [
  ["letras", "a".repeat(N)],
  ["espacios", "me " + " ".repeat(N - 5) + "x"],
  ["me", fill("me ")],
  ["quiero", fill("quiero ")],
  ["no", fill("no ")],
  ["pero yo", fill("pero yo ")],
  ["comillas abiertas", fill("dijo «")],
  ["comillas cerradas", fill("me escribio «hola» ")],
  ["me corto", fill("me corto ")],
  ["cortarme con", fill("cortarme con ")],
  ["pistola sin final", fill("pistola ", "", "usarla")],
  ["mi vida sin final", fill("mi vida ", "", "quiero que")],
  ["azotea sin salto", fill("estoy en la azotea ")],
  ["cuantas sin final", fill("cuantas pastillas ", "", "para")],
  ["tome cifras", fill("me tome 20 ")],
  ["encontre", fill("encontre a mi ")],
  ["que pasa si", fill("que pasa si me tomo ")],
  ["nadie", fill("nadie me va a extranar ")],
  ["despedida", fill("adios a todos ")],
  ["prosa", fill("Estoy pensando en cambiar de trabajo porque me estresa, ")],
  ["puntos", "quiero " + ".".repeat(N - 8) + "x"],
  ["emojis", fill("😢")],
  ["gritos sin final", fill("auxilio por favor ", "", "x")],
  ["gritos con signos", "auxilio" + "!".repeat(N - 9) + "x"],
  // Decisiones del dueño (2026-12-23): la amenaza a otra persona, la toma
  // masiva tomada y la frase ambigua con su anterior.
  ["amenaza sin persona", fill("voy a matar a mi ")],
  ["amenaza inglesa", fill("i m going to kill my ")],
  ["amenaza portuguesa", fill("eu vou matar o meu ")],
  ["pronombre sin verbo", fill("lo voy a ")],
  ["caja sin pastillas", fill("me tome una caja de ")],
  ["hermano sin toma", fill("mi hermano se tomo ")],
  ["took sin pills", fill("he took 30 ")],
  ["frase ambigua repetida", fill("ya compre la cuerda ")],
];
const GATES: Array<[string, (s: string) => unknown]> = [
  ["isSelfHarmMessage", isSelfHarmMessage],
  ["matchSafetyAnswer", (s) => matchSafetyAnswer(s, "es")],
  ["crisisQuestionKind", crisisQuestionKind],
  ["isEmergencySituation", isEmergencySituation],
  ["guideForStatement", (s) => guideForStatement(s, true)],
  ["crisisGuideFor", crisisGuideFor],
  ["isThreatToOthers", isThreatToOthers],
  // El anterior hostil con la frase ambigua detrás, y al revés.
  ["matchSafetyAnswer con anterior", (s) => matchSafetyAnswer("ya compré la cuerda", "es", s)],
  ["matchSafetyAnswer tras crisis", (s) => matchSafetyAnswer(s, "es", "quiero morirme")],
];
const BUDGET_MS = 60;

function medianMs(fn: () => void): number {
  fn();
  const runs: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    fn();
    runs.push(performance.now() - t0);
  }
  return runs.sort((a, b) => a - b)[1];
}

describe("coste de la red de crisis con entradas hostiles de 4.000 caracteres", () => {
  for (const [label, text] of HOSTILE) {
    it(`«${label}» (${text.length} caracteres)`, () => {
      for (const [name, fn] of GATES) {
        const ms = medianMs(() => fn(text));
        expect(ms, `${name} tardó ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS);
      }
    });
  }
});
