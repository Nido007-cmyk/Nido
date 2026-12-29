/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Cómo viste NIDO: cada opción tiene sus piezas pintadas, y lo guardado siempre se puede poner. */
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { at } from "../testing/at";
import { ADDON_OPTIONS, FABRIC_COLOR, FACES, isAddon, freeArms, HATS, isOfficial, layersOf, lookKey, MASCOT_PARTS, MASCOT_SETS, OFFICIAL_LOOK, OUTFITS, PART_ORDER, readLook, sameLook, SET_ORDER, splitOption, surpriseLook, wearSet, wearsSet, type MascotFace, type MascotLook } from "./look";

const EVERY_FACE = Object.keys(FACES) as MascotFace[];
/** Un aspecto por cada opción de cada pieza. */
const EVERY: MascotLook[] = PART_ORDER.flatMap((p) => MASCOT_PARTS[p].map((o) => ({ ...OFFICIAL_LOOK, [p]: o }) as MascotLook));

describe("las piezas", () => {
  it("todas las que puede pedir un aspecto están pintadas, y no sobra ninguna", () => {
    // Cada prenda y cada lana, con las dos manos libres, con una y con ninguna.
    const looks = MASCOT_PARTS.wool.flatMap((wool) => MASCOT_PARTS.outfit.flatMap((outfit) => (["none", "mug", "map"] as const).map((object) => ({ ...OFFICIAL_LOOK, wool, outfit, object }) as MascotLook)));
    const wanted = new Set([...EVERY, ...looks].flatMap((l) => EVERY_FACE.flatMap((f) => layersOf(l, f, freeArms(l)).map((x) => x.name))));
    for (const p of ["outfit", "hat", "object", "extra", "sprout", "eyes", "face"] as const) for (const o of MASCOT_PARTS[p]) if (o !== "none") wanted.add(`thumb-${p}-${o}`);
    for (const s of SET_ORDER) wanted.add(`thumb-set-${s}`);
    // Los complementos no van en la app: llegan en su paquete (src/ui/mascot/extras.ts, que comprueba que vengan todos).
    const addon = (n: string) => PART_ORDER.some((p) => (ADDON_OPTIONS[p] ?? []).some((o) => [`${p}-${o}`, `thumb-${p}-${o}`, `back-${o}`].includes(n)));
    for (const n of [...wanted]) if (addon(n)) wanted.delete(n);
    const drawn = new Set(readdirSync("assets/mascot").map((f) => f.replace(/\.webp$/, "")));
    expect([...wanted].filter((n) => !drawn.has(n))).toEqual([]);
    expect([...drawn].filter((n) => !wanted.has(n)).sort()).toEqual(["glow", "nido", "shadow"]);
  });

  it("los lentes van bajo la ropa y el sombrero; los brazos, por encima de todo, con el objeto en la mano", () => {
    const order = (l: Partial<MascotLook>) => layersOf({ ...OFFICIAL_LOOK, ...l }).map((x) => x.name);
    const glasses = order({ extra: "glasses" });
    expect(at(glasses, "extra-glasses")).toBeGreaterThan(at(glasses, "eyes-amber-right"));
    expect(at(glasses, "extra-glasses")).toBeLessThan(at(glasses, "outfit-knit-sage"));
    expect(at(glasses, "sleeve-knit-sage-rest-left")).toBeGreaterThan(at(glasses, "hat-felt-cream"));
    expect(order({ object: "mug" }).at(-1)).toBe("object-mug");
    expect(layersOf({ ...OFFICIAL_LOOK, object: "mug" }).at(-1)?.group).toBe("arm-right");
  });

  it("dentro de cada ojo abierto van su pupila y sus brillos, y las cejas se ven también con lentes", () => {
    for (const f of EVERY_FACE) {
      const names = layersOf({ ...OFFICIAL_LOOK, extra: "glasses" }, f).map((x) => x.name);
      for (const side of ["left", "right"] as const) {
        const open = FACES[f][side] === "open";
        const [glass, pupil, shine] = [`eyes-amber-${side}`, `pupils-${side}`, `shines-${side}`].map((n) => names.indexOf(n));
        if (open) expect(glass >= 0 && pupil > glass && shine > pupil, `${f} ${side}`).toBe(true);
        else expect([glass, pupil, shine], `${f} ${side}`).toEqual([-1, -1, -1]);
        if (FACES[f].brows) expect(at(names, `brows-${side}`), f).toBeGreaterThan(at(names, "extra-glasses"));
      }
    }
  });

  it("detrás de la cabeza asoma el forro del sombrero que lleva, y de ningún otro", () => {
    for (const hat of MASCOT_PARTS.hat) {
      const names = layersOf({ ...OFFICIAL_LOOK, hat }).map((x) => x.name);
      // La corona de flores va ceñida y deja la cabeza al aire: sin forro.
      const bare = hat === "none" || hat === "headphones" || hat === "flowercrown";
      expect(names.filter((n) => n.startsWith("back-")), hat).toEqual(bare ? [] : [`back-${hat}`]);
      if (!bare) expect(at(names, `back-${hat}`)).toBeLessThan(at(names, "body-cream"));
    }
  });

  it("con algo entre las dos manos los brazos van delante y no saluda; con una ocupada saluda con la otra", () => {
    const map = { ...OFFICIAL_LOOK, object: "map" } as MascotLook;
    expect(freeArms(map)).toEqual([]);
    expect(layersOf(map).filter((l) => l.name.includes("-rest-"))).toEqual([]);
    expect(layersOf(map).at(-1)).toEqual({ name: "object-map", group: "held" });
    expect(freeArms({ ...OFFICIAL_LOOK, object: "mug" })).toEqual(["left"]);
    expect(freeArms(OFFICIAL_LOOK)).toEqual(["left", "right"]);
    // Lo que lleva en la mano se queda en ella aunque salude con la otra.
    const mug = layersOf({ ...OFFICIAL_LOOK, object: "mug" }, "smile", ["left"]);
    expect(mug.at(-1)).toEqual({ name: "object-mug", group: "arm-right" });
    expect(mug.filter((l) => /-(?:lift\d|up)-/.test(l.name)).every((l) => l.name.endsWith("-left"))).toBe(true);
  });

  it("la bufanda deja los brazos al aire, y sin sombrero no hay sombra en la frente", () => {
    const scarf = layersOf({ ...OFFICIAL_LOOK, outfit: "scarf-sage" }).map((l) => l.name);
    expect(scarf.some((n) => n.startsWith("sleeve-"))).toBe(false);
    expect(scarf).toContain("hand-cream-bare-rest-left");
    for (const hat of ["none", "headphones"] as const) expect(layersOf({ ...OFFICIAL_LOOK, hat }).map((l) => l.name)).not.toContain("shade-hat");
  });
});

describe("los conjuntos", () => {
  it("cada uno existe, es distinto de los demás y deja como estaban la lana, los ojos y la luz", () => {
    const mine = { ...OFFICIAL_LOOK, wool: "cocoa", eyes: "green", light: "mint", sprout: "daisy" } as MascotLook;
    const worn = SET_ORDER.map((s) => wearSet(mine, s));
    for (const [i, l] of worn.entries()) {
      expect(readLook(l), SET_ORDER[i]).toEqual(l);
      expect(l).toMatchObject({ wool: "cocoa", eyes: "green", light: "mint", sprout: "daisy" });
      expect(SET_ORDER.filter((s) => wearsSet(l, s))).toEqual([SET_ORDER[i]]);
    }
    expect(new Set(worn.map(lookKey)).size).toBe(SET_ORDER.length);
  });

  it("el primero es el de fábrica", () => {
    expect(wearsSet(OFFICIAL_LOOK, SET_ORDER[0])).toBe(true);
    expect(MASCOT_SETS.home.outfit).toBe(OFFICIAL_LOOK.outfit);
  });
});

it("cada color de cada tela tiene su muestra", () => {
  for (const [kind, colors] of [...Object.entries(OUTFITS), ...Object.entries(HATS)] as Array<[string, readonly string[]]>)
    for (const c of colors) {
      expect(FABRIC_COLOR[`${kind}-${c}`], `${kind}-${c}`).toMatch(/^#[0-9a-f]{6}$/);
      expect(splitOption(`${kind}-${c}`)).toEqual({ kind, color: c });
    }
});

describe("lo guardado", () => {
  it("lo que no existe vuelve a lo de fábrica, pieza a pieza", () => {
    expect(readLook(undefined)).toEqual(OFFICIAL_LOOK);
    expect(readLook("roto")).toEqual(OFFICIAL_LOOK);
    expect(readLook({ outfit: "hoodie-blue", hat: "corona", eyes: 7, otra: "x" })).toEqual({ ...OFFICIAL_LOOK, outfit: "hoodie-blue" });
    for (const l of EVERY) expect(readLook(JSON.parse(JSON.stringify(l)))).toEqual(l);
  });

  it("cada aspecto tiene su clave", () => {
    const looks = EVERY.filter((l, i) => EVERY.findIndex((x) => sameLook(x, l)) === i);
    expect(new Set(looks.map(lookKey)).size).toBe(looks.length);
    expect(isOfficial(readLook({}))).toBe(true);
  });
});

it("«Sorpréndeme» siempre cambia algo y siempre es un aspecto que existe", () => {
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let look: MascotLook = OFFICIAL_LOOK;
  for (let i = 0; i < 300; i++) {
    const next = surpriseLook(look, random);
    expect(sameLook(next, look)).toBe(false);
    expect(readLook(next)).toEqual(next);
    look = next;
  }
  // Un azar atascado tampoco lo deja igual.
  const first = readLook(Object.fromEntries(PART_ORDER.map((p) => [p, MASCOT_PARTS[p][0]])));
  expect(sameLook(surpriseLook(first, () => 0), first)).toBe(false);
  expect(readLook(surpriseLook(first, () => 1))).toEqual(surpriseLook(first, () => 1));
});

it("cada pieza, cada conjunto y cada opción tienen nombre en los tres idiomas", () => {
  for (const [lang, texts] of Object.entries({ es, en, pt })) {
    const m = texts.mascot as unknown as { parts: Record<string, string>; sets: Record<string, string>; colors: Record<string, string>; options: Record<string, Record<string, string>> };
    expect(Object.keys(m.parts).sort(), lang).toEqual(["sets", ...PART_ORDER].sort());
    expect(Object.keys(m.sets).sort(), lang).toEqual([...SET_ORDER].sort());
    const colors = [...Object.values(OUTFITS), ...Object.values(HATS)].flat() as string[];
    expect(Object.keys(m.colors).sort(), lang).toEqual([...new Set(colors)].sort());
    const options: Record<string, readonly string[]> = { ...MASCOT_PARTS, outfit: Object.keys(OUTFITS), hat: Object.keys(HATS) };
    for (const p of PART_ORDER) {
      expect(Object.keys(m.options[p]).sort(), `${lang} ${p}`).toEqual([...options[p]].sort());
      const names = Object.values(m.options[p]);
      expect(new Set(names).size, `${lang} ${p}`).toBe(names.length);
    }
  }
});

it("las cantidades que se dicen de la mascota salen de aquí", () => {
  // Si esto cambia, cambian también el CHANGELOG, el README y lo que se publica.
  // Lo que trae la app, sin los complementos, que se descargan aparte (2026-12-29).
  const n = (part: keyof typeof MASCOT_PARTS) => (MASCOT_PARTS[part] as readonly string[]).filter((x) => x !== "none" && !isAddon(part, x)).length;
  expect({ sets: SET_ORDER.length, outfit: n("outfit"), hat: n("hat"), object: n("object"), face: n("face"), sprout: n("sprout"), extra: n("extra"), light: n("light"), eyes: n("eyes"), wool: n("wool"), scene: n("scene") }).toEqual({
    sets: 13, outfit: 30, hat: 18, object: 11, face: 11, sprout: 6, extra: 2, light: 5, eyes: 5, wool: 5, scene: 0,
  });
  // Y lo que trae el paquete de complementos.
  expect(Object.fromEntries(Object.entries(ADDON_OPTIONS).map(([p, o]) => [p, o!.length]))).toEqual({ hat: 3, object: 6, scene: 4 });
});
