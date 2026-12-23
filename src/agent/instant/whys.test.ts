/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { instantAnswer } from "./index";
import { phone } from "./testkit";
import type { Lang } from "./text";
import { WHYS } from "./whys";

const ask = (q: string, l: Lang) => instantAnswer(q, phone(l))?.kind.replace("known:why:", "") ?? null;

describe("los «¿por qué…?» de todos los días", () => {
  it.each<[Lang, string, string]>([
    ["es", "¿por qué el cielo es azul?", "skyBlue"], ["es", "porque es azul el cielo", "skyBlue"], ["en", "Why is the sky blue?", "skyBlue"], ["pt", "Por que o céu é azul?", "skyBlue"],
    ["es", "¿Por qué el atardecer es rojo?", "sunset"], ["en", "why is the sunset red", "sunset"], ["pt", "por que o pôr do sol é vermelho?", "sunset"],
    ["es", "¿por qué hay día y noche?", "night"], ["en", "why do we have day and night?", "night"], ["pt", "por que existe o dia e a noite?", "night"],
    ["es", "por qué hace frío en invierno", "seasons"], ["en", "why do we have seasons?", "seasons"], ["pt", "por que existem as estações do ano?", "seasons"],
    ["es", "¿por qué la luna cambia de forma?", "moonPhases"], ["en", "why does the moon change shape?", "moonPhases"], ["pt", "por que a lua muda de forma?", "moonPhases"],
    ["es", "¿por qué hay mareas?", "tides"], ["en", "why are there tides?", "tides"], ["pt", "por que existem as marés?", "tides"],
    ["es", "¿por qué parpadean las estrellas?", "starsTwinkle"], ["en", "why do stars twinkle?", "starsTwinkle"], ["pt", "por que as estrelas piscam?", "starsTwinkle"],
    ["es", "¿por qué brillan las estrellas?", "starsShine"], ["en", "why do stars shine?", "starsShine"], ["pt", "por que as estrelas brilham?", "starsShine"],
    ["es", "¿por qué llueve?", "rain"], ["en", "why does it rain?", "rain"], ["pt", "por que chove?", "rain"],
    ["es", "¿por qué hay truenos?", "thunder"], ["en", "why is there thunder?", "thunder"], ["pt", "por que há raios e trovões?", "thunder"],
    ["es", "¿por qué las nubes son blancas?", "cloudsWhite"], ["en", "why are clouds white?", "cloudsWhite"], ["pt", "por que as nuvens são brancas?", "cloudsWhite"],
    ["es", "¿por qué sale el arcoíris?", "rainbowWhy"], ["en", "why do rainbows appear?", "rainbowWhy"], ["pt", "por que aparece o arco-íris?", "rainbowWhy"],
    ["es", "¿por qué el mar es salado?", "seaSalty"], ["es", "por qué el agua del mar es salada", "seaSalty"], ["en", "why is the ocean salty?", "seaSalty"], ["pt", "por que a água do mar é salgada?", "seaSalty"],
    ["es", "¿por qué el mar es azul?", "seaBlue"], ["en", "why is the sea blue?", "seaBlue"], ["pt", "por que o mar é azul?", "seaBlue"],
    ["es", "¿por qué el hielo flota?", "iceFloats"], ["en", "why does ice float?", "iceFloats"], ["pt", "por que o gelo flutua?", "iceFloats"],
    ["es", "¿por qué los barcos no se hunden?", "shipsFloat"], ["en", "why do ships float?", "shipsFloat"], ["pt", "por que os navios flutuam?", "shipsFloat"],
    ["es", "¿por qué tiembla la tierra?", "earthquakes"], ["es", "¿por qué hay terremotos?", "earthquakes"], ["en", "why do earthquakes happen?", "earthquakes"], ["pt", "por que acontecem os terremotos?", "earthquakes"],
    ["es", "¿por qué vuelan los aviones?", "planesFly"], ["en", "why do planes fly?", "planesFly"], ["pt", "por que os aviões voam?", "planesFly"],
    ["es", "¿por qué las hojas son verdes?", "leavesGreen"], ["en", "why are leaves green?", "leavesGreen"], ["pt", "por que as plantas são verdes?", "leavesGreen"],
    ["es", "¿por qué se caen las hojas en otoño?", "leavesFall"], ["en", "why do leaves change color in the fall?", "leavesFall"], ["pt", "por que as folhas caem no outono?", "leavesFall"],
    ["es", "¿por qué ronronean los gatos?", "catsPurr"], ["en", "why do cats purr?", "catsPurr"], ["pt", "por que os gatos ronronam?", "catsPurr"],
    ["es", "¿por qué los perros mueven la cola?", "dogsTail"], ["en", "why do dogs wag their tails?", "dogsTail"], ["pt", "por que os cachorros abanam o rabo?", "dogsTail"],
    ["es", "¿por qué se extinguieron los dinosaurios?", "dinosaurs"], ["en", "why did the dinosaurs go extinct?", "dinosaurs"], ["pt", "por que os dinossauros foram extintos?", "dinosaurs"],
    ["es", "¿por qué bostezamos?", "yawn"], ["en", "why do we yawn?", "yawn"], ["pt", "por que a gente boceja?", "yawn"],
    ["es", "¿por qué la cebolla hace llorar?", "onions"], ["en", "why do onions make you cry?", "onions"], ["pt", "por que a cebola faz chorar?", "onions"],
    ["es", "¿por qué soñamos?", "dream"], ["en", "why do we dream?", "dream"], ["pt", "por que sonhamos?", "dream"],
    ["es", "¿por qué sudamos?", "sweat"], ["en", "why do we sweat?", "sweat"], ["pt", "por que a gente sua?", "sweat"],
    ["es", "¿por qué revientan las palomitas?", "popcorn"], ["en", "why does popcorn pop?", "popcorn"], ["pt", "por que a pipoca estoura?", "popcorn"],
    ["es", "¿por qué sube la masa?", "breadRises"], ["en", "why does bread rise?", "breadRises"], ["pt", "por que o pão cresce?", "breadRises"],
    ["es", "¿por qué el metal se siente frío?", "metalCold"], ["en", "why does metal feel cold?", "metalCold"], ["pt", "por que o metal parece frio?", "metalCold"],
  ])("%s · %s", (l, q, id) => expect(ask(q, l)).toBe(id));

  it("lo personal, lo de salud y lo que solo se parece siguen su camino", () => {
    const other: Array<[Lang, string]> = [
      ["es", "¿por qué tiembla?"], // puede ser una persona
      ["es", "¿por qué sudo tanto por la noche?"], ["es", "¿por qué me tiembla la mano?"], ["es", "¿por qué mi gato ronronea y no come?"], ["es", "¿por qué lloro tanto?"], ["es", "¿por qué el cielo es azul en mi cuadro?"], ["es", "¿por qué el agua de mi casa es azul?"],
      ["en", "why am i sweating so much?"], ["en", "why is my skin blue?"], ["en", "why is my baby yawning so much"], ["en", "why is the water in my sink blue"],
      ["pt", "por que eu suo tanto à noite?"], ["pt", "por que minha mão treme?"],
    ];
    for (const [l, q] of other) expect(ask(q, l), q).toBeNull();
  });

  it("cada una está escrita en los tres idiomas, sin raya y sin medidas del otro sistema", () => {
    expect(new Set(WHYS.map((w) => w.id)).size).toBe(WHYS.length);
    for (const w of WHYS) {
      for (const l of ["es", "en", "pt"] as const) expect(w.text[l].length, `${w.id} ${l}`).toBeGreaterThan(80);
      expect(w.text.es + w.text.en + w.text.pt).not.toContain("—");
      expect(w.text.en, w.id).not.toMatch(/kilomet|°C|\bgrams\b|metros/);
    }
  });
});
