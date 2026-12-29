/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** El NIDO pequeño: el PNG que se arma en memoria se abre, y enseña lo que lleva puesto. */
import { crc32, inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { isAddon, layersOf, MASCOT_PARTS, OFFICIAL_LOOK, PART_ORDER, wearable, type MascotLook } from "../../mascot/look";
import { avatarUri, composeAvatar, encodePng } from "./avatar";
import { AVATAR, AVATAR_LAYERS, WHOLE } from "./avatar.generated";

/** Lee un PNG como lo leería el teléfono: firma, trozos con su CRC, y las filas. */
function readPng(png: Buffer): { width: number; height: number; rgba: Buffer } {
  expect(png.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const chunks = new Map<string, Buffer>();
  for (let o = 8; o < png.length; ) {
    const n = png.readUInt32BE(o);
    const body = png.subarray(o + 4, o + 8 + n);
    expect(png.readUInt32BE(o + 8 + n), body.toString("latin1", 0, 4)).toBe(crc32(body));
    chunks.set(body.toString("latin1", 0, 4), body.subarray(4));
    o += n + 12;
  }
  expect([...chunks.keys()]).toEqual(["IHDR", "IDAT", "IEND"]);
  const head = chunks.get("IHDR")!;
  const [width, height] = [head.readUInt32BE(0), head.readUInt32BE(4)];
  expect([...head.subarray(8)]).toEqual([8, 6, 0, 0, 0]);
  const raw = inflateSync(chunks.get("IDAT")!);
  expect(raw.length).toBe((width * 4 + 1) * height);
  return { width, height, rgba: Buffer.concat(Array.from({ length: height }, (_, y) => raw.subarray(y * (width * 4 + 1) + 1, (y + 1) * (width * 4 + 1)))) };
}

const at = (rgba: Uint8Array, x: number, y: number) => [...rgba.subarray((y * AVATAR + x) * 4, (y * AVATAR + x) * 4 + 4)];
/** Un punto de la cuadrícula de 720, en el dibujo de 96. */
const gx = (v: number) => Math.round(((v - WHOLE.x) * AVATAR) / WHOLE.side);
const gy = (v: number) => Math.round(((v - WHOLE.y) * AVATAR) / WHOLE.side);

describe("el PNG", () => {
  it("se abre y trae los mismos píxeles, también si pasa de un bloque", () => {
    for (const [w, h] of [[AVATAR, AVATAR], [1, 1], [200, 120]]) {
      const px = Uint8Array.from({ length: w * h * 4 }, (_, i) => (i * 31) % 256);
      const back = readPng(Buffer.from(encodePng(px, w, h)));
      expect([back.width, back.height]).toEqual([w, h]);
      expect(Buffer.compare(back.rgba, Buffer.from(px))).toBe(0);
    }
  });

  it("el de fábrica: fondo transparente, cuerpo claro y suéter verde", () => {
    const uri = avatarUri(OFFICIAL_LOOK);
    expect(uri.startsWith("data:image/png;base64,")).toBe(true);
    const { rgba } = readPng(Buffer.from(uri.split(",")[1], "base64"));
    expect(at(rgba, 0, 0)[3]).toBe(0);
    const [r, gr, b, a] = at(rgba, gx(360), gy(400));
    expect(a).toBe(255);
    expect(Math.min(r, gr, b)).toBeGreaterThan(170);
    // El suéter, lejos de la luz: la media de un trozo, que el punto tiene sus sombras.
    const patch = [215, 230, 245].flatMap((x) => [488, 496, 504].map((y) => at(rgba, gx(x), gy(y))));
    const [sr, sg, sb] = [0, 1, 2].map((c) => patch.reduce((n, p) => n + p[c], 0) / patch.length);
    expect(sg).toBeGreaterThan(sr);
    expect(sg).toBeGreaterThan(sb + 20);
  });
});

it("cada opción lo cambia, y todas sus piezas están a 96 px", () => {
  const official = Buffer.from(composeAvatar(OFFICIAL_LOOK));
  for (const part of PART_ORDER) {
    for (const option of MASCOT_PARTS[part]) {
      const look = { ...OFFICIAL_LOOK, [part]: option } as MascotLook;
      // Los complementos traen sus piezas pequeñas en su paquete; sin él, se ve lo de fábrica.
      if (isAddon(part, option)) {
        expect(Buffer.compare(Buffer.from(composeAvatar(wearable(look, false))), official), `${part} ${option}`).toBe(0);
        continue;
      }
      for (const { name } of layersOf(look)) if (!name.startsWith("shade-arm-")) expect(AVATAR_LAYERS[name], name).toBeDefined();
      if (OFFICIAL_LOOK[part] !== option) expect(Buffer.compare(Buffer.from(composeAvatar(look)), official), `${part} ${option}`).not.toBe(0);
    }
  }
});

it("sale entero con cualquier cosa que lleve: nada toca el borde del dibujo", () => {
  for (const part of PART_ORDER)
    for (const option of MASCOT_PARTS[part]) {
      const px = composeAvatar({ ...OFFICIAL_LOOK, [part]: option } as MascotLook);
      const edge = Array.from({ length: AVATAR }, (_, i) => [at(px, i, 0), at(px, i, AVATAR - 1), at(px, 0, i), at(px, AVATAR - 1, i)]).flat();
      expect(Math.max(...edge.map((p) => p[3])), `${part} ${option}`).toBeLessThan(40);
    }
});

it("la imagen se arma una vez por aspecto", () => {
  const sky = { ...OFFICIAL_LOOK, outfit: "knit-sky" } as MascotLook;
  expect(avatarUri(sky)).toBe(avatarUri({ ...sky }));
  expect(avatarUri(sky)).not.toBe(avatarUri(OFFICIAL_LOOK));
});
