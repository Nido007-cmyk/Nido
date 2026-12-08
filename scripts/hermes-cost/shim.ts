/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
// @ts-nocheck
// Aproximación para MEDIR COSTE en Hermes 0.12 (sin \p{}): las clases de
// propiedad se cambian por rangos BMP equivalentes en forma, no en exactitud.
const MAP = { L: "A-Za-z\\u00AA\\u00B5\\u00BA\\u00C0-\\u00D6\\u00D8-\\u00F6\\u00F8-\\u02FF\\u0370-\\u03FF\\u0400-\\u052F", Lu: "A-Z\\u00C0-\\u00D6\\u00D8-\\u00DE", N: "0-9\\u00B2\\u00B3\\u00B9\\u00BC-\\u00BE\\u0660-\\u0669" };
export function lower(p) {
  let out = "", inClass = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "\\") {
      const m = /^\\([pP])\{([A-Za-z_]+)\}/.exec(p.slice(i));
      if (m) {
        const body = MAP[m[2]] || MAP.L;
        if (m[1] === "P") out += inClass ? body : "[^" + body + "]"; // ^ dentro de clase no se puede: aproximación
        else out += inClass ? body : "[" + body + "]";
        i += m[0].length - 1;
        continue;
      }
      out += p.slice(i, i + 2); i++; continue;
    }
    if (c === "[" && !inClass) inClass = true;
    else if (c === "]" && inClass) inClass = false;
    out += c;
  }
  return out;
}
const Native = RegExp;
function Shim(p, f) {
  if (p instanceof Native) return new Native(p.source, f === undefined ? p.flags : f);
  f = f || "";
  if (typeof p === "string" && /\\[pP]\{/.test(p)) p = lower(p);
  return new Native(p, f);
}
Shim.prototype = Native.prototype;
globalThis.RegExp = Shim;
