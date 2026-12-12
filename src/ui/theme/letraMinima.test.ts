/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
/**
 * UI común (2026-12-12): ninguna letra de la app baja de 12 (tokens:
 * type.minSize), ni con la letra compacta. Esta batería mira las dos
 * escalas que usan las pantallas y cada tamaño escrito a mano en src/ui.
 *
 * Única excepción: el glifo ▲▼ de votar una respuesta (footerGlyph). No
 * es texto que se lea y su forma espera la decisión de Aldo, apuntada en
 * iconHygiene.test.ts; cuando él decida, sale de esta lista.
 */
import { describe, it, expect, vi } from "vitest";

vi.mock("react-native", () => ({
  Platform: { OS: "android", select: (o: Record<string, unknown>) => o.android ?? o.default },
}));
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getTypography, MIN_FONT_SIZE } from "./typography";
import { calmType } from "./calm";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const nidoTokensJson = JSON.parse(readFileSync(join(ROOT, "tokens/nido.tokens.json"), "utf8")) as unknown;
const EXCEPTIONS = new Set(["src/ui/ChatScreen.styles.ts:footerGlyph"]);

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) && !n.endsWith(".testkit.ts") ? [p] : [];
  });
}

describe("letra mínima de 12", () => {
  it("coincide con el token type.minSize", () => {
    expect(MIN_FONT_SIZE).toBe(12);
    expect((nidoTokensJson as { type: { minSize: number } }).type.minSize).toBe(MIN_FONT_SIZE);
  });

  it("ningún papel de la escala baja de 12, con ninguna letra", () => {
    for (const scale of ["compact", "standard", "large"] as const) {
      const t = getTypography(scale);
      for (const group of [t.mono, t.ui] as Record<string, { fontSize?: number; lineHeight?: number }>[]) {
        for (const [role, style] of Object.entries(group)) {
          expect(style.fontSize, `${scale} ${role}`).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
          expect(style.lineHeight ?? 99, `${scale} ${role} interlínea`).toBeGreaterThanOrEqual(style.fontSize ?? 0);
        }
      }
    }
    for (const [role, style] of Object.entries(calmType)) {
      expect(style.fontSize, `calm ${role}`).toBeGreaterThanOrEqual(MIN_FONT_SIZE);
    }
  });

  it("ningún tamaño escrito a mano en src/ui ni en App.tsx baja de 12", () => {
    const files = [...walk(join(ROOT, "src/ui")), join(ROOT, "App.tsx")];
    const found: string[] = [];
    for (const f of files) {
      const rel = f.slice(ROOT.length);
      const lines = readFileSync(f, "utf8").split("\n");
      lines.forEach((line, i) => {
        const m = line.match(/fontSize:\s*(?:Math\.max\(\s*)?(\d+(?:\.\d+)?)/);
        if (!m || Number(m[1]) >= MIN_FONT_SIZE) return;
        const owner = lines.slice(Math.max(0, i - 6), i + 1).reverse().join("\n").match(/(\w+):\s*\{/);
        const key = `${rel}:${owner?.[1] ?? "?"}`;
        if (!EXCEPTIONS.has(key)) found.push(`${key} (línea ${i + 1}: ${m[1]})`);
      });
    }
    expect(found).toEqual([]);
  });
});
