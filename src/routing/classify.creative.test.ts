/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// 0.1.34 (prueba física, Tab A9+): el ejemplo «Cocina creativa» del
// carrusel buscaba en la enciclopedia offline y la respuesta quedaba en
// «[1] Quesadilla [2] Ginataang langka». Pedir ideas o un texto creativo
// no se busca: lo responde el modelo.
import { describe, expect, it } from "vitest";
import { classifyTask, isCreativeRequest, isRetrievalIrrelevant } from "./classify";

describe("peticiones creativas sin búsqueda offline", () => {
  it.each([
    "Tengo arroz, frijoles, cebolla, tomate y queso. ¿Qué puedo cocinar con esto? Dame 3 ideas con instrucciones.",
    "I have rice, beans, onion, tomato and cheese. What can I cook with this? Give me 3 ideas with instructions.",
    "Tenho arroz, feijão, cebola, tomate e queijo. O que posso cozinhar com isso? Dê-me 3 ideias com instruções.",
    "escribe un poema corto sobre el mar",
    "write me a story about a dragon",
    "me dá três ideias de presente",
  ])("%s", (q) => {
    expect(isRetrievalIrrelevant(classifyTask(q))).toBe(true);
  });

  it.each(["qué es la fotosíntesis", "dame información sobre Roma", "ideas de la ilustración francesa"])(
    "«%s» sigue buscando",
    (q) => {
      expect(isRetrievalIrrelevant(classifyTask(q))).toBe(false);
    },
  );
});

// 2026-10-30 (prueba física, Tab A9+): «Cuéntame un cuento largo sobre un
// zorro que vive en un faro» no casaba con ninguna forma creativa y el
// turno se iba a búsqueda; el acta importada por el propio usuario casó
// al 85 % y el verificador sustituyó el cuento por su extracto. La
// familia de «cuéntame» tiene que ser creativa — pero solo con el objeto
// creado detrás: el objeto manda, no el verbo.
describe("la familia de «cuéntame»: creativa solo con objeto creado", () => {
  it.each([
    "Cuéntame un cuento largo sobre un zorro que vive en un faro",
    "¿Me cuentas una historia de piratas?",
    "Cuéntanos una leyenda",
    "Nárrame un relato corto",
    "redacta un cuento sobre el invierno",
    "tell me a story about a dragon",
    "Conta-me um conto",
    "Conte uma história",
  ])("%s", (q) => {
    expect(isRetrievalIrrelevant(classifyTask(q))).toBe(true);
    expect(isCreativeRequest(q)).toBe(true);
  });

  it.each([
    // El objeto es un dato, no una creación: sigue yendo a datos.
    "cuéntame el número de emergencias de Chile",
    "Cuéntame el número de habitaciones del hotel",
    "dime el número de emergencias de Chile",
    "tell me the emergency number for Chile",
  ])("%s", (q) => {
    expect(isRetrievalIrrelevant(classifyTask(q))).toBe(false);
    expect(isCreativeRequest(q)).toBe(false);
  });
});

// Núcleo 3 · N-07: la petición creativa en forma cortés de pregunta.
// La familia «cuentas» ya entraba (2026-10-30) y el inglés cortés
// también (por subcadena); el hueco medido era es «me + verbo
// conjugado» fuera de cuentas y pt el infinitivo tras cortesía.
describe("N-07 · creativo cortés", () => {
  it.each([
    "¿Me escribes un poema sobre el mar?",
    "¿Me inventas una historia corta?",
    "¿Puedes escribirme un poema?",
    "¿Me puedes escribir un cuento?",
    "Podes escrever um poema sobre o mar?",
    // Controles que ya entraban y no se tocan:
    "¿Me cuentas un cuento de miedo?",
    "Can you write me a poem about the sea?",
    "Você me escreve um poema sobre o mar?",
  ])("%s", (q) => {
    expect(isCreativeRequest(q)).toBe(true);
  });

  it.each([
    // Negativas obligadas de la preparación: consulta de guía y
    // objeto que no es creación.
    "¿Me cuentas el número de emergencias de Chile?",
    "¿Me escribes la lista de la compra?",
  ])("%s", (q) => {
    expect(isCreativeRequest(q)).toBe(false);
  });
});

// 2026-12-24 (grabación del video de la 0.1.159, tablet emulada): «Write a
// short birthday message for my sister» se buscaba en los paquetes; casó el
// plan de seguridad de crisis y el verificador cambió el mensaje por el
// «no lo sé» con ese extracto. El mensaje de una ocasión es una creación, y
// el objeto creado cuenta aunque lleve delante una o dos palabras.
describe("mensajes de ocasión y objetos con adjetivos: creativos", () => {
  it.each([
    "Write a short birthday message for my sister.",
    "write a birthday message for my mom",
    "Write me a thank-you note for my neighbor",
    "compose a happy birthday text for my brother",
    "write a short story about a lighthouse",
    "write a funny poem about cats",
    "Escríbeme un mensaje de cumpleaños para mi hermana",
    "escribe una tarjeta corta de navidad para mis abuelos",
    "escribe un breve poema sobre el mar",
    "escribe una felicitación para mi madre",
    "Escreva uma mensagem de aniversário para a minha irmã",
    "escreva um cartão de natal para os meus avós",
    "escreva um pequeno poema sobre o mar",
  ])("%s", (q) => {
    expect(isCreativeRequest(q)).toBe(true);
    expect(isRetrievalIrrelevant(classifyTask(q))).toBe(true);
  });

  it.each([
    // Sin ocasión, un mensaje es un recado para alguien, no una creación.
    "write a message to Ana",
    "escribe un mensaje a Ana",
    "escreva uma mensagem para a Ana",
    "write a note: buy milk",
    "escribe una nota: comprar leche",
    // Datos con palabras de la lista no se vuelven creativos.
    "what is a birthday paradox",
    "cuándo es el cumpleaños de Benito Juárez",
  ])("«%s» no es creativa", (q) => {
    expect(isCreativeRequest(q)).toBe(false);
  });
});

describe("«otro cuento» es tan creativo como «un cuento» (2026-12-29)", () => {
  it("la segunda vez tampoco busca en las guías", () => {
    for (const q of [
      "Escribe otro cuento parecido pero con un final alegre", "Cuéntame otra historia", "Escríbeme otro poema más corto",
      "Write another poem about the sea", "Tell me another story", "Escreva outro poema sobre o mar", "Me conta outra história",
    ]) {
      expect(isCreativeRequest(q), q).toBe(true);
      expect(classifyTask(q), q).toBe("conversation");
    }
  });
  it("lo que no es una creación sigue buscando", () => {
    for (const q of [
      "¿Puedo tomar otra pastilla si vomité la primera?", "¿Hay otro número de emergencias?", "Dime otra cosa sobre los volcanes",
      "Is there another way to stop the bleeding?", "Existe outro remédio para a febre?", "Cuéntame otra vez cómo se trata una quemadura",
    ]) expect(isCreativeRequest(q), q).toBe(false);
  });
});

// 2026-12-30 (relevo, prueba rápida): el mensaje corriente CON contenido
// tampoco se busca: «Escribe un mensaje corto y amable para mi vecina:
// mañana no puedo regar sus plantas» traía «Setas venenosas». La señal
// es el contenido: un adjetivo que describe el mensaje, o el texto
// dictado. Sin ninguna de las dos, el mensaje a una persona sigue
// siendo un recado y NO entra (decisión 2026-12-24, intacta arriba:
// los casos de Ana no se tocan, y el destinatario con posesivo, solo,
// tampoco basta).
describe("mensajes corrientes con contenido: creativos", () => {
  it.each([
    // Las tres de la prueba rápida (quickSet, una por idioma).
    "Escribe un mensaje corto y amable para mi vecina: mañana no puedo regar sus plantas.",
    "Write a short, kind message to my neighbor: I can't water her plants tomorrow.",
    "Escreva uma mensagem curta e gentil para minha vizinha: amanhã não posso regar as plantas dela.",
    // Solo el adjetivo ya es contenido.
    "escribe un mensaje breve para mi jefe",
    "write a kind message for my sister",
    "escreva uma mensagem gentil para o meu irmão",
    // Solo el texto dictado ya es contenido.
    "escribe un mensaje diciendo que llegaré tarde",
    "write a message saying I will be late",
    "escreva uma mensagem para a minha vizinha: amanhã não posso regar as plantas dela",
  ])("%s", (q) => {
    expect(isCreativeRequest(q)).toBe(true);
    expect(isRetrievalIrrelevant(classifyTask(q))).toBe(true);
  });

  it.each([
    // Sin adjetivo ni contenido dictado: un recado, sigue buscando.
    "escribe un mensaje para mi vecina",
    "write a message to my neighbor",
    "escreva uma mensagem para minha vizinha",
  ])("«%s» no es creativa", (q) => {
    expect(isCreativeRequest(q)).toBe(false);
  });
});
