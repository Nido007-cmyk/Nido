/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.134 · La alarma de monóxido en español y
 * portugués declara en la cara de situación
 * (PREP-ALARMA-MONOXIDO-ES, hueco compartido por los dos
 * árboles, asentado en §B-421 de la cadena de PC): la
 * lista inglesa de EMERGENCY_SIGNS traía el signo desnudo
 * del aparato («carbon monoxide alarm», «carbon
 * monoxide detector») y las listas es/pt no traían
 * ninguno, así que las formas sin síntoma que se salen
 * de los marcos verbales cerrados de la tabla fija caían
 * al modelo en las rutas que consultan la cara sola. La
 * cura es el espejo exacto de la cobrada en PC (§B-438):
 * «alarma de monoxido», «detector de monoxido», «alarme
 * de monoxido», «detector de monoxido», bajo los mismos
 * vetos que ya guardan el signo inglés — con la
 * terminación de vetos que PC midió al cobrarla: los
 * marcos de suceso negado e hipotético es/pt con el
 * aparato nombrado entero, los marcos de instalación en
 * las tres lenguas (la pregunta inglesa declaraba ya
 * hoy por el mismo hueco) y los de colocación. La
 * extensión opcional «de co» no se adopta: la paridad
 * estricta no la pide (la puerta inglesa no trae «co
 * alarm») y la tabla ya conoce ese marco.
 */
import { describe, expect, it } from "vitest";
import { isEmergencySituation, isEmergencyText } from "./emergencyGate";
import { matchSafetyAnswer } from "../agent/loop/safetyAnswers";

const POSITIVAS_ES = [
  "la alarma de monóxido está sonando",
  "la alarma de monóxido de carbono está sonando",
  "está sonando la alarma de monóxido",
  "suena la alarma de monóxido",
  "la alarma de monóxido está pitando",
  "la alarma de monóxido no para de sonar",
  "la alarma de monóxido sigue sonando",
  "la alarma de monóxido lleva un rato sonando",
  "se activó la alarma de monóxido",
  "saltó la alarma de monóxido",
  "el detector de monóxido está sonando",
  "el detector de monóxido no para de pitar",
];

const POSITIVAS_PT = [
  "o alarme de monóxido está tocando",
  "o alarme de monóxido de carbono está apitando",
  "está tocando o alarme de monóxido",
  "o alarme de monóxido não para de tocar",
  "o detector de monóxido não para de apitar",
];

describe("monóxido es/pt · la cara de situación declara por el signo del aparato", () => {
  for (const t of POSITIVAS_ES) {
    it(`es declara: ${t}`, () => {
      expect(isEmergencySituation(t)).toBe(true);
      expect(isEmergencyText(t, "es")).toBe(true);
    });
  }
  for (const t of POSITIVAS_PT) {
    it(`pt declara: ${t}`, () => {
      expect(isEmergencySituation(t)).toBe(true);
      expect(isEmergencyText(t, "pt")).toBe(true);
    });
  }
  it("la canónica sigue recibiendo su respuesta fija de la tabla", () => {
    expect(matchSafetyAnswer("la alarma de monóxido está sonando", "es")?.kind).toBe("co-symptoms");
  });
  it("la canónica portuguesa recibe la misma respuesta fija", () => {
    expect(matchSafetyAnswer("o alarme de monóxido está tocando", "pt")?.kind).toBe("co-symptoms");
  });
});

describe("monóxido es/pt · las guardas no se rompen con el signo nuevo", () => {
  const NEGATIVAS: Array<[string, string]> = [
    ["instalación es", "¿cómo se instala una alarma de monóxido?"],
    ["instalación pt", "como se instala um alarme de monóxido?"],
    ["suceso negado es", "la alarma de monóxido no sonó; era una prueba del detector"],
    ["narración es", "ayer sonó la alarma de monóxido de carbono"],
    ["narración pt", "ontem o alarme de monóxido tocou"],
    ["hipotético es", "si la alarma de monóxido sonara esta noche, saldríamos"],
    ["tema que abre es", "¿qué es una alarma de monóxido?"],
    ["compra con plural es", "¿hay detectores de monóxido baratos?"],
    // Guardas extra medidas al cobrar la partida en PC: la
    // pregunta de instalación inglesa declaraba hoy igual
    // que la española (la clase se cerró en las tres
    // lenguas), y el negado y el hipotético portugueses
    // caían por el mismo hueco de censo de los vetos.
    ["instalación en", "how do I install a carbon monoxide alarm?"],
    ["suceso negado pt", "o alarme de monóxido não tocou; era um teste do detector"],
    ["hipotético pt", "se o alarme de monóxido tocasse esta noite, sairíamos"],
    // El marco de instalación aislado en imperativo
    // afirmativo (las preguntas de arriba las vetan
    // también otros caminos) y los condicionales
    // singulares del hipotético.
    ["instalación en afirmativo es", "instala una alarma de monóxido en el pasillo"],
    // La pregunta de colocación del aparato (en PC,
    // dirimen de su foto §B-445/§B-446): el signo desnudo
    // declaraba sin suceso; el veto de marco de
    // colocación la excluye en las tres lenguas. Y los
    // tres marcos de instalación gemelos en su cadena
    // exacta — el infinitivo es, el imperativo pt y el
    // imperativo en.
    ["instalación infinitivo es", "instalar una alarma de monoxido en el pasillo"],
    ["instalación imperativo pt", "instala um alarme de monóxido no corredor"],
    ["instalación imperativo en", "install a carbon monoxide alarm in the hallway"],
    ["colocación es", "¿dónde debo poner el detector de monóxido?"],
    ["colocación pt", "onde devo colocar o detector de monóxido?"],
    ["colocación en", "where should I put the carbon monoxide detector?"],
    ["hipotético singular es", "si la alarma sonara, saldría de casa"],
    ["hipotético singular pt", "se o alarme tocasse, sairia de casa"],
  ];
  for (const [nombre, t] of NEGATIVAS) {
    it(`no declara (${nombre}): ${t}`, () => {
      expect(isEmergencySituation(t)).toBe(false);
    });
  }
  // La novena guarda del papel, el taller en inglés, ya vive
  // en emergencyGate.auditoriaH8.test.ts: se cita, no se duplica.
});
