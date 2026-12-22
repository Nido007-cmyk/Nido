// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * withBundledPacks.test.js (0.1.95): lo que la app trae puesto.
 *
 * 1. Los packs existen en el repo y su SHA-256 y tamaño son los de su
 *    entrada del catálogo firmado: si alguien cambia un pack sin cambiar el
 *    catálogo (o al revés), installBundled lo rechazaría en el teléfono;
 *    esta prueba lo caza antes.
 * 2. Son los que instala firstRunPacks.ts, ni uno más ni uno menos.
 * 3. La copia los deja en la carpeta de destino, y la enciclopedia también.
 * 4. Si falta uno, el prebuild falla (nunca un APK sin números).
 */
import { describe, expect, it } from "vitest";
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { MODEL_CATALOG } from "../src/models/manifest";
import { BUNDLED_PACK_BASE_IDS } from "../src/models/firstRunPacks";

const require = createRequire(import.meta.url);
const { copyBundledPacks, EXPECTED_FILES, SOURCE_DIR, ESSENTIALS_DIR, ESSENTIALS_FILES } = require("./withBundledPacks.js");

describe("withBundledPacks", () => {
  it.each(EXPECTED_FILES)("%s coincide con su entrada del catálogo firmado", (file) => {
    const bytes = fs.readFileSync(path.join(SOURCE_DIR, file));
    const entry = MODEL_CATALOG.find((m) => m.filename === `corpus/${file}`);
    expect(entry, `sin entrada de catálogo para ${file}`).toBeTruthy();
    expect(bytes.length).toBe(entry.sizeBytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toBe(entry.sha256);
  });

  it("viajan los packs que instala el primer arranque, para los dos modelos de búsqueda", () => {
    expect([...EXPECTED_FILES].sort()).toEqual(BUNDLED_PACK_BASE_IDS.flatMap((id) => [`${id}.sqlite`, `${id}-e5.sqlite`]).sort());
  });

  it("copia los packs al destino", () => {
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "packs-"));
    const copied = copyBundledPacks(SOURCE_DIR, dest);
    expect(copied).toEqual(EXPECTED_FILES);
    for (const f of EXPECTED_FILES) expect(fs.existsSync(path.join(dest, f))).toBe(true);
  });

  it("copia la enciclopedia: tres idiomas y los vectores de cada uno", () => {
    const dest = fs.mkdtempSync(path.join(os.tmpdir(), "essentials-"));
    expect(copyBundledPacks(ESSENTIALS_DIR, dest, ESSENTIALS_FILES)).toEqual(ESSENTIALS_FILES);
    // El modelo bge solo entiende inglés; el multilingüe, los tres.
    expect(ESSENTIALS_FILES).toEqual(expect.arrayContaining(["es.json", "en.json", "pt.json"]));
    expect(ESSENTIALS_FILES.filter((f) => f.endsWith(".i8"))).toHaveLength(4);
    for (const f of ESSENTIALS_FILES) expect(fs.existsSync(path.join(dest, f))).toBe(true);
  });

  it("falla si falta un pack: nunca un APK sin números de emergencia", () => {
    const src = fs.mkdtempSync(path.join(os.tmpdir(), "src-"));
    fs.writeFileSync(path.join(src, EXPECTED_FILES[0]), "x");
    expect(() => copyBundledPacks(src, fs.mkdtempSync(path.join(os.tmpdir(), "dst-")))).toThrow(/faltan packs/);
  });
});
