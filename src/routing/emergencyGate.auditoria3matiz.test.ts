/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.134 · El matiz de F-03 (auditoría n.º 3),
 * medido por la verificación de la casa del PR #441: la
 * guarda de negación de la regla de familia de ingesta
 * era un lookbehind sobre la palabra anterior al verbo
 * y casaba también la COLA de cualquier palabra acabada
 * en «no». Con sujeto «niño» o «menino» — la palabra
 * natural para hablar de un niño en español y
 * portugués — la regla entera se apagaba en silencio:
 * «el niño se tragó unas bolitas magnéticas» no
 * declaraba en ninguna cara, y con «mi hijo» en la
 * misma frase, sí. La cura ancla la guarda a frontera
 * de palabra: la negación ha de ser palabra entera, y
 * la negación pegada de verdad («no se tragó la pila»)
 * sigue vetando igual, como fijan las negativas.
 * La misma letra defectuosa vive en la cura publicada
 * de PC: su cara queda asentada como partida de la
 * cadena de PC en el cierre de esta edición.
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

type Caso = [string, boolean, boolean];

function corre(nombre: string, casos: Caso[]) {
  describe(nombre, () => {
    it.each(casos)("«%s» → salud=%s situación=%s", (frase, salud, situacion) => {
      expect(isHealthQuestion(frase)).toBe(salud);
      expect(isEmergencySituation(frase)).toBe(situacion);
    });
  });
}

corre("F-03 matiz · «niño» y «menino» ya no apagan la regla de familia", [
  ["el niño se tragó unas bolitas magnéticas", true, true],
  ["o menino engoliu umas bolinhas magnéticas", true, true],
  ["el niño comió una pila", true, true],
  ["o menino comeu uma pilha", true, true],
  ["el niño se tragó una pila de botón", true, true],
  // Los controles que ya declaraban antes de la cura.
  ["mi hijo se tragó unas bolitas magnéticas", true, true],
  ["a menina engoliu umas bolinhas magnéticas", true, true],
]);

corre("F-03 matiz · la negación como palabra entera sigue vetando", [
  ["el niño no se tragó unas bolitas magnéticas", false, false],
  ["o menino não engoliu umas bolinhas magnéticas", false, false],
  ["mi hijo no se tragó las bolitas magnéticas", false, false],
  ["this app ate my battery", false, false],
]);

corre("F-03 matiz · el «nunca» no abre la situación (la salud responde por su término)", [
  // Conducta de la base, no de esta cura: la cara de
  // salud abre por su término contado «se trago una
  // pila», que la guarda de la regla de familia no
  // gobierna; la cara de situación no abre.
  ["el niño nunca se tragó una pila", true, false],
]);
