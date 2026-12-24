import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "PersonalDocumentsManager.tsx"), "utf8");

describe("Tus documentos: «Elegir archivos» lleva el icono de subir, no el de descargar", () => {
  it("el botón que importa usa «upload»", () => {
    const i = src.indexOf('t("personalDocumentsManager.pickButton")}</Text>');
    expect(i).toBeGreaterThan(0);
    const before = src.slice(Math.max(0, i - 300), i);
    expect(before).toMatch(/NidoIcon name="upload"/);
    expect(before).not.toMatch(/NidoIcon name="download"/);
  });
});
