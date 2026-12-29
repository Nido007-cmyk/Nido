/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * AN-1 (auditoría del móvil, 2026-12-29): NIDO se instala desde Android 7
 * (API 24) y java.nio.file existe desde Android 8 (API 26). La copia de los
 * paquetes que vienen con la app lo usaba, y en Android 7 habría fallado.
 */
import { readFileSync } from "node:fs";
import { globSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "modules/bundled-assets/android/src/main/java/expo/modules/bundledassets";

describe("lo nativo que corre en Android 7 no usa java.nio.file", () => {
  it("solo lo usa la carpeta USB", () => {
    const users = globSync("modules/*/android/src/main/**/*.kt").filter((f) => /^\s*import\s+java\.nio\.file|java\.nio\.file\.\w+\(/m.test(readFileSync(f, "utf8")));
    expect(users.map((f) => f.split("/").pop())).toEqual(["UsbFolderCore.kt"]);
  });

  it("y la carpeta de llegada, en Android 7, va sin java.nio.file y hasta Android 10 es una privada", () => {
    const usb = readFileSync(`${DIR}/UsbImportModule.kt`, "utf8");
    // java.nio.file existe desde Android 8 (O).
    expect(usb).toMatch(/if \(Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.O\) PrivateFolderCore else UsbFolderCore/);
    // Hasta Android 10 otra app con permiso de almacenamiento podía escribir en la de fuera.
    expect(usb).toMatch(/SDK_INT < Build\.VERSION_CODES\.R -> File\(context\.filesDir, "usb-import"\)/);
    // Todo pasa por el núcleo que toca y por folder(): nadie le da otra carpeta.
    expect(usb.match(/UsbFolderCore/g)).toHaveLength(1);
    const calls = [...usb.matchAll(/\bcore\.(\w+)\(([^,)]*)/g)].map((m) => m[2]);
    expect(calls.length).toBeGreaterThan(3);
    expect(calls.every((a) => a === "requireFolder(" || a === "dir")).toBe(true);
  });

  it("leer una foto no necesita ImageDecoder, que existe desde Android 9", () => {
    const ocr = readFileSync("modules/nido-ocr/android/src/main/java/expo/modules/nidoocr/NidoOcrModule.kt", "utf8");
    // Lo primero de decode() es irse por el otro camino en Android 7 y 8.
    expect(ocr).toMatch(/fun decode\(uri: String\): Bitmap \{\s*if \(Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.P\) return decodeBeforePie\(uri\)/);
    expect(ocr.slice(ocr.indexOf("fun decodeBeforePie"), ocr.indexOf("A PDF's scanned pages"))).not.toContain("ImageDecoder.");
  });
});
