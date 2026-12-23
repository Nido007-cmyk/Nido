/**
 * H-A11-1 — la regla de contraste de S-03 llega a la etiqueta de
 * resultado de la pantalla de telemetría (juicio de FV-1 sobre el
 * hallazgo de ADV11).
 *
 * La etiqueta es texto mono de 9 px; su rama «cancelled» usaba
 * text.accentAmber en los dos temas. Medido por ADV11 y re-medido
 * por FV-1 (y por esta fixture, que calcula el ratio WCAG de los
 * tokens reales): accentAmber de Daylight (#B07C2A) sobre
 * cardElevated (#F0EDE6) = 3,12 — por debajo de AA para texto
 * menudo. Desde la UI común (2026-12-12) los tres resultados salen
 * de los tokens de texto del kit, y esta fixture mide los tres en los
 * dos temas sobre la superficie real de la etiqueta.
 */
import { describe, it, expect } from "vitest";
import { daylightTheme, nightGardenTheme, type Colors } from "./theme/colors";
import { outcomeColor } from "./ExecutionTelemetryScreen.pure";
import { kitColors } from "./kit/colors";

function luminance(hex: string): number {
  const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(1 + i, 3 + i), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrastRatio(fg: string, bg: string): number {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

describe("H-A11-1 · outcomeColor de la telemetría", () => {
  const themes: Array<[string, Colors]> = [
    ["Daylight", daylightTheme as Colors],
    ["Night Garden", nightGardenTheme as unknown as Colors],
  ];

  it("cada resultado usa su token de texto del kit", () => {
    for (const [, colors] of themes) {
      const k = kitColors(colors.id);
      expect(outcomeColor(colors, "failure")).toBe(k.dangerText);
      expect(outcomeColor(colors, "cancelled")).toBe(k.warningText);
      expect(outcomeColor(colors, "success")).toBe(k.accentText);
    }
  });

  it("cancelled en Daylight sigue siendo el ámbar de texto de 0.1.117", () => {
    expect(outcomeColor(daylightTheme as Colors, "cancelled")).toBe("#8A5A12");
  });

  it("los tres resultados pasan AA sobre la superficie de la etiqueta en los dos temas", () => {
    for (const [name, colors] of themes) {
      for (const outcome of ["failure", "cancelled", "success"] as const) {
        const ratio = contrastRatio(outcomeColor(colors, outcome), colors.bg.cardElevated);
        expect(ratio, `${name} ${outcome}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
