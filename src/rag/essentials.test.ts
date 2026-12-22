/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La enciclopedia que trae la app, mirada entera: textos limpios, vectores que
 * son de esos textos, y los temas que cualquiera pregunta.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import index from "../../assets/essentials/vectors/index.json";
import { foldName } from "../agent/instant/define";
import { essentialChunkId, essentialSource, parseEssentialId, toEssentialsLang } from "./essentialIds";

interface Entry {
  q: string;
  t: string;
  b: string;
  a: string[];
}
const LANGS = ["es", "en", "pt"] as const;
const LIB = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(readFileSync(`assets/essentials/${l}.json`, "utf8")) as Entry[]])) as Record<(typeof LANGS)[number], Entry[]>;
const sha256 = (d: string | Uint8Array) => createHash("sha256").update(d).digest("hex");

describe.each(LANGS)("la enciclopedia en «%s»", (lang) => {
  const all = LIB[lang];

  it("trae unos 3.000 temas, cada uno una vez", () => {
    expect(all.length).toBeGreaterThan(3000);
    expect(new Set(all.map((e) => e.q)).size).toBe(all.length);
    expect(new Set(all.map((e) => e.t)).size).toBe(all.length);
    for (const e of all) expect(e.q).toMatch(/^Q\d+$/);
  });

  it("los textos se leen: enteros, sin restos de la página ni signos de pronunciación", () => {
    const wrong = (e: Entry): string | null => {
      if (e.b.length < 60 || e.b.length > 1600) return `mide ${e.b.length}`;
      const junk = /\[\[|\]\]|\{\{|\}\}|<\/?(?:ref|br|span|div|su[bp]|small)\b|\(\s*[;,)]|\s[,;](?!\w)|ⓘ|\bpronunciado \/|[ˈˌ]\p{Ll}|\u200b|\ufeff| {2}/u.exec(e.b);
      if (junk) return `«${junk[0]}»`;
      if (!/[.!?…»”"')\]]$/.test(e.b)) return "no acaba la frase";
      if (/\n\p{Ll}/u.test(e.b)) return "un renglón empieza a mitad de frase";
      return null;
    };
    expect(all.flatMap((e) => (wrong(e) ? [`${e.t}: ${wrong(e)}`] : []))).toEqual([]);
  });

  it("los otros nombres no repiten el título ni son el título de otro tema", () => {
    const titles = new Set(all.map((e) => e.t.toLowerCase()));
    for (const e of all) {
      expect(new Set(e.a.map(foldName)).size, e.t).toBe(e.a.length);
      expect(e.a.map(foldName), e.t).not.toContain(foldName(e.t));
    }
    expect(all.flatMap((e) => e.a.filter((n) => titles.has(n.toLowerCase()) && !/\(/.test(e.t))).length).toBeLessThan(all.length / 50);
  });

  it("los vectores son los de estos textos", () => {
    expect(index.counts[lang]).toBe(all.length);
    expect(index.texts[lang]).toBe(sha256(all.map((e) => `${e.t}\n${e.b}\n${e.a.join("|")}`).join("\0")));
    for (const [name, sum] of Object.entries(index.files).filter(([n]) => n.startsWith(`${lang}.`))) {
      const bytes = readFileSync(`assets/essentials/vectors/${name}`);
      expect(bytes.length, name).toBe(all.length * index.dims);
      expect(sha256(bytes), name).toBe(sum);
    }
  });
});

describe("lo que cualquiera pregunta está, por el nombre que usa", () => {
  const ASKED: Record<(typeof LANGS)[number], string> = {
    es: "perro, gato, elefante, delfín, tiburón, abeja, tomate, aguacate, tortilla, tamal, mole, café, chocolate, riñón, corazón, pulmón, hígado, próstata, útero, celular, internet, wifi, inteligencia artificial, bitcoin, inflación, hipoteca, salario mínimo, sida, cáncer, diabetes, infarto, ictus, alzheimer, depresión, ansiedad, embarazo, menopausia, vacuna, antibiótico, paracetamol, ibuprofeno, amoxicilina, omeprazol, loratadina, metformina, presión alta, gripa, terremoto, huracán, volcán, sol, luna, marte, agujero negro, big bang, dinosaurio, fotosíntesis, adn, átomo, gravedad, democracia, constitución, onu, visa, pasaporte, ciudadanía, fútbol, béisbol, boxeo, lucha libre, benito juárez, frida kahlo, emiliano zapata, simón bolívar, cristóbal colón, albert einstein, shakira, lionel messi, donald trump, claudia sheinbaum, el papa, día de muertos, navidad, virgen de guadalupe, méxico, estados unidos, españa, brasil, zócalo, llanta, elote, rcp",
    en: "dog, cat, whale, bee, tomato, avocado, coffee, kidney, heart, lung, cell phone, internet, wi-fi, artificial intelligence, bitcoin, inflation, mortgage, minimum wage, aids, cancer, diabetes, heart attack, stroke, depression, anxiety, pregnancy, vaccine, antibiotic, acetaminophen, ibuprofen, flu, earthquake, hurricane, volcano, sun, moon, black hole, photosynthesis, dna, gravity, democracy, united nations, green card, passport, baseball, basketball, abraham lincoln, george washington, albert einstein, taylor swift, donald trump, thanksgiving, christmas, mexico, united states, canada, cpr",
    pt: "cachorro, gato, baleia, abelha, tomate, abacate, feijoada, café, rim, coração, pulmão, celular, internet, inteligência artificial, bitcoin, inflação, salário mínimo, aids, câncer, diabetes, infarto, avc, depressão, ansiedade, gravidez, vacina, antibiótico, paracetamol, dipirona, gripe, dengue, terremoto, furacão, vulcão, sol, lua, buraco negro, fotossíntese, dna, gravidade, democracia, onu, passaporte, futebol, pelé, santos dumont, tiradentes, getúlio vargas, dom pedro ii, carnaval, natal, saci, iemanjá, brasil, portugal, são paulo, amazônia, real, pix, sus, cpf",
  };
  it.each(LANGS)("%s", (lang) => {
    const names = new Set(LIB[lang].flatMap((e) => [e.t, ...e.a]).map(foldName));
    expect(ASKED[lang].split(", ").filter((w) => !names.has(foldName(w)))).toEqual([]);
  });
});

describe("cómo se nombra una entrada", () => {
  it("ida y vuelta", () => {
    expect(parseEssentialId(essentialChunkId("pt", "Q144"))).toEqual({ lang: "pt", q: "Q144" });
    for (const other of ["wiki-fr-Q1", "wiki-min-3", "pack:wiki-vital5:3", "", null]) expect(parseEssentialId(other)).toBeNull();
    expect(essentialSource("es", "Canis familiaris")).toBe("Wikipedia — https://es.wikipedia.org/wiki/Canis_familiaris");
    expect([toEssentialsLang("es-MX"), toEssentialsLang("pt-BR"), toEssentialsLang("fr"), toEssentialsLang(null)]).toEqual(["es", "pt", "en", "en"]);
  });
});
