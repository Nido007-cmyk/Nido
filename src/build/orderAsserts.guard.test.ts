/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { at } from "../testing/at";

const ROOT = join(__dirname, "..", "..");

/** El texto entre el paréntesis que abre en `from` y su pareja, saltando cadenas. */
function inside(src: string, from: number): string {
  let depth = 0;
  for (let i = from; i < src.length; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
    } else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return src.slice(from + 1, i);
  }
  return "";
}

const SEARCH = /\.(?:indexOf|lastIndexOf|findIndex|findLastIndex|search)\(/;

/** Solo la forma directa: por una variable o un ayudante no la ve. Líneas donde lo que «va antes» se busca con algo que vale -1 si no está. */
export function looseOrder(src: string): number[] {
  const out: number[] = [];
  for (const m of src.matchAll(/\bexpect\(/g)) {
    const open = m.index + m[0].length - 1;
    const actual = inside(src, open);
    const rest = src.slice(open + actual.length + 2);
    const matcher = /^\s*\.(toBeLessThan|toBeLessThanOrEqual|toBeGreaterThan|toBeGreaterThanOrEqual)\(/.exec(rest);
    if (!matcher) continue;
    const expected = inside(rest, matcher[0].length - 1);
    if (SEARCH.test(matcher[1].startsWith("toBeLess") ? actual : expected)) out.push(src.slice(0, m.index).split("\n").length);
  }
  return out;
}

it("ningún expect(…indexOf(…)) de orden escrito en directo: con -1 pasaría en verde (usa at)", () => {
  const files = execFileSync("git", ["ls-files", "*.test.ts", "*.test.tsx", "*.test.js", "*.test.mjs", "*.test.mts"], { cwd: ROOT, encoding: "utf8" }).trim().split("\n");
  // Una de cada sitio: si alguna falta, la guardia volvió a mirar solo src.
  for (const f of ["App.component.test.tsx", "plugins/withReleaseSigning.test.js", "src/testing/at.test.ts"]) expect(files, f).toContain(f);
  for (const dir of ["conformance/", "modules/", "scripts/"]) expect(files.some((f) => f.startsWith(dir)), dir).toBe(true);
  expect(files.flatMap((f) => (f.endsWith("orderAsserts.guard.test.ts") ? [] : looseOrder(readFileSync(join(ROOT, f), "utf8")).map((l) => `${f}:${l}`)))).toEqual([]);
});

it("la guardia ve las formas en varias líneas, con findIndex y del revés", () => {
  const e = "expect";
  for (const bad of [
    `${e}(a.indexOf("x")).toBeLessThan(a.indexOf("y"));`,
    `${e}(\n  a.indexOf("x)"),\n).toBeLessThan(\n  3,\n);`,
    `${e}(a.findIndex((q) => q === "x")).toBeLessThanOrEqual(2);`,
    `${e}(a.indexOf("y")).toBeGreaterThan(a.indexOf("x"));`,
    `${e}(3).toBeGreaterThanOrEqual(a.lastIndexOf("x"));`,
    `${e}(a.lastIndexOf("x")).toBeLessThan(3);`,
    `${e}(a.findLastIndex((q) => q)).toBeLessThan(3);`,
    `${e}(a.search(/x/)).toBeLessThan(3);`,
  ]) expect(looseOrder(bad), bad).toEqual([1]);
  for (const ok of [`${e}(at(a, "x")).toBeLessThan(at(a, "y"));`, `${e}(a.indexOf("x")).toBeGreaterThan(-1);`, `${e}(a.indexOf("x")).toBe(3);`]) expect(looseOrder(ok), ok).toEqual([]);
});

it("lo compartido no vuelve a entrar al reabrir NIDO desde Recientes", () => {
  const kt = readFileSync(join(ROOT, "modules/nido-launch/android/src/main/java/expo/modules/nidolaunch/NidoLaunchModule.kt"), "utf8");
  const capture = kt.slice(at(kt, "fun capture("), at(kt, "fun launchIntent("));
  expect(at(capture, "FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return false")).toBeLessThan(at(capture, "Intent.ACTION_SEND"));
});
