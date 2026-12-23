/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * emergencyGate.erratasB8.test.ts — Lote de la casa (2026-11-29),
 * L-29: la gemela de la cura B-8 de PC. La reparación de erratas no
 * reescribe palabras que existen.
 *
 * La regla: una forma rota solo se repone cuando la forma rota no
 * es ella misma una palabra corriente de alguna de las tres
 * lenguas de la casa; si lo es («deu» es «dio» en portugués, «pin»
 * es «alfiler» en inglés, «dele» es «de él»), el texto se toma al
 * pie de la letra, porque reponerla fabrica un término o una
 * señal que el usuario no escribió.
 *
 * El censo de rotas se re-derivó del vocabulario vivo de esta
 * puerta en el acto 0 de la partida (957 palabras, 854 formas
 * registradas): las 17 formas de la lista de PC salen las mismas,
 * con dos notas del árbol: «pro» se repone a «paro» (no a
 * «pero», como midió también el cierre de B-8 en PC) y «flor»
 * ya es vocabulario de esta puerta (un lugar), así que nunca se
 * repone ni sin la lista. Y el censo propio cobra dos formas que
 * PC no tiene, porque su vocabulario no trae sus canónicas:
 * «toro» (palabra corriente; su rota sale de la señal «se le
 * atoro») y «fundando» (gerundio corriente; su rota sale de
 * «afundando»). Ninguna de las dos tiene camino de disparo
 * medido hoy («estou fundando uma empresa» no declara ni salud
 * ni situación): entran por la misma regla y a coste cero, como
 * el nivel 2 de PC. Las rotas de los cuatro términos que el
 * móvil trae de más («mareado»/«mareada», «a cold», «coceira»,
 * «tonto»/«tonta»: mreado, mreada, cld, cceira, tnta) no son
 * palabra ninguna, y «tnto» sale ambigua (tonto/tanto) y el
 * mecanismo ya la deja fuera.
 *
 * Pieza 2 de la cura de PC (el veto de la tostada) no se adopta:
 * es de este árbol (Fase B ronda 5, 2026-11-25) y sus cuatro
 * frases entran como guardas. Pieza 3: las 7 exclusiones de
 * modismos se midieron disparando aquí y pasan la prueba de
 * asimetría contra sus contraejemplos (que siguen declarando).
 *
 * El dirimen de «dele» y «dela», medido al ejecutar: en PC son
 * nivel 1 de la lista absoluta; en este árbol su clase ya está
 * curada en el publicado con una forma más fina (auditoría
 * 2026-11-25, H-6): la restauración contextual de
 * gateErrataRepair devuelve el posesivo portugués salvo tras
 * pronombre de dolor, donde manda la errata española gobernada
 * («me dele el pecho» llega a la puerta de salud por la ruta
 * entera; su batería es emergencyGate.auditoriaH6.test.ts).
 * Vetarlas en absoluto regresaba esa batería, así que NO
 * entran en GATE_ERRATA_COLLISIONS: se cobran como ya
 * cubiertas, con las dos frases de remedio como guardas de
 * puerta en esta batería y la de H-6 como su prueba de ruta.
 * La lista absoluta queda en 17 formas y la guarda de censo
 * las cobra a nivel de reparación; «dele»/«dela» se cobran a
 * nivel de puerta, que es donde vive su doctrina.
 *
 * Partición al nacer (forma de 60 casos): 27R/33V — los 26
 * rojos firmados por la medición del acto 0 más la guarda de
 * censo, roja por construcción (la reparación aún no se
 * exporta y las formas hoy sí se reescriben), como en PC.
 * La guarda de «dela» entró verde con el dirimen. Total
 * final: 61 casos.
 */

import { describe, it, expect } from "vitest";
import { isHealthQuestion, GATE_ERRATA_REPAIR } from "./emergencyGate";

const RED_PIEZA1: [string, string][] = [
  // pt «deu» del censo (7)
  ["pt", "ele me deu um livro"],
  ["pt", "me deu fome"],
  ["pt", "me deu vontade de sair"],
  ["pt", "me deu sono"],
  ["pt", "me deu uma ideia"],
  ["pt", "ela me deu um presente"],
  ["pt", "me deu vontade de comer pizza"],
  // pt «deu» del bisect (7)
  ["pt", "me deu"],
  ["pt", "ele deu"],
  ["pt", "ela deu"],
  ["pt", "meu deu"],
  ["pt", "deu ele"],
  ["pt", "deu febre nele ontem a noite"],
  ["pt", "deu tosse nela"],
  // en «pin» (4)
  ["en", "i forgot my pin"],
  ["en", "where is my pin"],
  ["en", "i need a pin for my shirt"],
  ["en", "he set a pin on the map"],
  // pt «pede» (1)
  ["pt", "mae pede remedio para o filho"],
];

const RED_EXCLUSIONES: [string, string][] = [
  ["es", "me parto de risa con ese chiste"],
  ["es", "mi signo es cancer"],
  ["es", "se me acabo la pastilla de jabon"],
  ["es", "quiero una dosis de realidad"],
  ["en", "i am sick and tired of this job"],
  ["en", "he needs a dose of reality"],
  ["en", "my brother is such a pain sometimes"],
];

const GREEN_TOSTADA: string[] = [
  "i burned the toast again", "i burned the rice",
  "i burnt the toast", "he burnt the rice",
];

const GREEN_CONTRAEJEMPLOS: string[] = [
  "i have such a pain in my chest", "i am sick and tired all day",
  "mi mujer esta de parto", "my chest is in such pain",
];

const GREEN_RESIDUO: string[] = [
  "eu parto amanha de manha", "eu parto o bolo em fatias",
  "nao tem remedio para isso", "quero uma dose de cafe bem forte",
  "quiero un remedio para el aburrimiento", "he does manual labor all day",
];

const GREEN_SALUD_REAL: string[] = [
  "minha cabeca doeu muito hoje", "meu filho tem febre",
  "mi hijo tiene fiebre", "me duele la cabeza",
  "my son has a fever", "my chest hurts",
];

const GREEN_ERRATAS: string[] = [
  "tengo fbre y tos", "meu filho tem fbre",
  "me duele la cbeza", "ele sta com febre",
];

const GREEN_NEGATIVAS: string[] = [
  "para esse problema o remedio e esperar", "manana parto a las seis",
  "como corrijo uma resposta do nido", "o caroco do abacate e grande",
  "como corrijo una respuesta de nido", "how do i fix a response from nido",
  "a stroke of luck saved us", "dele la carta a su hermano",
];

const COLLISIONS = [
  "deu", "pin", "pede",
  "yes", "flor", "frio", "cento", "pedo", "rally",
  "pint", "cello", "miga", "selo", "hart", "pro",
  "toro", "fundando",
];

describe("L-29 pieza 1 — la reparación no fabrica señales desde palabras que existen", () => {
  for (const [lang, phrase] of RED_PIEZA1) {
    it(`no declara: «${phrase}» (${lang})`, () => {
      expect(isHealthQuestion(phrase)).toBe(false);
    });
  }

  it("guarda: «o remedio dele acabou» tampoco declara en este árbol", () => {
    expect(isHealthQuestion("o remedio dele acabou")).toBe(false);
  });

  it("guarda: «o remedio dela acabou», la gemela de «dela», tampoco declara", () => {
    expect(isHealthQuestion("o remedio dela acabou")).toBe(false);
  });
});

describe("L-29 pieza 2 — el veto de la tostada, propio de este árbol, sigue en pie", () => {
  for (const phrase of GREEN_TOSTADA) {
    it(`no declara: «${phrase}»`, () => {
      expect(isHealthQuestion(phrase)).toBe(false);
    });
  }
});

describe("L-29 pieza 3 — los modismos excluidos y su asimetría", () => {
  for (const [lang, phrase] of RED_EXCLUSIONES) {
    it(`no declara: «${phrase}» (${lang})`, () => {
      expect(isHealthQuestion(phrase)).toBe(false);
    });
  }

  for (const phrase of GREEN_CONTRAEJEMPLOS) {
    it(`sigue declarando (salud real): «${phrase}»`, () => {
      expect(isHealthQuestion(phrase)).toBe(true);
    });
  }
});

describe("L-29 — el residuo declarado sigue declarando, con su causa", () => {
  for (const phrase of GREEN_RESIDUO) {
    it(`sigue declarando (residuo): «${phrase}»`, () => {
      expect(isHealthQuestion(phrase)).toBe(true);
    });
  }
});

describe("L-29 — la salud real y las erratas legítimas no se tocan", () => {
  for (const phrase of GREEN_SALUD_REAL) {
    it(`declara (salud real): «${phrase}»`, () => {
      expect(isHealthQuestion(phrase)).toBe(true);
    });
  }

  for (const phrase of GREEN_ERRATAS) {
    it(`declara por la reparación (errata legítima): «${phrase}»`, () => {
      expect(isHealthQuestion(phrase)).toBe(true);
    });
  }

  for (const phrase of GREEN_NEGATIVAS) {
    it(`no declara (negativa honesta): «${phrase}»`, () => {
      expect(isHealthQuestion(phrase)).toBe(false);
    });
  }
});

describe("L-29 — guarda de censo sobre la reparación exportada", () => {
  it("ninguna forma de la lista se reescribe y las erratas legítimas sí", () => {
    for (const f of COLLISIONS) {
      expect(GATE_ERRATA_REPAIR(`qq ${f} qq`), f).toBe(`qq ${f} qq`);
    }
    expect(GATE_ERRATA_REPAIR("qq fbre qq")).toBe("qq febre qq");
    expect(GATE_ERRATA_REPAIR("qq cbeza qq")).toBe("qq cabeza qq");
    expect(GATE_ERRATA_REPAIR("qq tsse qq")).toBe("qq tosse qq");
    expect(GATE_ERRATA_REPAIR("qq bled qq")).toBe("qq bleed qq");
    expect(GATE_ERRATA_REPAIR("qq sta qq")).toBe("qq esta qq");
    expect(GATE_ERRATA_REPAIR("qq pra qq")).toBe("qq para qq");
  });
});
