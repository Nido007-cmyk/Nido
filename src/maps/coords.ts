/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas sin red: cómo se escriben unas coordenadas para leerlas en voz
 * alta a quien ayuda (decimal y grados, minutos y segundos). Lo que se
 * copia es exactamente lo que se ve.
 */

/** «40.41678, -3.70379» con cinco decimales (algo más de un metro). */
export function formatDecimal(lat: number, lon: number, digits = 5): string {
  return `${lat.toFixed(digits)}, ${lon.toFixed(digits)}`;
}

function dms(value: number, pos: string, neg: string): string {
  const hemi = value < 0 ? neg : pos;
  const abs = Math.abs(value);
  let deg = Math.floor(abs);
  let min = Math.floor((abs - deg) * 60);
  let sec = Math.round(((abs - deg) * 60 - min) * 60 * 10) / 10;
  if (sec >= 60) {
    sec = 0;
    min += 1;
  }
  if (min >= 60) {
    min = 0;
    deg += 1;
  }
  return `${deg}° ${String(min).padStart(2, "0")}′ ${sec.toFixed(1).padStart(4, "0")}″ ${hemi}`;
}

/**
 * Grados, minutos y segundos. Las letras de hemisferio son las
 * internacionales (N, S, E, W): son las que se usan en emergencias por
 * radio y en los mapas de papel, también en español.
 */
export function formatDms(lat: number, lon: number): string {
  return `${dms(lat, "N", "S")}, ${dms(lon, "E", "W")}`;
}
