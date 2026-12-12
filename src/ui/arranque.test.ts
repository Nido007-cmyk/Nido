/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, grupo de arranque (2026-12-12): la pantalla de inicio, los
 * bloqueos, la recuperación de la clave, el asistente inicial y la guía de
 * bienvenida usan el kit y siguen el tema. Se lee el código fuente porque
 * vitest no importa react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { nidoTokens } from "./theme/tokens.generated";

const root = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

const BOOT_FILES = [
  "App.tsx",
  "src/ui/KeyLossRecoveryScreen.tsx",
  "src/ui/SetupWizardScreen.tsx",
  "src/ui/GuideOnboarding.tsx",
];

describe("arranque con el kit", () => {
  it.each(BOOT_FILES)("%s pinta los botones con el kit y sin colores del tema viejo", (rel) => {
    const src = read(rel);
    expect(src).toMatch(/from "\.\/(src\/ui\/)?kit"/);
    expect(src).toContain("<Button");
    // Botones de verde 500 con texto blanco no llegaban al contraste AA.
    expect(src).not.toMatch(/colors\.(emerald|crimson|amber)\[/);
    // App.tsx guarda un hex en el botón de pruebas que solo existe en desarrollo.
    if (rel !== "App.tsx") expect(src).not.toMatch(/#[0-9A-Fa-f]{6}\b/);
  });

  it("la barra de estado sigue al tema, no va fija en claro", () => {
    expect(read("App.tsx")).not.toContain('<StatusBar style="light" />');
    expect(read("App.tsx")).toContain('kit.dark ? "light" : "dark"');
  });

  it("los dibujos hechos con Views del asistente pasan a iconos del registro", () => {
    const src = read("src/ui/SetupWizardScreen.tsx");
    for (const g of ["BarsGlyph", "LayersGlyph", "LockGlyph", "GlobeGlyph"]) expect(src).not.toContain(g);
    for (const n of ["memory", "download", "lock", "language"]) expect(src).toContain(`<IconBadge name="${n}" />`);
  });

  it("la pantalla de carga usa el papel claro y el oscuro de la marca", () => {
    const app = JSON.parse(read("app.json"));
    const splash = app.expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === "expo-splash-screen")[1];
    expect(splash.backgroundColor).toBe(nidoTokens.light.bgPage);
    expect(splash.dark.backgroundColor).toBe(nidoTokens.dark.bgPage);
    expect(splash.image).toBe("./assets/splash-nido.png");
    expect(fs.existsSync(path.join(root, "assets", "splash-nido.png"))).toBe(true);
  });
});
