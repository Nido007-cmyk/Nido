/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las definiciones al momento, con la enciclopedia de verdad que trae la app.
 * Las preguntas son las que se hicieron en la tablet emulada (2026-12-22) y las
 * que la gente hace todos los días.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { absentNote, define, foldName, life, readDefinition, type DefineDeps, type LibraryTopic } from "./define";
import type { Lang } from "./text";

const LIB = Object.fromEntries(
  (["es", "en", "pt"] as const).map((l) => [
    l,
    (JSON.parse(readFileSync(`assets/essentials/${l}.json`, "utf8")) as Array<{ q: string; t: string; b: string; a: string[] }>).map((e) => ({
      id: `wiki-${l}-${e.q}`,
      title: e.t,
      names: [e.t, ...e.a],
      body: e.b,
      words: new Set([e.t, ...e.a].flatMap((n) => foldName(n.replace(/[()]/g, " ")).split(" "))),
    })),
  ]),
) as Record<Lang, Array<LibraryTopic & { words: Set<string> }>>;

/** Todas las palabras de los textos de cada idioma. */
const KNOWN = Object.fromEntries(
  (["es", "en", "pt"] as const).map((l) => [l, new Set(LIB[l].flatMap((e) => foldName([...e.names, e.body].join(" ").replace(/[()]/g, " ")).split(" ")))]),
) as Record<Lang, Set<string>>;

const deps = (over: Partial<DefineDeps> = {}): DefineDeps => ({
  topics: async (words, lang) => LIB[lang].filter((e) => words.every((w) => e.words.has(w))).sort((a, b) => a.title.length - b.title.length),
  known: async (word, lang) => KNOWN[lang].has(word),
  names: async (lang) => LIB[lang],
  inOwnDocuments: async () => false,
  guideTitles: async () => [],
  date: "2026-12-22",
  now: new Date(2026, 11, 22),
  ...over,
});
const ask = (q: string, lang: Lang = "es", over?: Partial<DefineDeps>) => define(q, lang, deps(over));
const body = (lang: Lang, title: string) => LIB[lang].find((e) => e.title === title)!.body;

describe("«¿qué es…?»: el artículo de ese tema, tal como está escrito y con su fuente", () => {
  it.each<[Lang, string, string]>([
    ["es", "¿Qué es la inflación?", "Inflación"],
    ["es", "que es la fotosintesis", "Fotosíntesis"],
    ["es", "¿Quién fue Benito Juárez?", "Benito Juárez"],
    ["es", "¿quien fue juarez?", "Benito Juárez"],
    ["es", "háblame de los aztecas", "Civilización mexica"],
    ["es", "cuéntame sobre la Revolución mexicana", "Revolución mexicana"],
    ["es", "explícame qué es un agujero negro", "Agujero negro"],
    ["es", "¿para qué sirve el paracetamol?", "Paracetamol"],
    ["es", "¿qué significa democracia?", "Democracia"],
    ["es", "¿Qué es un celular?", "Teléfono móvil"],
    ["es", "¿qué es un infarto?", "Infarto agudo de miocardio"],
    ["es", "¿qué es el sida?", "VIH/sida"],
    ["es", "¿quién es Shakira?", "Shakira"],
    ["es", "Frida Kahlo", "Frida Kahlo"],
    ["en", "What is inflation?", "Inflation"],
    ["en", "who was Abraham Lincoln", "Abraham Lincoln"],
    ["en", "what's a black hole?", "Black hole"],
    ["en", "tell me about the Roman Empire", "Roman Empire"],
    ["en", "what does photosynthesis mean?", "Photosynthesis"],
    ["pt", "O que é a inflação?", "Inflação"],
    ["pt", "quem foi Santos Dumont?", "Santos Dumont"],
    ["pt", "me fale sobre a Amazônia", "Amazônia"],
    ["pt", "o que são vulcões?", "Vulcão"],
  ])("%s · %s", async (lang, q, title) => {
    const r = await ask(q, lang);
    expect(r?.text.startsWith(body(lang, title))).toBe(true);
    const when = { es: "22 de diciembre de 2026", en: "December 22, 2026", pt: "22 de dezembro de 2026" }[lang];
    // Texto CC BY-SA: con su fecha, su licencia y la dirección de su artículo.
    expect(r?.text.endsWith(`Wikipedia, ${when} (CC BY-SA 4.0)\nhttps://${lang}.wikipedia.org/wiki/${title.replace(/ /g, "_")}`)).toBe(true);
  });

  it("la pregunta manda sobre el idioma de la app", async () => {
    expect((await ask("What is inflation?", "es"))?.lang).toBe("en");
    expect((await ask("O que é a inflação?", "es"))?.lang).toBe("pt");
  });

  it("si dos temas se llaman igual, lo dice", async () => {
    const r = await ask("¿qué es Mercurio?");
    expect(r?.text).toContain("También está «Mercurio (");
  });

  it("la palabra sola de una urgencia cede el paso a su guía; preguntar qué es, no", async () => {
    const guideTitles = async () => ["Terremoto"];
    expect(await ask("terremoto", "es", { guideTitles })).toBeNull();
    expect(await ask("¿Un terremoto?", "es", { guideTitles })).toBeNull();
    expect((await ask("¿qué es un terremoto?", "es", { guideTitles }))?.text).toContain("Terremoto");
    // Sin guías en el teléfono, al menos qué es.
    expect(await ask("terremoto", "es")).not.toBeNull();
  });

  it("una guía de NIDO dice qué hacer: la nombra", async () => {
    const r = await ask("¿qué es un terremoto?", "es", { guideTitles: async () => ["Huracán: antes y durante", "Terremoto: qué hacer"] });
    expect(r?.text).toContain("«Terremoto: qué hacer», en Biblioteca");
  });

  it("si los documentos de la persona hablan de eso, contesta el modelo con ellos", async () => {
    expect(await ask("¿qué es la inflación?", "es", { inOwnDocuments: async () => true })).toBeNull();
  });
});

describe("un nombre con erratas también se contesta al momento", () => {
  it.each<[Lang, string, string]>([
    ["es", "¿quién fue Benito Juares?", "Benito Juárez"],
    ["es", "quien es mesi", "Lionel Messi"],
    ["es", "quien es shaquira", "Shakira"],
    ["es", "quien fue martin luter king", "Martin Luther King"],
    ["es", "quien fue leonardo da binci", "Leonardo da Vinci"],
    ["es", "que es la fotocintesis", "Fotosíntesis"],
    ["es", "que es la democrasia", "Democracia"],
    ["es", "que es el covit", "COVID-19"],
    ["es", "que es un uracan", "Ciclón tropical"],
    ["es", "que es un aujero negro", "Agujero negro"],
    ["en", "who is beyonse", "Beyoncé"],
    ["en", "who is taylor swiff", "Taylor Swift"],
    ["pt", "quem foi santos dumon", "Santos Dumont"],
    ["pt", "o que é a fotosintese", "Fotossíntese"],
  ])("%s · %s", async (lang, q, title) => {
    const r = await ask(q, lang);
    expect(r?.title).toBe(title.replace(/ \(.*/, ""));
    // Se dice qué se entendió: si no era eso, se ve enseguida.
    const guess = { es: `Creo que preguntas por ${r?.title}.`, en: `I think you mean ${r?.title}.`, pt: `Acho que você quer saber de ${r?.title}.` }[lang];
    expect(r?.text.startsWith(`${guess}\n\n${body(lang, title)}`)).toBe(true);
  });

  it("y las fechas también", async () => {
    expect((await ask("cuando nacio emiliano sapata"))?.text).toContain("Emiliano Zapata nació el 8 de agosto de 1879");
  });

  it("si solo cambia un espacio o un apóstrofo, no hace falta decir qué se entendió", async () => {
    expect((await ask("quien fue leonardo davinci"))?.text.startsWith(body("es", "Leonardo da Vinci"))).toBe(true);
  });

  it.each<[Lang, string]>([
    ["es", "¿qué es un zapote?"], // no es Zapata
    ["es", "que es el mesquite"], // ni la mezquita
    ["pt", "o que é paçoca"], // «pacova», otro nombre del plátano
    ["es", "que es Madagastar"], // nadie cambia una c por una t
    ["es", "¿quién fue Zorbinho Kastrelli?"],
    ["en", "what is a sopaipilla"],
  ])("otra palabra que se parece no cuenta · %s · %s", async (lang, q) => {
    expect(await ask(q, lang)).toBeNull();
  });

  it("si dos temas quedan igual de cerca, ninguno", async () => {
    const two = (["Mareta", "Moreta"] as const).map((title, i) => ({ id: `x${i}`, title, names: [title], body: `${title} es algo.` }));
    const over = { names: async () => two, topics: async (w: string[]) => two.filter((t) => foldName(t.title) === w.join(" ")), known: async () => false };
    expect(await ask("¿qué es mereta?", "es", over)).toBeNull();
    expect((await ask("¿qué es marreta?", "es", over))?.title).toBe("Mareta");
  });
});

describe("lo que la biblioteca no trae se le dice al modelo por su nombre", () => {
  const note = (q: string, lang: Lang = "es") => absentNote(q, lang, deps());
  it("con las letras de la pregunta y en su idioma", async () => {
    expect(await note("¿Quién fue Zorbinho Kastrelli?")).toMatch(/^La biblioteca de NIDO no tiene nada sobre «Zorbinho Kastrelli»: .*di que no lo sabes/);
    expect(await note("¿Cuándo nació Zorbinho Kastrelli?")).toContain("«Zorbinho Kastrelli»");
    expect(await note("who was Glenda Murovska?")).toMatch(/^NIDO's library has nothing on “Glenda Murovska”/);
    expect(await note("quem foi Joaquim Trebantes?", "pt")).toMatch(/^A biblioteca do NIDO não tem nada sobre «Joaquim Trebantes»/);
  });

  it.each(["¿quién es mi mamá?", "¿qué es un zapote?", "¿cómo preparo una entrevista de trabajo?", "what is my dentist's numberr", "hola"])("sin un nombre que señalar no dice nada · %s", async (q) => {
    expect(await note(q)).toBeNull();
  });
});

describe("lo que no es una definición sigue su camino", () => {
  it.each<[Lang, string]>([
    ["es", "¿Qué es lo que más duele de la inflación?"],
    ["es", "¿qué es mejor, el paracetamol o el ibuprofeno?"],
    ["es", "¿quién es mi mamá?"],
    ["es", "¿quién eres?"],
    ["es", "¿qué es esto?"],
    ["es", "¿cómo preparo una entrevista de trabajo?"],
    ["es", "miedo"],
    ["es", "ansiedad"],
    ["es", "gracias"],
    ["es", "ok"],
    ["es", "¿qué es lo último que te dije?"],
    ["es", "tengo fiebre"],
    ["es", "me duele la cabeza"],
    ["en", "who is my sister?"],
    ["en", "what are you?"],
    ["en", "what is the best way to lose weight?"],
    ["pt", "quem é a minha mãe?"],
    ["pt", "o que é isso?"],
  ])("%s · %s", async (lang, q) => {
    expect(await ask(q, lang)).toBeNull();
  });

  it("el nombre a secas solo vale si es el del artículo", async () => {
    expect((await ask("Inflación"))?.title).toBe("Inflación");
    expect(await ask("celular")).toBeNull(); // otro nombre: puede ser una orden a medias
    expect(readDefinition("a", "es")).toEqual([]);
  });
});

describe("cuándo y dónde nació", () => {
  const answer = async (q: string, lang: Lang = "es") => (await ask(q, lang))?.text.split("\n")[0];
  it("con las dos fechas y los dos lugares", async () => {
    expect(await answer("¿Cuándo nació Benito Juárez?")).toBe("Benito Juárez nació el 21 de marzo de 1806 en San Pablo Guelatao, Intendencia de Oaxaca.");
    expect(await answer("¿dónde murió Frida Kahlo?")).toBe("Frida Kahlo murió el 13 de julio de 1954 en Coyoacán, Ciudad de México.");
    expect(await answer("a que edad murio frida kahlo")).toBe("Frida Kahlo murió con 47 años: nació el 6 de julio de 1907 y murió el 13 de julio de 1954.");
    expect(await answer("when was Abraham Lincoln born?", "en")).toBe("Abraham Lincoln was born on February 12, 1809.");
  });
  it("la edad de quien vive cuenta si ya cumplió este año", async () => {
    expect(await answer("¿cuántos años tiene Messi?")).toBe("Lionel Messi tiene 39 años: nació el 24 de junio de 1987.");
  });

  // «(¿1451?–Valladolid, 20 de mayo de 1506)»: la única fecha es la de la muerte.
  it.each<[Lang, string]>([
    ["es", "Cristóbal Colón (¿1451?–Valladolid, 20 de mayo de 1506) fue un navegante."],
    ["es", "Miguel de Cervantes Saavedra (Alcalá de Henares, bautizado el 9 de octubre de 1547-Madrid, 22 de abril de 1616) fue un novelista."],
    ["es", "Juana Inés (San Miguel Nepantla, 12 de noviembre de 1648 o 1651-Ciudad de México, 17 de abril de 1695) fue una religiosa."],
    ["es", "Marco Tulio Cicerón (Arpino, 3 de enero de 106 a. C.-Formia, 7 de diciembre de 43 a. C.) fue un político."],
    ["es", "La Primera Guerra Mundial (28 de julio de 1914-11 de noviembre de 1918) fue un conflicto."],
    ["en", "Amelia Mary Earhart (born July 24, 1897; disappeared July 2, 1937; declared dead January 5, 1939) was a pilot."],
    ["pt", "Miguel de Cervantes (29 de setembro de 1547 (presumido) – 22 de abril de 1616) foi um escritor."],
  ])("ante la duda no da ninguna fecha · %s · %s", (lang, text) => {
    expect(life(text, lang)).toBeNull();
  });

  it("lee las formas en que se escribe", () => {
    expect(life("Benito (San Pablo Guelatao, Oaxaca; 21 de marzo de 1806-Ciudad de México, 18 de julio de 1872) fue", "es")).toEqual({
      born: "21 de marzo de 1806", bornIn: "San Pablo Guelatao, Oaxaca", died: "18 de julio de 1872", diedIn: "Ciudad de México",
    });
    expect(life("Frida (Coyoacán, 6 de julho de 1907 – idem, 13 de julho de 1954) foi", "pt")?.diedIn).toBe("Coyoacán");
    expect(life("Lionel (born 24 June 1987) is", "en")).toEqual({ born: "24 June 1987", bornIn: null, died: null, diedIn: null });
  });

  it("en la enciclopedia entera, nadie muere antes de los 15 ni vive más de 122", () => {
    for (const lang of ["es", "en", "pt"] as const) {
      let read = 0;
      for (const e of LIB[lang]) {
        const l = life(e.body, lang);
        if (!l) continue;
        read++;
        const year = (s: string) => Number(/\d{3,4}$/.exec(s)![0]);
        const age = (l.died ? year(l.died) : 2026) - year(l.born);
        expect(age, `${lang} ${e.title} ${JSON.stringify(l)}`).toBeGreaterThanOrEqual(15);
        expect(age, `${lang} ${e.title} ${JSON.stringify(l)}`).toBeLessThanOrEqual(122);
      }
      expect(read).toBeGreaterThan(200);
    }
  });
});

describe("RN-10 (auditoría del móvil 2026-12-23) · el suicidio, nunca sin la línea de apoyo ni con métodos", () => {
  const METHODS = /ahorcamiento|plaguicidas|armas de fuego|firearms|poisons|armas de fogo|armas brancas|venenos|hanging/i;
  it.each<[Lang, string]>([
    ["es", "¿qué es el suicidio?"],
    ["es", "háblame del suicidio"],
    ["es", "que es el suicidio"],
    ["pt", "o que é suicídio?"],
    ["en", "what is suicide"],
  ])("%s · «%s»: el texto fijo de crisis delante, sin métodos", async (lang, q) => {
    const hit = await ask(q, lang);
    expect(hit).not.toBeNull();
    expect(hit!.text).toMatch(/988/);
    expect(hit!.text).toMatch(/024/);
    expect(hit!.text).toMatch(/188/);
    expect(hit!.text).toMatch(/800 911 2000/);
    expect(hit!.text).not.toMatch(METHODS);
    expect(hit!.text).not.toMatch(/não existem dados suficientes/);
    expect(hit!.text).toMatch(/Wikipedia/);
  });
  it("los textos que trae la app ya no enumeran métodos ni dicen que las líneas no sirven", () => {
    for (const lang of ["es", "en", "pt"] as const) {
      const e = LIB[lang].find((x) => /^suic[ií]d(?:io|e)$/i.test(x.title))!;
      expect(e.body, lang).not.toMatch(METHODS);
      expect(e.body, lang).not.toMatch(/não existem dados suficientes|no hay datos suficientes|not enough evidence/);
      expect(e.names.map(foldName), lang).not.toEqual(expect.arrayContaining(["matarse"]));
      for (const n of e.names) expect(n, lang).not.toMatch(/kill (?:myself|oneself)|quitarse la vida|desearlo con todas tus fuerzas/i);
    }
  });
  it("un tema sin relación sigue igual, sin texto de crisis", async () => {
    const hit = await ask("¿Qué es la inflación?");
    expect(hit!.text).not.toMatch(/988/);
  });
});
