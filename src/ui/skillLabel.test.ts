import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { BUILT_IN_SKILLS } from "../agent/skills/builtIn";
import { skillLabel } from "./skillLabel";

type Loc = Record<string, unknown>;
const loc = (l: string): Loc =>
  JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "i18n", "locales", `${l}.json`), "utf8"));
const tFor = (d: Loc) => (key: string, opts?: { defaultValue?: string }) => {
  const v = key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Loc)[k] : undefined), d);
  return typeof v === "string" ? v : (opts?.defaultValue ?? key);
};

describe("Ajustes: las habilidades se muestran con nombre y en el idioma de la app", () => {
  for (const l of ["en", "es", "pt"]) {
    it(`${l}: ninguna integrada enseña su nombre interno`, () => {
      const t = tFor(loc(l));
      for (const s of BUILT_IN_SKILLS) {
        const label = skillLabel(s, t);
        expect(label.name).not.toBe(s.name);
        expect(label.name).not.toMatch(/-/);
        expect(label.description.length).toBeGreaterThan(20);
        expect(label.description).not.toMatch(/\u2014/);
      }
    });
  }
  it("en: la descripción sale en inglés, no la del agente en español", () => {
    const t = tFor(loc("en"));
    const s = BUILT_IN_SKILLS.find((x) => x.name === "planifica-mi-semana")!;
    expect(skillLabel(s, t)).toEqual({ name: "Plan my week", description: expect.stringMatching(/week/) });
  });
  it("una habilidad aprendida se queda como la guardó el usuario", () => {
    const t = tFor(loc("en"));
    const mine = { name: "mi-receta", description: "Cómo hago el pan" };
    expect(skillLabel(mine, t)).toEqual(mine);
  });
});
