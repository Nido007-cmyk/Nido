/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { afterEach, describe, expect, it } from "vitest";
import { cachedRe } from "./cachedRe";
import { classifyIntent } from "../agent/loop/intent";
import { isEmergencySituation, isHealthQuestion } from "../routing/emergencyGate";
import { matchSafetyAnswer } from "../agent/loop/safetyAnswers";

const Real = RegExp;
afterEach(() => {
  globalThis.RegExp = Real;
});

describe("expresiones armadas una sola vez", () => {
  it("devuelve la misma, distingue las banderas y empieza siempre de cero", () => {
    const a = cachedRe("ho(l)a", "g");
    expect(cachedRe("ho(l)a", "g")).toBe(a);
    expect(cachedRe("ho(l)a", "gi")).not.toBe(a);
    expect(a.exec("hola hola")?.index).toBe(0);
    expect(a.exec("hola hola")?.index).toBe(5);
    expect(cachedRe("ho(l)a", "g").exec("hola hola")?.index).toBe(0);
  });

  it("a partir del primer mensaje, saber qué pide una frase no compila casi nada", () => {
    const say = [
      "¿Qué es un agujero negro?", "How does photosynthesis work?", "Como funciona a fotossíntese?",
      "Estoy pensando en cambiar de trabajo porque me estresa y no sé qué hacer", "Mi hermana Ana y mi primo Luis vienen a cenar",
      "¿A qué número llamo si estoy en Chile y hay un incendio?",
    ];
    const run = (q: string) => [classifyIntent(q), isEmergencySituation(q), isHealthQuestion(q), matchSafetyAnswer(q, "es", null)];
    say.forEach(run);
    let built = 0;
    globalThis.RegExp = new Proxy(Real, {
      construct(target, args) {
        built++;
        return Reflect.construct(target, args);
      },
    });
    for (const q of say) {
      built = 0;
      run(`${q} `);
      expect(built, q).toBeLessThanOrEqual(3);
    }
  });
});
