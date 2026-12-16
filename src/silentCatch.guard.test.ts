/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Trinquete de los «catch» mudos (auditoría de la casa sobre la 0.1.146,
 * familia A-02). La casa encontró `loadMemory().catch(() => null)` sin
 * aviso, y la caza de la misma familia encontró más: el marcador de
 * Emergencia, guardar permisos, programar el aviso de una tarea. Cada uno
 * era un fallo que la persona no veía.
 *
 * Hay ~330 `.catch(() => {})` / `=> null` / `=> undefined` en src; la
 * mayoría son limpieza de mejor esfuerzo y están bien. Este trinquete no
 * los reescribe: congela el número por archivo (silentCatch.baseline.json)
 * y falla si un archivo GANA uno. Para añadir uno nuevo de verdad mudo,
 * se justifica en la misma línea con `// silencio-justificado: <razón>`.
 * Si un archivo baja, se actualiza la línea base (UPDATE_SILENT_CATCH=1).
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "..");
const BASELINE = path.join(__dirname, "silentCatch.baseline.json");
const PATTERN = /\.catch\(\s*\(\s*\w*\s*\)\s*=>\s*(\{\s*\}|null|undefined|\[\s*\])\s*\)/g;

export function countSilentCatches(text: string): number {
  let n = 0;
  for (const line of text.split("\n")) {
    if (line.includes("silencio-justificado")) continue;
    n += (line.match(PATTERN) ?? []).length;
  }
  return n;
}

function census(): Record<string, number> {
  const out: Record<string, number> = {};
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir)) {
      const p = path.join(dir, f);
      if (fs.statSync(p).isDirectory()) walk(p);
      else if (/\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$/.test(f)) {
        const n = countSilentCatches(fs.readFileSync(p, "utf8"));
        if (n > 0) out[path.relative(root, p).split(path.sep).join("/")] = n;
      }
    }
  };
  walk(path.join(root, "src"));
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}

describe("trinquete de catch mudos", () => {
  it("ningún archivo gana un catch mudo sin justificar", () => {
    const now = census();
    if (process.env.UPDATE_SILENT_CATCH === "1") fs.writeFileSync(BASELINE, `${JSON.stringify(now, null, 2)}\n`);
    const base = JSON.parse(fs.readFileSync(BASELINE, "utf8")) as Record<string, number>;
    const grew = Object.entries(now)
      .filter(([f, n]) => n > (base[f] ?? 0))
      .map(([f, n]) => `${f}: ${base[f] ?? 0} → ${n}`);
    expect(grew).toEqual([]);
  });

  it("cuenta las formas mudas y respeta la justificación", () => {
    expect(countSilentCatches("a.catch(() => {}); b.catch(() => null); c.catch((e) => undefined); d.catch(() => [])")).toBe(4);
    expect(countSilentCatches("a.catch(() => {}); // silencio-justificado: limpieza")).toBe(0);
    expect(countSilentCatches("a.catch((e) => { console.warn(e); })")).toBe(0);
  });
});
