/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { guideForStatement } from "./saidGuide";

describe("una urgencia dicha en cuatro palabras encuentra su guía", () => {
  it.each([
    ["hay un hombre tirado en la calle que no respira", "esencial-rcp-adultos"],
    ["he isn't breathing", "esencial-rcp-adultos"],
    ["meu avô parou de respirar", "esencial-rcp-adultos"],
    ["manobra de heimlich, como faz", "esencial-atragantamiento"],
    ["he is drowning", "esencial-ahogamiento"],
    ["ele está se afogando", "esencial-ahogamiento"],
    ["mi prima se está ahogando en la alberca", "esencial-ahogamiento"],
    ["se intoxicó con cloro", "esencial-intoxicaciones-y-monoxido"],
    ["mi hijo tomó tantito cloro", "esencial-intoxicaciones-y-monoxido"],
    ["tomó demasiadas pastillas", "esencial-intoxicaciones-y-monoxido"],
    ["he drank bleach", "esencial-intoxicaciones-y-monoxido"],
    ["she took too many pills", "esencial-intoxicaciones-y-monoxido"],
    ["ela tomou muitos comprimidos", "esencial-intoxicaciones-y-monoxido"],
    ["creo que me rompí el brazo", "esencial-fracturas-y-esguinces"],
    ["¿qué hago con una fractura?", "esencial-fracturas-y-esguinces"],
    ["I think I broke my arm", "esencial-fracturas-y-esguinces"],
    ["acho que quebrei o braço", "esencial-fracturas-y-esguinces"],
    ["me torcí el tobillo jugando", "esencial-fracturas-y-esguinces"],
    ["a bee stung me", "esencial-mordeduras-y-picaduras"],
    ["una abeja me picó", "esencial-mordeduras-y-picaduras"],
    ["me picó una abeja", "esencial-mordeduras-y-picaduras"],
    ["uma cobra me picou", "esencial-mordeduras-y-picaduras"],
    ["¿qué hago si me desmayo?", "esencial-shock-y-desmayos"],
    ["le entró algo en el ojo, qué hago", "esencial-nariz-ojos-dientes-oidos"],
    ["entrou alguma coisa no olho dele", "esencial-nariz-ojos-dientes-oidos"],
    ["me perdí en el monte", "esencial-perdido-y-senales-de-socorro"],
    ["I am lost in the woods", "esencial-perdido-y-senales-de-socorro"],
    ["me perdi na mata", "esencial-perdido-y-senales-de-socorro"],
    ["como purifico água?", "esencial-agua-potable"],
    ["what is a sunken fontanelle", "ninos-deshidratacion"],
    ["what do I do in a fire?", "esencial-incendio-casa"],
    ["o que faço num incêndio?", "esencial-incendio-casa"],
    ["qué hago en caso de incendio", "esencial-incendio-casa"],
    ["mi casa se está quemando", "esencial-incendio-casa"],
    ["there's a fire in the kitchen", "esencial-incendio-casa"],
    ["a cozinha está pegando fogo", "esencial-incendio-casa"],
    ["como saio de um incêndio com muita fumaça", "esencial-incendio-casa"],
    ["estoy triste", "esencial-salud-mental-y-estres"],
    ["I feel really anxious", "esencial-salud-mental-y-estres"],
    ["estou muito estressada", "esencial-salud-mental-y-estres"],
  ])("%s → %s", (said, key) => {
    expect(guideForStatement(said)).toBe(key);
  });

  it.each([
    "¿Qué es una fractura?",
    "historia del agua potable",
    "tomé mi pastilla",
    "no respira bien",
    "me rompió el corazón",
    "me rompí la cabeza pensando en eso",
    "se rompió la silla",
    "I broke my phone",
    "me perdí el concierto",
    "quebrei o copo",
    "qué hago en un incendio forestal",
    "what do I do in a fire drill",
    "o que faço num incêndio florestal",
    "hay fuego en el monte",
    "tengo la casa en venta",
    "se quemó la comida",
    "hola",
    "",
  ])("lo que no es una urgencia no la tiene · «%s»", (said) => {
    expect(guideForStatement(said)).toBeNull();
  });

  it("solo la del veneno y la del fuego en casa mandan sobre lo que eligió la búsqueda", () => {
    expect(guideForStatement("ele bebeu água sanitária", true)).toBe("esencial-intoxicaciones-y-monoxido");
    expect(guideForStatement("what do I do in a fire?", true)).toBe("esencial-incendio-casa");
    for (const said of ["he isn't breathing", "me picó una abeja", "me rompí el brazo", "¿qué es una intoxicación?"]) expect(guideForStatement(said, true), said).toBeNull();
  });

  it("todas las guías existen, en los tres idiomas", () => {
    const keys = new Map<string, number>();
    for (const pack of ["nido-esencial", "nido-ninos"]) {
      const db = new DatabaseSync(`assets/bundled-packs/${pack}.sqlite`, { readOnly: true });
      for (const r of db.prepare("SELECT key, count(DISTINCT lang) AS n FROM guides GROUP BY key").all() as Array<{ key: string; n: number }>) keys.set(r.key, r.n);
      db.close();
    }
    for (const said of ["no respira", "se atragantó", "is drowning", "sobredosis", "fractura", "a bee stung me", "me desmayé", "algo en el ojo", "lost in the woods", "agua potable", "fontanela hundida", "la casa en llamas"]) {
      expect(keys.get(guideForStatement(said)!), said).toBe(3);
    }
  });
});
