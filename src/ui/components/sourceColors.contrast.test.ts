/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Batería de contraste de los colores por fuente (auditoría de la casa
 * sobre la 0.1.146, D-02): el marcador [n] y el número de la píldora son
 * texto pequeño, así que piden 4,5:1 en los dos temas, sobre cada fondo
 * donde aparecen y sobre su propia píldora (el fondo suave compuesto sobre
 * la superficie). Antes, el carmesí de Night Garden quedaba a 2,73:1.
 */
import { describe, expect, it } from "vitest";
import { THEMES } from "../theme/colors";
import { SCALE_ORDER, sourceAccent } from "./sourceColors";
import type { Colors } from "../theme/colors";

function lum(hex: string): number {
  const h = hex.replace("#", "");
  const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const l = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
}
const ratio = (a: string, b: string) => {
  const x = lum(a);
  const y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
function over(color: string, bgHex: string): string {
  const m = color.match(/rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)/);
  if (!m) return color;
  const a = Number(m[4]);
  const h = bgHex.replace("#", "");
  const bg = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return "#" + [1, 2, 3].map((i, k) => Math.round(Number(m[i]) * a + bg[k] * (1 - a)).toString(16).padStart(2, "0")).join("");
}

describe("colores por fuente: contraste AA de texto pequeño", () => {
  for (const theme of THEMES) {
    const colors = theme as unknown as Colors;
    const grounds = [theme.bg.surface, theme.bg.black, theme.bg.card].filter((g) => /^#[0-9a-f]{6}$/i.test(g));
    SCALE_ORDER.forEach((scale, i) => {
      it(`${theme.id} · ${scale}: 4,5:1 sobre los fondos y sobre su píldora`, () => {
        const a = sourceAccent(colors, i);
        for (const g of grounds) {
          expect(ratio(a.solid, g), `${a.solid} sobre ${g}`).toBeGreaterThanOrEqual(4.5);
          expect(ratio(a.solid, over(a.subtle, g)), `${a.solid} sobre píldora ${a.subtle} en ${g}`).toBeGreaterThanOrEqual(4.5);
        }
      });
    });
  }

  it("el caso de la casa: carmesí en Night Garden ya no es el 600", () => {
    const night = THEMES.find((t) => t.id === "nightgarden")!;
    expect(sourceAccent(night as unknown as Colors, 2).solid).toBe(night.crimson[400]);
  });
});
