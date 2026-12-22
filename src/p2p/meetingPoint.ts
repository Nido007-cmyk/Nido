/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * meetingPoint.ts — un punto del mapa dentro de un mensaje entre dos NIDO
 * (2026-12-21, el dueño: «sería bueno agregar compartir rutas, para
 * encontrarse en un mismo punto»).
 *
 * Viaja el punto y no la ruta: cada quien sale de un sitio distinto, y el
 * teléfono de cada uno calcula la suya. Es un mensaje normal, cifrado como
 * los demás: una frase que se lee y, debajo, un enlace geo: (RFC 5870). Una
 * versión anterior de NIDO enseña el texto tal cual, y copiado sirve en
 * cualquier app de mapas.
 *
 * Lo que llega es texto de otra persona: se comprueba antes de ofrecer nada.
 */

export interface MeetingPoint {
  lat: number;
  lon: number;
  /** El nombre del lugar, si lo tiene. */
  name: string;
}

const MAX_NAME = 80;

/** Sin controles ni marcas que cambian el sentido de la lectura, en una línea y con tope. */
function plainName(s: string): string {
  const flat = s.replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
  return [...flat].slice(0, MAX_NAME).join("");
}

/** El mensaje: la frase y, debajo, el enlace. Seis decimales son unos 10 cm. */
export function meetingPointMessage(note: string, p: MeetingPoint): string {
  const at = `${p.lat.toFixed(6)},${p.lon.toFixed(6)}`;
  // encodeURIComponent deja los paréntesis, que aquí cierran el nombre.
  const name = encodeURIComponent(plainName(p.name)).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"));
  return `${note.trim()}\ngeo:${at}?q=${at}${name ? `(${name})` : ""}`;
}

// Una letra ocupa hasta cuatro bytes, y cada byte tres caracteres (%F0).
const MAX_ENCODED = MAX_NAME * 12;
const NUMBER = "-?\\d{1,3}(?:\\.\\d{1,12})?";
const GEO = new RegExp(`(^|\\s)geo:(${NUMBER}),(${NUMBER})(?:\\?q=[-\\d.,]{0,60}(?:\\(([^()\\s]{0,${MAX_ENCODED}})\\))?)?(?=\\s|$)`);

/** El punto de un mensaje y lo que dice además de él, o null si no lleva uno válido. */
export function meetingPointIn(text: string): (MeetingPoint & { note: string }) | null {
  if (!text.includes("geo:")) return null;
  const m = GEO.exec(text);
  if (!m) return null;
  const lat = Number(m[2]);
  const lon = Number(m[3]);
  if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) return null;
  let name = "";
  try {
    name = plainName(decodeURIComponent(m[4] ?? ""));
  } catch {
    // Un nombre mal codificado no invalida el punto.
  }
  const note = `${text.slice(0, m.index)}${text.slice(m.index + m[0].length)}`.trim();
  return { lat, lon, name, note };
}
