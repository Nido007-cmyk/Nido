/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pedir el «default» de una librería que no lo tiene da undefined, sin error
 * al compilar y con un fallo que un catch se traga. Así salió vacía la huella de
 * la clave de todos los respaldos: `const { default: Crypto } = await
 * import("expo-crypto")`. Las pruebas no lo veían, porque su doble sí lo tenía.
 * Aquí se mira la librería de verdad.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "android") return [];
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });

/** ¿El fichero principal de ese paquete exporta un default? */
function hasDefault(name: string): boolean {
  const dir = join("node_modules", name);
  const main = (JSON.parse(readFileSync(join(dir, "package.json"), "utf8")) as { main?: string }).main ?? "index.js";
  const entry = [main, `${main}.js`, join(main, "index.js")].map((f) => join(dir, f)).find((f) => existsSync(f) && statSync(f).isFile());
  const code = entry ? readFileSync(entry, "utf8") : "";
  if (/\bexport default\b|\bexport \{[^}]*\bdefault\b[^}]*\}|\bexports\.default\b/.test(code)) return true;
  // CommonJS sin marca de módulo: el empaquetador da module.exports como default.
  return /\bmodule\.exports\b/.test(code) && !/__esModule/.test(code);
}

/** Los paquetes a los que ese código pide su default con un import a medio camino. */
const asksDefaultOf = (code: string): string[] =>
  [
    ...code.matchAll(/\bdefault\s*:\s*\w+[^=;]*=\s*await import\(\s*"([^".][^"]*)"/g),
    ...code.matchAll(/\(await import\(\s*"([^".][^"]*)"\s*\)\)\.default\b/g),
  ].map((m) => m[1]);

describe("nadie pide un default que la librería no tiene", () => {
  it("en los imports a medio camino", () => {
    const all = [...files("src"), ...files("modules"), "App.tsx"];
    expect(all.length).toBeGreaterThan(300);
    expect(all.flatMap((file) => asksDefaultOf(readFileSync(file, "utf8")).filter((name) => !hasDefault(name)).map((name) => `${file}: ${name}`))).toEqual([]);
  });

  it("la prueba reconoce el fallo que hubo", () => {
    expect(asksDefaultOf('const { default: Crypto } = await import("expo-crypto");')).toEqual(["expo-crypto"]);
    expect(hasDefault("expo-crypto")).toBe(false);
    expect(hasDefault("i18next")).toBe(true);
  });
});
