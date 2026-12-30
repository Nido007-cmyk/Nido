/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El NIDO pequeño: entero, de las hojas a los pies, en una sola imagen.
 *
 * En la cabecera y al lado de cada mensaje mide unos 40 dp. Ahí no caben veinte
 * piezas apiladas por fila: se componen una vez, a 96 px, y todas las filas
 * enseñan la misma imagen. No pasa por ningún fichero: es un PNG en memoria.
 */
import { Buffer } from "buffer";
import { layersOf, lookKey, wearable, type MascotLook } from "../../mascot/look";
import { AVATAR, AVATAR_LAYERS, WHOLE } from "./avatar.generated";
import { getExtras } from "./extras";
import { placed, resting } from "./placed";

/** Las piezas, una sobre otra, en RGBA de 96 × 96. */
export function composeAvatar(look: MascotLook): Uint8Array {
  const out = new Uint8Array(AVATAR * AVATAR * 4);
  const k = WHOLE.side / AVATAR;
  for (const { name, group } of layersOf(look).flatMap((l) => (l.group === "chest" ? [l, { name: "glow", group: l.group }] : [l]))) {
    // Las de los complementos llegan con su paquete.
    const layer = AVATAR_LAYERS[name] ?? getExtras().avatar[name];
    if (!layer) continue; // la sombra de los brazos no se ve a este tamaño
    const px = Buffer.from(layer.rgba, "base64");
    const tint = name === "glow" ? GLOW_TINT[look.light] : null;
    // Cada pieza se coloca como en la figura grande: el brote y la luz en su sitio, y la cara mirando a donde mira.
    const at = placed(name, { x: WHOLE.x + layer.x * k, y: WHOLE.y + layer.y * k, w: layer.w * k, h: layer.h * k }, look);
    const rest = resting(group, look.face);
    const [w, h] = [at.w / k, at.h / k];
    const [cx, cy] = [(at.x + rest.x - WHOLE.x) / k + w / 2, (at.y + rest.y - WHOLE.y) / k + h / 2];
    const [cos, sin] = [Math.cos((rest.turn * Math.PI) / 180), Math.sin((rest.turn * Math.PI) / 180)];
    const [rx, ry] = [(Math.abs(w * cos) + Math.abs(h * sin)) / 2, (Math.abs(w * sin) + Math.abs(h * cos)) / 2];
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(AVATAR, Math.ceil(cy + ry)); y++) {
      for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(AVATAR, Math.ceil(cx + rx)); x++) {
        const [dx, dy] = [x + 0.5 - cx, y + 0.5 - cy];
        const sx = Math.floor(((dx * cos + dy * sin) / w + 0.5) * layer.w);
        const sy = Math.floor(((dy * cos - dx * sin) / h + 0.5) * layer.h);
        if (sx < 0 || sx >= layer.w || sy < 0 || sy >= layer.h) continue;
        // Cuatro bits por canal: rojo y verde en un byte; azul y opacidad en el otro.
        const i = (sy * layer.w + sx) * 2;
        const a = (px[i + 1] & 15) / 15;
        if (a === 0) continue;
        const o = (y * AVATAR + x) * 4;
        const under = (out[o + 3] / 255) * (1 - a);
        const all = a + under;
        const rgb = tint ?? [(px[i] >> 4) * 17, (px[i] & 15) * 17, (px[i + 1] >> 4) * 17];
        for (let c = 0; c < 3; c++) out[o + c] = Math.round((rgb[c] * a + out[o + c] * under) / all);
        out[o + 3] = Math.round(all * 255);
      }
    }
  }
  return out;
}

const GLOW_TINT: Record<MascotLook["light"], readonly [number, number, number]> = { amber: [255, 180, 94], mint: [111, 227, 189], sky: [116, 192, 255], rose: [255, 148, 184], violet: [185, 155, 255] };

// ---------- PNG ----------

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = Buffer.alloc(data.length + 12);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, data.length + 8)), data.length + 8);
  return out;
}

/** Un PNG de RGBA de 8 bits, sin comprimir: 37 KB que nunca salen de la memoria. */
export function encodePng(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const row = width * 4;
  const raw = new Uint8Array((row + 1) * height);
  for (let y = 0; y < height; y++) raw.set(rgba.subarray(y * row, (y + 1) * row), y * (row + 1) + 1);

  // zlib con bloques sin comprimir, de 65 535 bytes como mucho.
  const blocks = Math.ceil(raw.length / 65535);
  const z = Buffer.alloc(2 + raw.length + blocks * 5 + 4);
  z.set([0x78, 0x01], 0);
  let o = 2;
  for (let i = 0; i < blocks; i++) {
    const part = raw.subarray(i * 65535, (i + 1) * 65535);
    z[o] = i === blocks - 1 ? 1 : 0;
    z.writeUInt16LE(part.length, o + 1);
    z.writeUInt16LE(~part.length & 0xffff, o + 3);
    z.set(part, o + 5);
    o += part.length + 5;
  }
  let a = 1;
  let b = 0;
  for (let i = 0; i < raw.length; i++) {
    a = (a + raw[i]) % 65521;
    b = (b + a) % 65521;
  }
  z.writeUInt32BE(((b << 16) | a) >>> 0, o);

  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", head), chunk("IDAT", z), chunk("IEND", new Uint8Array(0))]);
}

let made: { key: string; uri: string } | null = null;

/** La imagen del aspecto, lista para un <Image>. Se guarda la última: casi nunca cambia. */
export function avatarUri(asked: MascotLook): string {
  // Sin el paquete, lo que se llevaba de él se ve con lo de fábrica.
  const look = wearable(asked, getExtras().ready);
  const key = lookKey(look);
  if (made?.key !== key) made = { key, uri: `data:image/png;base64,${Buffer.from(encodePng(composeAvatar(look), AVATAR, AVATAR)).toString("base64")}` };
  return made.uri;
}
