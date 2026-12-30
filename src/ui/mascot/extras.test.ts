/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los complementos de NIDO van como descarga aparte (Aldo, 2026-12-29: «Todo lo
 * que sean add ons»). Sin ellos, todo tiene que verse bien igual.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, string>();
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64" },
  readAsStringAsync: vi.fn(async (uri: string) => {
    const v = files.get(uri);
    if (v === undefined) throw new Error(`no existe ${uri}`);
    return v;
  }),
  writeAsStringAsync: vi.fn(async (uri: string, v: string) => void files.set(uri, v)),
  getInfoAsync: vi.fn(async (uri: string) => ({ exists: files.has(uri) })),
  makeDirectoryAsync: vi.fn(async () => {}),
  deleteAsync: vi.fn(async (uri: string) => {
    for (const k of [...files.keys()]) if (k.startsWith(uri)) files.delete(k);
  }),
  moveAsync: vi.fn(async ({ from, to }: { from: string; to: string }) => {
    for (const [k, v] of [...files.entries()]) if (k.startsWith(`${from}/`)) {
      files.delete(k);
      files.set(`${to}/${k.slice(from.length + 1)}`, v);
    }
  }),
}));

import { ADDON_OPTIONS, MASCOT_PARTS, OFFICIAL_LOOK, surpriseLook, wearable, type MascotLook } from "../../mascot/look";
import { getExtras, installExtras, loadExtras, parseExtrasPack, removeExtras, setExtrasForTests } from "./extras";
import { EXTRAS_BOXES, EXTRAS_SPROUT_AT } from "./extras.generated";

const IMG = "UklGRhIAAABXRUJQVlA4TAYAAAAvAAAAAAA=";
function pack(): Record<string, unknown> {
  const layers: Record<string, unknown> = {};
  const thumbs: Record<string, string> = {};
  for (const [n, b] of Object.entries(EXTRAS_BOXES)) layers[n] = { ...b, webp: IMG };
  for (const h of ADDON_OPTIONS.hat!) thumbs[`hat-${h}`] = IMG;
  for (const o of ADDON_OPTIONS.object!) thumbs[`object-${o}`] = IMG;
  for (const s of ADDON_OPTIONS.scene!) thumbs[`scene-${s}`] = IMG;
  return {
    format: "nido-mascot-extras",
    version: 1,
    layers,
    thumbs,
    avatar: { "hat-beret": { x: 1, y: 2, w: 3, h: 4, rgba: "AAAA" } },
    sprout: structuredClone(EXTRAS_SPROUT_AT),
    scenes: Object.fromEntries(ADDON_OPTIONS.scene!.map((s) => [s, { sky: "#dfeee0", webp: IMG }])),
  };
}

beforeEach(() => {
  files.clear();
  setExtrasForTests(null);
});

describe("el paquete de complementos se comprueba entero", () => {
  it("un paquete completo pasa", () => {
    expect(parseExtrasPack(JSON.stringify(pack())).ok).toBe(true);
  });

  it("no puede traer una pieza de fábrica, ni otra que no sea suya", () => {
    for (const ajena of ["body-cream", "hat-felt-cream", "object-mug", "../../evil"]) {
      const p = pack();
      (p.layers as Record<string, unknown>)[ajena] = { x: 0, y: 0, w: 1, h: 1, webp: IMG };
      expect(parseExtrasPack(JSON.stringify(p))).toMatchObject({ ok: false });
    }
  });

  it("un paquete de otra versión, con las piezas en otro sitio, no se instala", () => {
    const p = pack() as { layers: Record<string, { x: number }> };
    p.layers["hat-beret"].x += 1;
    expect(parseExtrasPack(JSON.stringify(p))).toEqual({ ok: false, why: "pieza de otra versión: hat-beret" });
  });

  it("si falta un complemento o su muestra, no se instala a medias", () => {
    const p = pack();
    delete (p.thumbs as Record<string, string>)["object-radio"];
    expect(parseExtrasPack(JSON.stringify(p))).toEqual({ ok: false, why: "falta radio" });
    const q = pack();
    delete (q.scenes as Record<string, unknown>).snow;
    expect(parseExtrasPack(JSON.stringify(q))).toMatchObject({ ok: false });
  });

  it("recuadros, colores e imágenes raros no pasan", () => {
    const bad = [
      (p: Record<string, any>) => (p.layers["hat-beret"].w = -3),
      (p: Record<string, any>) => (p.layers["hat-beret"].x = Number.NaN),
      (p: Record<string, any>) => (p.scenes.night.sky = "red"),
      (p: Record<string, any>) => (p.layers["object-ball"].webp = "no es base64!"),
      (p: Record<string, any>) => (p.sprout.beret = { x: 9999, y: 0 }),
      (p: Record<string, any>) => (p.version = 2),
    ];
    for (const spoil of bad) {
      const p = pack();
      spoil(p);
      expect(parseExtrasPack(JSON.stringify(p)).ok).toBe(false);
    }
    expect(parseExtrasPack("{")).toEqual({ ok: false, why: "no es JSON" });
  });
});

describe("instalar, leer y borrar", () => {
  it("instala en su carpeta y queda listo al volver a abrir la app", async () => {
    files.set("file:///docs/mascot/pack.json", JSON.stringify(pack()));
    expect(await installExtras("file:///docs/mascot/pack.json")).toEqual({ ok: true });
    expect(getExtras().ready).toBe(true);
    expect(getExtras().layers["hat-beret"].uri).toBe("file:///docs/mascot-extras/hat-beret.webp");
    expect(files.get("file:///docs/mascot-extras/hat-beret.webp")).toBe(IMG);
    expect(getExtras().scenes.beach).toEqual({ sky: "#dfeee0", uri: "file:///docs/mascot-extras/scene-beach.webp" });
    setExtrasForTests(null);
    await loadExtras();
    expect(getExtras().ready).toBe(true);
    expect(getExtras().sprout.tophat).toEqual(EXTRAS_SPROUT_AT.tophat);
  });

  it("un paquete roto no toca lo que ya había", async () => {
    files.set("file:///docs/mascot/pack.json", JSON.stringify(pack()));
    await installExtras("file:///docs/mascot/pack.json");
    files.set("file:///docs/mascot/roto.json", "{ roto");
    expect((await installExtras("file:///docs/mascot/roto.json")).ok).toBe(false);
    expect(getExtras().ready).toBe(true);
    expect(files.has("file:///docs/mascot-extras/index.json")).toBe(true);
  });

  it("al borrarlos no queda nada y se ve lo de fábrica", async () => {
    files.set("file:///docs/mascot/pack.json", JSON.stringify(pack()));
    await installExtras("file:///docs/mascot/pack.json");
    await removeExtras();
    expect(getExtras().ready).toBe(false);
    expect([...files.keys()].some((k) => k.startsWith("file:///docs/mascot-extras/"))).toBe(false);
  });
});

describe("sin el paquete todo se ve bien igual", () => {
  const withAddons: MascotLook = { ...OFFICIAL_LOOK, hat: "beret", object: "icecream", scene: "beach", outfit: "hoodie-blue" };

  it("cada complemento cede su sitio a lo de fábrica, y lo demás se queda", () => {
    expect(wearable(withAddons, false)).toEqual({ ...OFFICIAL_LOOK, outfit: "hoodie-blue" });
    expect(wearable(withAddons, true)).toBe(withAddons);
    expect(wearable(OFFICIAL_LOOK, false)).toBe(OFFICIAL_LOOK);
  });

  it("«Sorpréndeme» no elige lo que no está descargado ni cambia el lugar", () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const look = surpriseLook(withAddons, random, false);
      expect(ADDON_OPTIONS.hat).not.toContain(look.hat);
      expect(ADDON_OPTIONS.object).not.toContain(look.object);
      expect(look.scene).toBe("beach");
    }
  });

  it("los complementos están en las listas de la app y en el orden de siempre van al final", () => {
    expect(MASCOT_PARTS.scene[0]).toBe("none");
    expect(Object.keys(MASCOT_PARTS).at(-1)).toBe("scene");
    for (const o of ADDON_OPTIONS.object!) expect(MASCOT_PARTS.object).toContain(o);
  });
});
