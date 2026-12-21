// ROMPER Tanda D (2026-12-21): paridad trilingüe del enrutador y de
// la memoria de personas. La auditoría adversaria confirmó que familias
// enteras existían en un solo idioma y la frase caía al modelo:
// F4-3 «quais são minhas notas» / «what are my notes» sin ruta,
// F4-4 el borrado PT sin «elimina/deleta», F4-5 las familias sin verbo
// e inversa de rememberRouter solo en español y los plurales EN/PT
// limitados a dos nombres, F4-6 «tira … da memória» sin ruta,
// F4-7 «você tem horas?» sin ruta, F4-8 el inbox PT sin
// «verifica/confere», F4-9 «revisa um arquivo» y «visita youtube.com»
// solo en PT daban null, F4-11 «minha avo» guardada como abuelo y los
// plurales de abuelos y padres sin crear personas en PT.
// Escudo de clase EC-3: el censo de paridad al final del fichero
// (tripletas por familia + familias léxicas por idioma en las fuentes)
// falla si una familia vuelve a existir en un solo idioma.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { extractToolAction } from "./toolRouter";
import { extractPeople } from "./rememberRouter";

const NOW = new Date(2026, 10, 3, 12, 0, 0);
const people = (t: string) =>
  extractPeople(t).map((p) => ({ name: p.name, relationship: p.relationship }));

describe("F4-3 · «quais são…» / «what are my…» enrutan como el español", () => {
  it.each([
    ["quais são minhas notas", { kind: "noteList", lang: "pt" }],
    ["quais são as minhas notas", { kind: "noteList", lang: "pt" }],
    ["quais são meus lembretes", { kind: "reminderList", lang: "pt" }],
    ["quais são os meus lembretes", { kind: "reminderList", lang: "pt" }],
    ["what are my notes", { kind: "noteList", lang: "en" }],
    ["what are my reminders", { kind: "reminderList", lang: "en" }],
  ])("«%s» → %j", (text, expected) => {
    expect(extractToolAction(text, NOW)).toEqual(expected);
  });
  it.each([
    ["cuáles son mis notas", { kind: "noteList", lang: "es" }],
    ["cuáles son mis recordatorios", { kind: "reminderList", lang: "es" }],
    ["what notes do i have", { kind: "noteList", lang: "en" }],
    ["quais notas eu tenho", { kind: "noteList", lang: "pt" }],
  ])("control: «%s» → %j, como siempre", (text, expected) => {
    expect(extractToolAction(text, NOW)).toEqual(expected);
  });
});

describe("F4-4 · el borrado PT gana «elimina/deleta»", () => {
  it.each([
    ["elimina todas as minhas notas", { kind: "noteDelete", target: { type: "all" }, lang: "pt" }],
    ["deleta todas as minhas notas", { kind: "noteDelete", target: { type: "all" }, lang: "pt" }],
    ["elimina todos os meus lembretes", { kind: "reminderDelete", target: { type: "all" }, lang: "pt" }],
    ["deleta todos os meus lembretes", { kind: "reminderDelete", target: { type: "all" }, lang: "pt" }],
  ])("«%s»", (text, expected) => {
    expect(extractToolAction(text, NOW)).toEqual(expected);
  });
  it.each([
    ["apaga todas as minhas notas", { kind: "noteDelete", target: { type: "all" }, lang: "pt" }],
    ["elimina todas mis notas", { kind: "noteDelete", target: { type: "all" }, lang: "es" }],
    ["delete all my notes", { kind: "noteDelete", target: { type: "all" }, lang: "en" }],
  ])("control: «%s» → %j, como siempre", (text, expected) => {
    expect(extractToolAction(text, NOW)).toEqual(expected);
  });
  it("el borrado de una nota PT con «elimina» también enruta", () => {
    expect(extractToolAction("elimina minha nota do mercado", NOW)).toMatchObject({
      kind: "noteDelete",
      lang: "pt",
    });
  });
});

describe("F4-5 · rememberRouter: sin verbo, inversa y plurales en los tres idiomas", () => {
  it("sin verbo EN: «remember my brother John»", () => {
    expect(people("remember my brother John")).toEqual([
      { name: "John", relationship: "brother" },
    ]);
  });
  it("sin verbo PT: «lembra que meu irmão João»", () => {
    expect(people("lembra que meu irmão João")).toEqual([
      { name: "João", relationship: "irmão" },
    ]);
  });
  it("control sin verbo ES: «recuerda que mi hermano Juan»", () => {
    expect(people("recuerda que mi hermano Juan")).toEqual([
      { name: "Juan", relationship: "hermano" },
    ]);
  });
  it("el posesivo EN no es presentación: el ejemplo del carrusel no crea persona", () => {
    // «my friend Laura's birthday is…» es un hecho sobre Laura: lo
    // guarda la ruta de hechos (limpio), no la de personas (crudo).
    expect(
      extractPeople(
        "Remember that my friend Laura's birthday is June 8th and she loves tulips. Save it so you can remind me in time."
      )
    ).toEqual([]);
  });
  it("inversa PT: «se chama João, é meu irmão»", () => {
    expect(people("se chama João, é meu irmão")).toEqual([
      { name: "João", relationship: "irmão" },
    ]);
  });
  it("inversa EN: «John is my brother»", () => {
    expect(people("John is my brother")).toEqual([
      { name: "John", relationship: "brother" },
    ]);
  });
  it("inversa EN larga: «his name is John, he is my brother»", () => {
    expect(people("his name is John, he is my brother")).toEqual([
      { name: "John", relationship: "brother" },
    ]);
  });
  it("control inversa ES: «se llama Juan, es mi hermano»", () => {
    expect(people("se llama Juan, es mi hermano")).toEqual([
      { name: "Juan", relationship: "hermano" },
    ]);
  });
  it("plurales EN por comas: «my kids are called Leo, Max and Ana»", () => {
    expect(people("my kids are called Leo, Max and Ana")).toEqual([
      { name: "Leo", relationship: "kid" },
      { name: "Max", relationship: "kid" },
      { name: "Ana", relationship: "kid" },
    ]);
  });
  it("plurales PT por comas: «meus filhos se chamam Leo, Max e Ana»", () => {
    expect(people("meus filhos se chamam Leo, Max e Ana")).toEqual([
      { name: "Leo", relationship: "filho" },
      { name: "Max", relationship: "filho" },
      { name: "Ana", relationship: "filho" },
    ]);
  });
  it("control plurales ES por comas: «mis hijos se llaman Leo, Max y Ana»", () => {
    expect(people("mis hijos se llaman Leo, Max y Ana")).toEqual([
      { name: "Leo", relationship: "hijo" },
      { name: "Max", relationship: "hijo" },
      { name: "Ana", relationship: "hijo" },
    ]);
  });
  it("control plurales de dos nombres EN/PT, como siempre", () => {
    expect(people("my sons are called Leo and Max")).toEqual([
      { name: "Leo", relationship: "son" },
      { name: "Max", relationship: "son" },
    ]);
    expect(people("meus filhos se chamam Leo e Max")).toEqual([
      { name: "Leo", relationship: "filho" },
      { name: "Max", relationship: "filho" },
    ]);
  });
});

describe("F4-6 · olvidar PT con «tira/tire» y objeto primero", () => {
  it("«tira meu endereço da memória» enruta a memoryForget", () => {
    expect(extractToolAction("tira meu endereço da memória", NOW)).toEqual({
      kind: "memoryForget",
      query: "meu endereço",
      lang: "pt",
    });
  });
  it("control: «apaga meu endereço da memória», como siempre", () => {
    expect(extractToolAction("apaga meu endereço da memória", NOW)).toEqual({
      kind: "memoryForget",
      query: "meu endereço",
      lang: "pt",
    });
  });
});

describe("F4-7 · la hora PT con forma de posesión", () => {
  it.each(["você tem horas?", "você tem horas", "tem horas?"])(
    "«%s» → time/pt",
    (text) => {
      expect(extractToolAction(text, NOW)).toEqual({
        kind: "time",
        what: "time",
        lang: "pt",
      });
    }
  );
  it("control: «que horas são?» y «tienes la hora», como siempre", () => {
    expect(extractToolAction("que horas são?", NOW)).toEqual({
      kind: "time",
      what: "time",
      lang: "pt",
    });
    expect(extractToolAction("tienes la hora", NOW)).toEqual({
      kind: "time",
      what: "time",
      lang: "es",
    });
  });
});

describe("F4-8 · el inbox PT gana «verifica/confere»", () => {
  it.each(["verifica minhas mensagens", "confere minhas mensagens", "verifica minhas mensagens do nido"])(
    "«%s» → nidoInbox/pt",
    (text) => {
      expect(extractToolAction(text, NOW)).toEqual({ kind: "nidoInbox", lang: "pt" });
    }
  );
  it("control: «lê minhas mensagens» y «check my inbox», como siempre", () => {
    expect(extractToolAction("lê minhas mensagens", NOW)).toEqual({
      kind: "nidoInbox",
      lang: "pt",
    });
    expect(extractToolAction("check my inbox", NOW)).toEqual({
      kind: "nidoInbox",
      lang: "en",
    });
  });
});

describe("F4-9 · archivo y enlaces PT", () => {
  it("«revisa um arquivo» → pickFile/pt", () => {
    expect(extractToolAction("revisa um arquivo", NOW)).toEqual({
      kind: "pickFile",
      analyze: true,
      lang: "pt",
    });
  });
  it("«visita youtube.com» → openLink/pt", () => {
    expect(extractToolAction("visita youtube.com", NOW)).toEqual({
      kind: "openLink",
      url: "https://youtube.com",
      lang: "pt",
    });
  });
  it("controles: «abra um arquivo» y «abre youtube.com», como siempre", () => {
    expect(extractToolAction("abra um arquivo", NOW)).toMatchObject({
      kind: "pickFile",
      lang: "pt",
    });
    expect(extractToolAction("abre youtube.com", NOW)).toEqual({
      kind: "openLink",
      url: "https://youtube.com",
      lang: "es",
    });
  });
});

describe("F4-11 · «avo» según el posesivo y plurales de abuelos y padres", () => {
  it("«minha avo» se guarda como avó (la abuela)", () => {
    expect(people("lembra que minha avo se chama Maria")).toEqual([
      { name: "Maria", relationship: "avó" },
    ]);
  });
  it("«meu avo» se guarda como avô (el abuelo)", () => {
    expect(people("lembra que meu avo se chama Manuel")).toEqual([
      { name: "Manuel", relationship: "avô" },
    ]);
  });
  it("control con acento: «minha avó» ya se guardaba bien", () => {
    expect(people("lembra que minha avó se chama Maria")).toEqual([
      { name: "Maria", relationship: "avó" },
    ]);
  });
  it("«meus avós se chamam Manuel e Maria» crea a los dos", () => {
    expect(people("lembra que meus avós se chamam Manuel e Maria")).toEqual([
      { name: "Manuel", relationship: "avô" },
      { name: "Maria", relationship: "avó" },
    ]);
  });
  it("«minhas avós se chamam Maria e Rosa» crea a las dos abuelas", () => {
    expect(people("lembra que minhas avós se chamam Maria e Rosa")).toEqual([
      { name: "Maria", relationship: "avó" },
      { name: "Rosa", relationship: "avó" },
    ]);
  });
  it("«meus pais se chamam Manuel e Maria» crea pai y mãe", () => {
    expect(people("lembra que meus pais se chamam Manuel e Maria")).toEqual([
      { name: "Manuel", relationship: "pai" },
      { name: "Maria", relationship: "mãe" },
    ]);
  });
  it("control: «meus filhos se chamam Leo e Max», como siempre", () => {
    expect(people("lembra que meus filhos se chamam Leo e Max")).toEqual([
      { name: "Leo", relationship: "filho" },
      { name: "Max", relationship: "filho" },
    ]);
  });
});

// ---------------------------------------------------------- EC-3
// Censo de paridad trilingüe: si una familia léxica vuelve a existir
// en un solo idioma, este bloque cae. Dos patas: (a) tripletas de
// comportamiento — la misma intención en es/en/pt debe dar la misma
// clase de acción en los tres; (b) censo de fuentes — las tablas de
// familias por idioma de crisisForms/toolRouter/rememberRouter
// existen para cada idioma que la familia cubre.
describe("EC-3 · censo de paridad trilingüe", () => {
  const TRIPLETAS: Array<{
    familia: string;
    frases: [string, string, string];
    kind: string;
  }> = [
    { familia: "listar notas", frases: ["cuáles son mis notas", "what are my notes", "quais são minhas notas"], kind: "noteList" },
    { familia: "listar recordatorios", frases: ["cuáles son mis recordatorios", "what are my reminders", "quais são meus lembretes"], kind: "reminderList" },
    { familia: "borrar notas (todas)", frases: ["elimina todas mis notas", "delete all my notes", "elimina todas as minhas notas"], kind: "noteDelete" },
    { familia: "borrar recordatorios (todos)", frases: ["cancela todos mis recordatorios", "cancel all my reminders", "cancela todos os meus lembretes"], kind: "reminderDelete" },
    { familia: "olvidar objeto primero", frases: ["quita mi dirección de la memoria", "delete my address from your memory", "tira meu endereço da memória"], kind: "memoryForget" },
    { familia: "la hora", frases: ["tienes la hora", "do you have the time", "você tem horas"], kind: "time" },
    { familia: "inbox NIDO", frases: ["revisa mis mensajes", "check my inbox", "verifica minhas mensagens"], kind: "nidoInbox" },
    { familia: "elegir archivo", frases: ["revisa un archivo", "check a file", "revisa um arquivo"], kind: "pickFile" },
    { familia: "abrir enlace", frases: ["abre youtube.com", "visit youtube.com", "visita youtube.com"], kind: "openLink" },
  ];
  for (const t of TRIPLETAS) {
    it(`familia «${t.familia}» enruta en es/en/pt`, () => {
      for (const frase of t.frases) {
        expect(extractToolAction(frase, NOW)?.kind, frase).toBe(t.kind);
      }
    });
  }
  const TRIPLETAS_PERSONAS: Array<{
    familia: string;
    frases: [string, string, string];
    nombres: [string, string, string];
  }> = [
    { familia: "sin verbo", frases: ["recuerda que mi hermano Juan", "remember my brother John", "lembra que meu irmão João"], nombres: ["Juan", "John", "João"] },
    { familia: "inversa", frases: ["se llama Juan, es mi hermano", "John is my brother", "se chama João, é meu irmão"], nombres: ["Juan", "John", "João"] },
    { familia: "plural por comas", frases: ["mis hijos se llaman Leo, Max y Ana", "my kids are called Leo, Max and Ana", "meus filhos se chamam Leo, Max e Ana"], nombres: ["Leo", "Leo", "Leo"] },
  ];
  for (const t of TRIPLETAS_PERSONAS) {
    it(`personas «${t.familia}» crea en es/en/pt`, () => {
      t.frases.forEach((frase, i) => {
        const found = extractPeople(frase);
        expect(found.length, frase).toBeGreaterThan(0);
        expect(found[0].name, frase).toBe(t.nombres[i]);
      });
    });
  }

  it("las familias de gobernadores de crisis existen en ES y PT", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(path.join(here, "crisisForms.ts"), "utf8");
    for (const fam of ["GOV_INF", "GOV_GER", "GOV_CLIMB"]) {
      for (const lang of ["ES", "PT"]) {
        const m = new RegExp(`${fam}_${lang} = \\[([^\\]]+)\\]`).exec(src);
        expect(m, `${fam}_${lang}`).not.toBeNull();
        expect(m![1].split(",").length).toBeGreaterThanOrEqual(4);
      }
    }
  });
  it("los verbos de borrado existen en ES, EN y PT (y su variante con cancelar)", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(path.join(here, "toolRouter.ts"), "utf8");
    for (const lang of ["ES", "EN", "PT"]) {
      const m = new RegExp(`DELETE_VERB_${lang} = "([^"]+)"`).exec(src);
      expect(m, `DELETE_VERB_${lang}`).not.toBeNull();
      expect(m![1].split("|").length).toBeGreaterThanOrEqual(2);
      expect(src, `DELETE_VERB_${lang}_C`).toContain(`DELETE_VERB_${lang}_C`);
    }
  });
  it("las familias de parentesco y plurales existen por idioma en rememberRouter", () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const src = readFileSync(path.join(here, "rememberRouter.ts"), "utf8");
    expect(src).toContain("ES_REL");
    expect(src).toContain("PT_REL");
    // El plural español parte listas por comas; EN y PT tienen su mapa
    // de plurales con las mismas familias base (hijos/hermanos) y PT
    // además abuelos y padres (F4-11).
    expect(src).toContain("PLURAL_EN");
    expect(src).toContain("PLURAL_PT");
    for (const clave of ["filhos", "filhas", "irmãos", "irmãs", "avós", "pais"]) {
      expect(src, `PLURAL_PT:${clave}`).toContain(clave);
    }
  });
});
