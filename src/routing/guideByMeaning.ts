/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * guideByMeaning.ts: qué guías pueden ser las que hacen falta, por el SIGNIFICADO
 * de lo que se cuenta.
 *
 * «Me aprieta el pecho y se me duerme el brazo» no lleva ninguna de las palabras
 * de las listas. Aquí se mira el vector de la frase, el que la búsqueda ya
 * calcula, con dos cuentas: si es de salud o emergencia, y a cuáles de las guías
 * de primeros auxilios se parece más.
 *
 * Son sugerencias, no una respuesta: se ofrecen hasta tres y elige la persona. En
 * el examen (scripts/benchmarks/guide-by-meaning) la primera es la buena en algo
 * más de la mitad, y no basta para enseñarla sola; entre las tres suele estar.
 *
 * Reglas de semanticGate.ts, que valen también aquí: suma a las listas y nunca
 * les quita nada, y los pesos solo valen para la huella exacta del modelo.
 */
import { decodeBytes, decodeFloat32 } from "./semanticGate";
import { GUIDE_KEYS, GUIDE_WEIGHTS } from "./guideByMeaningWeights";

/** La opción que no es una guía: alguien que piensa en hacerse daño. */
export const CRISIS = "crisis";
export const MAX_OFFERED = 3;

interface Decoded {
  dim: number;
  danger: Float32Array;
  dangerC: number;
  rows: Int8Array;
  scale: Float32Array;
  bias: Float32Array;
}

const decoded = new Map<string, Decoded | null>();

function weightsFor(sha: string | null | undefined): Decoded | null {
  if (!sha) return null;
  const key = sha.toLowerCase();
  const hit = decoded.get(key);
  if (hit !== undefined) return hit;
  const raw = GUIDE_WEIGHTS[key];
  let d: Decoded | null = null;
  if (raw) {
    const rows = new Int8Array(decodeBytes(raw.rows).buffer);
    d = { dim: raw.dim, danger: decodeFloat32(raw.danger), dangerC: raw.dangerC, rows, scale: decodeFloat32(raw.scale), bias: decodeFloat32(raw.bias) };
    if (d.danger.length !== raw.dim || rows.length !== raw.dim * GUIDE_KEYS.length) d = null;
  }
  decoded.set(key, d);
  return d;
}

export interface Meaning {
  /** Es de salud o de emergencia. */
  danger: boolean;
  /** Las guías que más se parecen, la primera delante. Vacío si no hay peligro. */
  guides: readonly string[];
}

/** null: no hay pesos para ese modelo, o el vector no sirve. */
export function meaningOf(vector: ArrayLike<number>, sha: string | null | undefined): Meaning | null {
  const m = weightsFor(sha);
  if (!m || vector.length !== m.dim) return null;
  let norm = 0;
  for (let i = 0; i < m.dim; i++) norm += vector[i]! * vector[i]!;
  norm = Math.sqrt(norm);
  if (!Number.isFinite(norm) || norm === 0) return null;
  let s = m.dangerC;
  for (let i = 0; i < m.dim; i++) s += (vector[i]! / norm) * m.danger[i]!;
  if (s < 0) return { danger: false, guides: [] };
  const scored = GUIDE_KEYS.map((key, k) => {
    let z = 0;
    for (let i = 0; i < m.dim; i++) z += (vector[i]! / norm) * m.rows[k * m.dim + i]!;
    return { key, z: z * m.scale[k]! + m.bias[k]! };
  });
  scored.sort((a, b) => b.z - a.z);
  return { danger: true, guides: scored.slice(0, MAX_OFFERED).map((x) => x.key) };
}

/** La guía que vale para cualquier cosa. Sale cuando el buscador no encuentra una propia. */
const GENERAL_GUIDE = "esencial-como-actuar-en-una-emergencia";

/**
 * La guía junto a la que hay que mirar el significado, o null. Las que salen por
 * parecido, todas. La general, también cuando sale de una regla («se puso
 * morado»): vale para cualquier cosa, y es ahí donde más falta hace decir cuál.
 * La de un botón la eligió la persona: esa va sola.
 */
export function guideToDoubt(key: string | null | undefined, from: "button" | "rule" | "likeness"): string | null {
  if (!key || from === "button") return null;
  return from === "likeness" || key === GENERAL_GUIDE ? key : null;
}

/**
 * Las que se ofrecen debajo de una guía que salió por parecido, no por decir sus
 * palabras. Con la general, todas: «se puso morado comiendo» necesita la del
 * atragantamiento. Con otra, solo si el significado no la pone entre las suyas.
 */
export function guidesBeside(answered: string | null | undefined, guides: readonly string[]): readonly string[] {
  if (!answered) return [];
  if (answered !== GENERAL_GUIDE && guides.includes(answered)) return [];
  return guides.filter((g) => g !== answered);
}
