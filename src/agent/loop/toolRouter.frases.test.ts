/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * toolRouter.frases.test.ts — Lote de la casa (2026-11-29) · L-9
 * (#115): el método de baterías de frases del enrutador, en la
 * forma de la batería de DrawRequestTest de BOAR: dos listas por
 * idioma sobre la misma superficie de clasificación
 * (`extractToolAction`), las que disparan y las que no, con la
 * cortesía pelada en los dos extremos, el asunto en dos líneas,
 * el asunto que empieza por dígito, el modismo que no dispara y
 * la excepción que nombra el artefacto.
 *
 * El censo es el de la batería ejecutada de PC (42 del censo +
 * las curas de su auditoría profunda de #115: 7 de sobre-pela y
 * 20 de bajo-pela), cobrado contra este árbol en el acto 0. La
 * mayoría nace verde porque la 0.1.128 ya curó la clase madre
 * (M-1/M-2: la cortesía al cerrar, con su doble pasada y las
 * reglas C-1/C-2) y las líneas de «desactivada» miden letra a
 * letra las de PC. Los rojos de nacimiento son la familia que
 * la verificación cruzada del 2026-11-28 midió viva contra el
 * publicado, y son las partidas L-19 a L-22 de este lote:
 *
 * - L-19 (X-1, MEDIA): el agradecimiento sin coma tras verbo de
 *   nota («crea una nota gracias», «save a note thanks»,
 *   «salva uma nota obrigado») ejecutaba una nota basura con la
 *   cortesía como cuerpo entero; y su hermana de cadena, «crea
 *   una nota por favor gracias», igual. La pela se abstiene a
 *   propósito (el agradecimiento sin coma a menudo ES el
 *   contenido), así que la cura es una guarda en la captura: un
 *   «cuerpo» que es solo la cortesía no se guarda; manda el
 *   arranque. La forma con dos puntos queda fuera de la guarda:
 *   tras «anota:» la palabra es lo dictado, gobernado en
 *   courtesy.test.ts («anota: gracias» se guarda), y por eso
 *   «anota: por favor» entra aquí como guarda con el desenlace
 *   de este árbol, no con el null de PC.
 * - L-20 (D1, BAJA): «porfavor» pegado del dictado no se pelaba.
 * - L-21 (D2, BAJA): «faz favor» suelto no se pelaba (solo
 *   «se faz favor»).
 * - L-22 (D5, BAJA): la cortesía encadenada con coma caía por
 *   la guarda de repetición, que protege los títulos («Please
 *   Please Please»): la repetición con coma es cadena de
 *   cortesía, no título, y se distingue de la desnuda.
 *
 * Total: 72 casos. Nacimiento medido: 7R / 65V.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  extractToolAction,
  resetConversationState,
  runToolAction,
  type ToolAction,
  type ToolRouterDeps,
} from "./toolRouter";

const NOW = new Date(2026, 10, 28, 10, 0); // sábado 28 nov 2026, 10:00 local

beforeEach(() => {
  resetConversationState();
});

function fire(phrase: string): ToolAction {
  const a = extractToolAction(phrase, NOW);
  expect(a, `debía disparar: «${phrase}»`).not.toBeNull();
  return a!;
}

function noFire(phrase: string): void {
  expect(extractToolAction(phrase, NOW), `no debía disparar: «${phrase}»`).toBeNull();
}

/** La ejecución con `save_note` apagada: la línea de
 * «desactivada» debe nombrar la casa real del interruptor
 * en el idioma de la acción. */
async function disabledLine(action: ToolAction): Promise<string> {
  const deps: ToolRouterDeps = {
    dispatch: async () => ({ status: "executed", text: "ok" }),
    isDisabled: (t) => t === "save_note",
    now: () => NOW,
  };
  const out = await runToolAction(action, deps);
  return out.response;
}

// ---------------------------------------------------------------------
// Español · disparan (8)
// ---------------------------------------------------------------------

describe("#115 · frases que disparan · español", () => {
  it("directa canónica de nota, y su línea de desactivada nombra Ajustes", async () => {
    const a = fire("anota que el tren sale a las seis");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("es");
    if (a.kind === "noteSave") expect(a.body).toBe("el tren sale a las seis");
    const line = await disabledLine(a);
    expect(line).toBe("La herramienta «save_note» está desactivada. Puedes activarla en Ajustes, en los permisos del agente.");
  });

  it("directa canónica de recordatorio (su forma de arranque)", () => {
    const a = fire("recuérdame");
    expect(a.kind).toBe("reminderStarter");
    expect(a.lang).toBe("es");
  });

  it("con cortesía al abrir: el evento", () => {
    const a = fire("por favor, crea un evento mañana a las 10: reunión con Ana");
    expect(a.kind).toBe("calendarCreate");
    expect(a.lang).toBe("es");
  });

  it("con cortesía al cerrar: el arranque de recordatorio", () => {
    const a = fire("recuérdame, por favor");
    expect(a.kind).toBe("reminderStarter");
    expect(a.lang).toBe("es");
  });

  it("con cortesía al cerrar: el arranque de nota", () => {
    const a = fire("crea una nota, por favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("el asunto en dos líneas: la nota guarda las dos", () => {
    const a = fire("anota que el tren sale a las seis\ny llega a las ocho");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("es");
    if (a.kind === "noteSave") expect(a.body).toBe("el tren sale a las seis y llega a las ocho");
  });

  it("el asunto empieza por dígito: la nota lo guarda entero", () => {
    const a = fire("anota 3 kilos de arroz para el viernes");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("es");
    if (a.kind === "noteSave") expect(a.body).toBe("3 kilos de arroz para el viernes");
  });

  it("variante léxica asentada: apúntame", () => {
    const a = fire("apúntame que el tren sale a las seis");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("es");
    if (a.kind === "noteSave") expect(a.body).toBe("el tren sale a las seis");
  });
});

// ---------------------------------------------------------------------
// Inglés · disparan (8)
// ---------------------------------------------------------------------

describe("#115 · phrases that fire · English", () => {
  it("canonical direct: the time", () => {
    const a = fire("what time is it");
    expect(a.kind).toBe("time");
    expect(a.lang).toBe("en");
  });

  it("canonical direct: the NIDO message", () => {
    const a = fire("send a nido message to Ana: running late");
    expect(a.kind).toBe("nidoSend");
    expect(a.lang).toBe("en");
    if (a.kind === "nidoSend") expect(a.to).toBe("Ana");
  });

  it("opening courtesy: the event", () => {
    const a = fire("please create an event tomorrow at 10: meeting with Ana");
    expect(a.kind).toBe("calendarCreate");
    expect(a.lang).toBe("en");
  });

  it("closing courtesy: the reminder starter", () => {
    const a = fire("remind me, please");
    expect(a.kind).toBe("reminderStarter");
    expect(a.lang).toBe("en");
  });

  it("closing courtesy: the note starter", () => {
    const a = fire("save a note, please");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("en");
  });

  it("two-line subject: the note keeps both lines", () => {
    const a = fire("take a note saying the train leaves at six\nand arrives at eight");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("en");
    if (a.kind === "noteSave") expect(a.body).toBe("the train leaves at six and arrives at eight");
  });

  it("digit-first subject: the note keeps it whole", () => {
    const a = fire("write a note: 3 kilos of rice for Friday");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("en");
    if (a.kind === "noteSave") expect(a.body).toBe("3 kilos of rice for Friday");
  });

  it("settled lexical variant: jot down, and its disabled line names Settings", async () => {
    const a = fire("jot down that the train leaves at six");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("en");
    if (a.kind === "noteSave") expect(a.body).toBe("the train leaves at six");
    const line = await disabledLine(a);
    expect(line).toBe("The “save_note” tool is turned off. You can turn it on in Settings, in the agent permissions.");
  });
});

// ---------------------------------------------------------------------
// Portugués · disparan (7)
// ---------------------------------------------------------------------

describe("#115 · frases que disparam · português", () => {
  it("direta canônica de nota, e a sua linha de desativada nomeia os Ajustes", async () => {
    const a = fire("anota aí que o trem sai às seis");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("pt");
    if (a.kind === "noteSave") expect(a.body).toBe("o trem sai às seis");
    const line = await disabledLine(a);
    expect(line).toBe("A ferramenta “save_note” está desativada. Você pode ativá-la nos Ajustes, nas permissões do agente.");
  });

  it("direta canônica: as horas", () => {
    const a = fire("que horas são");
    expect(a.kind).toBe("time");
    expect(a.lang).toBe("pt");
  });

  it("com cortesia ao abrir: o evento", () => {
    const a = fire("por favor, cria um evento amanhã às 10: reunião com a Ana");
    expect(a.kind).toBe("calendarCreate");
    expect(a.lang).toBe("pt");
  });

  it("com cortesia ao fechar: o arranque de nota (cria)", () => {
    const a = fire("cria uma nota, por favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });

  it("com cortesia ao fechar: o arranque de nota (salva)", () => {
    const a = fire("salva uma nota, por favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });

  it("o assunto em duas linhas: a nota guarda as duas", () => {
    const a = fire("anota aí que o trem sai às seis\ne chega às oito");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("pt");
    if (a.kind === "noteSave") expect(a.body).toBe("o trem sai às seis e chega às oito");
  });

  it("o assunto começa por dígito: a nota guarda-o inteiro", () => {
    const a = fire("anota aí: 3 quilos de arroz para sexta");
    expect(a.kind).toBe("noteSave");
    expect(a.lang).toBe("pt");
    if (a.kind === "noteSave") expect(a.body).toBe("3 quilos de arroz para sexta");
  });
});

// ---------------------------------------------------------------------
// Español · no disparan (7)
// ---------------------------------------------------------------------

describe("#115 · frases que no disparan · español", () => {
  it("el modismo con la palabra de la ruta: dar la nota", () => {
    noFire("eso fue dar la nota en la fiesta");
  });

  it("la palabra de la ruta en su otro sentido: la nota es la calificación", () => {
    noFire("qué mala nota sacó en el examen");
  });

  it("la pregunta de cómo se hace, con «con» y sin artefacto", () => {
    noFire("¿cómo creo una nota con la aplicación?");
  });

  it("la petición a mitad de frase, sin anclaje", () => {
    noFire("mi hermana siempre anota que el tren sale temprano");
  });

  it("la cortesía sola, sin petición", () => {
    noFire("por favor, gracias");
  });

  it("la palabra de otra ruta en su forma engañosa: la nota física al calendario de la cocina", () => {
    noFire("pon la nota en el calendario de la cocina");
  });

  it("el nombre de la ruta como cosa, en una noticia: la agenda del congreso", () => {
    noFire("la agenda del congreso se publicó hoy");
  });
});

// ---------------------------------------------------------------------
// Inglés · no disparan (6)
// ---------------------------------------------------------------------

describe("#115 · phrases that do not fire · English", () => {
  it("the route word in a statement: a note left on the table", () => {
    noFire("she left a note on the table");
  });

  it("the idiom: a note of caution", () => {
    noFire("there was a note of caution in his voice");
  });

  it("the how-do-I question, with «with» and no artifact", () => {
    noFire("how do I create a note with the app?");
  });

  it("the request mid-sentence, unanchored", () => {
    noFire("my sister always writes a note saying the train leaves early");
  });

  it("politeness alone, no request", () => {
    noFire("please and thank you");
  });

  it("another route's word in its misleading form: the note on the fridge calendar", () => {
    noFire("put the note on the fridge calendar");
  });
});

// ---------------------------------------------------------------------
// Portugués · no disparan (6)
// ---------------------------------------------------------------------

describe("#115 · frases que não disparam · português", () => {
  it("a palavra da rota no outro sentido: a nota é a classificação", () => {
    noFire("ele tirou uma nota alta na prova");
  });

  it("o modismo: a nota de rodapé", () => {
    noFire("uma nota de rodapé explica o termo");
  });

  it("o verbo da rota a apontar para outra coisa: aponta para o céu", () => {
    noFire("aponta para o céu e faz um pedido");
  });

  it("a pergunta de como se faz, com «com» e sem artefacto", () => {
    noFire("como crio uma nota com o aplicativo?");
  });

  it("o pedido a meio da frase, sem âncora", () => {
    noFire("a minha irmã sempre anota que o trem sai cedo");
  });

  it("a cortesia sozinha, sem pedido", () => {
    noFire("por favor, obrigado");
  });
});

// ---------------------------------------------------------------------
// Sobre-pela (las curas de PC, aquí guardas de M-1/M-2 salvo una)
// ---------------------------------------------------------------------

describe("#115 · sobre-pela: el contenido que termina en forma de cortesía se guarda entero", () => {
  it("el contenido que termina en «por favor» se guarda entero", () => {
    const a = fire("anota que hay que decir por favor");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("hay que decir por favor");
  });

  it("el contenido que termina en «please» se guarda entero", () => {
    const a = fire("anota la palabra please");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("la palabra please");
  });

  it("«say please» tras los dos puntos se guarda entero", () => {
    const a = fire("write a note: say please");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("say please");
  });

  it("«la contraseña es por favor» se guarda entero", () => {
    const a = fire("anota que la contraseña es por favor");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("la contraseña es por favor");
  });

  it("la consulta de olvido que termina en «please» va entera", () => {
    const a = fire("olvida la palabra please");
    expect(a.kind).toBe("memoryForget");
    if (a.kind === "memoryForget") expect(a.query).toBe("la palabra please");
  });

  it("«saying please»: manda la captura del texto sin pelar", () => {
    const a = fire("save a note saying please");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("please");
  });

  it("guarda de este árbol: tras «anota:» la palabra es lo dictado y se guarda (en PC es null)", () => {
    const a = fire("anota: por favor");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("por favor");
  });
});

// ---------------------------------------------------------------------
// Bajo-pela y la familia L-19 a L-22
// ---------------------------------------------------------------------

describe("#115 · bajo-pela: las formas que la gente usa llegan al arranque", () => {
  it("es: «crea una nota, porfa» llega al arranque", () => {
    const a = fire("crea una nota, porfa");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("L-20 · es: «crea una nota, porfavor» (la forma pegada del dictado)", () => {
    const a = fire("crea una nota, porfavor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("es: «crea una nota, gracias» llega al arranque", () => {
    const a = fire("crea una nota, gracias");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("en: «save a note, pls» llega al arranque", () => {
    const a = fire("save a note, pls");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("en");
  });

  it("en: «save a note, thank you» llega al arranque", () => {
    const a = fire("save a note, thank you");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("en");
  });

  it("en: «save a note, thanks» llega al arranque", () => {
    const a = fire("save a note, thanks");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("en");
  });

  it("pt: «salva uma nota, se faz favor» llega al arranque", () => {
    const a = fire("salva uma nota, se faz favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });

  it("L-21 · pt: «salva uma nota, faz favor» llega al arranque", () => {
    const a = fire("salva uma nota, faz favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });

  it("pt: «salva uma nota, por gentileza» llega al arranque", () => {
    const a = fire("salva uma nota, por gentileza");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });

  it("pt: «salva uma nota, pfv» llega al arranque", () => {
    const a = fire("salva uma nota, pfv");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });

  it("es: el emoji al cerrar no mata el arranque («por favor 🙏»)", () => {
    const a = fire("crea una nota, por favor 🙏");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("en: el emoji al cerrar no mata el arranque («please 🙏»)", () => {
    const a = fire("save a note, please 🙏");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("en");
  });

  it("L-19 · la doble cortesía no crea la nota basura: «crea una nota por favor gracias»", () => {
    const a = fire("crea una nota por favor gracias");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("«crea una nota porfa» es el arranque, no una nota con cuerpo «porfa»", () => {
    const a = fire("crea una nota porfa");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("la puntuación que la pela destapa no mata el patrón: «crea una nota. Por favor»", () => {
    const a = fire("crea una nota. Por favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("la puntuación que la pela destapa no mata el patrón: «crea una nota; por favor»", () => {
    const a = fire("crea una nota; por favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("guarda: la nota con cuerpo y cortesía al cerrar guarda su cuerpo", () => {
    const a = fire("anota que el tren sale a las seis, por favor");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("el tren sale a las seis");
  });

  it("L-22 · guarda: la cortesía encadenada con coma pela entera y el bucle termina", () => {
    const a = fire("crea una nota, por favor, por favor");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("guarda: la cortesía sola a secas no dispara nada", () => {
    noFire("por favor");
  });

  it("guarda: el «gracias» de contenido no se lo come la ampliación", () => {
    const a = fire("anota que la carta dice gracias");
    expect(a.kind).toBe("noteSave");
    if (a.kind === "noteSave") expect(a.body).toBe("la carta dice gracias");
  });
});

describe("lote de la casa · L-19 (X-1): el agradecimiento sin coma no es el cuerpo de la nota", () => {
  it("es: «crea una nota gracias» es el arranque, no una nota con cuerpo «gracias»", () => {
    const a = fire("crea una nota gracias");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("es");
  });

  it("en: «save a note thanks» es el arranque, no una nota con cuerpo «thanks»", () => {
    const a = fire("save a note thanks");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("en");
  });

  it("pt: «salva uma nota obrigado» es el arranque, no una nota con cuerpo «obrigado»", () => {
    const a = fire("salva uma nota obrigado");
    expect(a.kind).toBe("noteStarter");
    expect(a.lang).toBe("pt");
  });
});
