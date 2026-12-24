/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.133 · Auditoría de Claude a la 0.1.132,
 * hallazgo 1: la pila de botón y los imanes tragados no
 * recibían la respuesta de emergencia, aunque el
 * CHANGELOG de la 0.1.132 lo prometía con esas mismas
 * frases de ejemplo. Poison Control y el hospital
 * infantil de Filadelfia (CHOP) tratan la pila de botón
 * como urgencia inmediata, y varios imanes como
 * urgencia quirúrgica: las dos clases son la situación
 * por sí solas, en las tres lenguas. La clase
 * portuguesa «a garganta dele/dela está fechando» (el
 * residuo fixturado de B-1) entra por su cara estrecha,
 * sin meter el posesivo en el vocabulario de la puerta
 * (la errata gobernada «me dele el pecho» sigue viva,
 * y esta batería lo cobra).
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

type Caso = [string, boolean, boolean];

function corre(nombre: string, casos: Caso[]) {
  describe(nombre, () => {
    it.each(casos)("«%s» → salud=%s situación=%s", (frase, salud, situacion) => {
      expect(isHealthQuestion(frase), frase).toBe(salud);
      expect(isEmergencySituation(frase), frase).toBe(situacion);
    });
  });
}

corre("0.1.133 hallazgo 1 · la pila de botón y los imanes son la situación", [
  // Las frases del CHANGELOG de la 0.1.132, al pie de la letra.
  ["the baby swallowed a small battery", true, true],
  ["the baby swallowed a button battery", true, true],
  ["his lips are swelling shut", true, true],
  // La clase entera, en las tres lenguas.
  ["the baby swallowed a battery", true, true],
  ["swallowed a watch battery", true, true],
  ["my kid swallowed two small magnets", true, true],
  ["my kid swallowed two magnets", true, true],
  ["swallowed two magnets", true, true],
  ["swallowed magnets", true, true],
  ["el bebé se tragó una pila pequeña", true, true],
  ["se tragó una pila", true, true],
  ["se tragó una pila de botón", true, true],
  ["se tragó dos imanes", true, true],
  ["se tragó varios imanes", true, true],
  ["o bebê engoliu uma bateria pequena", true, true],
  ["o bebê engoliu uma pilha pequena", true, true],
  ["o bebê engoliu dois imãs pequenos", true, true],
  ["engoliu imas", true, true],
  // Los labios que se hinchan, la otra cara prometida.
  ["her lips are swelling", true, true],
  ["se le hinchan los labios", true, true],
  // La clase portuguesa del posesivo (residuo de B-1, curado).
  ["a garganta dele está fechando depois de comer amendoim", false, true],
  ["a garganta dela está fechando, comeu amendoim", false, true],
  ["a garganta dela está se fechando", false, true],
  ["a garganta deles está fechando", false, true],
]);

corre("0.1.133 hallazgo 1 · lo que NO cambia", [
  // La ingesta corriente sigue abriendo salud, no situación.
  ["the baby swallowed a small coin", true, false],
  ["the baby swallowed a small magnet", true, false],
  ["mi hijo se puso jabón en la boca", true, false],
  // Enmienda del dueño, 23 dic: una sobredosis es urgencia médica. La
  // toma masiva ya tomada declara también la situación (ver la B-4 de
  // emergencyGate.auditoria2.test.ts); la ingesta corriente de arriba
  // no cambia.
  ["se tomó un frasco de pastillas", true, true],
  // El falso amigo del cajero sigue fuera de las dos caras.
  ["the ATM swallowed my card", false, false],
  // La errata española gobernada sigue viva: «dele» tras
  // pronombre de dolor es «duele» (H-6), y el posesivo
  // portugués tras nombre sigue sin fabricar dolor.
  ["me dele el pecho", true, false],
  ["o filho dele desmaiou na semana passada", false, false],
]);

describe("0.1.133 hallazgo 6 · los modismos de la garganta fuera de la emergencia, sin perder las reales", () => {
  // La auditoría midió las dos frases contra la 0.1.131:
  // allí la inglesa declaraba salud y no emergencia, y la
  // española no declaraba ninguna de las dos. Los signos de
  // B-1 (0.1.132) las declaraban las dos. La cura enmascara
  // el tramo figurado (el verbo frasal «closing in on» solo
  // en la cara de situación; la garganta con su causa de
  // nervios o ansiedad en las dos caras, como los modismos
  // de H-1): el modismo no aporta ni veta, y lo demás de la
  // frase manda.
  const cases: Array<[string, boolean, boolean]> = [
    // Las dos frases de la auditoría, con su veredicto de la 0.1.131.
    ["my throat is closing in on this deadline lol", true, false],
    ["se me cierra la garganta de los nervios antes del examen", false, false],
    // La familia figurada medida: la misma clase, la misma salida.
    ["se me cierra la garganta de la ansiedad", false, false],
    ["se le cierra la garganta por los nervios", false, false],
    ["a garganta esta fechando de ansiedade", false, false],
    // Las formas reales de anafilaxia siguen declarando.
    ["her throat is closing", true, true],
    ["my throat is closing", true, true],
    ["his throat is swelling shut", true, true],
    ["se le cierra la garganta", true, true],
    ["se me cierra la garganta", true, true],
    ["se le cierra la garganta despues de comer cacahuetes", true, true],
    ["a garganta dele esta fechando depois de comer amendoim", false, true],
    // La máscara no veta: la señal real de la misma frase manda.
    ["my throat is closing in on this deadline and my son is choking", true, true],
    ["se me cierra la garganta de los nervios y no puedo respirar", false, true],
  ];
  for (const [text, health, emergency] of cases) {
    it(`«${text}» → salud=${health} emergencia=${emergency}`, () => {
      expect(isHealthQuestion(text)).toBe(health);
      expect(isEmergencySituation(text)).toBe(emergency);
    });
  }
});
