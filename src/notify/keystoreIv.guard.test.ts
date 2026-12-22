/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El Android Keystore no admite que el IV del cifrado venga de fuera: «Caller-provided
 * IV not permitted». NotifyStoreSeal lo ponía, y de la 0.1.99 a la 0.1.156 ningún
 * recordatorio se guardó en un teléfono de verdad ni sonó a su hora; en la JVM de las
 * pruebas funcionaba. La regla para toda la parte nativa: al cifrar, el IV se le pide al
 * cifrador (cipher.iv), no se le da.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const MODULES = join(__dirname, "..", "..", "modules");

function kotlin(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === "node_modules" || e.name === "build" ? [] : kotlin(join(dir, e.name));
    return e.name.endsWith(".kt") ? [join(dir, e.name)] : [];
  });
}

/** Cada `init` en modo cifrar que recibe parámetros: ahí viajaría un IV de fuera. */
function ivFromOutside(source: string): string[] {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
  return [...code.matchAll(/\.init\(\s*Cipher\.ENCRYPT_MODE\s*,[^,)]*,\s*([^)]*)/g)].map((m) => m[0]);
}

describe("al cifrar, el IV lo pone el cifrador", () => {
  it("ningún módulo nativo le da uno", () => {
    const files = kotlin(MODULES).filter((f) => !f.includes("jvm-check"));
    expect(files.length).toBeGreaterThan(20);
    const bad = files.flatMap((f) => ivFromOutside(readFileSync(f, "utf8")).map((c) => `${relative(MODULES, f)}: ${c}`));
    expect(bad).toEqual([]);
  });

  it("control: reconoce el fallo de la 0.1.99", () => {
    expect(ivFromOutside("cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(TAG_BITS, iv))")).toHaveLength(1);
    expect(ivFromOutside("cipher.init(Cipher.ENCRYPT_MODE, key)")).toHaveLength(0);
  });
});
