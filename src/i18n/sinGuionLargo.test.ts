/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Textos sin guion largo (2026-12-12): ningún texto de la app en español,
 * inglés o portugués lleva guion largo. Tampoco las respuestas fijas que
 * NIDO escribe sobre sí mismo, las etiquetas de fuentes de la
 * investigación, los avisos de tareas pendientes ni los textos de
 * respaldo de los errores de descarga y de la clave. La raya sola que
 * marca un dato vacío ("—") no es texto y queda fuera.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

function strings(node: unknown, at = ""): Array<[string, string]> {
  if (typeof node === "string") return [[at, node]];
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${at}[${i}]`));
  if (node && typeof node === "object") {
    return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => strings(v, at ? `${at}.${k}` : k));
  }
  return [];
}

describe("textos sin guion largo", () => {
  for (const lang of ["es", "en", "pt"]) {
    it(`ningún texto de ${lang} lleva guion largo`, () => {
      const bad = strings(JSON.parse(read(`src/i18n/locales/${lang}.json`))).filter(([, v]) => v.includes("—"));
      expect(bad.map(([k]) => k)).toEqual([]);
    });
  }

  it("las respuestas fijas y los textos de respaldo tampoco", () => {
    const files = [
      "src/rag/selfKnowledge.ts",
      "src/models/downloadErrors.ts",
      "src/constants/personalities.ts",
      "src/ui/theme/colors.ts",
      "src/ui/chat/chatScreenModel.ts",
    ];
    for (const f of files) {
      const code = read(f)
        .split("\n")
        .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l) && !l.includes('"—"') && !l.includes(".replace(/["));
      expect(code.filter((l) => l.includes("—")), f).toEqual([]);
    }
    expect(read("src/services/orchestrator.ts")).toContain("[fuentes: ninguna; generada sin fuentes locales]");
    expect(read("src/agent/tools/handlers.ts")).toContain("Pendiente de tu aprobación: revísala con nido_review_tasks");
    expect(read("src/agent/loop/toolRouter.ts")).toContain("/Pendiente de tu aprobación: revísala con nido_review_tasks");
  });
});
