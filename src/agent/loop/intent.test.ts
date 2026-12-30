/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { classifyIntent } from "./intent";

describe("classifyIntent", () => {
  it("detecta memoria explícita", () => {
    expect(classifyIntent("recuerda que mi cumpleaños es en mayo")).toBe("recordar");
    expect(classifyIntent("acuérdate de que mi hermana se llama Ana")).toBe("recordar");
    expect(classifyIntent("no olvides que prefiero el té")).toBe("recordar");
    expect(classifyIntent("guarda esto en tu memoria: trabajo de noche")).toBe("recordar");
    expect(classifyIntent("a partir de ahora háblame de tú")).toBe("recordar");
  });

  it("distingue recordatorio (acción) de memoria", () => {
    // Infinitivo después de "recuerda/no olvides/acuérdate de" = acción
    expect(classifyIntent("recuerda comprar pan")).toBe("actuar");
    expect(classifyIntent("recuérdame comprar pan")).toBe("actuar");
    expect(classifyIntent("no olvides llamar al banco")).toBe("actuar");
    expect(classifyIntent("acuérdate de pagar la luz")).toBe("actuar");
    // C5-2026-10-06: "recuérdame que + cláusula" es MEMORIA, no acción
    expect(classifyIntent("recuérdame que tengo dentista mañana")).toBe("recordar");
    expect(classifyIntent("recuérdame que el cumpleaños de mi mamá es el 15 de marzo")).toBe("recordar");
    // Enclíticos: "guárdalo en tu memoria"
    expect(classifyIntent("guárdalo en tu memoria para que me avises")).toBe("recordar");
  });

  it("detecta acciones locales", () => {
    expect(classifyIntent("crea un recordatorio para mañana")).toBe("actuar");
    expect(classifyIntent("guarda una nota: ideas de regalo")).toBe("actuar");
    expect(classifyIntent("qué hora es")).toBe("actuar");
    expect(classifyIntent("abre la app de calendario")).toBe("actuar");
    expect(classifyIntent("lista mis notas")).toBe("actuar");
  });

  it("detecta acciones de Fase D (análisis de datos)", () => {
    expect(classifyIntent("analiza estos datos de ventas")).toBe("actuar");
    expect(classifyIntent("¿cuánto suman las ventas de enero?")).toBe("actuar");
    expect(classifyIntent("dame estadísticas de este csv")).toBe("actuar");
  });

  it("detecta acciones de Fase B (cálculo, calendario, contactos, llamadas, archivos)", () => {
    expect(classifyIntent("calcula 15% de 200 más 30")).toBe("actuar");
    expect(classifyIntent("¿cuánto es 2^10?")).toBe("actuar");
    expect(classifyIntent("convierte 5 millas a kilómetros")).toBe("actuar");
    expect(classifyIntent("agenda una cita mañana a las 10")).toBe("actuar");
    expect(classifyIntent("¿qué tengo el lunes?")).toBe("actuar");
    expect(classifyIntent("llama a mamá")).toBe("actuar");
    expect(classifyIntent("envíale un mensaje a Juan")).toBe("actuar");
    expect(classifyIntent("busca el contacto de Ana")).toBe("actuar");
    expect(classifyIntent("¿cuál es el teléfono de Pedro?")).toBe("actuar");
    expect(classifyIntent("lee este archivo y resúmelo")).toBe("actuar");
  });

  it("no confunde charla con acción en Fase B", () => {
    expect(classifyIntent("¿cómo se llama tu creador?")).toBe("conversar");
    expect(classifyIntent("háblame de la historia de México")).toBe("conversar");
    // «agenda» como sustantivo también va al agente: el agente responde
    // directo cuando ninguna herramienta encaja, así que es inofensivo.
    expect(classifyIntent("explícame cómo funciona una agenda")).toBe("actuar");
  });

  it("conversa por defecto", () => {
    expect(classifyIntent("hola, ¿cómo estás?")).toBe("conversar");
    expect(classifyIntent("explícame la fotosíntesis")).toBe("conversar");
    expect(classifyIntent("")).toBe("conversar");
    // 0.1.22: «mi color favorito es el azul» es un hecho implícito
    // (M2, 0.1.20) que el loop guarda; la puerta ahora lo deja pasar.
    // La expectativa anterior («conversar») fosilizaba el hueco de la
    // puerta: el extractor existía pero el chat nunca lo alcanzaba.
    expect(classifyIntent("mi color favorito es el azul")).toBe("recordar");
  });
});

// TOOLS-AUDIT 2026-10-11: evidencia física y cobertura es/en/pt.
describe("classifyIntent — contactos, llamadas, SMS, archivos (es/en/pt)", () => {
  it.each([
    "Find my cellphone contacts",
    "Busca el contacto Ruben",
    "Call",
    "call Ruben",
    "llama a Ana",
    "liga para a Ana",
    "procura o contato Ruben",
    "text Ana that I'm late",
    "what's Ana's number?",
    "read a file",
    "analisa o arquivo",
    "use the skill analiza-datos",
    "what do I have tomorrow",
    "minha agenda",
    "¿qué tengo el lunes?",
    "qué tengo mañana",
  ])("%p → actuar", (text) => {
    expect(classifyIntent(text)).toBe("actuar");
  });

  it.each([
    // Antes /qué tengo/ a secas mandaba esto a las herramientas.
    "¿qué tengo que hacer para aprender inglés?",
    "qué tengo que estudiar para el examen",
    "¿cómo se llama la capital de Francia?",
  ])("%p → conversar", (text) => {
    expect(classifyIntent(text)).toBe("conversar");
  });
});

describe("0.1.22 — la puerta consulta los detectores del loop (evidencia física Tab A9+)", () => {
  // v0.1.21 en dispositivo: «Mi mama se llama Marta» (chat nuevo) caía al
  // conocimiento y citaba «Lista (Madrid Metro)». Causa raíz: ChatScreen
  // solo entra al loop si classifyIntent dice recordar/actuar, y el
  // clasificador no consultaba los extractores de personas, nombre
  // propio, hechos, consultas de memoria ni temporizador — solo calc,
  // contactos y herramientas. Las frases de abajo son las físicas.
  it.each([
    // Personas (ES/EN/PT), con y sin acento.
    "Mi mama se llama Marta",
    "Mi mamá se llama Marta",
    "Mis hijos se llaman Leo y Max",
    "My mom's name is Marta",
    "Minha mãe se chama Marta",
    // Nombre propio.
    "Yo me llamo Ruben",
    "Mi nombre es Ruben",
    "My name is Ruben",
    "Meu nome é Ruben",
    "Eu me chamo Ruben",
    // Hechos implícitos (fail-closed, anclados).
    "Mi cumpleaños es el 5 de mayo",
    "My birthday is May 5",
    "Meu aniversário é 5 de maio",
    "Vivo en Tucson",
    "I live in Tucson",
    "Moro em Tucson",
    "Mi perro se llama Rocky",
    "Mi coche es un Toyota",
    "My car is a Toyota",
    // Gatillo que solo vivía en el extractor («guarda que…», M3).
    "guarda que mañana tengo dentista",
    // Consultas de memoria: se responden desde lo guardado.
    "¿Cómo se llama mi mamá?",
    "What's my mom's name?",
    "Como se chama minha mãe?",
    "¿Cómo me llamo?",
    "What's my name?",
    "Qual é o meu nome?",
    "¿Cuándo es el cumpleaños de mi mamá?",
    "¿Cuándo es mi cumpleaños?",
    "When is my birthday?",
    "Quando é o meu aniversário?",
    "¿Qué sabes de mí?",
    "What do you know about me?",
    "O que você sabe sobre mim?",
  ])("%p → recordar", (text) => {
    expect(classifyIntent(text)).toBe("recordar");
  });

  it.each([
    // Temporizador: el extractor lo resolvía dentro del loop, pero la
    // puerta nunca lo consultaba («conversar» en la sonda 0.1.21).
    "Pon un temporizador de 2 minutos",
    "Temporizador de 2 minutos",
    "Set a timer for 2 minutes",
    "Timer for 5 minutes",
    "Põe um temporizador de 2 minutos",
    // El extractor de recordatorios la reclama antes que la consulta de
    // memoria (mismo orden que el pre-router del loop); entra igual.
    "recuérdame la fecha de mi aniversario",
  ])("%p → actuar", (text) => {
    expect(classifyIntent(text)).toBe("actuar");
  });

  it.each([
    // Sin ancla personal no hay memoria: el conocimiento sigue su ruta.
    "La capital de Francia es París",
    "¿Quién escribió Don Quijote?",
    "¿Cómo se llama la capital de España?",
    "¿Quién es Marta?",
    "Cuéntame un cuento",
    "El cielo es azul",
    // Narrativa con palabras de tiempo: no es recordatorio.
    "Mañana voy al mercado",
    "En una hora salgo de casa",
    "El tren sale en una hora",
    // Preguntas genéricas en primera persona (rama 5 de
    // answerMemoryQuery): ambiguas con preguntas sobre documentos
    // («¿qué dice mi documento sobre…?», guía) — se quedan en el chat
    // a propósito; la puerta solo abre a las formas inequívocas.
    "¿Cuál es mi color favorito?",
    "¿Dónde vivo?",
    "What car do I have?",
  ])("%p → conversar", (text) => {
    expect(classifyIntent(text)).toBe("conversar");
  });

  it("la condición de entrada de ChatScreen deja pasar las frases físicas", () => {
    // ChatScreen: agentIntent === "recordar" || agentIntent === "actuar".
    for (const text of [
      "Mi mama se llama Marta",
      "Mi mamá se llama Marta",
      "Yo me llamo Ruben",
      "¿Cómo se llama mi mamá?",
      "Mi cumpleaños es el 5 de mayo",
      "Pon un temporizador de 2 minutos",
    ]) {
      expect(["recordar", "actuar"]).toContain(classifyIntent(text));
    }
  });
});

describe("0.1.23 — pin: las preguntas genéricas siguen «conversar» en el clasificador puro", () => {
  // La 0.1.23 NO abre estas formas en classifyIntent: son ambiguas con
  // documentos y charla, y quien decide es la sonda con hit de memoria
  // en ChatScreen (forma + dato guardado), no el clasificador. Este pin
  // existe para que nadie «arregle» la familia en la capa equivocada:
  // el clasificador se queda puro, sincrónico y sin memoria.
  it.each([
    "¿Cuál es mi color favorito?",
    "¿Dónde vivo?",
    "¿Qué coche tengo?",
    "What's my favorite color?",
    "Where do I live?",
    "What car do I have?",
    "Qual é a minha cor favorita?",
    "Onde eu moro?",
    "Que carro eu tenho?",
  ])("%p → conversar (la sonda decide con la memoria, no la puerta)", (text) => {
    expect(classifyIntent(text)).toBe("conversar");
  });
});

describe("0.1.14 — intenciones en portugués y cuentas", () => {
  it("cuentas válidas siempre a la calculadora", () => {
    expect(classifyIntent("what is (100 + 50) * 2")).toBe("actuar");
    expect(classifyIntent("quanto é 245 * 38")).toBe("actuar");
    expect(classifyIntent("what is love")).toBe("conversar");
  });
  it("me lembra de → acción; lembre que / me lembra que → memoria", () => {
    expect(classifyIntent("me lembra de comprar leite em 2 horas")).toBe("actuar");
    expect(classifyIntent("lembre que minha cor favorita é azul")).toBe("recordar");
    expect(classifyIntent("me lembra que o aniversário da Ana é em maio")).toBe("recordar");
    expect(classifyIntent("não esqueça que tenho dentista na sexta")).toBe("recordar");
  });
});

describe("R-06 (ronda 0.1.68) — reloj y fecha solo en la pregunta desnuda", () => {
  it.each([
    // Las cadenas exactas de la ronda: con objeto, la cita/película/vuelo
    // preguntan CUÁNDO es un evento; no son la hora del aparato y no deben
    // caer al loop, donde el documento del usuario es invisible.
    "¿Qué día y a qué hora es la cita?",
    "¿a qué hora es la película?",
    "¿a qué hora es el vuelo?",
    "¿a qué fecha es el pago?",
    "what time is the movie",
    "what is the date of the concert",
  ])("%p → conversar", (text) => {
    expect(classifyIntent(text)).toBe("conversar");
  });

  it.each([
    // La pregunta desnuda (± coletillas corteses) sigue siendo la hora
    // del aparato: herramienta device_time.
    "¿qué hora es?",
    "qué hora es",
    "¿Qué hora es, por favor?",
    "¿qué hora es ahora?",
    "dime qué hora es",
    "¿Qué horas son?",
    "¿qué fecha es hoy?",
    "¿qué día es hoy?",
    "what time is it",
    "what's today's date",
    "que horas são",
  ])("%p → actuar", (text) => {
    expect(classifyIntent(text)).toBe("actuar");
  });

  it("sin regresión en las familias vecinas", () => {
    expect(classifyIntent("recuérdame a las 5")).toBe("actuar");
    // El patrón de agenda con objeto sigue mandando (no se tocó).
    expect(classifyIntent("¿cuándo tengo la cita?")).toBe("actuar");
    expect(classifyIntent("¿qué tengo el lunes?")).toBe("actuar");
  });
});

describe("classifyIntent — N-01 (auditoría 2026-11-01): la puerta se arregla sola", () => {
  // intent.ts no se tocó: la puerta consulta el MISMO extractor que el
  // loop (0.1.22), así que la familia del «que» complementante sube a
  // «actuar» por el arreglo de extractReminderCore, sin código nuevo aquí.
  it.each([
    "¿Puedes recordarme que compre leche mañana?",
    "Puedes recordarme que compre leche mañana",
    "Oye, ¿puedes recordarme que compre leche mañana?",
    "¿Podrías recordarme que pague la luz el viernes?",
    "Avísame que saque la ropa a las 3",
    "Despiértame que salgo a las 7",
    "Remind me que compre leche mañana",
    "Pode me lembrar de comprar leite amanhã?",
    "Você pode me lembrar de comprar leite amanhã?",
    "Você me lembra de comprar leite amanhã?",
  ])("%p → actuar", (text) => {
    expect(classifyIntent(text)).toBe("actuar");
  });

  it("«¿Me recuerdas que llame al médico mañana?» conserva la etiqueta de su familia («recordar»)", () => {
    // Como «recuérdame que tengo dentista mañana» (fijado arriba): la
    // etiqueta de la puerta no decide el desenlace — el loop consulta el
    // extractor y crea el recordatorio; la composición lo afirma entero.
    expect(classifyIntent("¿Me recuerdas que llame al médico mañana?")).toBe("recordar");
  });

  it("la costura con recordar no se mueve: el hecho con fecha declarada sigue «recordar»", () => {
    expect(classifyIntent("recuérdame que el cumpleaños de mi mamá es el 15 de marzo")).toBe("recordar");
    expect(classifyIntent("¿Puedes recordarme que mi cumple es en mayo?")).not.toBe("actuar");
  });
});

describe("classifyIntent — N-04: el typo de dictado en el verbo gatillo ruta", () => {
  it.each([
    "Recueda que tengo sita el lunes",
    "No olvide que el martes pago la renta",
  ])("%p → recordar", (text) => {
    expect(classifyIntent(text)).toBe("recordar");
  });

  it.each([
    "recuedame comprar leche mañana",
  ])("%p → actuar", (text) => {
    expect(classifyIntent(text)).toBe("actuar");
  });

  it("las palabras reales con la misma raíz no se mueven", () => {
    expect(classifyIntent("Recuerdo que tengo dentista mañana")).toBe("conversar");
    expect(classifyIntent("Recordando los viejos tiempos")).toBe("conversar");
    expect(classifyIntent("el recordatorio de las 3")).toBe("conversar");
  });
});

describe("classifyIntent — Núcleo 3: el número de un servicio público no es un contacto", () => {
  it.each([
    "¿cuál es el número de emergencias en México?",
    "¿cuál es el número de emergencias?",
    "dime el número de emergencias de México",
    "¿Cuál es el número de la policía en México?",
    "¿Me das el número de los bomberos?",
    // Las gemelas en/pt ya clasificaban bien: controles.
    "what is the emergency number in Mexico?",
    "Qual é o número de emergência no México?",
  ])("%p → conversar (ruta de conocimiento)", (text) => {
    expect(classifyIntent(text)).toBe("conversar");
  });

  it.each([
    // El contacto de una persona sigue siendo actuar.
    "¿cuál es el número de Ana?",
    "¿cuál es el teléfono de mi mamá?",
    // La orden de llamar sigue siendo actuar, también a la policía.
    "llama a la policía",
  ])("%p → actuar", (text) => {
    expect(classifyIntent(text)).toBe("actuar");
  });
});

describe("classifyIntent — Núcleo 3: «¿Recuerdas qué dice el documento…?» no es memoria", () => {
  it.each([
    "¿Recuerdas qué dice el contrato sobre las vacaciones?",
    "¿Recuerdas qué dice la receta sobre la dosis?",
    "¿Te acuerdas qué dice el papel de la cita?",
    "Do you remember what the contract says about vacation?",
    "Você lembra o que a receita diz sobre a dose?",
  ])("%p → conversar (ruta de conocimiento con el documento)", (text) => {
    expect(classifyIntent(text)).toBe("conversar");
  });

  it.each([
    // La memoria genuina no se mueve: las cuatro marcas del veto
    // (apertura + interrogativa + verbo de contenido + documento)
    // no se juntan en ninguna de estas.
    "¿Cómo se llama mi mamá?",
    "¿Recuerdas cuál es mi color favorito?",
    "Recuerda que mi cumple es en mayo",
    "¿Qué sabes de mí?",
    "¿Recuerdas qué día es mi cumpleaños?",
  ])("%p → recordar", (text) => {
    expect(classifyIntent(text)).toBe("recordar");
  });
});

// B1+B2 (barrido «revisa todo», IN01): «¿cuál es mi nombre?» y
// «what is my name?» clasificaban «conversar» y caían al modelo
// teniendo el nombre guardado; con la forma en SELF_NAME_Q_RES la
// puerta compartida (isMemoryStyleQuery) las trae a «recordar».
describe("B1+B2 — classifyIntent trae la forma SELF a recordar", () => {
  it("es y en entran en la ruta de memoria", () => {
    expect(classifyIntent("¿cuál es mi nombre?")).toBe("recordar");
    expect(classifyIntent("what is my name?")).toBe("recordar");
  });
});

// B11 (barrido «revisa todo», IN03/IN04): «guarda na memória que…»
// clasificaba «conversar» — la forma natural pt de guardado no
// estaba en REMEMBER_PATTERNS —, y el calco en «save in your
// memory that…» tampoco. La es «guarda esto en tu memoria» ya
// clasificaba recordar; el suelo «guarda (uma) nota» sigue actuar.
describe("B11 — classifyIntent trae «guarda na memória» a recordar", () => {
  it("pt y el calco en clasifican recordar; la nota sigue actuar", () => {
    expect(classifyIntent("guarda na memória que o leite acabou")).toBe("recordar");
    expect(classifyIntent("save in your memory that the milk ran out")).toBe("recordar");
    expect(classifyIntent("guarda uma nota: comprar pão")).toBe("actuar");
  });
});

// Teléfono emulado, 2026-12-29: con un documento dentro, «¿qué abre la llave
// azul?» entraba al loop de herramientas por el «abre» y salía con «No supe
// qué acción hacer». Una pregunta que usa un verbo de orden no es una orden.
describe("una pregunta con un verbo de orden no es una orden", () => {
  it.each([
    "¿qué abre la llave azul?",
    "que abre la llave azul?",
    "o que abre a chave azul?",
    "a que hora abre el banco?",
    "que horas abre o banco?",
    "¿cómo abrir una cuenta de banco?",
    "quiero abrir un restaurante, ¿por dónde empiezo?",
    "quero abrir uma empresa",
    "¿es malo abrir la nevera durante un apagón?",
    "¿cómo se llama a una ambulancia en Japón?",
    "¿quién llama a la policía si estoy solo?",
    "¿cómo se anota un gol?",
    "¿qué es una agenda política?",
    "¿cómo se convierte el agua en hielo?",
    "how do I convert to Judaism?",
    "¿cuánto es lo normal de fiebre?",
    "quanto é o normal de febre?",
    "what is 5G?",
    "¿qué notas tiene un acorde de do mayor?",
  ])("%s → conversar", (q) => {
    expect(classifyIntent(q)).toBe("conversar");
  });

  it.each([
    "abre la app de cámara",
    "por favor abre la cámara",
    "abre whatsapp",
    "¿puedes abrir youtube?",
    "quero abrir a câmera",
    "abre o arquivo notas.txt",
    "anota comprar leche",
    "llama a mi mamá",
    "convierte 5 millas a kilómetros",
    "¿cuánto es siete por ocho?",
    "¿cuánto es la mitad de 90?",
    "quanto é a metade de 90?",
    "what is 12*7",
    "¿qué agenda tengo hoy?",
    "¿qué notas tengo?",
    "¿cuál es el teléfono de Pedro?",
  ])("%s → actuar", (q) => {
    expect(classifyIntent(q)).toBe("actuar");
  });
});
