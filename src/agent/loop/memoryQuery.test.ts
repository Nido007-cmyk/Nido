/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { onlyYouKnow,
  answerMemoryQuery,
  asksSomething,
  factHasDatumInstance,
  isGenericMemoryQuestionShape,
  isMemoryStyleQuery,
  memoryGateHit,
  memoryProbeWitness,
  questionDatumClasses,
  scoreMemoryFacts,
  type MemoryQueryData,
} from "./memoryQuery";
import { hasWord } from "./memoryEquiv";

const MEM: MemoryQueryData = {
  facts: [
    { content: "Me llamo Ruben", category: "general" },
    { content: "mi coche es un Toyota", category: "general" },
    { content: "mi cumpleaños es el 3 de mayo", category: "event" },
    { content: "el cumpleaños de mi mamá es el 15 de marzo", category: "event" },
    { content: "mi color favorito es el azul", category: "preference" },
    { content: "vivo en Tucson", category: "general" },
  ],
  people: [{ name: "Marta", relationship: "mamá" }],
};

describe("0.1.20 (M1) — consultas de memoria deterministas", () => {
  it("nombre de una persona por parentesco, con sinónimo", () => {
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", MEM, "es")).toBe("Tu mamá se llama Marta.");
    expect(answerMemoryQuery("¿cómo se llama mi madre?", MEM, "es")).toBe("Tu madre se llama Marta.");
  });

  it("nombre propio", () => {
    expect(answerMemoryQuery("¿cómo me llamo?", MEM, "es")).toBe("Te llamas Ruben.");
    expect(answerMemoryQuery("what's my name?", MEM, "en")).toBe("Your name is Ruben.");
  });

  it("cumpleaños de una persona y el propio, con fecha formateada", () => {
    expect(answerMemoryQuery("¿cuándo es el cumpleaños de mi mamá?", MEM, "es")).toContain("15 de marzo");
    expect(answerMemoryQuery("¿cuándo es mi cumpleaños?", MEM, "es")).toContain("3 de mayo");
    expect(answerMemoryQuery("when is my birthday?", MEM, "en")).toContain("May 3");
  });

  it("0.1.24 (H-13): la respuesta EN de cumpleaños de un familiar empieza en mayúscula", () => {
    // La plantilla EN pone {{who}} al inicio («{{who}}'s birthday is
    // on…») y el llamador pasaba «your mom»: la frase salía en
    // minúscula. ES/PT ponen el «who» tras «de»: minúscula correcta.
    const en = answerMemoryQuery("when is my mom's birthday?", MEM, "en");
    expect(en).toMatch(/^Your mom's birthday is on /);
    expect(answerMemoryQuery("¿cuándo es el cumpleaños de mi mamá?", MEM, "es")).toMatch(/^El cumpleaños de tu mamá/);
  });

  it("búsqueda genérica en hechos", () => {
    expect(answerMemoryQuery("¿cuál es mi color favorito?", MEM, "es")).toBe("Tu color favorito es el azul.");
    expect(answerMemoryQuery("¿qué coche tengo?", MEM, "es")).toContain("Toyota");
    expect(answerMemoryQuery("¿dónde vivo?", MEM, "es")).toContain("Tucson");
  });

  it("resumen «¿qué sabes de mí?»", () => {
    const r = answerMemoryQuery("¿qué sabes de mí?", MEM, "es");
    expect(r).toContain("Marta");
    expect(r).toContain("Toyota");
  });

  it("sin el dato: honesto, sin inventar ni citar fuentes", () => {
    expect(answerMemoryQuery("¿cómo se llama mi papá?", MEM, "es")).toContain("No lo encuentro en lo que me has contado");
    expect(answerMemoryQuery("¿cuál es mi banco?", MEM, "es")).toContain("No lo encuentro en lo que me has contado");
  });

  it("cruce de idiomas: persona guardada en español, pregunta en inglés", () => {
    expect(answerMemoryQuery("what's my mom's name?", MEM, "en")).toBe("Your mom's name is Marta.");
  });

  it("preguntas que NO son de memoria: null (sigue el flujo normal)", () => {
    expect(answerMemoryQuery("¿cómo se llama la capital de Francia?", MEM, "es")).toBeNull();
    expect(answerMemoryQuery("¿cuál es la capital de Francia?", MEM, "es")).toBeNull();
    expect(answerMemoryQuery("¿qué hora es?", MEM, "es")).toBeNull();
    expect(answerMemoryQuery("cuéntame un chiste", MEM, "es")).toBeNull();
  });

  it("memoria vacía: honesto", () => {
    const empty: MemoryQueryData = { facts: [], people: [] };
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", empty, "es")).toContain("No lo encuentro en lo que me has contado");
    expect(answerMemoryQuery("¿qué sabes de mí?", empty, "es")).toContain("No lo encuentro en lo que me has contado");
  });
});

// Batería trilingüe 0.1.20 (directiva del usuario: probar en los TRES
// idiomas; el portugués no lo había probado en dispositivo). Huecos
// cazados: la puerta de primera persona no reconocía el «I» inglés;
// «favorito/favorite» estaban como stopwords y la búsqueda genérica se
// quedaba sin términos; «car»/«cor» (3 letras) quedaban fuera.
describe("batería trilingüe: consultas genéricas EN/PT", () => {
  const en: MemoryQueryData = {
    facts: [
      { content: "my car is a Toyota", category: "general" },
      { content: "my favorite color is blue", category: "preference" },
      { content: "I live in Tucson", category: "general" },
    ],
    people: [],
  };
  const pt: MemoryQueryData = {
    facts: [
      { content: "meu carro é um Toyota", category: "general" },
      { content: "minha cor favorita é azul", category: "preference" },
      { content: "moro em Tucson", category: "general" },
    ],
    people: [],
  };
  it("EN: coche, favorito y casa responden desde lo guardado", () => {
    expect(answerMemoryQuery("what car do I have?", en, "en")).toContain("Toyota");
    expect(answerMemoryQuery("what's my favorite color?", en, "en")).toContain("blue");
    expect(answerMemoryQuery("where do I live?", en, "en")).toContain("Tucson");
  });
  it("PT: carro, cor favorita e moradia respondem do guardado", () => {
    expect(answerMemoryQuery("qual carro eu tenho?", pt, "pt")).toContain("Toyota");
    expect(answerMemoryQuery("qual é minha cor favorita?", pt, "pt")).toContain("azul");
    expect(answerMemoryQuery("onde moro?", pt, "pt")).toContain("Tucson");
  });
  it("ES: el favorito también pasa por la búsqueda genérica", () => {
    const es: MemoryQueryData = {
      facts: [{ content: "mi color favorito es el azul", category: "preference" }],
      people: [],
    };
    expect(answerMemoryQuery("¿cuál es mi color favorito?", es, "es")).toContain("azul");
  });
});

// 0.1.23: la sonda de la puerta (ChatScreen) reutiliza la puntuación de
// la rama genérica. Una sola fuente: scoreMemoryFacts elige el hecho
// que la rama 5 cita Y alimenta memoryGateHit, para que puerta y
// respuesta nunca discrepen. Umbral aprobado: score >= 2, o score == 1
// cuando la pregunta tiene un único término de contenido.
describe("Pieza 4 (resto de ADV-M1) — la forma fusionada también pasa la puerta genérica", () => {
  const MEM_MAMA = { facts: [{ content: "Tu mamá se llama Marta.", category: "general" }], people: [] };
  it("isGenericMemoryQuestionShape des-fusiona: «¿cómo se llama mima?» es forma genérica", () => {
    expect(isGenericMemoryQuestionShape("¿Cómo se llama mima?")).toBe(true);
    expect(isGenericMemoryQuestionShape("¿Cómo se llama mi mamá?")).toBe(true);
  });
  it("memoryGateHit puntúa la pregunta des-fusionada: «mamá» es el término de contenido", () => {
    // «cómo» y «llama» son stopwords: sin des-fusionar, «mima» no casa
    // con nada (score 0); des-fusionada, «mamá» es el único término y
    // la puerta entra por su regla de término único.
    expect(memoryGateHit("¿Cómo se llama mima?", MEM_MAMA)).toBe(true);
    expect(scoreMemoryFacts(MEM_MAMA, "¿Cómo se llama mima?")).toMatchObject({ score: 1, tokenCount: 1 });
    expect(scoreMemoryFacts(MEM_MAMA, "¿Cómo se llama mi mamá?")).toMatchObject({ score: 1, tokenCount: 1 });
  });
  it("la vía principal no se mueve: la respuesta sigue citando el hecho", () => {
    expect(answerMemoryQuery("¿Cómo se llama mi mamá?", MEM_MAMA, "es")).toBe("Tu mamá se llama Marta.");
    expect(answerMemoryQuery("¿Cómo se llama mima?", MEM_MAMA, "es")).toBe("Tu mamá se llama Marta.");
  });
});

describe("G-I1 — I-04: un término repetido cuenta una vez; I-03: el patrón de palabra se compila una vez", () => {
  const MEM_PERRO: MemoryQueryData = {
    facts: [{ content: "mi perro se llama Toby", category: "general" }],
    people: [],
  };

  it("«¿y el perro? ¿qué perro?» puntúa 1 con tokenCount 1, no 2 y 2", () => {
    expect(scoreMemoryFacts(MEM_PERRO, "¿y el perro? ¿qué perro?")).toEqual({
      fact: "mi perro se llama Toby",
      score: 1,
      tokenCount: 1,
    });
  });

  it("hasWord da el mismo resultado en llamadas repetidas (patrón guardado, sin estado)", () => {
    for (let i = 0; i < 3; i++) {
      expect(hasWord("mi perro y mis perros", "perro")).toBe(true);
      expect(hasWord("la carne asada", "car")).toBe(false);
      expect(hasWord("mañana voy", "ana")).toBe(false);
      expect(hasWord("el coche rojo", "coche")).toBe(true);
    }
  });
});

describe("0.1.23 — scoreMemoryFacts / memoryGateHit / forma genérica", () => {
  it("scoreMemoryFacts devuelve el mejor hecho, su score y el conteo de términos", () => {
    expect(scoreMemoryFacts(MEM, "¿cuál es mi color favorito?")).toEqual({
      fact: "mi color favorito es el azul",
      score: 2,
      tokenCount: 2,
    });
    expect(scoreMemoryFacts(MEM, "¿dónde vivo?")).toEqual({
      fact: "vivo en Tucson",
      score: 1,
      tokenCount: 1,
    });
    expect(scoreMemoryFacts(MEM, "¿qué coche tengo?")).toEqual({
      fact: "mi coche es un Toyota",
      score: 1,
      tokenCount: 1,
    });
  });

  it("sin coincidencia: fact null y score 0; stopwords y tokens cortos no cuentan", () => {
    const r = scoreMemoryFacts(MEM, "¿qué dice mi documento sobre la renovación?");
    expect(r.fact).toBeNull();
    expect(r.score).toBe(0);
    expect(r.tokenCount).toBe(3); // dice, documento, renovacion
    // «tengo» es stopword y «qué» también: solo queda «coche».
    expect(scoreMemoryFacts(MEM, "¿qué coche tengo?").tokenCount).toBe(1);
  });

  it("memoryGateHit: score 2 entra; score 1 con término único entra", () => {
    expect(memoryGateHit("¿cuál es mi color favorito?", MEM)).toBe(true);
    expect(memoryGateHit("¿dónde vivo?", MEM)).toBe(true);
    expect(memoryGateHit("¿qué coche tengo?", MEM)).toBe(true);
  });

  it("memoryGateHit: score 1 con varios términos NO entra (documentos/charla a salvo)", () => {
    // El hecho comparte UN término («documento») con la pregunta de la
    // guía, pero la pregunta trae 3 términos: no es hit de puerta.
    const mem: MemoryQueryData = {
      facts: [{ content: "mi documento importante es azul", category: "general" }],
      people: [],
    };
    expect(scoreMemoryFacts(mem, "¿qué dice mi documento sobre la renovación?").score).toBe(1);
    expect(memoryGateHit("¿qué dice mi documento sobre la renovación?", mem)).toBe(false);
    expect(memoryGateHit("¿qué tengo que hacer para aprender inglés?", MEM)).toBe(false);
  });

  it("memoryGateHit: score 0 o memoria vacía, no entra", () => {
    expect(memoryGateHit("¿cuál es mi color favorito?", { facts: [], people: [] })).toBe(false);
    expect(memoryGateHit("¿cuál es mi banco?", MEM)).toBe(false);
  });

  it("isGenericMemoryQuestionShape: interrogativa + primera persona (el guardia de la rama 5)", () => {
    for (const q of [
      "¿cuál es mi color favorito?",
      "¿dónde vivo?",
      "¿qué coche tengo?",
      "What's my favorite color?",
      "Where do I live?",
      "What car do I have?",
      "Qual é a minha cor favorita?",
      "Onde eu moro?",
      // La forma SÍ caza las frases de documentos y de charla: lo que
      // las rechaza es el hit, no la forma (diseño §3).
      "¿qué dice mi documento sobre la renovación?",
      "¿qué tengo que hacer para aprender inglés?",
    ]) {
      expect(isGenericMemoryQuestionShape(q)).toBe(true);
    }
    for (const q of [
      "Mi color favorito es el verde", // afirmación, no pregunta
      "¿cuál es la capital de Francia?", // pregunta sin primera persona
      "¿qué hora es?",
      "cuéntame un chiste",
      "",
    ]) {
      expect(isGenericMemoryQuestionShape(q)).toBe(false);
    }
  });
});

describe("0.1.41 — «Que sabes de mi ?» con espacio antes del signo (prueba física)", () => {
  const mem = { facts: [{ content: "Mi cumpleaños es el 3 de mayo", category: "event" }, { content: "Soy vegetariano", category: "preference" }], preferences: [], people: [], recentLog: [] } as never;
  it.each(["Que sabes de mi ?", "qué recuerdas de mí", "Cuando es mi cumpleaños ?"])("%s", (q) => {
    expect(isMemoryStyleQuery(q)).toBe(true);
    expect(answerMemoryQuery(q, mem, "es")).toBeTruthy();
  });
});

describe("ADV2-09 — el testigo de la sonda exige el dato en el hecho (batería medida de la preparación)", () => {
  const memOf = (facts: string[]): MemoryQueryData => ({
    facts: facts.map((content) => ({ content, category: "general" })),
    people: [],
  });

  it("W1–W6: el hecho nombra el tema pero no contiene el dato — no hay testigo", () => {
    // W1 (hit fuerte): el hecho habla de la clínica y del hermano, sin horario.
    expect(
      memoryProbeWitness("¿Qué horario tiene la clínica donde trabaja mi hermano?", memOf(["Mi hermano trabaja en la clínica San Rafael"])),
    ).toBe(false);
    // W2 (cobertura): el hecho del cajón dice «horario» y no contiene ninguna hora.
    expect(
      memoryProbeWitness("¿Cuál es el horario de la clínica?", memOf(["Guardo el horario de la clínica en el cajón de la cocina"])),
    ).toBe(false);
    // W3: la tarjeta nombrada sin su número.
    expect(
      memoryProbeWitness("¿Cuál es el número de la tarjeta?", memOf(["El número de la tarjeta está en el papel del cajón"])),
    ).toBe(false);
    // W4 (EN): «clinic hours» en el cajón, sin horas.
    expect(
      memoryProbeWitness("What are the opening hours of the clinic?", memOf(["I keep the clinic hours in the kitchen drawer"])),
    ).toBe(false);
    // W5 (PT): «horário» na gaveta, sem hora nenhuma.
    expect(
      memoryProbeWitness("Qual é o horário da clínica?", memOf(["Guardo o horário da clínica na gaveta da cozinha"])),
    ).toBe(false);
    // W6: la clave nombrada sin la clave.
    expect(
      memoryProbeWitness("¿Cuál es la clave del wifi?", memOf(["La clave del wifi está en un papel en la cocina"])),
    ).toBe(false);
  });

  it("G1–G3: la exención de H-06 queda donde el diseño la dejó", () => {
    // G1: sin clase de dato pedida, el testigo no cambia (fixture H-06).
    expect(
      memoryProbeWitness("¿Qué le compré a mi esposa el año pasado?", memOf(["Le compré una pulsera a mi esposa el año pasado"])),
    ).toBe(true);
    // G2: cumpleaños con la fecha (mes nombrado) en el hecho.
    expect(
      memoryProbeWitness("¿Cuándo es el cumpleaños de mi mamá?", memOf(["El cumpleaños de mi mamá es el 15 de marzo"])),
    ).toBe(true);
    // G3: la clave pedida y la clave (dígitos) en el hecho.
    expect(
      memoryProbeWitness("¿Cuál es la clave del wifi?", memOf(["La clave del wifi está apuntada en un papel: 4829"])),
    ).toBe(true);
  });

  it("el mismo hecho con el dato dentro sí gana el testigo (la instancia, por clase)", () => {
    // Hora como H:MM y como rango, en las tres lenguas de la casa.
    expect(factHasDatumInstance("La clínica atiende de 8:00 a 18:00", "time")).toBe(true);
    expect(factHasDatumInstance("The clinic is open from 9 to 5", "time")).toBe(true);
    expect(factHasDatumInstance("A clínica abre das 8 às 18", "time")).toBe(true);
    expect(factHasDatumInstance("La cita es a las 12 pm", "time")).toBe(true);
    // Número como corrida de dígitos con separadores.
    expect(factHasDatumInstance("El número de la tarjeta es 1234-5678", "number")).toBe(true);
    expect(factHasDatumInstance("El teléfono de la clínica es 520-555-0147", "number")).toBe(true);
    // Fecha como mes, como ISO y como d/m; un año suelto no es fecha.
    expect(factHasDatumInstance("Mi cumpleaños es el 3 de mayo", "date")).toBe(true);
    expect(factHasDatumInstance("La cita quedó para 2026-11-10", "date")).toBe(true);
    expect(factHasDatumInstance("La revisión es el 10/11", "date")).toBe(true);
    expect(factHasDatumInstance("Eso pasó en 2026", "date")).toBe(false);
    // La palabra de la clase nunca es la instancia.
    expect(factHasDatumInstance("Guardo el horario en el cajón", "time")).toBe(false);
    expect(factHasDatumInstance("El número está en el papel", "number")).toBe(false);
  });

  it("las clases pedidas se leen de la pregunta, cerradas y trilingües", () => {
    expect(questionDatumClasses("¿Cuál es el horario de la clínica?")).toEqual(["time"]);
    expect(questionDatumClasses("¿Cuál es el número de la tarjeta?")).toEqual(["number"]);
    expect(questionDatumClasses("¿Cuándo es el cumpleaños de mi mamá?")).toEqual(["date"]);
    expect(questionDatumClasses("What are the opening hours?")).toEqual(["time"]);
    expect(questionDatumClasses("Qual é o horário da clínica?")).toEqual(["time"]);
    expect(questionDatumClasses("¿Qué le compré a mi esposa el año pasado?")).toEqual([]);
    expect(questionDatumClasses("¿Dónde está la clave del wifi?")).toEqual(["number"]);
  });
});

describe("ADV3 — el testigo de la sonda exige TODAS las clases pedidas", () => {
  const memOf = (facts: string[]): MemoryQueryData => ({
    facts: facts.map((content) => ({ content, category: "general" })),
    people: [],
  });

  it("R1: horario + teléfono pedidos, el hecho solo trae el horario — no hay testigo", () => {
    expect(
      memoryProbeWitness("¿Cuál es el horario y el teléfono de la clínica?", memOf(["El horario de la clínica es de 9 a 18."])),
    ).toBe(false);
  });

  it("R2: fecha + número pedidos, el hecho solo trae el número — no hay testigo", () => {
    expect(
      memoryProbeWitness("¿Cuándo vence el número de socio?", memOf(["Su número de socio es el 12345."])),
    ).toBe(false);
  });

  it("R3 (en): hours + phone asked, the fact only brings the hours — no witness", () => {
    expect(
      memoryProbeWitness("What are the clinic's hours and phone number?", memOf(["The clinic is open from 9 to 5."])),
    ).toBe(false);
  });

  it("control: las dos clases en el mismo hecho (horario y teléfono) — el testigo SÍ exime", () => {
    expect(
      memoryProbeWitness(
        "¿Cuál es el horario y el teléfono de la clínica?",
        memOf(["El horario de la clínica es de 9 a 18 y su teléfono es el 520-555-0147."]),
      ),
    ).toBe(true);
  });

  it("control: las dos clases en el mismo hecho (número y fecha) — el testigo SÍ exime", () => {
    expect(
      memoryProbeWitness("¿Cuándo vence el número de socio?", memOf(["El número de socio 12345 vence el 10 de noviembre."])),
    ).toBe(true);
  });
});

// G-M1-R1 (post-0.1.69, cruce de Grok): la forma «¿cuál es el nombre
// de mi X?» no tenía patrón en español (su gemela inglesa entró en la
// 0.1.34) y la ficha de persona no puntúa en la rama genérica: con el
// nombre guardado SOLO como ficha, la respuesta era «no me lo has
// contado» teniéndolo. La cura mete la forma (y su espejo portugués)
// en REL_NAME_Q_RES: la pregunta entra en la rama 1 y la ficha se
// sirve por findPersonByRel, con la misma respuesta que da el hecho.
describe("G-M1-R1 — «¿cuál es el nombre de mi X?» entra en la ruta de nombre (es/pt)", () => {
  const CARD: MemoryQueryData = { facts: [], people: [{ name: "Ana", relationship: "mamá" }] };
  const FACT: MemoryQueryData = {
    facts: [{ content: "Mi mamá se llama Ana", category: "general" }],
    people: [],
  };

  it("la puerta reconoce la forma: isMemoryStyleQuery en es y en pt", () => {
    expect(isMemoryStyleQuery("¿cuál es el nombre de mi mamá?")).toBe(true);
    expect(isMemoryStyleQuery("qual é o nome da minha mãe?")).toBe(true);
  });

  it("con el nombre SOLO como ficha: sirve la ficha, no el «no me lo has contado»", () => {
    expect(answerMemoryQuery("¿cuál es el nombre de mi mamá?", CARD, "es")).toBe("Tu mamá se llama Ana.");
    expect(answerMemoryQuery("qual é o nome da minha mãe?", CARD, "pt")).toBe("Sua mãe se chama Ana.");
  });

  it("con el nombre como hecho: la misma respuesta que da la forma canónica", () => {
    expect(answerMemoryQuery("¿cuál es el nombre de mi mamá?", FACT, "es")).toBe("Tu mamá se llama Ana.");
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", FACT, "es")).toBe("Tu mamá se llama Ana.");
  });

  it("variantes reales: fusionada, dictada sin signos y con cortesía", () => {
    expect(answerMemoryQuery("¿cuál es el nombre de mima?", CARD, "es")).toBe("Tu mamá se llama Ana.");
    expect(answerMemoryQuery("cual es el nombre de mi mama", CARD, "es")).toBe("Tu mamá se llama Ana.");
    expect(answerMemoryQuery("¿cuál es el nombre de mi mamá, por favor?", CARD, "es")).toBe("Tu mamá se llama Ana.");
  });

  it("guardias: sin el dato en ningún almacenamiento, honesto; lo que no es memoria sigue null", () => {
    const empty: MemoryQueryData = { facts: [], people: [] };
    expect(answerMemoryQuery("¿cuál es el nombre de mi mamá?", empty, "es")).toContain("No lo encuentro en lo que me has contado");
    expect(answerMemoryQuery("¿cuál es el nombre de mi papá?", CARD, "es")).toContain("No lo encuentro en lo que me has contado");
    expect(answerMemoryQuery("¿cuál es el nombre de la capital de Francia?", CARD, "es")).toBeNull();
  });
});

// B9 (barrido «revisa todo», clase 1 · ALTA): avô y avó pliegan a la
// misma forma («avo») y los dos grupos de REL_GROUPS la contienen:
// findPersonByRel devolvía el primer match y, guardado el abuelo
// antes que la abuela, «minha avó» servía el nombre del abuelo como
// si fuera la abuela. Sonda del barrido: MQ37.
describe("B9 — colisión avô/avó: la forma acentuada manda sobre el pliegue", () => {
  const BOTH: MemoryQueryData = {
    facts: [],
    people: [
      { name: "José", relationship: "avô" },
      { name: "María", relationship: "avó" },
    ],
  };

  it("preguntando por la abuela sirve a la abuela, no al abuelo guardado antes (MQ37)", () => {
    expect(answerMemoryQuery("como se chama minha avó?", BOTH, "pt")).toBe("Sua avó se chama María.");
  });

  it("preguntando por el abuelo sirve al abuelo", () => {
    const r = answerMemoryQuery("qual é o nome do meu avô?", BOTH, "pt");
    expect(r).toContain("José");
    expect(r).not.toContain("María");
  });

  it("sin abuela guardada, la pregunta por la abuela es honesta: no sirve al abuelo", () => {
    const onlyGrandpa: MemoryQueryData = { facts: [], people: [{ name: "José", relationship: "avô" }] };
    expect(answerMemoryQuery("como se chama minha avó?", onlyGrandpa, "pt")).toContain("Não encontro isso no que você me contou");
  });

  it("suelo: la abuela sola sirve bien (R2-18) y el español no se mueve", () => {
    const onlyGrandma: MemoryQueryData = { facts: [], people: [{ name: "María", relationship: "avó" }] };
    expect(answerMemoryQuery("como se chama minha avó?", onlyGrandma, "pt")).toBe("Sua avó se chama María.");
    const es: MemoryQueryData = { facts: [], people: [{ name: "Pedro", relationship: "abuelo" }] };
    expect(answerMemoryQuery("¿cómo se llama mi abuelo?", es, "es")).toBe("Tu abuelo se llama Pedro.");
    expect(answerMemoryQuery("¿cómo se llama mi abuela?", es, "es")).toContain("No lo encuentro en lo que me has contado");
  });
});

// B8 (barrido «revisa todo», clase 1 · MEDIA-ALTA; semilla 2 de la
// adversaria de G-M1-R1): la extracción del nombre dentro del hecho
// buscaba el literal «se llama»: quien dictó su memoria en pt («se
// chama») o en en («name is») guardó el dato y la app le decía que
// no se lo había contado, en ninguna dirección. Sondas MQ33–MQ36;
// suelo MQ31/MQ32 (el hecho es sirve a es y a en).
describe("B8 — el hecho dictado en pt o en en se sirve por la rama de nombre", () => {
  const PT_FACT: MemoryQueryData = {
    facts: [{ content: "minha mãe se chama Maria", category: "general" }],
    people: [],
  };
  const EN_FACT: MemoryQueryData = {
    facts: [{ content: "my mom's name is Ana", category: "general" }],
    people: [],
  };
  const ES_FACT: MemoryQueryData = {
    facts: [{ content: "Mi mamá se llama Ana", category: "general" }],
    people: [],
  };

  it("hecho pt, pregunta pt canónica y por la forma nueva (MQ33/MQ34)", () => {
    expect(answerMemoryQuery("como se chama minha mãe?", PT_FACT, "pt")).toBe("Sua mãe se chama Maria.");
    expect(answerMemoryQuery("qual é o nome da minha mãe?", PT_FACT, "pt")).toBe("Sua mãe se chama Maria.");
  });

  it("hecho en, pregunta en y pregunta es (MQ35/MQ36)", () => {
    expect(answerMemoryQuery("what's my mom's name?", EN_FACT, "en")).toBe("Your mom's name is Ana.");
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", EN_FACT, "es")).toBe("Tu mamá se llama Ana.");
  });

  it("hecho en con «is called»", () => {
    const called: MemoryQueryData = {
      facts: [{ content: "my uncle is called Peter", category: "general" }],
      people: [],
    };
    expect(answerMemoryQuery("what's my uncle's name?", called, "en")).toBe("Your uncle's name is Peter.");
  });

  it("suelo: el hecho es sirve a es y a en como hoy (MQ31/MQ32)", () => {
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", ES_FACT, "es")).toBe("Tu mamá se llama Ana.");
    expect(answerMemoryQuery("what's my mom's name?", ES_FACT, "en")).toBe("Your mom's name is Ana.");
  });
});

// ADV-F-C1 (adversaria del carril de formas, MEDIA-BAJA): la familia
// B8 aún no servía dos redacciones pt comunes del hecho — el
// reflexivo «chama-se» y el marco «o nome d… é» — medidas con el
// dato y el parentesco presentes: la app decía «no me lo has
// contado» teniéndolo, el mismo desenlace que B8 vino a cerrar.
describe("ADV-F-C1 — el hecho pt con «chama-se» y con «o nome d… é» se sirve", () => {
  const CHAMA_SE: MemoryQueryData = {
    facts: [{ content: "a minha mãe chama-se Maria", category: "general" }],
    people: [],
  };
  const NOME_PAI: MemoryQueryData = {
    facts: [{ content: "o nome do meu pai é João", category: "general" }],
    people: [],
  };
  const NOME_MAE: MemoryQueryData = {
    facts: [{ content: "o nome da minha mãe é Maria", category: "general" }],
    people: [],
  };

  it("«a minha mãe chama-se Maria» sirve la ficha por las dos preguntas", () => {
    expect(answerMemoryQuery("como se chama minha mãe?", CHAMA_SE, "pt")).toBe("Sua mãe se chama Maria.");
    expect(answerMemoryQuery("qual é o nome da minha mãe?", CHAMA_SE, "pt")).toBe("Sua mãe se chama Maria.");
  });

  it("«o nome do meu pai é João» y «o nome da minha mãe é Maria» sirven su ficha", () => {
    expect(answerMemoryQuery("qual é o nome do meu pai?", NOME_PAI, "pt")).toBe("Seu pai se chama João.");
    expect(answerMemoryQuery("qual é o nome da minha mãe?", NOME_MAE, "pt")).toBe("Sua mãe se chama Maria.");
  });

  it("guardias: el marco sin cópula no sirve, y el hecho de una persona no sirve a otra", () => {
    const semCopula: MemoryQueryData = {
      facts: [{ content: "o nome do meu pai está na agenda", category: "general" }],
      people: [],
    };
    expect(answerMemoryQuery("qual é o nome do meu pai?", semCopula, "pt")).toContain("Não encontro isso no que você me contou");
    expect(answerMemoryQuery("qual é o nome do meu pai?", NOME_MAE, "pt")).toContain("Não encontro isso no que você me contou");
  });
});

// ADV-F2-C1 (adversaria de formas II, MEDIA-BAJA): el marco con
// cópula solo existía en pt tras ADV-F-C1 — «el nombre de mi padre
// es Juan» y «the name of my dad is John» daban notKnown con el dato
// presente. El marco entra en es y en, con las guardias cruzadas de
// la familia fixturadas en las tres lenguas.
describe("ADV-F2-C1 — el marco «el nombre de… es» / «the name of… is» ya sirve", () => {
  it("el hecho en marco es sirve a la pregunta es", () => {
    const mem: MemoryQueryData = { facts: [{ content: "el nombre de mi padre es Juan", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cuál es el nombre de mi padre?", mem, "es")).toBe("Tu padre se llama Juan.");
  });

  it("el hecho en marco en sirve a la pregunta en", () => {
    const mem: MemoryQueryData = { facts: [{ content: "the name of my dad is John", category: "general" }], people: [] };
    expect(answerMemoryQuery("what is the name of my dad?", mem, "en")).toBe("Your dad's name is John.");
  });

  it("guardias cruzadas: el hecho de una persona no sirve a otra, en las tres lenguas", () => {
    const pt: MemoryQueryData = { facts: [{ content: "o nome do meu pai é João", category: "general" }], people: [] };
    expect(answerMemoryQuery("qual é o nome da minha mãe?", pt, "pt")).toContain("Não encontro isso no que você me contou");
    const es: MemoryQueryData = { facts: [{ content: "el nombre de mi padre es Juan", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cuál es el nombre de mi madre?", es, "es")).toContain("No lo encuentro en lo que me has contado");
    const en: MemoryQueryData = { facts: [{ content: "the name of my dad is John", category: "general" }], people: [] };
    expect(answerMemoryQuery("what is the name of my mom?", en, "en")).toContain("I can't find that in what you've told me");
    const esM: MemoryQueryData = { facts: [{ content: "el nombre de mi madre es Ana", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cuál es el nombre de mi padre?", esM, "es")).toContain("No lo encuentro en lo que me has contado");
  });

  it("sin cópula el marco no entra (es), y la cópula dentro de palabra no falsifica («esposa»)", () => {
    const sinCopula: MemoryQueryData = { facts: [{ content: "el nombre de mi padre Juan", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cuál es el nombre de mi padre?", sinCopula, "es")).toContain("No lo encuentro en lo que me has contado");
    const esposa: MemoryQueryData = { facts: [{ content: "el nombre de mi esposa es Carmen", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cuál es el nombre de mi esposa?", esposa, "es")).toBe("Tu esposa se llama Carmen.");
  });
});

// ADV-F2-C2 (adversaria de formas II, MENOR): la extracción se comía
// la conjunción que sigue a un nombre de una palabra — «Seu pai se
// chama João e.» — porque el grupo opcional de segunda palabra la
// aceptaba como segundo nombre. Preexistente en la base en el
// asiento clásico y heredado por las alternativas de marco. La
// captura para ante la conjunción suelta (pt «e», es «y», en «and»)
// sin romper los nombres compuestos legítimos.
describe("ADV-F2-C2 — la extracción no se come la conjunción tras el nombre", () => {
  it("marco pt: «…é João e ele mora…» sirve «João»", () => {
    const mem: MemoryQueryData = { facts: [{ content: "o nome do meu pai é João e ele mora em Lisboa", category: "general" }], people: [] };
    expect(answerMemoryQuery("qual é o nome do meu pai?", mem, "pt")).toBe("Seu pai se chama João.");
  });

  it("cláusula pt: «…se chama Maria e mora…» sirve «Maria»", () => {
    const mem: MemoryQueryData = { facts: [{ content: "minha mãe se chama Maria e mora em Lisboa", category: "general" }], people: [] };
    expect(answerMemoryQuery("como se chama minha mãe?", mem, "pt")).toBe("Sua mãe se chama Maria.");
  });

  it("es «y» y en «and» paran igual en el asiento clásico", () => {
    const es: MemoryQueryData = { facts: [{ content: "mi papá se llama Juan y vive en Tucson", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cómo se llama mi papá?", es, "es")).toBe("Tu papá se llama Juan.");
    const en: MemoryQueryData = { facts: [{ content: "my dad's name is John and he lives in Tucson", category: "general" }], people: [] };
    expect(answerMemoryQuery("what is my dad's name?", en, "en")).toBe("Your dad's name is John.");
  });

  it("suelo: los nombres compuestos se siguen sirviendo enteros", () => {
    const pt: MemoryQueryData = { facts: [{ content: "o nome do meu pai é João Pedro", category: "general" }], people: [] };
    expect(answerMemoryQuery("qual é o nome do meu pai?", pt, "pt")).toBe("Seu pai se chama João Pedro.");
    const es: MemoryQueryData = { facts: [{ content: "mi mamá se llama María José", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", es, "es")).toBe("Tu mamá se llama María José.");
    const en: MemoryQueryData = { facts: [{ content: "my mom's name is Mary Ann", category: "general" }], people: [] };
    expect(answerMemoryQuery("what is my mom's name?", en, "en")).toBe("Your mom's name is Mary Ann.");
    // La mirada es de palabra entera: «Elena» empieza por «e» y no
    // es la conjunción — el compuesto se sirve entero.
    const elena: MemoryQueryData = { facts: [{ content: "mi mamá se llama María Elena", category: "general" }], people: [] };
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", elena, "es")).toBe("Tu mamá se llama María Elena.");
  });
});

// ADV-F-C2 (adversaria de formas, MENOR): el posesivo pt se calculaba
// del token de la pregunta: con el dictado sin acento «minha avo» y
// solo el abuelo guardado, la respuesta servía «Sua avo se chama
// José.» — nombre y persona correctos, posesivo contra la ficha
// servida («avô»), que la app sí conoce. El género sale ahora del
// registro servido (ficha o hecho); la forma acentuada no se mueve.
describe("ADV-F-C2 — el posesivo pt sale de la ficha servida, no de la pregunta", () => {
  const onlyGrandpa: MemoryQueryData = { facts: [], people: [{ name: "José", relationship: "avô" }] };

  it("asiento de la ficha: «minha avo» sin acento sirve el posesivo del abuelo", () => {
    expect(answerMemoryQuery("como se chama minha avo?", onlyGrandpa, "pt")).toBe("Seu avô se chama José.");
    const both: MemoryQueryData = {
      facts: [],
      people: [
        { name: "José", relationship: "avô" },
        { name: "María", relationship: "avó" },
      ],
    };
    expect(answerMemoryQuery("como se chama minha avo?", both, "pt")).toBe("Seu avô se chama José.");
    const onlyGrandma: MemoryQueryData = { facts: [], people: [{ name: "María", relationship: "avó" }] };
    expect(answerMemoryQuery("como se chama minha avo?", onlyGrandma, "pt")).toBe("Sua avó se chama María.");
  });

  it("asiento del hecho: la palabra del hecho, con su acento, manda", () => {
    const fact: MemoryQueryData = {
      facts: [{ content: "meu avô se chama José", category: "general" }],
      people: [],
    };
    expect(answerMemoryQuery("como se chama minha avo?", fact, "pt")).toBe("Seu avô se chama José.");
  });

  it("suelo: la forma acentuada queda idéntica, y la ficha sin acento conserva el suelo de B9", () => {
    expect(answerMemoryQuery("qual é o nome do meu avô?", onlyGrandpa, "pt")).toBe("Seu avô se chama José.");
    const unaccentedCard: MemoryQueryData = { facts: [], people: [{ name: "José", relationship: "avo" }] };
    expect(answerMemoryQuery("como se chama minha avo?", unaccentedCard, "pt")).toBe("Sua avo se chama José.");
  });
});

// ADV-F2-C3+C4+C5 (adversaria de formas II — el asiento de
// cumpleaños, curado ACOPLADO en un solo commit, como mandaba la
// advertencia: la «ô» entra junto a la guardia, nunca antes):
// C3 (MEDIA) findBirthdayFact buscaba solo por coincidencia plegada
// y servía la fecha del abuelo como cumpleaños de la abuela; C4
// (MENOR) el «who» pt salía de la pregunta («sua avo» con la fecha
// del abuelo); C5 (MEDIA-BAJA) la clase del patrón pt de cumpleaños
// no traía «ô» y la pregunta por el abuelo nunca entraba en la rama.
describe("ADV-F2-C3+C4+C5 — cumpleaños pt: guardia, posesivo del registro y la «ô»", () => {
  const onlyGrandpa: MemoryQueryData = {
    people: [{ name: "José", relationship: "avô" }],
    facts: [{ content: "o aniversário do meu avô é 20 de junho", category: "event" }],
  };
  const onlyGrandma: MemoryQueryData = {
    people: [{ name: "María", relationship: "avó" }],
    facts: [{ content: "o aniversário da minha avó é 20 de junho", category: "event" }],
  };

  it("C3: el par cruzado da el honesto en las DOS direcciones", () => {
    expect(answerMemoryQuery("quando é o aniversário da minha avó?", onlyGrandpa, "pt")).toContain("Não encontro isso no que você me contou");
    expect(answerMemoryQuery("quando é o aniversário do meu avô?", onlyGrandma, "pt")).toContain("Não encontro isso no que você me contou");
  });

  it("C5: la pregunta por el abuelo entra en la rama y sirve SU fecha por plantilla", () => {
    const r = answerMemoryQuery("quando é o aniversário do meu avô?", onlyGrandpa, "pt");
    expect(r).toContain("O aniversário de seu avô é no domingo, 20 de junho.");
    expect(r).toContain("20 de junho");
  });

  it("C4: sin acento, el posesivo sale del registro servido (ficha y hecho)", () => {
    const ficha = answerMemoryQuery("quando é o aniversário da minha avo?", onlyGrandpa, "pt");
    expect(ficha).toContain("O aniversário de seu avo é no domingo, 20 de junho.");
    expect(ficha).toContain("20 de junho");
    const hecho: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário do meu avô é 20 de junho", category: "event" }],
    };
    expect(answerMemoryQuery("quando é o aniversário da minha avo?", hecho, "pt")).toContain("O aniversário de seu avo é no domingo, 20 de junho.");
  });

  it("suelo: con los dos guardados, cada pregunta sirve su fecha", () => {
    const both: MemoryQueryData = {
      people: [
        { name: "José", relationship: "avô" },
        { name: "María", relationship: "avó" },
      ],
      facts: [
        { content: "o aniversário do meu avô é 20 de junho", category: "event" },
        { content: "o aniversário da minha avó é 15 de março", category: "event" },
      ],
    };
    const avo = answerMemoryQuery("quando é o aniversário do meu avô?", both, "pt");
    expect(avo).toContain("seu avô");
    expect(avo).toContain("20 de junho");
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", both, "pt");
    expect(ava).toContain("sua avó");
    expect(ava).toContain("15 de março");
    // Suelo declarado de la adversaria: la abuela guardada y la
    // pregunta sin acento sirven «sua avo» con su fecha.
    expect(answerMemoryQuery("quando é o aniversário da minha avo?", onlyGrandma, "pt")).toContain("O aniversário de sua avo é no domingo, 20 de junho.");
  });
});

// ADV-F3-C1 (adversaria de formas III · MEDIA-BAJA): el hecho ÚNICO
// que guarda DOS cumpleaños servía la fecha de la primera cláusula
// a la segunda persona («O aniversário de seu avó é em domingo, 20
// de junho» preguntando por la abuela), porque birthdayAnswer
// extraía la primera fecha del hecho y el «who» pt la primera
// palabra que casaba en plegado. La selección del hecho es correcta;
// la cura ata la extracción al segmento de la persona preguntada
// (birthdayServingSlice). La gemela en se ata igual (medido).
describe("ADV-F3-C1 — el hecho con dos cumpleaños sirve el segmento de cada persona", () => {
  const ptA: MemoryQueryData = {
    people: [],
    facts: [{ content: "o aniversário do meu avô é 20 de junho e o da minha avó é 15 de março", category: "event" }],
  };
  const ptB: MemoryQueryData = {
    people: [],
    facts: [{ content: "o aniversário da minha avó é 15 de março e o do meu avô é 20 de junho", category: "event" }],
  };
  const esA: MemoryQueryData = {
    people: [],
    facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio y el de mi abuela es el 15 de marzo", category: "event" }],
  };
  const enA: MemoryQueryData = {
    people: [],
    facts: [{ content: "my grandfather's birthday is June 20 and my grandmother's birthday is March 15", category: "event" }],
  };

  it("pt, cláusulas en orden avô→avó: cada pregunta sirve SU fecha y SU etiqueta", () => {
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", ptA, "pt");
    expect(ava).toContain("sua avó");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
    const avo = answerMemoryQuery("quando é o aniversário do meu avô?", ptA, "pt");
    expect(avo).toContain("seu avô");
    expect(avo).toContain("20 de junho");
    expect(avo).not.toContain("15 de março");
  });

  it("pt, cláusulas invertidas: el orden del hecho no captura a nadie", () => {
    const avo = answerMemoryQuery("quando é o aniversário do meu avô?", ptB, "pt");
    expect(avo).toContain("seu avô");
    expect(avo).toContain("20 de junho");
    expect(avo).not.toContain("15 de março");
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", ptB, "pt");
    expect(ava).toContain("sua avó");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
  });

  it("es: la abuela sirve el 15 de marzo, no la fecha del abuelo", () => {
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", esA, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", esA, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("en: la gemela se ata igual — grandmother sirve March 15", () => {
    const gm = answerMemoryQuery("when is my grandmother's birthday?", enA, "en");
    expect(gm).toContain("March 15");
    expect(gm).not.toContain("June 20");
    const gf = answerMemoryQuery("when is my grandfather's birthday?", enA, "en");
    expect(gf).toContain("June 20");
    expect(gf).not.toContain("March 15");
  });

  it("con ficha de los dos, el hecho combinado sirve a cada uno su fecha", () => {
    const withCards: MemoryQueryData = {
      people: [
        { name: "José", relationship: "avô" },
        { name: "María", relationship: "avó" },
      ],
      facts: ptA.facts,
    };
    expect(answerMemoryQuery("quando é o aniversário da minha avó?", withCards, "pt")).toContain("15 de março");
    expect(answerMemoryQuery("quando é o aniversário do meu avô?", withCards, "pt")).toContain("20 de junho");
  });

  it("el ancla por nombre ata igual: el hecho combinado de Marta y Rosa", () => {
    const byName: MemoryQueryData = {
      people: [
        { name: "Marta", relationship: "mamá" },
        { name: "Rosa", relationship: "tía" },
      ],
      facts: [{ content: "el cumpleaños de Marta es el 15 de marzo y el de Rosa es el 20 de junio", category: "event" }],
    };
    const mama = answerMemoryQuery("¿cuándo es el cumpleaños de mi mamá?", byName, "es");
    expect(mama).toContain("15 de marzo");
    expect(mama).not.toContain("20 de junio");
    const tia = answerMemoryQuery("¿cuándo es el cumpleaños de mi tía?", byName, "es");
    expect(tia).toContain("20 de junio");
    expect(tia).not.toContain("15 de marzo");
  });

  it("la segunda cláusula sin fecha cita SU segmento, nunca la fecha de la primera", () => {
    const sinFecha: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário do meu avô é 20 de junho e o da minha avó eu ainda não sei", category: "event" }],
    };
    const r = answerMemoryQuery("quando é o aniversário da minha avó?", sinFecha, "pt");
    expect(r).toContain("ainda não sei");
    expect(r).not.toContain("20 de junho");
    expect(r).not.toContain("O aniversário de");
  });

  it("suelo: la coma no parte cláusulas — el inciso no deja el ancla sin fecha", () => {
    const conInciso: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela, que vive en Tucson, es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", conInciso, "es");
    expect(r).toContain("El cumpleaños de tu abuela es el");
    expect(r).toContain("15 de marzo");
  });

  it("asiento propio: el hecho combinado con otra persona primero sirve MI fecha (es/pt/en)", () => {
    const esSelf: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela es el 15 de marzo y mi cumpleaños es el 5 de mayo", category: "event" }],
    };
    const rEs = answerMemoryQuery("¿cuándo es mi cumpleaños?", esSelf, "es");
    expect(rEs).toContain("5 de mayo");
    expect(rEs).not.toContain("15 de marzo");
    const ptSelf: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário da minha avó é 15 de março e o meu aniversário é 5 de maio", category: "event" }],
    };
    const rPt = answerMemoryQuery("quando é o meu aniversário?", ptSelf, "pt");
    expect(rPt).toContain("5 de maio");
    expect(rPt).not.toContain("15 de março");
    const enSelf: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandmother's birthday is March 15 and my birthday is May 5", category: "event" }],
    };
    const rEn = answerMemoryQuery("when is my birthday?", enSelf, "en");
    expect(rEn).toContain("May 5");
    expect(rEn).not.toContain("March 15");
  });

  it("asiento propio, suelo: con mi cláusula primero, la respuesta no se mueve", () => {
    const propioPrimero: MemoryQueryData = {
      people: [],
      facts: [{ content: "mi cumpleaños es el 5 de mayo y el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es mi cumpleaños?", propioPrimero, "es");
    expect(r).toContain("Tu cumpleaños es el");
    expect(r).toContain("5 de mayo");
    expect(r).not.toContain("15 de marzo");
  });
});

// ADV-F4-C1 (adversaria de formas IV · MEDIA-BAJA): el hecho
// combinado partido por PUNTO (o punto y coma) reproducía
// ADV-F3-C1 entero — clauseSlice solo cortaba en conjunciones y
// el segmento volvía a ser el hecho entero, con su primera fecha.
// Dos frases en un solo hecho es una forma tan real de guardar
// los dos datos como la de la conjunción. La cura corta también
// en la puntuación de frase sobre el texto crudo, con guardas
// medidas: el decimal, la inicial y el título no parten un
// segmento sano, y la coma-inciso sigue sin partir.
describe("ADV-F4-C1 — el hecho con dos cumpleaños partido por punto sirve el segmento de cada persona", () => {
  const ptDot: MemoryQueryData = {
    people: [],
    facts: [{ content: "o aniversário do meu avô é 20 de junho. O da minha avó é 15 de março.", category: "event" }],
  };
  const esDot: MemoryQueryData = {
    people: [],
    facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio. El de mi abuela es el 15 de marzo.", category: "event" }],
  };
  const enDot: MemoryQueryData = {
    people: [],
    facts: [{ content: "my grandfather's birthday is June 20. My grandmother's birthday is March 15.", category: "event" }],
  };

  it("pt/es/en por punto: cada pregunta sirve SU fecha", () => {
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", ptDot, "pt");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
    const avo = answerMemoryQuery("quando é o aniversário do meu avô?", ptDot, "pt");
    expect(avo).toContain("20 de junho");
    expect(avo).not.toContain("15 de março");
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", esDot, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const gm = answerMemoryQuery("when is my grandmother's birthday?", enDot, "en");
    expect(gm).toContain("March 15");
    expect(gm).not.toContain("June 20");
  });

  it("es por punto y coma: la abuela sirve SU 15 de marzo", () => {
    const esSemi: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio; el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", esSemi, "es");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });

  it("asiento propio partido por punto: mi fecha, no la de la abuela (es/pt/en)", () => {
    const selfEs: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela es el 15 de marzo. Mi cumpleaños es el 5 de mayo.", category: "event" }],
    };
    const rEs = answerMemoryQuery("¿cuándo es mi cumpleaños?", selfEs, "es");
    expect(rEs).toContain("5 de mayo");
    expect(rEs).not.toContain("15 de marzo");
    const selfPt: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário da minha avó é 15 de março. O meu aniversário é 5 de maio.", category: "event" }],
    };
    const rPt = answerMemoryQuery("quando é o meu aniversário?", selfPt, "pt");
    expect(rPt).toContain("5 de maio");
    expect(rPt).not.toContain("15 de março");
    const selfEn: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandmother's birthday is March 15. My birthday is May 5.", category: "event" }],
    };
    const rEn = answerMemoryQuery("when is my birthday?", selfEn, "en");
    expect(rEn).toContain("May 5");
    expect(rEn).not.toContain("March 15");
  });

  it("el segundo segmento sin fecha, partido por punto, cita SU segmento (pt)", () => {
    const sinFecha: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário do meu avô é 20 de junho. O da minha avó eu ainda não sei.", category: "event" }],
    };
    const r = answerMemoryQuery("quando é o aniversário da minha avó?", sinFecha, "pt");
    expect(r).toContain("ainda não sei");
    expect(r).not.toContain("20 de junho");
    expect(r).not.toContain("O aniversário de");
  });

  it("guardas: el decimal «3.5», el título «Dr.» y «p. ej.» no parten un segmento sano", () => {
    const decimal: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio y el de mi abuela, que sacó 3.5 en el examen, es el 15 de marzo", category: "event" }],
    };
    const rDec = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", decimal, "es");
    expect(rDec).toContain("El cumpleaños de tu abuela es el");
    expect(rDec).toContain("15 de marzo");
    const titulo: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo, el Dr. Pérez, es el 20 de junio y el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const rTit = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", titulo, "es");
    expect(rTit).toContain("El cumpleaños de tu abuelo es el");
    expect(rTit).toContain("20 de junio");
    const pej: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela, p. ej. la de Tucson, es el 15 de marzo y el de mi abuelo es el 20 de junio", category: "event" }],
    };
    const rPej = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", pej, "es");
    expect(rPej).toContain("El cumpleaños de tu abuela es el");
    expect(rPej).toContain("15 de marzo");
  });

  it("suelo: el inciso con comas dentro del hecho partido por punto no parte ni captura", () => {
    const inciso: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio. El de mi abuela, que vive en Tucson, es el 15 de marzo.", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", inciso, "es");
    expect(r).toContain("El cumpleaños de tu abuela es el");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });

  it("suelo: el hecho simple con punto final sirve la plantilla byte a byte", () => {
    const simple: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi tío es el 3 de octubre.", category: "event" }],
    };
    expect(answerMemoryQuery("¿cuándo es el cumpleaños de mi tío?", simple, "es")).toBe(
      "El cumpleaños de tu tío es el domingo, 3 de octubre."
    );
  });

  it("la elipsis entre cláusulas cuenta como un solo corte (es)", () => {
    const elipsis: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio... el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", elipsis, "es");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });
});

// Cobertura medida de la adversaria de formas V (ataque 4): los
// separadores «!» y «?» reproducían el cruce de ADV-F4-C1 entero,
// porque sentenceBreaks no los conocía — sin conjunción el
// segmento volvía a ser el hecho entero con su primera fecha.
// «!» es forma real de dictado con énfasis; «?» dentro de un
// hecho guardado es forma rara pero posible. La cura es el mismo
// aparato: los dos signos cortan como el punto, con la guarda del
// inciso (el signo seguido de coma es pregunta entre paréntesis,
// no cierre de frase).
describe("FORMAS VI — el hecho con dos cumpleaños partido por «!» o «?» sirve el segmento de cada persona", () => {
  const esBang: MemoryQueryData = {
    people: [],
    facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio! El de mi abuela es el 15 de marzo.", category: "event" }],
  };
  const ptBang: MemoryQueryData = {
    people: [],
    facts: [{ content: "o aniversário do meu avô é 20 de junho! O da minha avó é 15 de março.", category: "event" }],
  };
  const enBang: MemoryQueryData = {
    people: [],
    facts: [{ content: "my grandfather's birthday is June 20! My grandmother's birthday is March 15.", category: "event" }],
  };

  it("«!» persona es/pt/en: cada pregunta sirve SU fecha", () => {
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", esBang, "es");
    expect(abuela).toBe("El cumpleaños de tu abuela es el lunes, 15 de marzo.");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", esBang, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", ptBang, "pt");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
    const gm = answerMemoryQuery("when is my grandmother's birthday?", enBang, "en");
    expect(gm).toContain("March 15");
    expect(gm).not.toContain("June 20");
  });

  it("«?» persona es: la abuela sirve SU 15 de marzo", () => {
    const esQ: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio? El de mi abuela es el 15 de marzo.", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", esQ, "es");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });

  it("«!» asiento propio es/pt/en: mi fecha, no la de la abuela", () => {
    const selfEs: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela es el 15 de marzo! Mi cumpleaños es el 5 de mayo.", category: "event" }],
    };
    const rEs = answerMemoryQuery("¿cuándo es mi cumpleaños?", selfEs, "es");
    expect(rEs).toContain("5 de mayo");
    expect(rEs).not.toContain("15 de marzo");
    const selfPt: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário da minha avó é 15 de março! O meu aniversário é 5 de maio.", category: "event" }],
    };
    const rPt = answerMemoryQuery("quando é o meu aniversário?", selfPt, "pt");
    expect(rPt).toContain("5 de maio");
    expect(rPt).not.toContain("15 de março");
    const selfEn: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandmother's birthday is March 15! My birthday is May 5.", category: "event" }],
    };
    const rEn = answerMemoryQuery("when is my birthday?", selfEn, "en");
    expect(rEn).toContain("May 5");
    expect(rEn).not.toContain("March 15");
  });

  it("«?» asiento propio es: mi 5 de mayo, no el 15 de marzo", () => {
    const selfQ: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela es el 15 de marzo? Mi cumpleaños es el 5 de mayo.", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es mi cumpleaños?", selfQ, "es");
    expect(r).toContain("5 de mayo");
    expect(r).not.toContain("15 de marzo");
  });

  it("la corrida de signos («?!») es un solo corte (es)", () => {
    const corrida: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio?! El de mi abuela es el 15 de marzo.", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", corrida, "es");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });

  it("suelo: la pregunta entre paréntesis («¿sabes?») no parte la cláusula y su fecha se sirve", () => {
    const combinado: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio. El de mi abuela, ¿sabes?, es el 15 de marzo.", category: "event" }],
    };
    const rComb = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", combinado, "es");
    expect(rComb).toContain("El cumpleaños de tu abuela es el");
    expect(rComb).toContain("15 de marzo");
    expect(rComb).not.toContain("20 de junio");
    const solo: MemoryQueryData = {
      people: [],
      facts: [{ content: "me contó que el cumpleaños de mi abuela, ¿sabes?, es el 15 de marzo", category: "event" }],
    };
    const rSolo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", solo, "es");
    expect(rSolo).toContain("El cumpleaños de tu abuela es el");
    expect(rSolo).toContain("15 de marzo");
  });

  it("suelo: la pregunta guardada como hecho entero se cita, sin fecha inventada", () => {
    const pregunta: MemoryQueryData = {
      people: [],
      facts: [{ content: "¿cuándo es el cumpleaños de mi abuela?", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", pregunta, "es");
    expect(r).toContain("Según lo que me contaste");
    expect(r).not.toContain("20 de junio");
    expect(r).not.toContain("15 de marzo");
  });
});

// ADV-F6-C1 (adversaria de formas VI · MEDIA-BAJA): la guarda del
// inciso de FORMAS VI (signo seguido de coma no corta) apagaba
// también el separador de frase real con la coma PEGADA al signo y
// sin conjunción tras ella («…es el 20 de junio!, el de mi abuela
// es el 15 de marzo»): sin corte, el segmento volvía a ser el hecho
// entero y la plantilla afirmaba la fecha ajena, en los dos
// asientos y las tres lenguas. La guarda exige ahora la FORMA del
// inciso: el tramo de cláusula que el signo cerraría no trae fecha
// ya servida (en el inciso la fecha va siempre después del signo).
// Suelos: el inciso con apertura («¿sabes?,») y el inciso en sin
// apertura («you know?,») siguen sirviendo por plantilla, también
// en la segunda cláusula tras conjunción.
describe("ADV-F6-C1 — el separador con la coma pegada al signo corta; el inciso sigue protegido", () => {
  it("persona es/pt/en con «!»,: cada pregunta sirve SU fecha", () => {
    const es: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio!, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    expect(answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", es, "es")).toBe(
      "El cumpleaños de tu abuela es el lunes, 15 de marzo."
    );
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", es, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
    const pt: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário do meu avô é 20 de junho!, o da minha avó é 15 de março", category: "event" }],
    };
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", pt, "pt");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
    const en: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandfather's birthday is June 20!, my grandmother's birthday is March 15", category: "event" }],
    };
    const gm = answerMemoryQuery("when is my grandmother's birthday?", en, "en");
    expect(gm).toContain("March 15");
    expect(gm).not.toContain("June 20");
  });

  it("persona es con «?»,: la abuela sirve SU 15 de marzo", () => {
    const es: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio?, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", es, "es");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });

  it("asiento propio es/pt/en con «!»,: mi fecha, no la de la abuela", () => {
    const selfEs: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela es el 15 de marzo!, mi cumpleaños es el 5 de mayo", category: "event" }],
    };
    expect(answerMemoryQuery("¿cuándo es mi cumpleaños?", selfEs, "es")).toBe(
      "Tu cumpleaños es el miércoles, 5 de mayo."
    );
    const selfPt: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário da minha avó é 15 de março!, o meu aniversário é 5 de maio", category: "event" }],
    };
    const rPt = answerMemoryQuery("quando é o meu aniversário?", selfPt, "pt");
    expect(rPt).toContain("5 de maio");
    expect(rPt).not.toContain("15 de março");
    const selfEn: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandmother's birthday is March 15!, my birthday is May 5", category: "event" }],
    };
    const rEn = answerMemoryQuery("when is my birthday?", selfEn, "en");
    expect(rEn).toContain("May 5");
    expect(rEn).not.toContain("March 15");
  });

  it("la «¡» que abre la frase no protege el separador con coma pegada", () => {
    const es: MemoryQueryData = {
      people: [],
      facts: [{ content: "¡El cumpleaños de mi abuelo es el 20 de junio!, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", es, "es");
    expect(r).toContain("15 de marzo");
    expect(r).not.toContain("20 de junio");
  });

  it("suelo: el inciso con apertura convive con un separador real en el mismo hecho", () => {
    const f: MemoryQueryData = {
      people: [],
      facts: [{ content: "me contó que el cumpleaños de mi abuela, ¿sabes?, es el 15 de marzo! El de mi abuelo es el 20 de junio.", category: "event" }],
    };
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", f, "es");
    expect(abuela).toContain("El cumpleaños de tu abuela es el");
    expect(abuela).toContain("15 de marzo");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", f, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("suelo: el inciso en sin apertura («you know?,») sirve por plantilla, también tras conjunción", () => {
    const solo: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandmother's birthday, you know?, is March 15", category: "event" }],
    };
    const rSolo = answerMemoryQuery("when is my grandmother's birthday?", solo, "en");
    expect(rSolo).toContain("birthday is on");
    expect(rSolo).toContain("March 15");
    const segunda: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandfather's birthday is June 20 and my grandmother's birthday, you know?, is March 15", category: "event" }],
    };
    const rSeg = answerMemoryQuery("when is my grandmother's birthday?", segunda, "en");
    expect(rSeg).toContain("birthday is on");
    expect(rSeg).toContain("March 15");
    expect(rSeg).not.toContain("June 20");
  });

  it("suelo: el inciso pt sin apertura en la segunda cláusula («sabes?,») sirve su fecha", () => {
    const pt: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário do meu avô é 20 de junho e o da minha avó, sabes?, é 15 de março", category: "event" }],
    };
    const r = answerMemoryQuery("quando é o aniversário da minha avó?", pt, "pt");
    expect(r).toContain("15 de março");
    expect(r).not.toContain("20 de junho");
  });
});

// PC-1 (pre-censo de la puerta de barrido, 2026-11-02 · cargo
// confirmado que detiene la cadena): el hecho combinado separado
// SOLO POR COMAS — sin signo, sin punto, sin conjunción — servía
// la fecha de la primera cláusula con fecha a la segunda persona,
// en los dos asientos y las tres lenguas (cinco desenlaces
// cruzados medidos por el pre-censo sobre 82a121c). La
// segmentación por conjunciones y por frase de las formas III–VI
// no desenlaza la coma, y la paráfrasis de la frontera F-5
// («cita honesta, nunca la fecha ajena») quedó refutada por la
// medida: la plantilla AFIRMABA la fecha ajena. La cura no
// convierte la coma en corte — su oficio de inciso es suelo
// asentado de ADV-F3-C1 —: dentro del segmento, el subtramo de
// comas que contiene el ancla manda si trae SU fecha
// (commaSubSlice); sin fecha en su subtramo, el segmento entero
// sigue mandando, y con él la frontera F-1, fixturada abajo en
// su desenlace asentado para que nadie la «cure» de paso.
describe("PC-1 — el hecho con dos cumpleaños separado solo por comas sirve la fecha de cada persona", () => {
  const esComas: MemoryQueryData = {
    people: [],
    facts: [{ content: "El cumpleaños de mi abuelo es el 20 de junio, el de mi abuela es el 15 de marzo", category: "event" }],
  };
  const ptComas: MemoryQueryData = {
    people: [],
    facts: [{ content: "O aniversário do meu avô é 20 de junho, o da minha avó é 15 de março", category: "event" }],
  };
  const enComas: MemoryQueryData = {
    people: [],
    facts: [{ content: "My grandfather's birthday is June 20, my grandmother's birthday is March 15", category: "event" }],
  };

  it("es persona: la abuela sirve SU 15 de marzo; el abuelo, su 20 de junio ya no solo por posición", () => {
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", esComas, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", esComas, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("pt persona: a avó serve o SEU 15 de março; o avô, o seu 20 de junho", () => {
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", ptComas, "pt");
    expect(ava).toContain("sua avó");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
    const avo = answerMemoryQuery("quando é o aniversário do meu avô?", ptComas, "pt");
    expect(avo).toContain("seu avô");
    expect(avo).toContain("20 de junho");
    expect(avo).not.toContain("15 de março");
  });

  it("en persona: grandmother serves HER March 15; grandfather, his June 20", () => {
    const gm = answerMemoryQuery("when is my grandmother's birthday?", enComas, "en");
    expect(gm).toContain("March 15");
    expect(gm).not.toContain("June 20");
    const gf = answerMemoryQuery("when is my grandfather's birthday?", enComas, "en");
    expect(gf).toContain("June 20");
    expect(gf).not.toContain("March 15");
  });

  it("es asiento propio invertido: mi fecha es el 3 de mayo, no el 15 de marzo de la abuela", () => {
    const selfInv: MemoryQueryData = {
      people: [],
      facts: [{ content: "El cumpleaños de mi abuela es el 15 de marzo, mi cumpleaños es el 3 de mayo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es mi cumpleaños?", selfInv, "es");
    expect(r).toContain("3 de mayo");
    expect(r).not.toContain("15 de marzo");
  });

  it("pt/en asiento propio por comas: mi fecha, no la de la abuela", () => {
    const ptSelf: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário da minha avó é 15 de março, o meu aniversário é 5 de maio", category: "event" }],
    };
    const rPt = answerMemoryQuery("quando é o meu aniversário?", ptSelf, "pt");
    expect(rPt).toContain("5 de maio");
    expect(rPt).not.toContain("15 de março");
    const enSelf: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandmother's birthday is March 15, my birthday is May 5", category: "event" }],
    };
    const rEn = answerMemoryQuery("when is my birthday?", enSelf, "en");
    expect(rEn).toContain("May 5");
    expect(rEn).not.toContain("March 15");
  });

  it("cadena de tres cláusulas por comas: cada asiento sirve SU fecha", () => {
    const tres: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo es el 20 de junio, el de mi abuela es el 15 de marzo, mi cumpleaños es el 3 de mayo", category: "event" }],
    };
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", tres, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const propio = answerMemoryQuery("¿cuándo es mi cumpleaños?", tres, "es");
    expect(propio).toContain("3 de mayo");
    expect(propio).not.toContain("15 de marzo");
    expect(propio).not.toContain("20 de junio");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", tres, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("el ancla por nombre ata igual entre comas: Marta y Rosa", () => {
    const byName: MemoryQueryData = {
      people: [
        { name: "Marta", relationship: "mamá" },
        { name: "Rosa", relationship: "tía" },
      ],
      facts: [{ content: "el cumpleaños de Marta es el 15 de marzo, el de Rosa es el 20 de junio", category: "event" }],
    };
    const mama = answerMemoryQuery("¿cuándo es el cumpleaños de mi mamá?", byName, "es");
    expect(mama).toContain("15 de marzo");
    expect(mama).not.toContain("20 de junio");
    const tia = answerMemoryQuery("¿cuándo es el cumpleaños de mi tía?", byName, "es");
    expect(tia).toContain("20 de junio");
    expect(tia).not.toContain("15 de marzo");
  });

  it("suelo: el inciso con decimal de coma («3,5») no parte la cláusula ni deja el ancla sin fecha", () => {
    const inciso: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela, que sacó 3,5 en el examen, es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", inciso, "es");
    expect(r).toContain("El cumpleaños de tu abuela es el");
    expect(r).toContain("15 de marzo");
  });

  it("frontera asentada F-1 (ADV-F7-C1), NO es este cargo: la primera cláusula sin fecha cerrada por signo con coma pegada sigue sirviendo la fecha de la segunda", () => {
    const frontera: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo!, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const r = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", frontera, "es");
    expect(r).toContain("15 de marzo");
  });
});

// ADV-PC1-C1 (adversaria de PC-1, 2026-11-02 · cargo numerado
// para la pasada): la MENCION PREVIA sin fecha captura el ancla.
// Si la persona preguntada aparece mencionada antes en el hecho
// — un inciso o un apositivo dentro de la cláusula de otro, o
// una cláusula previa unida por comas — el asiento anclaba en
// esa primera mención y commaSubSlice nunca recibía el tramo
// bueno: la cláusula propia, íntegra en un solo tramo de comas
// y CON su fecha, quedaba sin servir, y el cruce de PC-1
// sobrevivía entero (medido por la adversaria en es/pt/en,
// byte a byte el desenlace de la base 82a121c: no es regresión
// de PC-1, es la ocurrencia elegida). NO comparte la condición
// de F-1: aquí la cláusula preguntada SÍ trae su fecha en su
// tramo. La cura vive en la selección de la ocurrencia: entre
// las menciones del ancla manda la primera cuyo subtramo de
// comas trae fecha extraíble (la vara de extractDateISO, la de
// clauseServesDateBefore y commaSubSlice); si ninguna la trae,
// la primera mención, byte a byte como hasta hoy — por eso los
// controles por conjunción y por punto de abajo degradan a la
// misma cita honesta de siempre: su cláusula propia no va en
// un tramo de comas y este cargo no los toca.
describe("ADV-PC1-C1 — la mención previa sin fecha no captura el ancla: manda la ocurrencia cuyo tramo de comas trae su fecha", () => {
  it("es apositivo: «el esposo de mi abuela» dentro de la cláusula del abuelo no captura; la abuela sirve SU 15 de marzo y el dueño del apositivo conserva su 20 de junio", () => {
    const apositivo: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo, el esposo de mi abuela, es el 20 de junio, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", apositivo, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", apositivo, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("es espejo del apositivo: «la esposa de mi abuelo» primero; el abuelo sirve SU 20 de junio y la abuela conserva su 15 de marzo", () => {
    const espejo: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuela, la esposa de mi abuelo, es el 15 de marzo, el de mi abuelo es el 20 de junio", category: "event" }],
    };
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", espejo, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", espejo, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
  });

  it("es inciso en la cláusula ajena: «el favorito de mi abuela» no captura; la abuela sirve SU 15 de marzo", () => {
    const inciso: MemoryQueryData = {
      people: [],
      facts: [{ content: "el cumpleaños de mi abuelo, el favorito de mi abuela, es el 20 de junio, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", inciso, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", inciso, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("es cláusula previa por comas: «la casa de mi abuela es grande» no captura; la abuela sirve SU 15 de marzo", () => {
    const previa: MemoryQueryData = {
      people: [],
      facts: [{ content: "la casa de mi abuela es grande, el cumpleaños de mi abuelo es el 20 de junio, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", previa, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
    const abuelo = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuelo?", previa, "es");
    expect(abuelo).toContain("20 de junio");
    expect(abuelo).not.toContain("15 de marzo");
  });

  it("es mixta: la mención previa por comas no captura aunque la cláusula propia vaya unida por conjunción", () => {
    const mixta: MemoryQueryData = {
      people: [],
      facts: [{ content: "la casa de mi abuela es grande, el cumpleaños de mi abuelo es el 20 de junio y el de mi abuela es el 15 de marzo", category: "event" }],
    };
    const abuela = answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", mixta, "es");
    expect(abuela).toContain("15 de marzo");
    expect(abuela).not.toContain("20 de junio");
  });

  it("pt inciso: «o favorito da minha avó» não captura; a avó serve o SEU 15 de março", () => {
    const incisoPt: MemoryQueryData = {
      people: [],
      facts: [{ content: "o aniversário do meu avô, o favorito da minha avó, é 20 de junho, o da minha avó é 15 de março", category: "event" }],
    };
    const ava = answerMemoryQuery("quando é o aniversário da minha avó?", incisoPt, "pt");
    expect(ava).toContain("15 de março");
    expect(ava).not.toContain("20 de junho");
    const avo = answerMemoryQuery("quando é o aniversário do meu avô?", incisoPt, "pt");
    expect(avo).toContain("20 de junho");
    expect(avo).not.toContain("15 de março");
  });

  it("en inciso: «my grandmother's favorite» does not capture; grandmother serves HER March 15", () => {
    const incisoEn: MemoryQueryData = {
      people: [],
      facts: [{ content: "my grandfather's birthday, my grandmother's favorite, is June 20, my grandmother's birthday is March 15", category: "event" }],
    };
    const gm = answerMemoryQuery("when is my grandmother's birthday?", incisoEn, "en");
    expect(gm).toContain("March 15");
    expect(gm).not.toContain("June 20");
    const gf = answerMemoryQuery("when is my grandfather's birthday?", incisoEn, "en");
    expect(gf).toContain("June 20");
    expect(gf).not.toContain("March 15");
  });

  it("suelo: con la mención previa separada por conjunción o por punto, el desenlace sigue siendo la cita honesta del segmento equivocado, byte a byte", () => {
    const porConjuncion: MemoryQueryData = {
      people: [],
      facts: [{ content: "la casa de mi abuela es grande y el cumpleaños de mi abuelo es el 20 de junio y el de mi abuela es el 15 de marzo", category: "event" }],
    };
    expect(answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", porConjuncion, "es")).toBe(
      "Según lo que me contaste: «la casa de mi abuela es grande»."
    );
    const porPunto: MemoryQueryData = {
      people: [],
      facts: [{ content: "la casa de mi abuela es grande. El cumpleaños de mi abuelo es el 20 de junio, el de mi abuela es el 15 de marzo", category: "event" }],
    };
    expect(answerMemoryQuery("¿cuándo es el cumpleaños de mi abuela?", porPunto, "es")).toBe(
      "Según lo que me contaste: «la casa de mi abuela es grande»."
    );
  });
});

// B1+B2 (barrido «revisa todo», clase 1 · MEDIA): SELF se quedó sin
// la forma que G-M1-R1 dio a REL — «¿cuál es mi nombre?» y «what is
// my name?» (sin contraer) caían al modelo teniendo el hecho
// guardado. Sondas MQ15/MQ38/IN01 y MQ17/MQ39; suelo MQ14/MQ16 (las
// canónicas «¿cómo me llamo?» / «what's my name?»).
describe("B1+B2 — SELF: «cuál es mi nombre» es y «what is my name» en", () => {
  const ME: MemoryQueryData = {
    facts: [{ content: "Me llamo Ruben", category: "general" }],
    people: [],
  };

  it("la forma es sirve el nombre y la puerta la reconoce (MQ15/MQ38)", () => {
    expect(answerMemoryQuery("¿cuál es mi nombre?", ME, "es")).toBe("Te llamas Ruben.");
    expect(isMemoryStyleQuery("¿cuál es mi nombre?")).toBe(true);
    expect(answerMemoryQuery("cual es mi nombre", ME, "es")).toBe("Te llamas Ruben.");
  });

  it("la forma en sin contraer sirve el nombre y la puerta la reconoce (MQ17/MQ39)", () => {
    expect(answerMemoryQuery("what is my name?", ME, "en")).toBe("Your name is Ruben.");
    expect(isMemoryStyleQuery("what is my name?")).toBe(true);
  });

  it("suelo: las canónicas no se mueven y sin el dato la respuesta es la honesta", () => {
    expect(answerMemoryQuery("¿cómo me llamo?", ME, "es")).toBe("Te llamas Ruben.");
    expect(answerMemoryQuery("what's my name?", ME, "en")).toBe("Your name is Ruben.");
    const empty: MemoryQueryData = { facts: [], people: [] };
    expect(answerMemoryQuery("¿cuál es mi nombre?", empty, "es")).toContain("No lo encuentro en lo que me has contado");
    expect(answerMemoryQuery("what is my name?", empty, "en")).toContain("I can't find that in what you've told me");
  });
});

// B3+B10 (barrido «revisa todo», clase 1 · MEDIA/MENOR, una tanda):
// B3 — las formas clásicas pt de REL_NAME y BDAY_PERSON solo admitían
// «minha»: «meu pai» quedaba huérfano (MQ10: notKnown con la ficha;
// MQ23: el cumpleaños caía a la cita literal en vez de la plantilla;
// R2-17). B10 = ADV-GM1-C1 — la plantilla pt personName usaba el
// posesivo invariante «Sua»: «qual é o nome do meu pai?» servía
// «Sua pai se chama Luís.» (MQ11, verbatim de la adversaria), y el
// mismo «sua» dormía en la plantilla de cumpleaños, inalcanzable
// hasta que B3 abriera los parentescos masculinos: por eso van
// juntos. Suelo MQ12 («Sua mãe») y el cumpleaños femenino.
describe("B3+B10 — «meu» en las formas clásicas pt y posesivo según el parentesco", () => {
  const PAI: MemoryQueryData = { facts: [], people: [{ name: "Luís", relationship: "pai" }] };
  const MAE: MemoryQueryData = { facts: [], people: [{ name: "Maria", relationship: "mãe" }] };

  it("REL clásico con «meu»: sirve la ficha (MQ10) y con el posesivo que toca (MQ11)", () => {
    expect(answerMemoryQuery("como se chama meu pai?", PAI, "pt")).toBe("Seu pai se chama Luís.");
    expect(answerMemoryQuery("qual é o nome do meu pai?", PAI, "pt")).toBe("Seu pai se chama Luís.");
    expect(isMemoryStyleQuery("como se chama meu pai?")).toBe(true);
  });

  it("BDAY con «meu»: la plantilla de cumpleaños, no la cita literal (MQ23)", () => {
    const fact: MemoryQueryData = {
      facts: [{ content: "o aniversário do meu pai é 15 de março", category: "event" }],
      people: [],
    };
    const r = answerMemoryQuery("quando é o aniversário do meu pai?", fact, "pt");
    expect(r).toContain("O aniversário de seu pai é na segunda-feira, 15 de março.");
    expect(r).toContain("15 de março");
    expect(isMemoryStyleQuery("quando é o aniversário do meu pai?")).toBe(true);
  });

  it("el abuelo también: «Seu avô» por la forma acentuada", () => {
    const avo: MemoryQueryData = { facts: [], people: [{ name: "José", relationship: "avô" }] };
    expect(answerMemoryQuery("qual é o nome do meu avô?", avo, "pt")).toBe("Seu avô se chama José.");
  });

  it("suelo: lo femenino no se mueve (MQ12 y el cumpleaños con «minha»)", () => {
    expect(answerMemoryQuery("qual é o nome da minha mãe?", MAE, "pt")).toBe("Sua mãe se chama Maria.");
    expect(answerMemoryQuery("como se chama minha mãe?", MAE, "pt")).toBe("Sua mãe se chama Maria.");
    const fact: MemoryQueryData = {
      facts: [{ content: "o aniversário da minha mãe é 3 de maio", category: "event" }],
      people: [],
    };
    const maeBday = answerMemoryQuery("quando é o aniversário da minha mãe?", fact, "pt");
    expect(maeBday).toContain("O aniversário de sua mãe é na segunda-feira, 3 de maio.");
    expect(maeBday).toContain("3 de maio");
  });
});

// B4 (barrido «revisa todo», clase 1 · MEDIA-BAJA): las formas
// clásicas de REL_NAME no traían cola de cortesía — solo los
// patrones nuevos de G-M1-R1 — y el dictado con «por favor» /
// «please» es habla común en los tres idiomas. Sondas MQ03/MQ08/
// MQ13: con el nombre solo como ficha, las tres daban notKnown.
describe("B4 — colas de cortesía en las formas clásicas de REL_NAME (es/en/pt)", () => {
  const CARDS: MemoryQueryData = {
    facts: [],
    people: [
      { name: "Ana", relationship: "mamá" },
      { name: "Luis", relationship: "papá" },
      { name: "Maria", relationship: "mãe" },
    ],
  };

  it("es: «¿cómo se llama mi mamá, por favor?» sirve la ficha (MQ03)", () => {
    expect(answerMemoryQuery("¿cómo se llama mi mamá, por favor?", CARDS, "es")).toBe("Tu mamá se llama Ana.");
    expect(isMemoryStyleQuery("¿cómo se llama mi mamá, por favor?")).toBe(true);
  });

  it("en: «what's my dad's name, please?» sirve la ficha (MQ08)", () => {
    expect(answerMemoryQuery("what's my dad's name, please?", CARDS, "en")).toBe("Your dad's name is Luis.");
    expect(isMemoryStyleQuery("what's my dad's name, please?")).toBe(true);
  });

  it("pt: «como se chama minha mãe, por favor?» sirve la ficha (MQ13)", () => {
    expect(answerMemoryQuery("como se chama minha mãe, por favor?", CARDS, "pt")).toBe("Sua mãe se chama Maria.");
    expect(isMemoryStyleQuery("como se chama minha mãe, por favor?")).toBe(true);
  });

  it("suelo: las formas sin cortesía no se mueven", () => {
    expect(answerMemoryQuery("¿cómo se llama mi mamá?", CARDS, "es")).toBe("Tu mamá se llama Ana.");
    expect(answerMemoryQuery("what's my dad's name?", CARDS, "en")).toBe("Your dad's name is Luis.");
    expect(answerMemoryQuery("como se chama minha mãe?", CARDS, "pt")).toBe("Sua mãe se chama Maria.");
  });
});

// B7 (barrido «revisa todo», clase 1 · MEDIA-BAJA): ABOUT_ME pt solo
// traía «sabe» — «o que você lembra sobre mim?» y «o que você
// guardou sobre mim?» daban NULL (MQ29/MQ30), ni siquiera el
// notKnown: salían de la ruta de memoria y caían al modelo. En en,
// «what do you have saved about me?» tampoco existía (MQ27). Suelo
// MQ25/MQ26/MQ28 (las canónicas ×3 listan lo guardado).
describe("B7 — ABOUT_ME: pt lembra/guardou/salvou y en have saved/stored", () => {
  it("pt: «lembra» y «guardou» listan lo guardado (MQ29/MQ30)", () => {
    const lembra = answerMemoryQuery("o que você lembra sobre mim?", MEM, "pt");
    expect(lembra).not.toBeNull();
    expect(lembra).toContain("Marta");
    const guardou = answerMemoryQuery("o que você guardou sobre mim?", MEM, "pt");
    expect(guardou).not.toBeNull();
    expect(guardou).toContain("Toyota");
    expect(isMemoryStyleQuery("o que você lembra sobre mim?")).toBe(true);
    expect(isMemoryStyleQuery("o que você guardou sobre mim?")).toBe(true);
  });

  it("en: «what do you have saved about me?» lista lo guardado (MQ27)", () => {
    const r = answerMemoryQuery("what do you have saved about me?", MEM, "en");
    expect(r).not.toBeNull();
    expect(r).toContain("Marta");
    expect(isMemoryStyleQuery("what do you have saved about me?")).toBe(true);
  });

  it("suelo: las canónicas de los tres idiomas no se mueven", () => {
    expect(answerMemoryQuery("¿qué sabes de mí?", MEM, "es")).toContain("Marta");
    expect(answerMemoryQuery("what do you know about me?", MEM, "en")).toContain("Marta");
    expect(answerMemoryQuery("o que você sabe sobre mim?", MEM, "pt")).toContain("Marta");
  });
});

// B5+B6 (barrido «revisa todo», clase 1 · BAJA): dos formas en que
// faltaban en su familia — REL «what is my dad called?» (MQ07:
// notKnown con la ficha) y BDAY «when's my mom's birthday?»
// contraído (MQ21: el patrón exigía «when is»). Suelo MQ22 y la
// REL canónica en.
describe("B5+B6 — REL en «called» y BDAY en «when's»", () => {
  const DAD: MemoryQueryData = { facts: [], people: [{ name: "Luis", relationship: "papá" }] };
  const BDAY: MemoryQueryData = {
    facts: [{ content: "el cumpleaños de mi mamá es el 15 de marzo", category: "event" }],
    people: [],
  };

  it("«what is my dad called?» y su contraída sirven la ficha (MQ07)", () => {
    expect(answerMemoryQuery("what is my dad called?", DAD, "en")).toBe("Your dad's name is Luis.");
    expect(answerMemoryQuery("what's my dad called?", DAD, "en")).toBe("Your dad's name is Luis.");
    expect(isMemoryStyleQuery("what is my dad called?")).toBe(true);
  });

  it("«when's my mom's birthday?» sirve la plantilla (MQ21)", () => {
    const r = answerMemoryQuery("when's my mom's birthday?", BDAY, "en");
    expect(r).toContain("March 15");
    expect(isMemoryStyleQuery("when's my mom's birthday?")).toBe(true);
  });

  it("suelo: «when is…» y la REL canónica no se mueven (MQ22)", () => {
    expect(answerMemoryQuery("when is my mom's birthday?", BDAY, "en")).toContain("March 15");
    expect(answerMemoryQuery("what's my dad's name?", DAD, "en")).toBe("Your dad's name is Luis.");
  });
});

describe("auditoría de la 0.1.70: «como se chama o meu…»", () => {
  const mem = (rel: string, name: string) => ({ facts: [], people: [{ name, relationship: rel }] });
  it("el artículo masculino sirve la ficha guardada, con el posesivo concordado", () => {
    expect(answerMemoryQuery("Como se chama o meu pai?", mem("pai", "Carlos"), "pt")).toBe("Seu pai se chama Carlos.");
    expect(answerMemoryQuery("Como se chama o meu irmão?", mem("irmão", "Pedro"), "pt")).toBe("Seu irmão se chama Pedro.");
    expect(answerMemoryQuery("Como se chama o meu avô?", mem("avô", "Zé"), "pt")).toBe("Seu avô se chama Zé.");
  });
  it("las formas que ya servían siguen igual", () => {
    expect(answerMemoryQuery("Como se chama a minha mãe?", mem("mãe", "Marta"), "pt")).toBe("Sua mãe se chama Marta.");
    expect(answerMemoryQuery("Como se chama meu pai?", mem("pai", "Carlos"), "pt")).toBe("Seu pai se chama Carlos.");
  });
});

// Auditoría de la 0.1.70, punto 5a: el hecho combinado que nombra
// el cumpleaños propio con el pronombre posesivo («el mío», «mine»,
// «o meu») respondía «no me lo has contado». Pares: la forma curada
// en las tres lenguas, y la fecha ajena nunca servida como propia.
describe("auditoría de la 0.1.70: «el mío» / «mine» / «o meu» en el hecho combinado", () => {
  const one = (content: string): MemoryQueryData => ({ facts: [{ content, category: "event" }], people: [] });

  it("sirve la fecha de la cláusula del pronombre, en es/en/pt", () => {
    expect(answerMemoryQuery("¿Cuándo es mi cumpleaños?", one("El cumpleaños de mi abuela es el 15 de marzo y el mío es el 3 de mayo"), "es")).toContain("3 de mayo");
    expect(answerMemoryQuery("¿Cuándo es mi cumpleaños?", one("El cumpleaños de mi abuela es el 15 de marzo, el mío es el 3 de mayo"), "es")).toContain("3 de mayo");
    expect(answerMemoryQuery("¿Cuándo es mi cumpleaños?", one("El mío es el 3 de mayo y el cumpleaños de mi abuela es el 15 de marzo"), "es")).toContain("3 de mayo");
    expect(answerMemoryQuery("when is my birthday?", one("My grandmother's birthday is March 15 and mine is May 3"), "en")).toContain("May 3");
    expect(answerMemoryQuery("quando é o meu aniversário?", one("O aniversário da minha avó é dia 15 de março e o meu é dia 3 de maio"), "pt")).toContain("3 de maio");
  });

  it("nunca sirve la fecha de otra persona como propia", () => {
    const cases: [string, string, "es" | "en" | "pt"][] = [
      ["¿Cuándo es mi cumpleaños?", "El cumpleaños de mi abuela es el 15 de marzo y el mío no lo recuerdo", "es"],
      ["¿Cuándo es mi cumpleaños?", "El cumpleaños de mi abuela es el 15 de marzo", "es"],
      ["when is my birthday?", "My grandmother's birthday is March 15, and her cake was bigger than mine", "en"],
      ["quando é o meu aniversário?", "O aniversário do meu pai é dia 15 de março", "pt"],
      ["quando é o meu aniversário?", "O aniversário da minha avó é dia 15 de março e o meu pai faz anos a 3 de maio", "pt"],
    ];
    for (const [q, fact, lang] of cases) {
      const a = answerMemoryQuery(q, one(fact), lang);
      expect(a).not.toMatch(/15 de mar|March 15/);
      expect(a).toBe(answerMemoryQuery(q, { facts: [], people: [] }, lang));
    }
  });

  it("la pregunta por la otra persona sigue sirviendo su fecha", () => {
    expect(answerMemoryQuery("¿Cuándo es el cumpleaños de mi abuela?", one("El cumpleaños de mi abuela es el 15 de marzo y el mío es el 3 de mayo"), "es")).toContain("15 de marzo");
  });
});

// Barrido 0.1.96, clase 1: en pt faltaba el marco «de mim» (en es,
// «(de|sobre) mí»). Y la forma de sí/no, «você lembra de mim?», no tenía
// gemela en ningún idioma: se añade en los tres para no abrir otra
// divergencia.
describe("C1-H2: «de mim» en portugués y la pregunta de sí/no en los tres idiomas", () => {
  it("las sondas del barrido listan lo guardado", () => {
    for (const q of ["o que você lembra de mim?", "o que você se lembra de mim?", "você lembra de mim?"]) {
      const r = answerMemoryQuery(q, MEM, "pt");
      expect(r, q).not.toBeNull();
      expect(r, q).toContain("Marta");
      expect(isMemoryStyleQuery(q), q).toBe(true);
    }
  });

  it("las que ya entraban siguen entrando", () => {
    for (const [q, lang] of [
      ["o que você lembra sobre mim?", "pt"],
      ["¿qué recuerdas de mí?", "es"],
      ["what do you remember about me?", "en"],
    ] as const) {
      expect(answerMemoryQuery(q, MEM, lang), q).toContain("Marta");
    }
  });

  it("paridad: «¿te acuerdas de mí?» y «do you remember me?»", () => {
    expect(answerMemoryQuery("¿te acuerdas de mí?", MEM, "es")).toContain("Marta");
    expect(answerMemoryQuery("do you remember me?", MEM, "en")).toContain("Marta");
    expect(isMemoryStyleQuery("¿te acuerdas de mí?")).toBe(true);
    expect(isMemoryStyleQuery("do you remember me?")).toBe(true);
  });

  it("sin abrir la ruta a otra cosa: un tercero o una cosa no es «de mim»", () => {
    expect(isMemoryStyleQuery("você lembra do filme?")).toBe(false);
    expect(isMemoryStyleQuery("do you remember the movie?")).toBe(false);
  });
});

// Tablet emulada, 2026-12-22: en el teléfono casi nadie escribe los signos de
// pregunta, y sin ellos lo guardado no se miraba: contestaba el modelo.
describe("la pregunta sin signos encuentra lo guardado", () => {
  const saved: MemoryQueryData = {
    facts: ["Mi color favorito es el verde", "Vivo en Valencia", "Meu carro é um Gol prata", "I parked my bike on level 3"].map((content) => ({ content, category: "general" })),
    people: [{ name: "Ana", relationship: "hermana" }],
  };

  it.each([
    ["quien es mi hermana", "es", "Ana"],
    ["¿quién es mi hermana?", "es", "Ana"],
    ["y quien es mi hermana por favor", "es", "Ana"],
    ["who is my sister", "en", "Ana"],
    ["who's my sister?", "en", "Ana"],
    ["quem é minha irmã", "pt", "Ana"],
    ["quem é a minha irmã?", "pt", "Ana"],
    ["cual es mi color favorito", "es", "verde"],
    ["donde vivo", "es", "Valencia"],
    ["where is my bike", "en", "level 3"],
    ["qual é o meu carro", "pt", "Gol prata"],
  ] as const)("«%s»", (q, lang, has) => {
    expect(isMemoryStyleQuery(q) || (isGenericMemoryQuestionShape(q) && memoryGateHit(q, saved))).toBe(true);
    expect(answerMemoryQuery(q, saved, lang)).toContain(has);
  });

  it("si no lo sabe, lo dice; y lo que no pregunta sigue su camino", () => {
    expect(answerMemoryQuery("quien es mi jefe", saved, "es")).toContain("No lo encuentro");
    for (const s of ["mi color favorito es el rojo", "vivo en Lima desde enero", "cuando vivo solo en otra ciudad cocino mucho más que en casa de mis padres", "as I said my car is new"]) expect(asksSomething(s), s).toBe(false);
    for (const s of ["qué hago si me quemo la mano", "¿qué hago si me quemo la mano?", "what should I do if I burn my hand", "o que eu faço se queimar a minha mão"]) expect(isGenericMemoryQuestionShape(s), s).toBe(false);
    expect(isGenericMemoryQuestionShape("¿qué tengo que hacer mañana?")).toBe(true);
    for (const s of ["quien es mi hermana la que vive en otra ciudad", "who is my neighbor according to the bible"]) expect(isMemoryStyleQuery(s), s).toBe(false);
  });
});

// Teléfono emulado, 2026-12-29: olvidado el color favorito, «whats my favorite
// color?» recitaba el artículo «Color» de la enciclopedia.
describe("lo que solo la persona sabe se contesta desde la memoria, esté o no", () => {
  const EMPTY = { facts: [], people: [] };
  it.each([
    ["¿cuál es mi color favorito?", "es"],
    ["cual es mi comida preferida", "es"],
    ["¿dónde vivo?", "es"],
    ["¿cuántos años tengo?", "es"],
    ["what's my favorite color?", "en"],
    ["whats my favorite color?", "en"],
    ["where do I live?", "en"],
    ["how old am I?", "en"],
    ["qual é a minha cor favorita?", "pt"],
    ["qual é meu filme preferido?", "pt"],
    ["onde eu moro?", "pt"],
  ] as const)("%s", (q, lang) => {
    expect(onlyYouKnow(q)).toBe(true);
    expect(answerMemoryQuery(q, EMPTY, lang)).toMatch(/No lo encuentro|I can't find|Não encontro/);
  });
  it.each(["¿cuál es el color favorito de Picasso?", "¿dónde vivo mejor, en la costa o en la sierra?", "what is my best option for a loan?"])("%s no", (q) => {
    expect(onlyYouKnow(q)).toBe(false);
  });
});
