/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.157 (tablet emulada): en Ajustes había tres secciones seguidas con el mismo
 * icono, en Emergencia tres guías con el mismo triángulo, y en el menú la Guía y el
 * Mapa compartían brújula. Un icono que se repite no ayuda a encontrar nada: cada
 * entrada de una lista lleva el suyo. Se lee el código fuente porque vitest no
 * importa react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { QUICK_GUIDES } from "./emergency/quickGuides";

const read = (rel: string) => fs.readFileSync(path.join(__dirname, rel), "utf-8");
const repeated = (xs: readonly string[]) => xs.filter((x, i) => xs.indexOf(x) !== i);

describe("cada entrada, su icono", () => {
  it("las secciones de Ajustes", () => {
    const icons = [...read("ModelSetupScreen.tsx").matchAll(/<AccordionSection key=\{`[^`]+`\} defaultOpen=\{searching\} icon="([^"]+)"/g)].map((m) => m[1]);
    expect(icons.length).toBeGreaterThan(15);
    expect(repeated(icons)).toEqual([]);
  });

  it("las guías rápidas de Emergencia", () => {
    expect(QUICK_GUIDES.length).toBeGreaterThan(5);
    expect(repeated(QUICK_GUIDES.map((g) => g.icon))).toEqual([]);
  });

  it("las entradas del menú lateral", () => {
    const menu = read("ChatScreen.tsx").match(/const drawerItems: DrawerItem\[\] = useMemo\(\(\) => \[([\s\S]*?)\], \[t, openTab\]\);/);
    const icons = [...(menu?.[1] ?? "").matchAll(/icon: "([^"]+)"/g)].map((m) => m[1]);
    expect(icons.length).toBeGreaterThan(8);
    expect(repeated(icons)).toEqual([]);
  });
});
