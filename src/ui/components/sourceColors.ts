/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Color por fuente (programa «Lo mejor de la bounty», tanda 1; patrón
 * de Commonplace, Apache-2.0): cada fuente de una respuesta tiene un
 * acento, y el mismo color tiñe su píldora en las notas de fuentes, su
 * marcador [n] en el texto y la tarjeta de evidencia. Así se sigue de
 * un vistazo qué frase cuelga de qué fuente.
 *
 * Adaptación a la casa: los temas de NIDO son de dominante verde por
 * diseño y no existe una paleta arcoíris en el sistema; el acento rota
 * entre las escalas del tema (esmeralda, ámbar, carmesí, cian) en vez
 * de inventar matices fuera de él. El número acompaña SIEMPRE al
 * color: el color nunca es la única señal (TalkBack lee el número).
 */

import type { Colors } from "../theme/colors";

export interface SourceAccent {
  /** Color fuerte: texto del número y del marcador [n]. */
  solid: string;
  /** Fondo suave de la píldora. */
  subtle: string;
  /** Borde a juego. */
  border: string;
}

export const SCALE_ORDER = ["emerald", "amber", "crimson", "cyan"] as const;

function luminance(hex: string): number | null {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const lin = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}

function contrast(a: string, b: string): number {
  const x = luminance(a);
  const y = luminance(b);
  if (x === null || y === null) return 0;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/**
 * Auditoría de la casa sobre la 0.1.146 (D-02): el número tomaba siempre
 * el tono 600 de la escala, saltándose la regla de colors.ts (en Night
 * Garden el texto carmesí va en crimson.400): el marcador carmesí quedaba
 * a 2,73:1 sobre su píldora. Ahora el tono de texto de cada escala es el
 * que más contrasta con la superficie del tema, entre 400, 500 y 600: el
 * oscuro en Daylight y el claro en Night Garden. La batería de contraste
 * (sourceColors.contrast.test.ts) exige 4,5:1 en todos los fondos.
 */
function textTone(scale: Record<string, string>, surface: string, fallback: string): string {
  const tones = ["600", "500", "400"].map((k) => scale[k]).filter((v): v is string => typeof v === "string" && luminance(v) !== null);
  if (tones.length === 0) return fallback;
  return tones.reduce((best, t) => (contrast(t, surface) > contrast(best, surface) ? t : best));
}

export function sourceAccent(colors: Colors, index: number): SourceAccent {
  const scales = colors as unknown as Record<string, Record<string, string> | undefined>;
  const scale = scales[SCALE_ORDER[index % SCALE_ORDER.length]] ?? {};
  return {
    solid: textTone(scale, colors.bg.surface, colors.text.accentCyan),
    subtle: scale.bgSubtle ?? colors.bg.subtle,
    border: scale.border ?? colors.border.default,
  };
}
