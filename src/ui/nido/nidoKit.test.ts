/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, grupo de Nido (2026-12-12): la pantalla de Nido, sus pestañas
 * y la conversación pintan con los tokens del kit. El rojo suelto #F87171
 * (2,8:1 sobre el fondo claro) deja paso al texto y al botón de peligro
 * del kit, y los botones llenos usan el botón primario del kit, con su
 * texto legible en los dos temas. Se lee el código fuente porque vitest
 * no importa react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

const FILES = [
  "src/ui/NidoScreen.tsx",
  "src/ui/NidoScreen.styles.ts",
  "src/ui/nido/ChatsTab.tsx",
  "src/ui/nido/ContactsTab.tsx",
  "src/ui/nido/ConversationView.tsx",
  "src/ui/nido/IdentityKeyLossView.tsx",
];

describe("Nido con el kit", () => {
  it.each(FILES)("%s no usa la paleta suelta del tema viejo", (rel) => {
    const src = read(rel);
    expect(src).not.toMatch(/colors\.(emerald|crimson|amber|cyan|frontier)\b/);
    expect(src).not.toMatch(/text\.accent(Emerald|Cyan|Amber|Violet)/);
    expect(src).not.toMatch(/text\.inverse/);
    expect(src).toMatch(/kitColors/);
  });

  it("el rojo suelto desaparece y el peligro usa el kit", () => {
    expect(read("src/ui/nido/nidoScreenModel.ts")).not.toContain("F87171");
    const styles = read("src/ui/NidoScreen.styles.ts");
    expect(styles).not.toContain("ERROR_RED");
    expect(styles).toContain("dangerBtn: { backgroundColor: k.buttonDangerBg }");
    expect(styles).toContain("dangerBtnText: { color: k.buttonDangerText }");
    expect(read("src/ui/NidoScreen.tsx")).toContain("[styles.primaryBtnText, styles.dangerBtnText]");
  });

  it("los botones llenos usan el botón primario con su texto, y miden 48", () => {
    const styles = read("src/ui/NidoScreen.styles.ts");
    expect(styles).toContain('primaryBtnText: { ...typography.ui.body, color: k.buttonPrimaryText');
    expect(styles).toContain('smallBtnText: { ...typography.ui.caption, color: k.buttonPrimaryText');
    expect(styles).toMatch(/sendBtn: \{\s+backgroundColor: k\.buttonPrimaryBg,\s+borderRadius: calmRadii\.pill,\s+width: 48,\s+height: 48/);
    expect(styles).toMatch(/batteryHintButton: \{[^}]*minHeight: 48/);
    expect(styles).toMatch(/revocationAlertButton: \{[^}]*minHeight: 48/);
  });
});
