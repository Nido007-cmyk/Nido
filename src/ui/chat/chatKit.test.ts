/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, grupo del chat (2026-12-12): la cabecera, la barra de escribir,
 * los mensajes, el inicio vacío, las fuentes, el aviso de carga y el
 * indicador de proceso pintan con los tokens del kit, no con la paleta
 * suelta del tema viejo. Se lee el código fuente porque vitest no importa
 * react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { nidoTokens } from "../theme/tokens.generated";

const root = path.resolve(__dirname, "..", "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

const CHAT_FILES = [
  "src/ui/ChatHeader.tsx",
  "src/ui/ChatScreen.tsx",
  "src/ui/ChatScreen.styles.ts",
  "src/ui/ProcessingIndicator.tsx",
  "src/ui/chat/ChatComposer.tsx",
  "src/ui/chat/ChatHome.tsx",
  "src/ui/chat/ChatMessageRow.tsx",
  "src/ui/components/MarkdownMessage.tsx",
  "src/ui/components/SourceFootnotes.tsx",
  "src/ui/components/SourceReader.tsx",
  "src/ui/components/ModelLoadErrorCard.tsx",
];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("chat con el kit", () => {
  it.each(CHAT_FILES)("%s no usa la paleta suelta del tema viejo", (rel) => {
    const src = read(rel);
    expect(src).not.toMatch(/colors\.(emerald|crimson|amber|cyan|frontier)\b/);
    expect(src).not.toMatch(/text\.accent(Emerald|Cyan|Amber|Violet)/);
    expect(src).toMatch(/kitColors|useKit/);
  });

  it("el primer botón de llamar y el envío de emergencia usan el botón de peligro del kit", () => {
    const row = read("src/ui/chat/ChatMessageRow.tsx");
    expect(row).toContain("backgroundColor: k.buttonDangerBg");
    expect(row).toContain("i === 0 ? k.buttonDangerText");
    const composer = read("src/ui/chat/ChatComposer.tsx");
    expect(composer).toContain('name="send" size={16} color={k.buttonDangerText}');
    expect(composer).toContain('name="send" size={18} color={k.buttonPrimaryText}');
    const styles = read("src/ui/ChatScreen.styles.ts");
    expect(styles).toContain("backgroundColor: k.buttonPrimaryBg");
    expect(styles).toContain("backgroundColor: k.buttonDangerBg");
  });

  it("los pares de color del chat pasan AA en los dos temas", () => {
    for (const c of [nidoTokens.light, nidoTokens.dark]) {
      expect(contrast(c.buttonDangerText, c.buttonDangerBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.buttonPrimaryText, c.buttonPrimaryBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.textOnAccent, c.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.warningText, c.warningSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.dangerText, c.dangerSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.accentText, c.accentSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.bgPage, c.textPrimary)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("el aviso de carga del modelo usa el kit, sin mayúsculas forzadas ni etiqueta técnica", () => {
    const src = read("src/ui/components/ModelLoadErrorCard.tsx");
    expect(src).toContain("<Button");
    expect(src).not.toContain("toUpperCase");
    expect(src).not.toContain("ERR_LOCAL_INIT");
  });

  it("el indicador de proceso respeta «reducir movimiento»", () => {
    const src = read("src/ui/ProcessingIndicator.tsx");
    expect(src.match(/useReducedMotion\(\)/g)?.length).toBe(2);
  });

  it("los botones de la cabecera tienen la zona táctil mínima del kit", () => {
    const src = read("src/ui/ChatHeader.tsx");
    expect(src).toMatch(/iconBtn: \{\n    width: TOUCH,\n    height: TOUCH,/);
    expect(src).toMatch(/newChatBtn: \{\n    width: TOUCH,\n    height: TOUCH,/);
  });

  it("las sugerencias del inicio ya no pintan «ideas» con el color de aviso", () => {
    const src = read("src/ui/chat/ChatHome.tsx");
    expect(src).not.toMatch(/"amber"|"cyan"|"emerald"/);
  });
});
