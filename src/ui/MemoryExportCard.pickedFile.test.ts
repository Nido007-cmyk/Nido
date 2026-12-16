/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MS3/MS8), prueba de lectura del código (la tarjeta
 * no se monta en vitest): el tope de tamaño se mira antes de leer el
 * archivo entero, y una importación fallida borra la copia del selector.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_IMPORT_FILE_BYTES } from "../security/memoryExport";
import { MAX_IMPORT_BYTES } from "../security/memoryExport.pure";

const src = readFileSync(new URL("./MemoryExportCard.tsx", import.meta.url), "utf8");
const pick = src.slice(src.indexOf("const handlePickImport"), src.indexOf("const handleImport = "));

describe("importar memoria: tamaño y copia del selector", () => {
  it("el tope del archivo es el del contenido más el envoltorio", () => {
    expect(MAX_IMPORT_FILE_BYTES).toBe(MAX_IMPORT_BYTES + 1024 * 1024);
  });

  it("compara el tamaño antes de leer el archivo entero", () => {
    const check = pick.indexOf("size > MAX_IMPORT_FILE_BYTES");
    const read = pick.indexOf("readAsStringAsync");
    expect(check).toBeGreaterThan(-1);
    expect(read).toBeGreaterThan(check);
    expect(pick).toContain('t("memoryExport.importErrors.tooLarge")');
  });

  it("si la lectura falla, borra la copia", () => {
    const c = pick.slice(pick.lastIndexOf("} catch"));
    expect(c).toContain("deleteQuietly(pickedUri)");
  });
});
