/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { DatabaseSync } from "node:sqlite";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { guideMarkdown } from "./guideText";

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
