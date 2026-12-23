// La fuente de un número oficial, en el idioma de NIDO y con la fecha en palabras.
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { dayInWords, factSourceTitle } from "./factSources";
import { composeCrisisAnswer, crisisCard, emergencyCard, type FactLang, type PackFact, type PackRegion } from "./packFacts";

/** Los datos de los packs que van dentro de la app, tal como los lee la app. */
function pack(id: string): { facts: PackFact[]; regions: PackRegion[] } {
  const db = new DatabaseSync(`assets/bundled-packs/${id}.sqlite`, { readOnly: true });
  try {
    const facts = (db.prepare("SELECT * FROM facts").all() as Array<Record<string, string>>).map((f) => ({
      region: f.region, key: f.key, value: f.value, label: JSON.parse(f.label), note: JSON.parse(f.note || "{}"),
      sourceTitle: f.source_title, sourceUrl: f.source_url, quote: f.quote, checked: f.checked,
    }));
    const regions = (db.prepare("SELECT * FROM regions").all() as Array<Record<string, string>>).map((r) => ({
      code: r.code, names: JSON.parse(r.names), phrases: JSON.parse(r.phrases), aliases: JSON.parse(r.aliases),
    }));
    return { facts, regions };
  } finally {
    db.close();
  }
}

const local = pack("nido-local");
const crisis = pack("nido-crisis");
const facts = [...local.facts, ...crisis.facts];
const nameIn = (code: string, lang: FactLang) =>
  [...local.regions, ...crisis.regions].find((r) => r.code === code)?.names[lang] ?? code;

/** Nombres propios que se escriben igual en los tres idiomas. */
const SAME_EVERYWHERE = [
  "gov.pt,", "GOV.UK,", "SAMHSA,", "Public Health Agency of Canada (Canada.ca),", "Samaritans,", "Samaritans Ireland,", "3114,", "Lifeline,",
  "Te Hiringa Mahara · Mental Health and Wellbeing Commission,",
];
const who = (title: string) => title.split(/[«“]/)[0].trim();

describe("la fuente de cada número, en el idioma de NIDO", () => {
  it("Estados Unidos: en inglés y en portugués no sale en español", () => {
    const us = "Gobierno de Australia (Smartraveller), consejos de viaje (EE. UU.)";
    expect(factSourceTitle(us, "en", "the United States")).toBe("Australian Government (Smartraveller), travel advice (United States)");
    expect(factSourceTitle(us, "pt", "Estados Unidos")).toBe("Governo da Austrália (Smartraveller), conselhos de viagem (Estados Unidos)");
    expect(factSourceTitle(us, "es", "Estados Unidos")).toBe(us);
  });

  it.each(["en", "pt"] as const)("todas las fuentes de los packs de la app se dicen en %s", (lang) => {
    expect(facts.length).toBeGreaterThan(160);
    const left = new Set<string>();
    for (const f of facts) {
      const said = factSourceTitle(f.sourceTitle, lang, nameIn(f.region, lang));
      const from = who(f.sourceTitle.replace(/\s+—\s+/g, " · "));
      if (SAME_EVERYWHERE.includes(from)) continue;
      // Una fuente nueva en español tiene que entrar en la lista antes de salir en la app.
      const same = said.startsWith(from) && !(lang === "pt" && /^(Ministério|Governo) /.test(from));
      if (same) left.add(f.sourceTitle);
      const name = who(said).replace("Andorra la Vella", "Andorra");
      expect(name).not.toMatch(lang === "en" ? / (?:de|del|do|da|y|e|la) / : / (?:del|y|las|los|la) /);
      if (lang === "en") expect(said).not.toMatch(/[«»]/);
    }
    expect([...left]).toEqual([]);
  });

  it("el título de la página oficial se queda en su idioma", () => {
    const fr = "Ministerio del Interior de Francia, «Les gestes qui sauvent»";
    expect(factSourceTitle(fr, "en", "France")).toBe("French Ministry of the Interior, “Les gestes qui sauvent”");
    expect(factSourceTitle(fr, "pt", "França")).toBe("Ministério do Interior da França, «Les gestes qui sauvent»");
  });

  it("una fuente que no está en la lista sale tal como viene", () => {
    expect(factSourceTitle("Oficina nueva (Chile)", "en", "Chile")).toBe("Oficina nueva (Chile)");
  });

  it("la pestaña de Emergencia y la línea de crisis la llevan traducida", () => {
    expect(emergencyCard("JP", "en", local.regions, local.facts)?.sources[0].title).toBe("Australian Embassy in Japan, consular information");
    expect(crisisCard("CL", "pt", crisis.regions, crisis.facts)?.sources[0].title).toMatch(/^Ministério da Saúde do Chile, «/);
    const a = composeCrisisAnswer("suicide hotline in the united states", "en", crisis.regions, crisis.facts);
    expect(a?.text).toMatch(/Source: SAMHSA, “988 Suicide & Crisis Lifeline” \(checked on [A-Z][a-z]+ \d{1,2}, \d{4}\)\./);
  });
});

describe("la fecha, con palabras", () => {
  it("en los tres idiomas", () => {
    expect(dayInWords("2026-10-28", "es")).toBe("28 de octubre de 2026");
    expect(dayInWords("2026-10-28", "en")).toBe("October 28, 2026");
    expect(dayInWords("2026-10-28", "pt")).toBe("28 de outubro de 2026");
  });

  it("lo que no es una fecha se queda como está", () => {
    for (const x of ["", "2026-13-40", "ayer", "2026-02-31"]) expect(dayInWords(x, "es")).toBe(x);
  });

  it("ninguna pantalla enseña la fecha del pack en números", () => {
    for (const f of ["src/ui/EmergencyScreen.tsx", "src/ui/emergency/CprPractice.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain("dayInWords(");
      expect(src).not.toMatch(/(?:date|verified): [\w.[\]]+\.(?:checked|verified)\b/);
    }
  });
});
