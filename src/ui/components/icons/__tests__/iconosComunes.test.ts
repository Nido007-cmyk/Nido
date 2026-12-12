/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común · los glifos v2. Guardas:
 * 1. tokens/nido.icons.json es el fichero común: su huella es la misma
 *    que fija la prueba gemela de NIDO PC (src/desktop/iconosComunes.test.ts).
 * 2. Trazo de la casa: 2 (o algo menos en detalles), solo currentColor o
 *    var(--nido-gold, currentColor), y twoTone dice la verdad.
 * 3. Cada glifo tiene su PNG tinta y, si lleva acento, su PNG oro, a su
 *    tamaño y con algo pintado en cada uno.
 * 4. Ningún glifo v2 pisa uno congelado.
 * 5. Cada glifo con acento tiene su capa oro registrada (hasta el
 *    2026-12-12 los v2 con acento salían sin ella en Android).
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";

const ROOT = join(dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..", "..");
const raw = readFileSync(join(ROOT, "tokens", "nido.icons.json"));
const icons = JSON.parse(raw.toString("utf8")) as { version: number; glyphs: Record<string, { twoTone: boolean; markup: string }> };
const registry = readFileSync(join(ROOT, "src", "ui", "components", "icons", "iconRegistry.ts"), "utf8");

const HUELLA_ICONOS = "8bf128d757079ffb659c4595f723c28f12bf82512ad67fc3da4f06d13e58455a";

function pngSize(path: string): { w: number; h: number } {
  const b = readFileSync(path);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** Si el PNG pinta algún píxel (algún byte distinto de cero en la imagen, sin contar el filtro de cada fila). */
function pngHasInk(path: string): boolean {
  const b = readFileSync(path);
  const w = b.readUInt32BE(16);
  const channels = b[25] === 6 ? 4 : b[25] === 4 ? 2 : b[25] === 2 ? 3 : 1;
  const idat: Buffer[] = [];
  for (let off = 8; off < b.length; ) {
    const len = b.readUInt32BE(off);
    if (b.toString("ascii", off + 4, off + 8) === "IDAT") idat.push(b.subarray(off + 8, off + 8 + len));
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const row = 1 + w * channels;
  for (let i = 0; i < raw.length; i++) if (i % row !== 0 && raw[i] !== 0) return true;
  return false;
}


describe("UI común · glifos v2", () => {
  it("el JSON de iconos es el fichero común", () => {
    expect(createHash("sha256").update(raw).digest("hex")).toBe(HUELLA_ICONOS);
    expect(icons.version).toBe(2);
  });

  it("trazo de la casa y acento declarado", () => {
    for (const [name, g] of Object.entries(icons.glyphs)) {
      const widths = [...g.markup.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => Number(m[1]));
      expect(widths.every((w) => w >= 1.2 && w <= 2), name).toBe(true);
      const colors = [...g.markup.matchAll(/(?:stroke|fill)="([^"]+)"/g)].map((m) => m[1]);
      expect(colors.every((c) => c === "none" || c === "currentColor" || c === "var(--nido-gold, currentColor)"), name).toBe(true);
      expect(g.markup.includes("--nido-gold"), name).toBe(g.twoTone);
    }
  });

  it("cada glifo tiene sus PNG", () => {
    for (const [name, g] of Object.entries(icons.glyphs)) {
      for (const [suffix, px] of [["", 24], ["@2x", 48], ["@3x", 72], ["@4x", 96]] as const) {
        for (const layer of g.twoTone ? ["ink", "gold"] : ["ink"]) {
          const p = join(ROOT, "assets", "icons", layer, `nido-${name}${suffix}.png`);
          expect(existsSync(p), p).toBe(true);
          const s = pngSize(p);
          expect(s).toEqual({ w: px, h: px });
          expect(pngHasInk(p), `${p} no pinta nada`).toBe(true);
        }
      }
    }
  });

  it("el registro los declara después de los 40 congelados", () => {
    const m = /ICON_NAMES = \[([\s\S]*?)\] as const/.exec(registry);
    const names = [...(m?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    expect(names.slice(40)).toEqual(Object.keys(icons.glyphs));
    for (const n of Object.keys(icons.glyphs)) expect(names.slice(0, 40)).not.toContain(n);
  });

  it("cada glifo con acento tiene su capa oro en el registro", () => {
    const tt = /TWO_TONE_ICONS[^=]*= new Set<IconName>\(\[([\s\S]*?)\]\)/.exec(registry);
    const twoTone = [...(tt?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((x) => x[1]);
    const goldBlock = /const GOLD[^=]*= \{([\s\S]*?)\} as Record/.exec(registry)?.[1] ?? "";
    for (const [name, g] of Object.entries(icons.glyphs)) {
      expect(twoTone.includes(name), name).toBe(g.twoTone);
      if (g.twoTone) expect(goldBlock, name).toContain(`"${name}": require("../../../../assets/icons/gold/nido-${name}.png")`);
    }
    for (const name of twoTone) expect(goldBlock, name).toContain(`"${name}": require(`);
  });
});
