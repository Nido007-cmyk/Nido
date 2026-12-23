/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, grupo de emergencia (2026-12-12): la pestaña Emergencia y la
 * práctica de RCP pintan con los tokens del kit, salvo el rojo de
 * emergencia (emergencyRed.ts), que se queda porque es el que tiene el
 * contraste comprobado con blanco. Se lee el código fuente porque vitest
 * no importa react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { nidoTokens } from "../theme/tokens.generated";
import { daylightTheme, nightGardenTheme } from "../theme/colors";
import { emergencyRed, emergencyRedText, ON_EMERGENCY_RED } from "../theme/emergencyRed";

const root = path.resolve(__dirname, "..", "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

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

const FILES = ["src/ui/EmergencyScreen.tsx", "src/ui/emergency/CprPractice.tsx"];
const THEMES = [
  { theme: daylightTheme, k: nidoTokens.light },
  { theme: nightGardenTheme, k: nidoTokens.dark },
];

describe("emergencia con el kit", () => {
  it.each(FILES)("%s no usa la paleta suelta del tema viejo", (rel) => {
    const src = read(rel);
    expect(src).not.toMatch(/colors\.(emerald|crimson|amber|cyan|frontier)\b/);
    expect(src).not.toMatch(/text\.accent(Emerald|Cyan|Amber|Violet)/);
    expect(src).not.toMatch(/text\.inverse/);
    expect(src).toMatch(/kitColors/);
  });

  it("la cabecera, la llamada grande y el botón de empezar RCP siguen con el rojo de emergencia", () => {
    const screen = read("src/ui/EmergencyScreen.tsx");
    expect(screen).toContain("backgroundColor: emergencyRed(colors)");
    const cpr = read("src/ui/emergency/CprPractice.tsx");
    expect(cpr).toMatch(/startBtn:[^}]*emergencyRed\(colors\)/);
    expect(cpr).toMatch(/beatOn:[^}]*emergencyRed\(colors\)/);
  });

  it("el número del pulso sobre rojo va en blanco", () => {
    const cpr = read("src/ui/emergency/CprPractice.tsx");
    expect(cpr).toContain("beatCountOn: { color: ON_EMERGENCY_RED }");
    expect(cpr).toContain("styles.beatCountOn");
    for (const { theme } of THEMES) {
      expect(contrast(ON_EMERGENCY_RED, emergencyRed(theme as never))).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(THEMES)("los iconos sobre fondos suaves llegan a 3:1 ($k.accent)", ({ theme, k }) => {
    expect(contrast(emergencyRedText(theme as never), k.dangerSoft)).toBeGreaterThanOrEqual(3);
    expect(contrast(k.accentText, k.accentSoft)).toBeGreaterThanOrEqual(3);
    expect(contrast(k.warningText, k.warningSoft)).toBeGreaterThanOrEqual(3);
    expect(contrast(k.buttonPrimaryText, k.buttonPrimaryBg)).toBeGreaterThanOrEqual(4.5);
  });

  it("la práctica de RCP abre con su icono y el botón de preguntar mide 48", () => {
    const screen = read("src/ui/EmergencyScreen.tsx");
    expect(screen).toContain('name="heart-pulse"');
    expect(screen).toMatch(/askBtn: \{ width: 48, height: 48/);
  });
});
