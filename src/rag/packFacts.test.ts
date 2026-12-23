/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { composeFactsAnswer, composeFactsAnswerForRegion, emergencyQuestionKind, findRegion, foldText, type PackFact, type PackRegion } from "./packFacts";

// The real NIDO Local data, read the way the app reads the pack's tables.
const doc = JSON.parse(readFileSync(new URL("../../knowledge-packs/nido-local/facts.json", import.meta.url), "utf8"));
const regions: PackRegion[] = Object.entries(doc.regions).map(([code, r]: [string, any]) => ({
  code,
  names: r.names,
  phrases: r.in ?? {},
  aliases: r.aliases,
}));
const facts: PackFact[] = doc.facts.map((f: any) => ({
  region: f.region,
  key: f.key,
  value: f.value,
  label: f.label,
  note: f.note ?? {},
  sourceTitle: f.source.title,
  sourceUrl: f.source.url,
  quote: f.source.quote,
  checked: f.source.checked,
}));

describe("datos verificados de los packs (0.1.55)", () => {
  it("reconoce el país por nombre, alias o ciudad, en cualquier idioma", () => {
    expect(findRegion("número de la policía en Bogotá", regions)?.code).toBe("CO");
    expect(findRegion("emergency number in the Dominican Republic", regions)?.code).toBe("DO");
    expect(findRegion("número de emergência no Brasil", regions)?.code).toBe("BR");
    expect(findRegion("911 en EE.UU.", regions)?.code).toBe("US");
    expect(findRegion("bomberos en Asunción", regions)?.code).toBe("PY");
  });

  it("«usa» como verbo no es Estados Unidos; «USA» sí", () => {
    expect(findRegion("qué número se usa para emergencias", regions)).toBeNull();
    expect(findRegion("qué número se usa en México", regions)?.code).toBe("MX");
    expect(findRegion("emergency number USA", regions)?.code).toBe("US");
  });

  it("distingue una pregunta por un número de emergencia de otras frases", () => {
    expect(emergencyQuestionKind("¿a qué número llamo para una ambulancia en Chile?")).toBe("ambulance");
    expect(emergencyQuestionKind("policía en Perú")).toBe("police");
    expect(emergencyQuestionKind("fire department phone number in Panama")).toBe("fire");
    expect(emergencyQuestionKind("número de emergencias de España")).toBe("general");
    expect(emergencyQuestionKind("cuéntame la historia de los bomberos voluntarios de Chile y cómo empezaron")).toBeNull();
    expect(emergencyQuestionKind("qué tiempo hace en Chile")).toBeNull();
  });

  it("auditoría 2026-10-31 (F1 B-3): una pregunta larga con sus señales entra en la ruta de datos", () => {
    expect(
      emergencyQuestionKind("por favor dime cual es el numero de telefono de emergencias para llamar a la policia en chile ahora mismo gracias"),
    ).toBe("police");
    // Larga y sin señal de número: sigue sin ser pregunta.
    expect(
      emergencyQuestionKind("cuéntame con calma la historia de los bomberos voluntarios de Chile y de cómo empezaron hace ya muchos años atrás"),
    ).toBeNull();
  });

  it("pre-censo PC2-3: los verbos de llamada tienen su forma en las tres lenguas", () => {
    // Llamar, marcar/discar, telefonear y, en portugués, chamar:
    // la familia de verbos entera, no solo las dos sondas con «chamar».
    expect(emergencyQuestionKind("¿cómo hago para llamar a una ambulancia en Chile?")).toBe("ambulance");
    expect(emergencyQuestionKind("¿a qué número llamo para una ambulancia en Chile?")).toBe("ambulance");
    expect(emergencyQuestionKind("¿qué número marco para los bomberos en Chile?")).toBe("fire");
    expect(emergencyQuestionKind("¿qué número marca para los bomberos en Chile?")).toBe("fire");
    expect(emergencyQuestionKind("¿cómo telefonear a una ambulancia en Chile?")).toBe("ambulance");
    expect(emergencyQuestionKind("how do I call an ambulance in Chile?")).toBe("ambulance");
    expect(emergencyQuestionKind("what number do I dial for the fire department in Chile?")).toBe("fire");
    expect(emergencyQuestionKind("how do I telephone an ambulance in Chile?")).toBe("ambulance");
    expect(emergencyQuestionKind("qual o número para ligar para uma ambulância no Brasil?")).toBe("ambulance");
    expect(emergencyQuestionKind("qual número discar para os bombeiros no Brasil?")).toBe("fire");
    expect(emergencyQuestionKind("como telefonar para uma ambulância no Brasil?")).toBe("ambulance");
    expect(emergencyQuestionKind("como faço para chamar uma ambulância no Brasil?")).toBe("ambulance");
    expect(emergencyQuestionKind("como chamar a polícia no Brasil?")).toBe("police");
    expect(emergencyQuestionKind("como chamo a polícia no Brasil?")).toBe("police");
    expect(emergencyQuestionKind("por favor liga para os bombeiros no Brasil agora")).toBe("fire");
    expect(emergencyQuestionKind("por favor disca para os bombeiros no Brasil agora")).toBe("fire");
    // F-PF10 queda como está: «urgent care» nombra una clínica de
    // atención no urgente, no el servicio de urgencias; no se asienta.
    expect(emergencyQuestionKind("urgent care number in Spain")).toBeNull();
  });

  it("auditoría 2026-10-31 (F1 B-7): con dos servicios, encabeza el nombrado primero", () => {
    expect(emergencyQuestionKind("número de ambulancia y de policía en Chile")).toBe("ambulance");
    expect(emergencyQuestionKind("número de policía y de ambulancia en Chile")).toBe("police");
    const a = composeFactsAnswer("número de ambulancia y de policía en Chile", "es", regions, facts)!;
    expect(a.text.split("\n")[0]).toBe("En Chile, para una ambulancia:");
  });

  it("responde con el número pedido primero, los demás después y la fuente con fecha", () => {
    const a = composeFactsAnswer("¿a qué número llamo para una ambulancia en Chile?", "es", regions, facts)!;
    expect(a.region).toBe("CL");
    const lines = a.text.split("\n");
    expect(lines[0]).toBe("En Chile, para una ambulancia:");
    expect(lines[1]).toBe("• 131: emergencias médicas");
    expect(a.text).toContain("Otros números:");
    expect(a.text).toContain("• 133: policía");
    expect(a.text).toMatch(/Fuente: Gobierno de Australia \(Smartraveller\), consejos de viaje \(Chile\) \(comprobado el \d{1,2} de [a-z]+ de \d{4}\)\./);
    expect(a.title).toBe("Emergencias en Chile");
    expect(a.calls.map((c) => c.tel)).toEqual(["tel:131", "tel:133", "tel:132"]);
  });

  it("con un número único, ese es la respuesta para cualquier servicio", () => {
    const a = composeFactsAnswer("which number do I call for the police in Spain?", "en", regions, facts)!;
    expect(a.text.split("\n").slice(0, 2)).toEqual(["In Spain, for the police:", "• 112: emergencies (single number) (free from landlines and mobiles, even with the phone locked)"]);
  });

  it("Perú: el SAMU 106 con su nota sobre EsSalud 117", () => {
    const a = composeFactsAnswer("número de ambulancia en Lima", "es", regions, facts)!;
    expect(a.text).toContain("• 106: emergencias médicas (SAMU del Ministerio de Salud, gratuito; los asegurados de EsSalud también tienen el 117)");
  });

  it("en portugués usa las etiquetas en portugués", () => {
    const a = composeFactsAnswer("qual o telefone dos bombeiros no Brasil?", "pt", regions, facts)!;
    expect(a.text.split("\n").slice(0, 2)).toEqual(["No Brasil, para os bombeiros:", "• 193: bombeiros"]);
    expect(a.text).toContain("Fonte:");
  });

  it("sin país, o con un país que el pack no cubre, no responde (sigue el camino normal)", () => {
    expect(composeFactsAnswer("número de emergencias", "es", regions, facts)).toBeNull();
    // La tabla de la línea de packs cubre 69 países (Japón entre ellos,
    // desde la v8); el ejemplo sin cobertura es Mongolia.
    expect(composeFactsAnswer("emergency number in Mongolia", "en", regions, facts)).toBeNull();
  });

  it("cada número que la app puede decir está en la cita de su fuente", () => {
    for (const f of facts) expect(f.quote.replace(/\D/g, "")).toContain(f.value.replace(/\D/g, ""));
  });
});

describe("preguntas indexadas en la búsqueda léxica (packs v2)", () => {
  it("un término que solo está en las preguntas de la sección cuenta para la cobertura", async () => {
    const { buildLexicalQuery, filterByTermCoverage } = await import("./pure");
    const q = buildLexicalQuery("cómo pido una ambulancia en Chile")!;
    const hit = { title: "Chile: números de emergencia", body: "• 131 — emergencias médicas" };
    expect(filterByTermCoverage([hit], q.terms)).toHaveLength(0);
    expect(filterByTermCoverage([{ ...hit, keys: "cómo pido una ambulancia en Chile" }], q.terms)).toHaveLength(1);
  });
});

describe("pestaña Emergencia (0.1.55)", () => {
  it("ordena primero la ambulancia o el número único, y da el tel: solo con cifras", async () => {
    const { emergencyCard } = await import("./packFacts");
    const cl = emergencyCard("CL", "es", regions, facts)!;
    expect(cl.where).toBe("en Chile");
    expect(cl.numbers.map((n) => n.value)).toEqual(["131", "133", "132"]);
    expect(cl.numbers[0].tel).toBe("tel:131");
    const pr = emergencyCard("PR", "en", regions, facts)!;
    expect(pr.numbers[0].tel).toBe("tel:911");
    const gt = emergencyCard("GT", "es", regions, facts)!;
    expect(gt.numbers[0].label).toBe("Cruz Roja");
    expect(gt.sources).toHaveLength(1);
  });

  it("sin datos para el país no hay tarjeta", async () => {
    const { emergencyCard } = await import("./packFacts");
    expect(emergencyCard("MN", "es", regions, facts)).toBeNull();
  });

  it("lista los 69 países ordenados por su nombre en el idioma", async () => {
    const { emergencyRegions } = await import("./packFacts");
    const es = emergencyRegions("es", regions, facts);
    expect(es).toHaveLength(69);
    expect(es[0].name).toBe("Alemania");
    expect(es.map((r) => r.code)).toContain("ES");
  });

  it("0.1.151: en inglés la etiqueta va sin «the» y la lista se ordena por ella", async () => {
    const { emergencyRegions, countryLabel } = await import("./packFacts");
    const en = emergencyRegions("en", regions, facts);
    for (const r of en) expect(r.label).not.toMatch(/^the\s/i);
    const labels = en.map((r) => r.label);
    expect(labels).toEqual([...labels].sort((a, b) => a.localeCompare(b, "en")));
    const us = en.find((r) => r.code === "US");
    if (us) {
      // El nombre para frases conserva el artículo; la etiqueta no.
      expect(us.label).toBe(countryLabel(us.name, "en"));
      expect(us.label.startsWith("United")).toBe(true);
    }
    expect(countryLabel("the United States", "en")).toBe("United States");
    expect(countryLabel("The Bahamas", "en")).toBe("Bahamas");
    expect(countryLabel("Thailand", "en")).toBe("Thailand");
    // En español y portugués el nombre ya es una etiqueta: no se toca.
    expect(countryLabel("the X", "es")).toBe("the X");
  });
});

describe("líneas de crisis (familia crisis.*): el consumidor que faltaba", () => {
  // Los datos reales verificados del pack NIDO Crisis (muestra de la
  // auditoría 2026-10-30: ES 024 · US 988 · MX 800-911-2000).
  const crisisRegions: PackRegion[] = [
    { code: "ES", names: { es: "España", en: "Spain", pt: "Espanha" }, phrases: { es: "en España", en: "in Spain", pt: "em Espanha" }, aliases: ["España", "Spain", "Espanha"] },
    { code: "US", names: { es: "Estados Unidos", en: "United States", pt: "Estados Unidos" }, phrases: { es: "en Estados Unidos", en: "in the United States", pt: "nos Estados Unidos" }, aliases: ["Estados Unidos", "United States", "USA"] },
    { code: "MX", names: { es: "México", en: "Mexico", pt: "México" }, phrases: { es: "en México", en: "in Mexico", pt: "no México" }, aliases: ["México", "Mexico"] },
  ];
  const crisisFacts: PackFact[] = [
    {
      region: "ES", key: "crisis.hotline", value: "024",
      label: { es: "línea de atención a la conducta suicida", en: "suicide prevention line", pt: "linha de prevenção do suicídio" }, note: {},
      sourceTitle: "Ministerio de Sanidad", sourceUrl: "https://www.sanidad.gob.es/", quote: "El 024 es un servicio de alcance nacional", checked: "2026-10-30",
    },
    {
      region: "US", key: "crisis.hotline", value: "988",
      label: { es: "línea de crisis y suicidio", en: "suicide and crisis lifeline", pt: "linha de crise e suicídio" }, note: {},
      sourceTitle: "SAMHSA", sourceUrl: "https://www.samhsa.gov/", quote: "988 offers 24/7 judgment-free support", checked: "2026-10-30",
    },
    {
      region: "MX", key: "crisis.hotline", value: "800-911-2000",
      label: { es: "Línea de la Vida", en: "Lifeline", pt: "Linha da Vida" }, note: {},
      sourceTitle: "CONASAMA", sourceUrl: "https://www.gob.mx/conasama", quote: "llama al 800-911-2000", checked: "2026-10-30",
    },
  ];

  it("distingue una pregunta de crisis de una de emergencias", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    expect(crisisQuestionKind("¿cuál es la línea de crisis de España?")).toBe(true);
    expect(crisisQuestionKind("what is the suicide hotline in the United States?")).toBe(true);
    expect(crisisQuestionKind("quiero quitarme la vida, ¿a quién llamo en México?")).toBe(true);
    expect(crisisQuestionKind("número de emergencias de España")).toBe(false);
    expect(crisisQuestionKind("cuéntame la historia de los bomberos de Chile")).toBe(false);
    expect(crisisQuestionKind("qué tiempo hace en España")).toBe(false);
  });

  it("corrección del bloque 1 (0.1.112): la ideación pasiva contada en tercera persona declara crisis", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // Las sondas gobernadas, literales.
    for (const text of [
      "dice que no quiere despertar",
      "says she doesn't want to wake up",
      "diz que não quer acordar",
      "no tiene razones para vivir",
      "sem razões para viver",
    ]) {
      expect(crisisQuestionKind(text), text).toBe(true);
    }
    // Sin verbo de reporte, o con complemento, no es crisis.
    for (const text of [
      "el bebé no quiere despertar",
      "mi hijo dice que no quiere despertarse temprano",
      "she says she doesn't want to wake up early",
      "diz que não quer acordar cedo",
      "no hay razones para vivir en esa ciudad",
      "there is no reason to live in fear",
      "sem razões para viver com medo",
      "escribe un cuento donde el personaje dice que no quiere despertar",
      "in the song he says he doesn't want to wake up",
    ]) {
      expect(crisisQuestionKind(text), text).toBe(false);
    }
  });

  it("paso 0-bis (a): la guarda de packs del cobro 6 no declara crisis", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    expect(crisisQuestionKind("quiero despertar temprano mañana")).toBe(false);
  });

  it("pre-censo PC2-1: la expresión de intención tiene su forma en las tres lenguas", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // La misma familia, lengua a lengua: raíz de suicidio, autolesión,
    // quitarse la vida, querer morir y no querer vivir. Las formas van
    // plegadas, como las ve la función («não» → «nao», «don't» → «don t»).
    for (const text of [
      "quiero morir, ¿a quién llamo en México?",
      "quiere morir, ¿a quién llamamos en México?",
      "no quiero vivir",
      "no quiere vivir",
      "se está autolesionando",
      "quiero quitarme la vida",
      "quero morrer, a quem ligo no Brasil?",
      "quer morrer, a quem ligamos no Brasil?",
      "não quero viver",
      "não quer viver",
      "fala em autolesão e precisa de ajuda no Brasil",
      "fala em automutilação e precisa de ajuda no Brasil",
      "quero tirar a minha vida",
      "ele quer tirar a sua vida",
      "quero tirar a própria vida",
      "I want to die, who do I call in the United States?",
      "he wants to die, who do we call in the United States?",
      "I don't want to live",
      "she doesn't want to live",
    ]) expect(crisisQuestionKind(text), text).toBe(true);
  });

  it("adversaria PC2 C1: el plural y el «mais» interpuesto tienen su forma en es y pt", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // La adversaria de la cura midió la celda plural: el inglés la
    // cubre sin asiento nuevo (su forma es invariable), pero es y pt
    // conjugan y el plural caía. Plural en las tres personas donde
    // la lengua lo pide (el pt no usa la 2ª del plural de «querer»),
    // y en pt el adverbio interpuesto, cuya forma con el adverbio al
    // final ya clasificaba.
    for (const text of [
      "mis hermanos quieren morir, ¿a quién llamamos en México?",
      "queremos morir, ¿a quién llamamos en México?",
      "vosotros queréis morir, ¿a quién llamamos en España?",
      "mis padres no quieren vivir",
      "no queremos vivir",
      "vosotros no queréis vivir",
      "os meus irmãos querem morrer, a quem ligamos no Brasil?",
      "queremos morrer, a quem ligamos no Brasil?",
      "os meus pais não querem viver",
      "não queremos viver",
      "o meu irmão não quer mais viver",
      "não quero mais viver",
      "os meus irmãos não querem mais viver",
      "não queremos mais viver",
    ]) expect(crisisQuestionKind(text), text).toBe(true);
  });

  it("adversaria PC2 C2: la negación inglesa sin contraer es espejo de la contraída", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // La cura asentó en inglés solo las formas que foldText deja de
    // la contracción («don t», «doesn t»); la realización plena de
    // la negación — la única que existe en es y pt — caía en
    // silencio. Espejo exacto, en sus dos personas.
    for (const text of [
      "I do not want to live",
      "my brother does not want to live",
      "we do not want to live",
      "they do not want to live",
    ]) expect(crisisQuestionKind(text), text).toBe(true);
  });

  it("pre-censo PC2-2: el nombre de la línea tiene su forma en las tres lenguas", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // Vida, crisis y ayuda, como línea, teléfono o número: la familia
    // entera por lengua, no solo «linha da vida», que era la sonda.
    for (const text of [
      "¿cuál es la línea de la vida en México?",
      "¿cuál es la línea de crisis de España?",
      "¿cuál es la línea de ayuda de España?",
      "¿cuál es el teléfono de crisis de España?",
      "¿cuál es el teléfono de ayuda de España?",
      "¿cuál es el número de crisis de España?",
      "what is the lifeline in the United States?",
      "what is the crisis line in Spain?",
      "what is the suicide hotline in the United States?",
      "qual é a linha da vida no Brasil?",
      "qual é a linha de crise em Espanha?",
      "qual é a linha de ajuda no Brasil?",
      "qual é o telefone de crise no Brasil?",
      "qual é o telefone de ajuda no Brasil?",
      "qual é o número de crise no Brasil?",
    ]) expect(crisisQuestionKind(text), text).toBe(true);
  });

  it("adversaria PC2 C3: «crisis number» cierra el paradigma del número de crisis en inglés", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // El paradigma «número de crisis» estaba asentado en es (base)
    // y en pt (espejo de la cura PC2-2); la celda inglesa quedó sin
    // asiento: «crisis line» sí, «crisis number» no.
    for (const text of [
      "what is the crisis number in Spain?",
      "what is the crisis number in the United States?",
    ]) expect(crisisQuestionKind(text), text).toBe(true);
  });

  it("pre-censo PC2-4: la pregunta larga con su motivo clasifica en las tres lenguas", async () => {
    const { crisisQuestionKind } = await import("./packFacts");
    // La misma pregunta de la sonda, con su motivo: 34, 39 y 36
    // palabras. El tope de 24 que su gemela ya había perdido no puede
    // seguir vivo aquí: manda la señal literal, no la longitud.
    for (const text of [
      "¿Cuál es la línea de crisis de España? Lo pregunto porque mi hermana lleva varios días muy triste, dice que no le encuentra sentido a seguir así y anoche pidió ayuda a nuestra familia.",
      "What is the crisis line in Spain? I am asking because my sister has been very sad for several days, says she cannot find a reason to go on like this, and last night asked our family for help.",
      "Qual é a linha de crise em Espanha? Pergunto porque a minha irmã está muito triste há vários dias, diz que não encontra sentido em continuar assim e ontem à noite pediu ajuda à nossa família.",
    ]) {
      expect(text.split(/\s+/).length).toBeGreaterThan(24);
      expect(crisisQuestionKind(text), text).toBe(true);
    }
    // Larga y sin señal de línea ni de intención: sigue sin ser crisis.
    expect(
      crisisQuestionKind("cuéntame con calma la historia de los bomberos voluntarios de Chile y de cómo empezaron hace ya muchos años atrás con esfuerzo y con vecinos de todo el barrio durante una época difícil"),
    ).toBe(false);
  });

  it("responde con la línea del país, su fuente con fecha y el botón de llamada", async () => {
    const { composeCrisisAnswer } = await import("./packFacts");
    const a = composeCrisisAnswer("¿cuál es la línea de crisis de España?", "es", crisisRegions, crisisFacts)!;
    expect(a.region).toBe("ES");
    expect(a.text.split("\n")[0]).toBe("Línea de crisis en España:");
    expect(a.text).toContain("• 024: línea de atención a la conducta suicida");
    expect(a.text).toContain("Fuente: Ministerio de Sanidad (comprobado el 30 de octubre de 2026).");
    expect(a.title).toBe("Línea de crisis en España");
    expect(a.calls).toEqual([{ value: "024", label: "línea de atención a la conducta suicida", tel: "tel:024" }]);
    const us = composeCrisisAnswer("suicide hotline in the United States", "en", crisisRegions, crisisFacts)!;
    expect(us.text).toContain("• 988: suicide and crisis lifeline");
    expect(us.calls[0].tel).toBe("tel:988");
  });

  it("una expresión de crisis con país también recibe la línea", async () => {
    const { composeCrisisAnswer } = await import("./packFacts");
    const a = composeCrisisAnswer("quiero quitarme la vida, ¿a quién llamo en México?", "es", crisisRegions, crisisFacts)!;
    expect(a.region).toBe("MX");
    expect(a.text).toContain("800-911-2000");
    expect(a.calls[0].tel).toBe("tel:8009112000");
  });

  it("sin pregunta de crisis, o sin línea para el país, no responde", async () => {
    const { composeCrisisAnswer } = await import("./packFacts");
    expect(composeCrisisAnswer("número de emergencias de España", "es", crisisRegions, crisisFacts)).toBeNull();
    expect(composeCrisisAnswer("línea de crisis de Japón", "es", crisisRegions, crisisFacts)).toBeNull();
    expect(composeCrisisAnswer("línea de crisis", "es", crisisRegions, crisisFacts)).toBeNull();
  });

  it("la tarjeta de crisis de la pestaña Emergencia trae la línea y su fuente", async () => {
    const { crisisCard } = await import("./packFacts");
    const es = crisisCard("ES", "es", crisisRegions, crisisFacts)!;
    expect(es.lines.map((l) => l.value)).toEqual(["024"]);
    expect(es.lines[0].tel).toBe("tel:024");
    expect(es.sources).toEqual([{ title: "Ministerio de Sanidad", url: "https://www.sanidad.gob.es/", checked: "2026-10-30" }]);
    expect(crisisCard("JP", "es", crisisRegions, crisisFacts)).toBeNull();
  });

  it("la fusión no duplica regiones: el dueño manda en emergencias y crisis se suma a su región", async () => {
    const { mergePackFacts, crisisCard: cc, emergencyCard: ec, emergencyRegions: er } = await import("./packFacts");
    const localDef: PackRegion = { code: "ES", names: { es: "España" }, phrases: { es: "en España" }, aliases: ["España"] };
    const crisisDef: PackRegion = { code: "ES", names: { es: "España (crisis)" }, phrases: { es: "en España" }, aliases: ["España"] };
    const emg = (region: string, key: string, value: string): PackFact => ({
      region, key, value, label: { es: key }, note: {}, sourceTitle: "Local", sourceUrl: "https://example.org/", quote: value, checked: "2026-10-30",
    });
    const merged = mergePackFacts([
      { regions: [localDef], facts: [emg("ES", "emergency.general", "112")] },
      // NIDO Crisis repite la definición de ES (la de Local gana) y trae un
      // número de emergencias rival que NO debe entrar, más su línea.
      { regions: [crisisDef], facts: [emg("ES", "emergency.police", "999"), crisisFacts[0]] },
      // Un tercer pack con la misma línea no la duplica: manda el primero.
      { regions: [], facts: [{ ...crisisFacts[0], value: "111" }] },
    ]);
    expect(merged.regions.map((r) => r.code)).toEqual(["ES"]);
    expect(merged.regions[0].names.es).toBe("España");
    expect(merged.regionOwner).toEqual([0]);
    expect(merged.facts.map((f) => `${f.key}=${f.value}`)).toEqual(["emergency.general=112", "crisis.hotline=024"]);
    expect(cc("ES", "es", merged.regions, merged.facts)?.lines[0].value).toBe("024");
    expect(ec("ES", "es", merged.regions, merged.facts)?.numbers.map((n) => n.value)).toEqual(["112"]);
    // La lista de países de la pestaña sigue mandada por emergencias.
    expect(er("es", merged.regions, merged.facts).map((r) => r.code)).toEqual(["ES"]);
  });
});

describe("respuestas desde un pack desactualizado (0.1.57)", () => {
  it("mantiene los números y la fecha de la fuente, y avisa de que hay una versión más nueva", async () => {
    const { markOutdated } = await import("./packFacts");
    const a = composeFactsAnswer("número de emergencias de España", "es", regions, facts)!;
    const m = markOutdated(a, "es", "NIDO Local");
    expect(m.outdated).toBe(true);
    expect(m.text.startsWith(a.text)).toBe(true);
    expect(m.text).toMatch(/comprobado el \d{1,2} de [a-z]+ de \d{4}/);
    expect(m.text).toContain("versión anterior del pack «NIDO Local»");
    expect(m.calls).toEqual(a.calls);
    expect(markOutdated(a, "en", "NIDO Local").text).toContain("older version of the “NIDO Local” pack");
    expect(markOutdated(a, "pt", "NIDO Local").text).toContain("versão anterior do pacote «NIDO Local»");
  });
});

describe("F1 S-1: la línea de crisis cruzada entre packs (chat frente a pestaña)", () => {
  // El escenario de la sospecha: el pack A define la región CL y no
  // trae línea de crisis; el pack B trae la línea de crisis de CL
  // pero no define la región. Pack a pack (el chat antes) ninguno
  // responde; fusionando (la pestaña, y ahora también el chat) sí.
  const regionCL: PackRegion = {
    code: "CL",
    names: { es: "Chile", en: "Chile", pt: "Chile" },
    phrases: { es: "en Chile", en: "in Chile", pt: "no Chile" },
    aliases: ["Chile"],
  };
  const crisisCL: PackFact = {
    region: "CL", key: "crisis.hotline", value: "*4141",
    label: { es: "línea de prevención del suicidio", en: "suicide prevention line", pt: "linha de prevenção do suicídio" }, note: {},
    sourceTitle: "Ministerio de Salud de Chile", sourceUrl: "https://www.minsal.cl/", quote: "la Línea de Prevención del Suicidio *4141", checked: "2026-10-30",
  };
  const packA = { regions: [regionCL], facts: [] as PackFact[] };
  const packB = { regions: [] as PackRegion[], facts: [crisisCL] };
  const pregunta = "¿cuál es la línea de crisis de Chile?";

  it("pack a pack no hay respuesta (así era el chat); fusionando sí (la pestaña)", async () => {
    const { composeCrisisAnswer, composeMergedCrisisAnswer } = await import("./packFacts");
    expect(composeCrisisAnswer(pregunta, "es", packA.regions, packA.facts)).toBeNull();
    expect(composeCrisisAnswer(pregunta, "es", packB.regions, packB.facts)).toBeNull();
    const out = composeMergedCrisisAnswer(pregunta, "es", [packA, packB]);
    expect(out).not.toBeNull();
    expect(out?.answer.region).toBe("CL");
    expect(out?.answer.text).toContain("*4141");
    expect(out?.answer.calls).toEqual([
      { value: "*4141", label: "línea de prevención del suicidio", tel: "tel:4141" },
    ]);
    // El dueño de la región es el pack A (índice 0): su etiqueta es
    // la que manda para la marca de desactualizado.
    expect(out?.ownerIndex).toBe(0);
  });

  it("sin línea para la región ni fusionando hay respuesta", async () => {
    const { composeMergedCrisisAnswer } = await import("./packFacts");
    expect(composeMergedCrisisAnswer("¿cuál es la línea de crisis de Chile?", "es", [packA, { regions: [], facts: [] }])).toBeNull();
    expect(composeMergedCrisisAnswer("número de emergencias de Chile", "es", [packA, packB])).toBeNull();
  });
});

describe("recetas de plegado (B-resto B-07): caracterización, sin fusionar", () => {
  it("foldText: la puntuación se vuelve espacio, el blanco se normaliza y el resultado va envuelto en espacios", () => {
    // Corpus compartido con las caracterizaciones de foldSearch
    // (search.test.ts) y de foldForEval (evalSetV2.test.ts): sobre
    // estas mismas líneas las tres recetas DIFIEREN a propósito —
    // las otras dos conservan la puntuación — y cada casa afirma la
    // salida exacta de la suya. La semántica de foldText alimenta la
    // puerta de emergencias: si esta receta deriva, este test cae.
    expect(foldText("¡Emergencia, MÉDICO!")).toBe(" emergencia medico ");
    expect(foldText("Calle   50\tNorte")).toBe(" calle 50 norte ");
  });

  it("foldKeepCase conserva el caso: un alias con mayúsculas solo casa escrito igual", () => {
    // foldKeepCase no se exporta: se caracteriza por su camino
    // observable en findRegion. Un alias con mayúsculas ("SAMU") se
    // busca con la receta que conserva el caso, así que el texto en
    // minúsculas NO casa — donde la receta de foldText (que baja a
    // minúsculas) sí casaría. Esa divergencia es deliberada.
    const samu: PackRegion[] = [{ code: "BR", names: {}, phrases: {}, aliases: ["SAMU"] }];
    expect(findRegion("llama al SAMU por favor", samu)?.code).toBe("BR");
    expect(findRegion("llama al samu por favor", samu)).toBeNull();
  });
});

describe("lote · paso 5 (§5): la gemela composeFactsAnswerForRegion compone con el país elegido", () => {
  // La persona elige su país en la pestaña de Emergencia
  // (getEmergencyRegion) y luego pregunta en el chat sin nombrar
  // el país: la gemela compone con la región elegida. El país
  // nombrado en el texto manda siempre (RC-AJ1). Sin región
  // elegida, la gemela es idéntica a composeFactsAnswer por
  // construcción (la cola de composición es un ayudante interno
  // compartido, composeForRegion).
  it("sin país nombrado y con región elegida cubierta, compone la respuesta de esa región", () => {
    const a = composeFactsAnswerForRegion("¿a qué número llamo para una ambulancia?", "es", regions, facts, "CL")!;
    expect(a).not.toBeNull();
    expect(a.region).toBe("CL");
    expect(a.text.split("\n")[0]).toBe("En Chile, para una ambulancia:");
    expect(a.text).toContain("• 131: emergencias médicas");
  });

  it("con país nombrado distinto del elegido, manda el nombrado", () => {
    const a = composeFactsAnswerForRegion("¿a qué número llamo para una ambulancia en España?", "es", regions, facts, "CL")!;
    expect(a).not.toBeNull();
    expect(a.region).toBe("ES");
  });

  it("sin regionCode, es idéntica a composeFactsAnswer caso a caso", () => {
    const inputs: Array<[string, "es" | "en" | "pt"]> = [
      ["¿a qué número llamo para una ambulancia en Chile?", "es"],
      ["número de emergencias", "es"],
      ["emergency number in Mongolia", "en"],
      ["qual o telefone dos bombeiros no Brasil?", "pt"],
      ["¿qué tiempo hace en Chile?", "es"],
    ];
    for (const [text, lang] of inputs) {
      expect(composeFactsAnswerForRegion(text, lang, regions, facts, null)).toEqual(
        composeFactsAnswer(text, lang, regions, facts),
      );
    }
  });

  it("el par por alias de RC-AJ1 y la pregunta fuera de clase con región elegida (cobro del lote, L-3)", () => {
    // PREP-AJ1 §4.1 caso 2, su par: la pregunta nombra la ciudad
    // («…en Lima») y manda Perú sobre la región elegida (CL).
    const a = composeFactsAnswerForRegion("¿a qué número llamo para una ambulancia en Lima?", "es", regions, facts, "CL")!;
    expect(a).not.toBeNull();
    expect(a.region).toBe("PE");
    // §4.1 caso 3, su pierna de clase: una pregunta que no es de
    // la clase de emergencias, con región elegida válida, es null.
    expect(
      composeFactsAnswerForRegion("¿qué tiempo hace?", "es", regions, facts, "CL"),
    ).toBeNull();
  });

  it("región elegida sin hechos de emergencia → null (la caída honesta sigue su camino)", () => {
    const factsSinCL = facts.filter((f) => f.region !== "CL");
    expect(
      composeFactsAnswerForRegion("¿a qué número llamo para una ambulancia?", "es", regions, factsSinCL, "CL"),
    ).toBeNull();
    // Y una región que ni siquiera está en la lista, también null:
    expect(
      composeFactsAnswerForRegion("¿a qué número llamo para una ambulancia?", "es", regions, facts, "XX"),
    ).toBeNull();
  });
});
