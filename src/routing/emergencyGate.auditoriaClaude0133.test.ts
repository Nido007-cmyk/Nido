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
  ["se tomó un frasco de pastillas", true, false],
  // El falso amigo del cajero sigue fuera de las dos caras.
  ["the ATM swallowed my card", false, false],
  // La errata española gobernada sigue viva: «dele» tras
  // pronombre de dolor es «duele» (H-6), y el posesivo
  // portugués tras nombre sigue sin fabricar dolor.
  ["me dele el pecho", true, false],
  ["o filho dele desmaiou na semana passada", false, false],
]);
