/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guideMarkdown, headingText } from "./guideText";

const PACKS = join(__dirname, "..", "..", "assets", "bundled-packs");
const titles = (md: string) => [...md.matchAll(/^### (.*)$/gm)].map((m) => m[1]);

describe("guideMarkdown: los apartados de una guía se ven como títulos", () => {
  it("marca el apartado, no los pasos, las viñetas ni una frase", () => {
    const guide = "Un DEA es un aparato que analiza el corazón.\n\nPasos\n1. Enciéndelo.\n2. Pega los parches.\n\nLlama al número de emergencias si...\n- no respira\n\nAsegúrate de esto:\n- sin agua";
    expect(titles(guideMarkdown(guide))).toEqual(["Pasos", "Llama al número de emergencias si..."]);
  });

  it("en todas las guías de la app: ninguna palabra cambia y ningún título es un paso", () => {
    let found = 0;
    for (const f of readdirSync(PACKS).filter((n) => n.endsWith(".sqlite") && !n.endsWith("-e5.sqlite"))) {
      const db = new DatabaseSync(join(PACKS, f), { readOnly: true });
      const rows = db.prepare("SELECT body FROM chunks WHERE guide IS NOT NULL").all() as Array<{ body: string }>;
      db.close();
      for (const { body } of rows) {
        const md = guideMarkdown(body);
        expect(md.replace(/^### /gm, "")).toBe(body);
        for (const t of titles(md)) expect(t).not.toMatch(/^\d+[.)]|^[-•]/);
        found += titles(md).length;
      }
    }
    expect(found).toBeGreaterThan(800);
  });
});

// 2026-12-24 (grabación del video de la 0.1.159): en la guía del agua en
// inglés, «**2. Choose a method:**» abre una lista y salía como título con
// los asteriscos a la vista. Una línea entera en negrita se juzga por lo de
// dentro: acaba en «:», así que no es un título y se pinta en negrita.
describe("guideMarkdown: una línea en negrita se juzga sin sus asteriscos", () => {
  it("«**2. Choose a method:**» seguida de una lista no es un título", () => {
    const guide = "**1. First, clear it.** If it's cloudy, let it settle.\n\n**2. Choose a method:**\n- **Boiling** (the safest): bring it to a rolling boil.";
    expect(titles(guideMarkdown(guide))).toEqual([]);
  });

  it("un apartado entero en negrita sigue siendo título", () => {
    expect(titles(guideMarkdown("**Steps**\n1. Do this."))).toEqual(["**Steps**"]);
  });

  it("en las tres guías del agua ningún título acaba en «:**»", () => {
    for (const f of ["en/48-safe-drinking-water.md", "es/48-agua-potable.md", "pt/48-agua-potavel.md"]) {
      const body = readFileSync(join(__dirname, "..", "..", "knowledge-packs", "nido-esencial", f), "utf8");
      const md = guideMarkdown(body);
      expect(md.replace(/^### /gm, "")).toBe(body);
      for (const t of titles(md)) expect(t).not.toMatch(/:\*\*$/);
    }
  });
});

describe("headingText: un título se pinta sin las marcas de negrita", () => {
  it.each([
    ["**Steps**", "Steps"],
    ["Call **911** first", "Call 911 first"],
    ["Pasos", "Pasos"],
  ])("%s", (q, want) => {
    expect(headingText(q)).toBe(want);
  });
});
