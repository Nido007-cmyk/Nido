/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * K-12: `phonemize` (el pronunciador inglés de Kokoro) declara `pinyin-pro`
 * como dependencia, así que está en package-lock.json y en
 * THIRD_PARTY_NOTICES.md (que es un superconjunto de lo que viaja). Pero
 * solo lo usan sus entradas de chino (`phonemize/zh`, `/zh-g2p`, `/all`):
 * la raíz que importa NIDO no llega a él, y así no entra en el bundle del
 * APK. Esta guardia recorre lo que la raíz importa, en sus dos formas
 * (require para Metro, import para las pruebas y esbuild), y falla si
 * algún día alguien importa una entrada que lo arrastra.
 */
import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(__dirname, "../../..");
const pkgDir = join(root, "node_modules", "phonemize");
const pkg = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8")) as {
  exports: Record<string, { import: string; require: string }>;
};

/** Todos los ficheros que alcanza una entrada siguiendo sus import/require. */
function graph(entry: string): { files: string[]; bare: string[] } {
  const seen = new Set<string>();
  const bare = new Set<string>();
  const stack = [entry];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    if (file.endsWith(".json")) continue;
    const src = readFileSync(file, "utf8");
    const re = /(?:require\(\s*|from\s*|import\(\s*|import\s+)[`'"]([^`'"]+)[`'"]/g;
    for (const m of src.matchAll(re)) {
      const spec = m[1];
      if (spec.startsWith(".")) stack.push(resolve(dirname(file), spec));
      else bare.add(spec);
    }
  }
  return { files: [...seen], bare: [...bare] };
}

function sources(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...sources(p));
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe("K-12: pinyin-pro no entra en el bundle de la app", () => {
  it("la raíz de phonemize, por require y por import, no llega a pinyin-pro", () => {
    for (const kind of ["require", "import"] as const) {
      const entry = join(pkgDir, pkg.exports["."][kind]);
      expect(existsSync(entry), entry).toBe(true);
      const g = graph(entry);
      expect(g.files.length, kind).toBeGreaterThan(1);
      expect(g.bare, kind).not.toContain("pinyin-pro");
      expect(g.files.some((f) => f.includes("pinyin")), kind).toBe(false);
    }
  });

  it("la guardia sí ve pinyin-pro donde está (las entradas de chino)", () => {
    expect(graph(join(pkgDir, pkg.exports["./zh"].require)).bare).toContain("pinyin-pro");
  });

  it("el código de la app solo importa la raíz de phonemize y nunca pinyin-pro", () => {
    for (const file of sources(join(root, "src"))) {
      const src = readFileSync(file, "utf8");
      expect(src, file).not.toMatch(/["'`]phonemize\/[^"'`]*["'`]/);
      expect(src, file).not.toMatch(/["'`]pinyin-pro["'`]/);
    }
  });
});
