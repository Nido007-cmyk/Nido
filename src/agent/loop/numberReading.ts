/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La lectura de los números con separador, pura y sin dependencias.
 *
 * Auditoría de la casa sobre la 0.1.146 (A-01): un número con un
 * solo separador seguido de exactamente tres cifras («1.000»,
 * «12,500») es ambiguo — ¿mil con separador de miles, o uno con
 * decimales? El cálculo y la conversión deterministas ya se negaban a
 * elegir (F3 y F1 M-2), pero el turno caía al modelo, que elegía él
 * la interpretación: era el único «casi exacto» de toda la capa sin
 * rama de pregunta. Este módulo da las dos lecturas para que el agente
 * PREGUNTE (con el almacén de elección pendiente de toolRouter.ts), y
 * resuelve solo lo que no es ambiguo:
 *
 * - Varios grupos de tres cifras con el mismo separador («1.000.000»,
 *   «1,000,000») solo pueden ser miles.
 * - Dos separadores distintos («1.000,5», «1,000.5») son miles y
 *   decimales: el último separador es el decimal.
 * - Un separador con una, dos o más de tres cifras detrás («2,5»,
 *   «3.14», «1.2345») es decimal y ya lo resuelve el cálculo: no se
 *   toca.
 *
 * La reescritura deja cada número en la forma que el cálculo y la
 * conversión leen sin dudar: los miles sin separador («1000») y el
 * decimal con punto y sin ceros sobrantes («12.5», «1»).
 */

export interface NumberReadingClear {
  kind: "clear";
  /** El texto con los números no ambiguos ya reescritos. */
  text: string;
}

export interface NumberReadingAmbiguous {
  kind: "ambiguous";
  /** El primer número ambiguo, tal como lo escribió la persona. */
  raw: string;
  /** El texto leyendo los ambiguos como miles («1.000» → «1000»). */
  thousandsText: string;
  /** El texto leyendo los ambiguos como decimales («1.000» → «1»). */
  decimalText: string;
  /** El primer ambiguo en cada lectura, para la pregunta. */
  thousandsValue: string;
  decimalValue: string;
}

export type NumberReading = NumberReadingClear | NumberReadingAmbiguous;

// Un número con al menos un separador entre cifras. Lineal: cada
// carácter se consume una sola vez (sin cuantificadores anidados que
// compitan por los mismos caracteres).
const NUMBER_WITH_SEPARATORS = /(?<![\d.,])\d+(?:[.,]\d+)+(?![\d.,]*\d)/g;

function trimDecimal(intPart: string, frac: string): string {
  const f = frac.replace(/0+$/, "");
  return f.length > 0 ? `${intPart}.${f}` : intPart;
}

type TokenReading =
  | { kind: "keep" }
  | { kind: "clear"; value: string }
  | { kind: "ambiguous"; thousands: string; decimal: string };

/** Clasifica un número con separadores. Exportada para las pruebas. */
export function readNumberToken(token: string): TokenReading {
  const parts = token.split(/[.,]/);
  const seps = token.replace(/\d/g, "").split("");
  if (seps.length === 1) {
    const [intPart, frac] = parts as [string, string];
    // Un separador con tres cifras detrás: ambiguo.
    if (frac.length === 3) return { kind: "ambiguous", thousands: `${intPart}${frac}`, decimal: trimDecimal(intPart, frac) };
    return { kind: "keep" };
  }
  const allSame = seps.every((s) => s === seps[0]);
  if (allSame) {
    // «1.000.000»: grupos de tres tras un primer grupo de 1 a 3 cifras.
    const okGroups = parts[0]!.length >= 1 && parts[0]!.length <= 3 && parts.slice(1).every((g) => g.length === 3);
    return okGroups ? { kind: "clear", value: parts.join("") } : { kind: "keep" };
  }
  // Dos separadores distintos: el último es el decimal y los demás,
  // iguales entre sí, son de miles.
  const decimalSep = seps[seps.length - 1];
  const thousandSeps = seps.slice(0, -1);
  if (thousandSeps.some((s) => s === decimalSep) || !thousandSeps.every((s) => s === thousandSeps[0])) return { kind: "keep" };
  const intGroups = parts.slice(0, -1);
  const frac = parts[parts.length - 1]!;
  const okGroups = intGroups[0]!.length >= 1 && intGroups[0]!.length <= 3 && intGroups.slice(1).every((g) => g.length === 3);
  return okGroups ? { kind: "clear", value: trimDecimal(intGroups.join(""), frac) } : { kind: "keep" };
}

/**
 * La lectura de los números del texto, o null si no hay nada que
 * reescribir ni preguntar. Con ambiguos, las dos lecturas se aplican a
 * todos a la vez (quien escribe «1.000 + 2.500» usa una sola
 * convención en la misma frase).
 */
export function readNumbers(text: string): NumberReading | null {
  let ambiguousSeen: { raw: string; thousands: string; decimal: string } | null = null;
  let changed = false;
  const build = (mode: "thousands" | "decimal"): string =>
    text.replace(NUMBER_WITH_SEPARATORS, (token) => {
      const r = readNumberToken(token);
      if (r.kind === "clear") return r.value;
      if (r.kind === "ambiguous") return mode === "thousands" ? r.thousands : r.decimal;
      return token;
    });
  for (const m of text.matchAll(NUMBER_WITH_SEPARATORS)) {
    const r = readNumberToken(m[0]);
    if (r.kind === "clear") changed = true;
    if (r.kind === "ambiguous" && ambiguousSeen === null) ambiguousSeen = { raw: m[0], thousands: r.thousands, decimal: r.decimal };
  }
  if (ambiguousSeen) {
    return {
      kind: "ambiguous",
      raw: ambiguousSeen.raw,
      thousandsText: build("thousands"),
      decimalText: build("decimal"),
      thousandsValue: ambiguousSeen.thousands,
      decimalValue: ambiguousSeen.decimal,
    };
  }
  return changed ? { kind: "clear", text: build("thousands") } : null;
}
