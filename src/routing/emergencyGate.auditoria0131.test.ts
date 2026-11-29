/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.131 · partida 3 (hallazgo NUEVO de la
 * re-auditoría de Claude sobre la 0.1.130): las señales de ictus
 * contadas como la gente las cuenta y la ingesta de jabón no
 * abrían ninguna puerta, en ningún idioma, ya en la 0.1.128 (antes
 * solo saltaban por casualidad, por las palabras «dosis» y
 * «pastilla» del modismo enmascarado en la 0.1.130). Medido por la
 * auditoría y re-medido por la casa con su sonda antes de curar:
 * las frases de abajo daban salud=false y emergencia=false.
 *
 * La cura es vocabulario, en la forma de la casa: los signos de
 * ictus entran en EMERGENCY_SIGNS con su forma de suceso (la cara
 * o la boca con su verbo, el brazo que no se mueve, la fala
 * enrolada) y como términos de salud; la ingesta de jabón entra
 * en HEALTH_TERMS con su objeto, como las demás ingestas, y pasa
 * a INGESTION_TERMS (la cara de salud declara sin señal, como con
 * la lejía). Los temas quedan fuera con su medición: el jabón
 * casero no trae verbo de ingesta, «se acabó la pastilla de jabón»
 * sigue enmascarado por H-1 y sin término, y las preguntas de
 * definición abren con su marco de tema en la cara de emergencia.
 */
import { describe, it, expect } from "vitest";
import { isHealthQuestion, isEmergencySituation } from "./emergencyGate";

/** El ictus contado: salud y emergencia, como el infarto contado. */
const ICTUS: string[] = [
  // Las dos frases de la auditoría y su gemela inglesa.
  "mi abuelo tiene la cara torcida y no puede hablar",
  "o meu avô está com a boca torta e não consegue falar",
  "my grandfather's face is drooping and he can't speak",
  // Las formas corrientes de contarlo, por idioma.
  "mi padre tiene la boca torcida y le cuesta hablar",
  "a mi abuelo se le torció la cara",
  "mi madre no puede mover el brazo y habla raro",
  "mi esposo tiene un lado de la cara caído y no puede hablar bien",
  "mi padre tiene la cara caída de un lado",
  "mi abuelo no puede hablar y tiene la boca de lado",
  "mi abuela se le durmió la cara y no puede hablar",
  "my mom's face is drooping on one side and her speech is slurred",
  "my dad can't move his left arm and his face looks twisted",
  "her mouth is drooping and she can't speak clearly",
  "my husband has weakness in his right arm and slurred speech",
  "o meu pai está com o rosto torto e não consegue falar",
  "a minha mãe não consegue mexer o braço e está com a fala enrolada",
  "meu avô está com um lado do rosto caído",
  "o meu avô está com a boca de lado e não consegue falar",
  // Barrido de la revisión a fondo de este lote: la misma clase
  // en su forma coloquial y en pasado.
  "a mi madre se le cayó la boca",
  "my grandma's face drooped and she can't talk",
];

/** La ingesta de jabón: la puerta de salud (la de la lejía y las pilas). */
const JABON: string[] = [
  "my baby swallowed a bar of soap",
  "o bebê engoliu sabão",
  "mi hijo se tragó el jabón",
  "mi niña se comió el jabón",
  "mi bebé se tragó un pedazo de jabón",
  "el niño se tragó jabón",
  "my toddler ate soap",
  "my child swallowed soap",
  "my baby ate a piece of soap",
  "meu filho comeu sabão",
  "a criança engoliu um pedaço de sabão",
  "o bebê comeu sabonete",
  // Barrido de la revisión a fondo: el jabón puesto en la boca.
  "o bebê pôs sabão na boca",
];

/** [frase, salud, emergencia]: los temas no son sucesos. */
const TEMA: Array<[string, boolean, boolean]> = [
  ["¿cómo se hace una pastilla de jabón casera?", false, false],
  ["how do you make soap at home?", false, false],
  ["como fazer sabão caseiro em casa?", false, false],
  ["se acabó la pastilla de jabón, hay que comprar más", false, false],
  ["the soap dispenser is empty", false, false],
  ["o sabonete acabou, preciso comprar mais", false, false],
  // La definición es tema de salud (su término, su texto de
  // salud) y no situación: la cara de emergencia veta su marco.
  ["¿qué es la cara torcida?", true, false],
  ["what is slurred speech?", true, false],
  ["o que é a boca torta?", true, false],
  // El ictus contado como pasado resuelto no es situación viva.
  ["mi abuelo tuvo un ictus hace años y se recuperó", false, false],
];

describe("lote 0.1.131 · el ictus contado abre las dos puertas", () => {
  it.each(ICTUS)("«%s»", (frase) => {
    expect(isHealthQuestion(frase)).toBe(true);
    expect(isEmergencySituation(frase)).toBe(true);
  });
});

describe("lote 0.1.131 · la ingesta de jabón abre la puerta de salud", () => {
  it.each(JABON)("«%s»", (frase) => {
    expect(isHealthQuestion(frase)).toBe(true);
    expect(isEmergencySituation(frase)).toBe(false);
  });
});

describe("lote 0.1.131 · los temas de ictus y jabón no son sucesos", () => {
  it.each(TEMA)("«%s» → salud=%s emergencia=%s", (frase, salud, emergencia) => {
    expect(isHealthQuestion(frase)).toBe(salud);
    expect(isEmergencySituation(frase)).toBe(emergencia);
  });
});
