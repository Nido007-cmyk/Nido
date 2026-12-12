/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, grupo de la biblioteca (2026-12-12): la biblioteca, sus guías,
 * los paquetes importados y compartidos, la base de conocimiento, los
 * documentos propios y la guía de uso pintan con los tokens del kit, y sus
 * botones miden 48 de alto. Se lee el código fuente porque vitest no
 * importa react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

const FILES = [
  "src/ui/LibraryScreen.tsx",
  "src/ui/GuideLibraryScreen.tsx",
  "src/ui/GuideOnboarding.tsx",
  "src/ui/ImportedPacksSection.tsx",
  "src/ui/KnowledgeBaseScreen.tsx",
  "src/ui/PacksTab.tsx",
  "src/ui/PersonalDocumentsManager.tsx",
  "src/ui/UserGuideScreen.tsx",
];

describe("biblioteca con el kit", () => {
  it.each(FILES)("%s no usa la paleta suelta del tema viejo", (rel) => {
    const src = read(rel);
    expect(src).not.toMatch(/colors\.(emerald|crimson|amber|cyan|frontier)\b/);
    expect(src).not.toMatch(/text\.accent(Emerald|Cyan|Amber|Violet)/);
    expect(src).not.toMatch(/text\.inverse/);
    expect(src).toMatch(/kitColors/);
  });

  it.each(FILES)("%s no deja botones por debajo de 48", (rel) => {
    expect(read(rel)).not.toMatch(/minHeight: 4[0-7],/);
  });

  it("los botones llenos usan el botón primario del kit", () => {
    expect(read("src/ui/LibraryScreen.tsx")).toContain("backgroundColor: k.buttonPrimaryBg");
    expect(read("src/ui/PacksTab.tsx")).toContain("backgroundColor: k.buttonPrimaryBg");
    expect(read("src/ui/PersonalDocumentsManager.tsx")).toContain("backgroundColor: k.buttonPrimaryBg");
  });
});
