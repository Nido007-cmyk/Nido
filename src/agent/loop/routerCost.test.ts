/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.33: puerta de regresión del COSTE del pre-router.
 *
 * El router determinista corre antes del modelo en cada mensaje (varias
 * veces por turno: ChatScreen clasifica, y el loop vuelve a clasificar y a
 * extraer). Hoy cuesta microsegundos, frente a cientos de ms del modelo;
 * el peligro real no es la suma de patrones sino UNA regex con coste
 * cuadrático o peor ante una entrada larga (se encontró una: una tira de
 * miles de dígitos en la calculadora). El chat admite hasta 4.000
 * caracteres; aquí se prueban entradas hostiles de ese tamaño con un
 * presupuesto holgado (un caso lineal tarda ~1 ms; el cuadrático tardaba
 * >100 ms en un PC).
 */
import { describe, expect, it } from "vitest";
import { classifyIntent } from "./intent";
import { extractToolAction, runToolAction, searchNotes } from "./toolRouter";
import { extractCalcAction, extractReminderAction, extractTimerAction } from "./actionRouter";
import { extractContactAction } from "./contactRouter";

const N = 4000; // maxLength del campo de chat
const HOSTILE: Array<[string, string]> = [
  ["letras", "a".repeat(N)],
  ["espacios", "recuérdame " + " ".repeat(N - 12) + "x"],
  ["dígitos", "cuánto es " + "1".repeat(N - 11) + "+"],
  ["dígitos sin gatillo", "1".repeat(N - 1) + "+"],
  ["paréntesis", "cuánto es " + "(".repeat(N - 11) + "1"],
  ["destinatario", "manda un mensaje a " + "Ana ".repeat((N - 30) / 4) + "que hola"],
  ["fechas", "recuérdame " + "mañana a las 9 ".repeat(Math.floor((N - 11) / 15))],
  ["moneda", "convierte " + "100 dólares ".repeat(Math.floor((N - 20) / 12)) + "a euros"],
  ["repetición", "recuérdame " + "cada ".repeat(Math.floor((N - 20) / 5)) + "lunes"],
  ["prosa", "Estoy pensando en cambiar de trabajo porque me estresa, ".repeat(Math.floor(N / 57))],
  // 0.1.140: tiras de un mismo signo seguidas de otro carácter. Cada
  // `[clase]+$` sin anclar reintentaba la tira entera desde cada posición
  // (cuadrático): saltos de línea ~400 ms con 8.000 en un PC, y el CI
  // del APK de la 0.1.140 cayó con «espacios» a 60,4 ms.
  ["saltos de línea", "nota " + "\n".repeat(N - 6) + "x"],
  ["puntos", "recuérdame " + ".".repeat(N - 12) + "x"],
  ["interrogaciones", "qué hora es " + "?".repeat(N - 13) + "x"],
  ["comas", "recuérdame " + ",".repeat(N - 12) + "x"],
  ["comillas", "llama a " + "\"".repeat(N - 9) + "x"],
  ["signos sueltos", "pon una alarma " + "!".repeat(N - 16) + "x"],
];
const EXTRACTORS: Array<[string, (s: string) => unknown]> = [
  ["classifyIntent", classifyIntent],
  ["extractToolAction", (s) => extractToolAction(s)],
  ["extractReminderAction", (s) => extractReminderAction(s)],
  ["extractCalcAction", extractCalcAction],
  ["extractTimerAction", extractTimerAction],
  ["extractContactAction", extractContactAction],
];
const BUDGET_MS = 60;

function medianMs(fn: () => void): number {
  fn(); // calentamiento
  const runs: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    fn();
    runs.push(performance.now() - t0);
  }
  return runs.sort((a, b) => a - b)[1];
}

describe("coste del pre-router con entradas hostiles del tamaño máximo", () => {
  for (const [label, text] of HOSTILE) {
    it(`«${label}» (${text.length} caracteres) no se dispara en ningún extractor`, () => {
      for (const [name, fn] of EXTRACTORS) {
        const ms = medianMs(() => fn(text));
        expect(ms, `${name} tardó ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS);
      }
    });
  }

  it("la calculadora rechaza una «cuenta» de más de 120 caracteres sin evaluarla", () => {
    expect(extractCalcAction("cuánto es " + "1".repeat(200) + "+1")).toBeNull();
    // Una cuenta normal sigue funcionando.
    expect(extractCalcAction("cuánto es 245 * 38")?.result).toBe(9310);
  });
});

/**
 * 0.1.140: la guarda `(?<!C)C+$` y las podas encadenadas que sustituyen a
 * las alternancias `^A+|B+$` con /g deben dar el mismo texto que antes.
 */
describe("las podas de signos finales no cambian el resultado", () => {
  const strip = (s: string, cls: string) => s.replace(new RegExp(`(?<!${cls})${cls}+$`), "");
  const oldStrip = (s: string, cls: string) => s.replace(new RegExp(`${cls}+$`), "");
  const cases = ["hola", "hola.", "hola...", "hola. .", "....", "", "a.b.", ".a", "¿qué? ¿qué?", "x ?!", "?!?!"];
  for (const cls of ["[.!]", "[?!.¡¿]", "[\\s,;:]", "\\?", "\\s"]) {
    it(`${cls}: igual que la forma sin guarda`, () => {
      for (const c of cases) expect(strip(c, cls), `«${c}»`).toBe(oldStrip(c, cls));
    });
  }

  it("alternancias /g partidas en dos podas: mismo resultado", () => {
    const pairs: Array<[RegExp, RegExp, RegExp]> = [
      [/^["'«“]+|["'»”]+$/g, /^["'«“]+/, /(?<!["'»”])["'»”]+$/],
      [/^[¿\s]+|[?\s.]+$/g, /^[¿\s]+/, /(?<![?\s.])[?\s.]+$/],
      [/^[\s,;.]+|[\s,;]+$/g, /^[\s,;.]+/, /(?<![\s,;])[\s,;]+$/],
      [/^[^a-z0-9]+|[^a-z0-9]+$/g, /^[^a-z0-9]+/, /(?<![^a-z0-9])[^a-z0-9]+$/],
    ];
    const inputs = ['"Ana»', '"»', "«»", "¿ ?", "¿qué?", " . , x , ", ",,", "!!a!!", "!!", "", "a", "¿?", "« Ana »", "'x'", ". ,"];
    for (const [old, a, b] of pairs) {
      for (const t of inputs) {
        expect(t.replace(a, "").replace(b, ""), `${old} «${t}»`).toBe(t.replace(old, ""));
      }
    }
  });
});

/**
 * Frente B (0.1.141): la sospecha de la casa sobre TRAILING_EMOJI_RE se
 * midió en Hermes (hermes-engine-cli 0.12, el único Hermes de línea de
 * órdenes publicado): cuadrática, ~1,4 s con 8.000 espacios y una «x».
 * En V8 no se ve porque el motor usa el emoji literal como prefiltro. La
 * misma familia —un prefijo cuantificado sin anclar seguido de algo que
 * puede fallar— aparecía en 19 regex más. Todas llevan ahora la guarda
 * `(?<!C)`; aquí se prueba que dan el mismo resultado que antes. La
 * medición en Hermes se repite con scripts/hermes-router-cost.mjs.
 * La casa completó la cobertura: el par de dosis trae la regex literal
 * servida de grounding.ts (sin /g, con todas sus unidades; la producción
 * la consume con new RegExp(source, "g") y el arnés hace lo mismo), y
 * las tres continuaciones de nombres de rememberRouter tienen su par.
 */
describe("guardas del frente B: mismo resultado que las formas sin guarda", () => {
  const inputs = [
    "", "x", "hola", "hola por favor", "hola, por favor", "hola ,, por favor", "hola , , por favor", ", por favor",
    "  por favor", "a 🙏", "a  🙏", "gracias 🙏🏽", "a 🙏 x", "hola .", "hola  ,  b", "a 1/2 b", "12/34", "x1234/5",
    "1.5 mg", "1.5.3mg", "15mg", "x 15 mg", "Ana y Luis", "Ana , Luis y Pedro", "a  y  b", "fin... Sigue", "¡Hola!  Adiós.",
    "dijo \"no.\" y", "texto [n] y [2]", "texto  [n]", "a  .", "linea  \n  otra\n", "  \n", "Mi madre María y mi padre José",
    "llamar a Ana en mis contactos", "busca  en  contactos", "recuerda hoy", "recuérdame  para  mañana", "por nido",
    "o meu pai João e a minha mãe Maria", "John and my mom Mary", "Ana e mi amiga Lucía",
    "Ana " + " ".repeat(40) + "y mi padre José", "Toma 5 comprimidos y 2,5 ml",
    "via  la app", "de  la memoria", "lo de tu memoria",
  ];
  const pairs: Array<[string, RegExp, RegExp, "replace" | "split" | "matchAll"]> = [
    ["emoji", /\s*(?:🙏|😊|🙂)(?:️)?[\s.!?,;]*$/u, /(?<!\s)\s*(?:🙏|😊|🙂)(?:️)?[\s.!?,;]*$/u, "replace"],
    ["cortesía de contacto", /\s*,?\s*(por favor|please|pls|por favor\.?)$/i, /(?:(?<!\s)\s*,?|,)\s*(por favor|please|pls|por favor\.?)$/i, "replace"],
    ["en mis contactos", /\s+(en|in|nos|no) (mis |my |meus )?(contactos|contacts|contatos)$/i, /(?<!\s)\s+(en|in|nos|no) (mis |my |meus )?(contactos|contacts|contatos)$/i, "replace"],
    ["lista con comas", /\s*,\s*|\s+y\s+/, /(?<!\s)\s*,\s*|,\s*|(?<!\s)\s+y\s+/, "split"],
    ["continuación de nombre (es)", /\s+(?:y|e)\s+mi (mamá|mama|papá|papa|madre|padre|hermano|hermana|esposo|esposa|hijo|hija|novio|novia|amigo|amiga|tío|tio|tía|tia|primo|prima|abuelo|abuela|sobrino|sobrina|cuñado|cuñada|cunado|cunada|suegro|suegra|yerno|nuera|nieto|nieta|compadre|comadre|pareja) ([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+(?: [A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+){0,2})/gi, /(?<!\s)\s+(?:y|e)\s+mi (mamá|mama|papá|papa|madre|padre|hermano|hermana|esposo|esposa|hijo|hija|novio|novia|amigo|amiga|tío|tio|tía|tia|primo|prima|abuelo|abuela|sobrino|sobrina|cuñado|cuñada|cunado|cunada|suegro|suegra|yerno|nuera|nieto|nieta|compadre|comadre|pareja) ([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+(?: [A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+){0,2})/gi, "matchAll"],
    ["continuación de nombre (pt)", /\s+e\s+(?:[ao]\s+)?(?:meu|minha) (mãe|mae|pai|irmão|irmao|irmã|irma|esposa|marido|esposo|filho|filha|namorado|namorada|amigo|amiga|tio|tia|primo|prima|avô|avo|avó|sobrinho|sobrinha|cunhado|cunhada|sogro|sogra|genro|nora|neto|neta|compadre|comadre|parceiro|parceira) ([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+(?: [A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+){0,2})/gi, /(?<!\s)\s+e\s+(?:[ao]\s+)?(?:meu|minha) (mãe|mae|pai|irmão|irmao|irmã|irma|esposa|marido|esposo|filho|filha|namorado|namorada|amigo|amiga|tio|tia|primo|prima|avô|avo|avó|sobrinho|sobrinha|cunhado|cunhada|sogro|sogra|genro|nora|neto|neta|compadre|comadre|parceiro|parceira) ([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+(?: [A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+){0,2})/gi, "matchAll"],
    ["continuación de nombre (en)", /\s+and\s+my (mom|dad|mother|father|brother|sister|son|daughter) ([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+(?: [A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+){0,2})/gi, /(?<!\s)\s+and\s+my (mom|dad|mother|father|brother|sister|son|daughter) ([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+(?: [A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][A-Za-zÁÉÍÓÚÑÜÀÂÊÔÃÕÇáéíóúñüàâêôãõç]+){0,2})/gi, "matchAll"],
    ["espacio antes de signo", /\s+([,.!?])/g, /(?<!\s)\s+([,.!?])/g, "replace"],
    ["espacio antes de signo (grounding)", /\s+([,;:.!?])/g, /(?<!\s)\s+([,;:.!?])/g, "replace"],
    ["hoy/mañana", /\s+(?:(?:de|para|for)\s+)?(hoy|ma[ñn]ana|hoje|amanh[ãa]|today|tomorrow)$/i, /(?<!\s)\s+(?:(?:de|para|for)\s+)?(hoy|ma[ñn]ana|hoje|amanh[ãa]|today|tomorrow)$/i, "replace"],
    ["por nido", /\s+(?:por|con|en|v[ií]a|on|via|through|by|pelo|no)\s+(?:nido|la app)$/i, /(?<!\s)\s+(?:por|con|en|v[ií]a|on|via|through|by|pelo|no)\s+(?:nido|la app)$/i, "replace"],
    ["de la memoria", /\s+(?:de|from|da)\s+(?:la\s+|tu\s+|mi\s+|your\s+|the\s+|sua\s+)?(?:memoria|memory|mem[oó]ria)$/i, /(?<!\s)\s+(?:de|from|da)\s+(?:la\s+|tu\s+|mi\s+|your\s+|the\s+|sua\s+)?(?:memoria|memory|mem[oó]ria)$/i, "replace"],
    ["fin de frase", /[.!?…]+["»”’)]*(?=\s|$)/g, /(?<![.!?…])[.!?…]+["»”’)]*(?=\s|$)/g, "matchAll"],
    ["fin de frase (pure)", /[.!?…]+["»”')\]]*(?:\s+|$)/g, /(?<![.!?…])[.!?…]+["»”')\]]*(?:\s+|$)/g, "matchAll"],
    ["fracción", /\d+\/\d+(?![\d/])/g, /(?<!\d)\d+\/\d+(?![\d/])/g, "matchAll"],
    ["dosis", /\d+(?:[.,]\d+)?\s*(ml|mg|mcg|kg|g|miligramos?|gramos?|comprimidos?|pastillas?|cucharadas?|cucharaditas?|colheres?|gotas|tabletas?|capsulas?|unidades?|teaspoons?|tablespoons?|tablets?|pills?|capsules?|drops?|puffs?|sprays?|inhalaciones|inhalacion|inalacoes|inalacao|inhalations?|units?|milligrams?|grams?|milliliters?|millilitres?)\b/, /(?<!\d)\d+(?:[.,]\d+)?\s*(ml|mg|mcg|kg|g|miligramos?|gramos?|comprimidos?|pastillas?|cucharadas?|cucharaditas?|colheres?|gotas|tabletas?|capsulas?|unidades?|teaspoons?|tablespoons?|tablets?|pills?|capsules?|drops?|puffs?|sprays?|inhalaciones|inhalacion|inalacoes|inalacao|inhalations?|units?|milligrams?|grams?|milliliters?|millilitres?)\b/, "matchAll"],
    ["salto con espacios", /\s+\n/g, /(?<!\s)\s+\n/g, "replace"],
    ["cita [n]", /[ \t]*\[n\]/gi, /(?<![ \t])[ \t]*\[n\]/gi, "replace"],
    ["cita [k]", /[ \t]*\[(\d+)\]/g, /(?<![ \t])[ \t]*\[(\d+)\]/g, "replace"],
    ["tab antes de signo", /[ \t]+([.,;:!?])/g, /(?<![ \t])[ \t]+([.,;:!?])/g, "replace"],
  ];
  for (const [name, old, guarded, mode] of pairs) {
    it(name, () => {
      for (const t of inputs) {
        const run = (re: RegExp) =>
          mode === "split"
            ? JSON.stringify(t.split(re))
            : mode === "matchAll"
              ? JSON.stringify([...t.matchAll(re.global ? re : new RegExp(re.source, `${re.flags}g`))].map((m) => [m.index, m[0]]))
              : t.replace(re, "‹$1›");
        expect(run(guarded), `«${t}»`).toBe(run(old));
      }
    });
  }
});

/**
 * Auditoría de la casa sobre la 0.1.146 (A-05): la puerta de coste
 * medía solo los extractores; la ejecución (runToolAction) no estaba
 * medida, y la búsqueda de notas recalculaba lo invariante por cada
 * nota. Aquí: muchas notas con cuerpos largos y la consulta hostil de
 * 4.000 caracteres, por las tres rutas que recorren las notas.
 */
describe("coste de runToolAction con muchas notas", () => {
  const NOTES = Array.from({ length: 1500 }, (_, i) => ({
    id: `n${i}`,
    title: `Nota ${i} receta de pan con flores ${i % 7}`,
    body: "Harina, agua, sal y levadura; amasar diez minutos y dejar reposar. ".repeat(15),
  }));
  const deps = {
    dispatch: async () => ({ status: "ok" as const, text: "ok" }),
    isDisabled: () => false,
    listNotes: async () => NOTES.map(({ id, title }) => ({ id, title })),
    listNotesFull: async () => NOTES,
  } as unknown as Parameters<typeof runToolAction>[1];
  const queries: Array<[string, string]> = [
    ["común", "receta flores"],
    ["sin coincidencia", "bicicleta montaña"],
    ["hostil", "pan ".repeat(1000)],
    ["hostil sin espacios", "x".repeat(N)],
  ];
  async function medianAsync(fn: () => Promise<unknown>): Promise<number> {
    await fn();
    const runs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      await fn();
      runs.push(performance.now() - t0);
    }
    return runs.sort((a, b) => a - b)[1];
  }
  for (const [label, q] of queries) {
    it(`«${label}»: buscar, leer y borrar por título bajo ${BUDGET_MS * 2} ms`, async () => {
      const actions = [
        { kind: "noteSearch", query: q, lang: "es" },
        { kind: "noteRead", query: q, lang: "es" },
        { kind: "noteDelete", target: { type: "one", query: q }, lang: "es" },
      ] as unknown as Array<Parameters<typeof runToolAction>[0]>;
      for (const a of actions) {
        const ms = await medianAsync(() => runToolAction(a, deps));
        if (process.env.COST_PRINT) console.log(label, a.kind, ms.toFixed(1));
        expect(ms, `${a.kind} tardó ${ms.toFixed(1)} ms`).toBeLessThan(BUDGET_MS * 2);
      }
    });
  }
  it("la búsqueda pura da lo mismo que antes (equivalentes entre idiomas)", () => {
    const hits = searchNotes([{ title: "Flores", body: "" }, { title: "Pan", body: "con flowers" }, { title: "x", body: "y" }], "flowers");
    expect(hits.map((h) => h.title)).toEqual(["Flores", "Pan"]);
    expect(searchNotes([{ title: "Receta", body: "pan de flores" }], "pan flores").length).toBe(1);
    expect(searchNotes([{ title: "Receta", body: "pan" }], "pan flores")).toEqual([]);
  });
});

describe("A-05: la poda de blancos de norm() da lo mismo que /\\s+/g", () => {
  it("mismas salidas en blancos sueltos, tiras y blancos raros", () => {
    const inputs = ["a b", "a  b", "a\tb", "a \t b", "a\n\nb", " a ", "a b", "a　 b", "", "   ", "a\r\nb", "x  y"];
    for (const t of inputs) expect(t.replace(/\s{2,}|[^\S ]/g, " "), JSON.stringify(t)).toBe(t.replace(/\s+/g, " "));
  });
});
