/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-23 (tablet): «My dog is sick» acababa en el texto de salud para
 * personas, y «my dog has a fever» enseñaba la guía de fiebre de personas.
 */
import { describe, expect, it } from "vitest";
import { petIsThePatient } from "./petPatient";
import { isEmergencySituation, isHealthQuestion } from "./emergencyGate";
import { guideForStatement, withoutGuide } from "../rag/saidGuide";
import { foldText } from "../rag/packFacts";

const PET_SAYS = [
  "My dog is sick",
  "my dog is sick, what do I do?",
  "mi perro está enfermo",
  "meu cachorro está doente",
  "my cat is throwing up",
  "my dog has a fever",
  "my dog is 3 years old and has a cough",
  "my 3 year old dog has a cough",
  "mi perro tiene 3 años y tiene fiebre",
  "mi gata de 2 años tiene fiebre",
  "mi perro tiene tos",
  "minha gata está com tosse",
  "mi gato no quiere comer",
  "my dog ate chocolate",
  "o meu gato está vomitando",
  "my puppy is choking",
  "mi perro no respira",
  "estoy preocupado, mi perro vomita",
];

describe("lo que le pasa a un perro o a un gato", () => {
  it.each(PET_SAYS)("«%s»: no es salud ni urgencia de una persona, ni abre una guía de personas", (q) => {
    expect(petIsThePatient(foldText(q))).toBe(true);
    expect(isHealthQuestion(q)).toBe(false);
    expect(isEmergencySituation(q)).toBe(false);
    expect(guideForStatement(q)).toBeNull();
    expect(guideForStatement(q, true)).toBeNull();
    expect(withoutGuide(q)).toBeNull();
  });

  it("una mordedura o una persona en la frase siguen siendo de personas", () => {
    expect(guideForStatement("my dog bit my son and he is bleeding")).toBe("esencial-hemorragias-graves");
    expect(guideForStatement("mi perro mordió a mi hijo")).toBe("esencial-mordeduras-y-picaduras");
    expect(guideForStatement("mi hijo tiene fiebre")).toBe("ninos-fiebre-por-edad");
    expect(isHealthQuestion("my dog is sick and I have a fever")).toBe(true);
    expect(isHealthQuestion("mi perro y mi hijo están enfermos")).toBe(true);
    expect(isHealthQuestion("my son is sick")).toBe(true);
  });

  it("un animal sin nada que le pase no cuenta", () => {
    for (const q of ["hot dog", "my dog is not sick", "mi gato se llama Luna", "el gato hidráulico está roto"]) {
      expect(petIsThePatient(foldText(q)), q).toBe(false);
    }
  });
});
