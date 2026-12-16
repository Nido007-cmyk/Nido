/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * lockfileAdvisories.test.ts — guarda de los avisos de seguridad ya
 * cerrados en package-lock.json.
 *
 * GHSA-rfgr-cjwv-66j6: node-semver 6.0.0 a 6.3.1 y 7.0.0 a 7.8.5 se
 * pueden colgar (ReDoS) al leer un rango. Las copias que traían Babel,
 * istanbul y la raíz se subieron a 6.3.2 y 7.8.6 dentro de sus propios
 * rangos (npm audit fix, sin overrides). Si una subida de dependencias
 * vuelve a traer una copia vulnerable, esta prueba lo dice antes de que
 * llegue a una alpha. Es la misma guarda que tiene NIDO PC.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

type Lock = { packages: Record<string, { version?: string }> };

function parse(version: string): [number, number, number] {
  const [major, minor, patch] = version.split(/[.+-]/).map((part) => Number(part));
  return [major ?? 0, minor ?? 0, patch ?? 0];
}

function below(version: string, floor: string): boolean {
  const a = parse(version);
  const b = parse(floor);
  for (let i = 0; i < 3; i++) {
    if (a[i] !== b[i]) return a[i] < b[i];
  }
  return false;
}

/** Primera versión arreglada de cada serie afectada. */
const FIXED: Record<number, string> = { 6: "6.3.2", 7: "7.8.6" };

describe("GHSA-rfgr-cjwv-66j6 (semver ReDoS)", () => {
  it("package-lock.json: ninguna copia de semver 6.x o 7.x por debajo de la versión arreglada", () => {
    const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8")) as Lock;
    const copies = Object.entries(lock.packages).filter(
      ([path]) => path === "node_modules/semver" || path.endsWith("/node_modules/semver"),
    );
    expect(copies.length).toBeGreaterThan(0);
    const vulnerable = copies.filter(([, entry]) => {
      const version = entry.version ?? "";
      const floor = FIXED[parse(version)[0]];
      return floor !== undefined && below(version, floor);
    });
    expect(vulnerable).toEqual([]);
  });
});
