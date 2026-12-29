/**
 * Un ScrollView, por defecto, gasta el primer toque en cerrar el teclado: tras
 * escribir, el botón de al lado parecía no hacer nada. Las pantallas donde se
 * escribe dejan pasar ese toque.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CON_CAMPO = ["NegotiationsTab", "nido/ContactsTab", "KnowledgeBaseScreen", "MemoryManagerScreen", "EmergencyScreen", "UserGuideScreen", "GuideLibraryScreen"];

describe("donde se escribe, el primer toque llega al botón", () => {
  it.each(CON_CAMPO)("%s", (f) => {
    const s = readFileSync(join(__dirname, `${f}.tsx`), "utf8");
    expect(s).toMatch(/<(ScrollView|FlatList)[^>]*?keyboardShouldPersistTaps="handled"/s);
  });
});
