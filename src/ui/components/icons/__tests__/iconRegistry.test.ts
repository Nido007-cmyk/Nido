/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO internal icon system v1 — registry & asset consistency tests.
 *
 * These tests deliberately do NOT import iconRegistry.ts: its static
 * `require("*.png")` calls are for Metro, and must stay string literals.
 * Instead we scan the registry source and verify every referenced asset
 * exists on disk with the expected PNG dimensions. The v2 glyphs (shared
 * UI) come from tokens/nido.icons.json; see iconosComunes.test.ts.
 */
import { readFileSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { daylightTheme, nightGardenTheme } from "../../../theme/colors";

const V2 = JSON.parse(
  readFileSync(join(dirname(new URL(import.meta.url).pathname), "..", "..", "..", "..", "..", "tokens", "nido.icons.json"), "utf8"),
) as { glyphs: Record<string, { twoTone: boolean }> };
const V2_NAMES = Object.keys(V2.glyphs);
const V2_TWO_TONE = V2_NAMES.filter((n) => V2.glyphs[n].twoTone);

const ICONS_DIR = join(dirname(new URL(import.meta.url).pathname), "..");
const REGISTRY_SRC = readFileSync(join(ICONS_DIR, "iconRegistry.ts"), "utf8");
const ASSETS_DIR = join(ICONS_DIR, "..", "..", "..", "..", "assets", "icons");

const EXPECTED_TWO_TONE = [
  "new-chat", "memory", "knowledge", "activity", "models", "pairing",
  "security", "chat", "devices", "deep-research", "ideas", "telemetry", "wizard",
].sort();

function extractNames(src: string, constName: string): string[] {
  const m = src.match(new RegExp(`${constName}[^=]*=[^\\[]*\\[([\\s\\S]*?)\\]`, "m"));
  if (!m) throw new Error(`could not find ${constName} in iconRegistry.ts`);
  return [...m[1].matchAll(/"([^"]+)"/g)].map((x) => x[1]);
}

function extractRequires(src: string): string[] {
  return [...src.matchAll(/require\("(\.\.\/[^"]+\.png)"\)/g)].map((x) => x[1]);
}

function pngDimensions(path: string): { w: number; h: number } {
  const b = readFileSync(path);
  if (b.readUInt32BE(0) !== 0x89504e47) throw new Error(`${path}: not a PNG`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** True when the PNG paints at least one pixel (some non-zero byte in its image data, filter bytes aside). */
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

describe("icon registry", () => {
  it("declares the 40 frozen icon names first, then exactly the v2 glyphs, no duplicates", () => {
    const names = extractNames(REGISTRY_SRC, "ICON_NAMES");
    expect(names).toHaveLength(40 + V2_NAMES.length);
    expect(new Set(names).size).toBe(names.length);
    expect(names.slice(40).sort()).toEqual([...V2_NAMES].sort());
  });

  it("two-tone set is the 13 frozen gold-accent icons plus the v2 two-tone glyphs", () => {
    const twoTone = extractNames(REGISTRY_SRC, "TWO_TONE_ICONS").sort();
    expect(twoTone).toEqual([...EXPECTED_TWO_TONE, ...V2_TWO_TONE].sort());
  });

  it("every require() path resolves to a real asset file", () => {
    const reqs = extractRequires(REGISTRY_SRC);
    expect(reqs.length).toBeGreaterThan(0);
    for (const rel of reqs) {
      const abs = join(ICONS_DIR, rel);
      expect(existsSync(abs), `missing asset: ${rel}`).toBe(true);
    }
  });

  it("every icon has ink PNGs at @1x/@2x/@3x/@4x with correct dimensions", () => {
    const names = extractNames(REGISTRY_SRC, "ICON_NAMES");
    const scales: Array<[string, number]> = [["", 24], ["@2x", 48], ["@3x", 72], ["@4x", 96]];
    for (const name of names) {
      for (const [suffix, px] of scales) {
        const p = join(ASSETS_DIR, "ink", `nido-${name}${suffix}.png`);
        expect(existsSync(p), `missing ${p}`).toBe(true);
        const { w, h } = pngDimensions(p);
        expect({ w, h }).toEqual({ w: px, h: px });
        expect(pngHasInk(p), `${p} paints nothing`).toBe(true);
      }
    }
  });

  it("gold PNGs exist exactly for the two-tone icons", () => {
    const names = extractNames(REGISTRY_SRC, "ICON_NAMES");
    const twoTone = new Set(extractNames(REGISTRY_SRC, "TWO_TONE_ICONS"));
    const scales = ["", "@2x", "@3x", "@4x"];
    for (const name of names) {
      for (const suffix of scales) {
        const p = join(ASSETS_DIR, "gold", `nido-${name}${suffix}.png`);
        if (twoTone.has(name)) {
          expect(existsSync(p), `missing ${p}`).toBe(true);
        } else {
          expect(existsSync(p), `unexpected gold layer ${p}`).toBe(false);
        }
      }
    }
  });
});

describe("icon theme tokens", () => {
  it("daylight icon tokens equal the frozen v1 values", () => {
    expect(daylightTheme.nidoIcon.ink).toBe("#1A201A");
    expect(daylightTheme.nidoIcon.gold).toBe("#A87F2B");
  });

  it("night garden icon tokens equal the frozen v1 values", () => {
    expect(nightGardenTheme.nidoIcon.ink).toBe("#F7F5F0");
    expect(nightGardenTheme.nidoIcon.gold).toBe("#E8C56B");
  });
});
