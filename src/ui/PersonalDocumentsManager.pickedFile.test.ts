/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MS3), prueba de lectura del código: los documentos
 * elegidos se borran de la caché del selector al terminar la importación,
 * salvo los guardados para «Importar igualmente», que se borran al usarlos,
 * al descartar el aviso o al salir de la pantalla.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const src = readFileSync(new URL("./PersonalDocumentsManager.tsx", import.meta.url), "utf8");
const block = (start: string, end: string) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));

describe("documentos personales: copias del selector", () => {
  it("la importación normal las borra en su finally, salvo las guardadas para reintentar", () => {
    const b = block("const importFiles = useCallback", "const handleImport = useCallback");
    expect(b).toMatch(/finally \{[\s\S]*if \(!keepForRetry\) void discardPickedFiles\(files\.map/);
    expect(b).toMatch(/keepForRetry = true;\s*setForceRetryById/);
  });

  it("«Importar igualmente» las borra al terminar bien", () => {
    expect(block("const handleImportAnyway", "const handleDismissWarnings")).toContain("discardPickedFiles(pending.files.map");
  });

  it("descartar el aviso y salir de la pantalla también las borran", () => {
    expect(block("const handleDismissWarnings", "[refresh, forceRetryById]")).toContain("discardPickedFiles(dropped.files.map");
    expect(src).toMatch(/useEffect\(\s*\(\) => \(\) => \{\s*for \(const p of Object\.values\(forceRetryRef\.current\)\) void discardPickedFiles/);
  });
});
