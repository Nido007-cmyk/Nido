/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * Con los módulos cargándose al usarse, el que hace algo al importarse tiene
 * que estar en eager.ts, o no lo hará a tiempo. Aquí van los que no lo
 * necesitan, porque solo preparan lo suyo para quien los use.
 */
const OWN_BUSINESS: Record<string, string> = {
  "agent/loop/amenazaOtros.ts": "completa su propia lista",
  "ui/AccordionSection.tsx": "permite sus animaciones antes de pintarse",
};

const root = __dirname;
function files(dir = root): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return files(p);
    return /\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$/.test(f) ? [p] : [];
  });
}

/** ¿Llama a algo nada más importarse, fuera de rellenar sus propias tablas (a = b, tabla.set)? */
function actsOnImport(path: string): boolean {
  const src = ts.createSourceFile(path, readFileSync(path, "utf8"), ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  return src.statements.some((s) => {
    if (ts.isIfStatement(s) || ts.isTryStatement(s)) return true;
    return ts.isExpressionStatement(s) && ts.isCallExpression(s.expression);
  });
}

describe("lo que se ejecuta al importarse", () => {
  const eager = [...readFileSync(join(root, "eager.ts"), "utf8").matchAll(/^import "\.\/(.+)";$/gm)].map((m) => m[1]!);

  it("está en eager.ts, o es asunto suyo", () => {
    const acting = files().filter(actsOnImport).map((p) => p.slice(root.length + 1).split("\\").join("/"));
    const covered = (p: string) => p in OWN_BUSINESS || eager.some((e) => p === `${e}.ts` || p === `${e}/index.ts`);
    expect(acting.filter((p) => !covered(p))).toEqual([]);
    // Y al revés: nada en las listas que ya no exista.
    for (const p of Object.keys(OWN_BUSINESS)) expect(acting, p).toContain(p);
    for (const e of eager) expect(acting.some((p) => p === `${e}.ts` || p === `${e}/index.ts`), e).toBe(true);
  });

  it("eager.ts va antes que la app, y con import sin nombre", () => {
    const index = readFileSync(join(root, "../index.ts"), "utf8");
    expect(index.indexOf("import './src/eager';")).toBeGreaterThan(-1);
    expect(index.indexOf("import './src/eager';")).toBeLessThan(index.indexOf("import App from"));
    expect(readFileSync(join(root, "../metro.config.js"), "utf8")).toContain("inlineRequires: true");
  });
});
