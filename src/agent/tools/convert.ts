/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * convert.ts — NIDO: conversión determinista de unidades.
 *
 * Puro y testeable. Sin red, sin tasas de cambio: solo magnitudes físicas
 * con factores exactos. Acepta alias en español e inglés.
 */

export type ConvertErrorCode = "nan" | "unknownUnit" | "mismatch" | "belowAbsoluteZero";

export class ConvertError extends Error {
  constructor(
    message: string,
    /** Para que el handler lo diga en la lengua del usuario (antes el
     *  detalle salía siempre en español tras un prefijo traducido). */
    readonly code: ConvertErrorCode = "nan",
    readonly detail: { unit?: string; from?: string; to?: string } = {},
  ) {
    super(message);
    this.name = "ConvertError";
  }
}

export type UnitCategory = "length" | "weight" | "temperature" | "volume" | "time";

/** Factor a la unidad base de su categoría (o funciones para temperatura). */
interface UnitDef {
  category: UnitCategory;
  toBase: (x: number) => number;
  fromBase: (x: number) => number;
}

const mul = (f: number): Pick<UnitDef, "toBase" | "fromBase"> => ({
  toBase: (x) => x * f,
  fromBase: (x) => x / f,
});

const UNITS: Record<string, UnitDef> = {
  // length — base: metro
  m: { category: "length", ...mul(1) },
  km: { category: "length", ...mul(1000) },
  cm: { category: "length", ...mul(0.01) },
  mm: { category: "length", ...mul(0.001) },
  mi: { category: "length", ...mul(1609.344) },
  ft: { category: "length", ...mul(0.3048) },
  in: { category: "length", ...mul(0.0254) },
  // weight — base: kilogramo
  kg: { category: "weight", ...mul(1) },
  g: { category: "weight", ...mul(0.001) },
  lb: { category: "weight", ...mul(0.45359237) },
  oz: { category: "weight", ...mul(0.028349523125) },
  // volume — base: litro
  l: { category: "volume", ...mul(1) },
  ml: { category: "volume", ...mul(0.001) },
  gal: { category: "volume", ...mul(3.785411784) },
  cup: { category: "volume", ...mul(0.2365882365) },
  // time — base: segundo
  s: { category: "time", ...mul(1) },
  min: { category: "time", ...mul(60) },
  h: { category: "time", ...mul(3600) },
  day: { category: "time", ...mul(86400) },
  // temperature — base: celsius (con desplazamiento, no solo factor)
  c: {
    category: "temperature",
    toBase: (x) => x,
    fromBase: (x) => x,
  },
  f: {
    category: "temperature",
    toBase: (x) => ((x - 32) * 5) / 9,
    fromBase: (x) => (x * 9) / 5 + 32,
  },
  k: {
    category: "temperature",
    toBase: (x) => x - 273.15,
    fromBase: (x) => x + 273.15,
  },
};

const ALIASES: Record<string, string> = {
  // español
  metro: "m", metros: "m",
  kilometro: "km", kilometros: "km", kilómetro: "km", kilómetros: "km",
  centimetro: "cm", centimetros: "cm", centímetro: "cm", centímetros: "cm",
  milimetro: "mm", milimetros: "mm", milímetro: "mm", milímetros: "mm",
  milla: "mi", millas: "mi",
  pie: "ft", pies: "ft",
  pulgada: "in", pulgadas: "in",
  kilogramo: "kg", kilogramos: "kg", kilo: "kg", kilos: "kg",
  gramo: "g", gramos: "g",
  libra: "lb", libras: "lb",
  onza: "oz", onzas: "oz",
  litro: "l", litros: "l",
  mililitro: "ml", mililitros: "ml",
  galon: "gal", galones: "gal", galón: "gal",
  taza: "cup", tazas: "cup",
  segundo: "s", segundos: "s",
  minuto: "min", minutos: "min",
  hora: "h", horas: "h",
  dia: "day", dias: "day", día: "day", días: "day",
  celsius: "c", centigrados: "c", centígrados: "c", grados: "c",
  fahrenheit: "f",
  kelvin: "k",
  // inglés
  meter: "m", meters: "m", metre: "m", metres: "m",
  kilometer: "km", kilometers: "km", kilometre: "km", kilometres: "km",
  centimeter: "cm", centimeters: "cm", centimetre: "cm", centimetres: "cm",
  millimeter: "mm", millimeters: "mm", millimetre: "mm", millimetres: "mm",
  mile: "mi", miles: "mi",
  foot: "ft", feet: "ft",
  inch: "in", inches: "in",
  kilogram: "kg", kilograms: "kg",
  gram: "g", grams: "g",
  pound: "lb", pounds: "lb",
  ounce: "oz", ounces: "oz",
  liter: "l", liters: "l", litre: "l", litres: "l",
  milliliter: "ml", milliliters: "ml", millilitre: "ml", millilitres: "ml",
  gallon: "gal", gallons: "gal",
  cups: "cup",
  second: "s", seconds: "s",
  minute: "min", minutes: "min",
  hour: "h", hours: "h",
  days: "day",
  degree: "c", degrees: "c",
  // portugués (0.1.8)
  quilometro: "km", quilometros: "km", quilômetro: "km", quilômetros: "km",
  milha: "mi", milhas: "mi",
  pé: "ft", pés: "ft", pe: "ft", pes: "ft",
  polegada: "in", polegadas: "in",
  quilo: "kg", quilos: "kg", quilograma: "kg", quilogramas: "kg",
  grama: "g", gramas: "g",
  onça: "oz", onças: "oz",
  galão: "gal", galões: "gal", galao: "gal", galoes: "gal",
  xícara: "cup", xícaras: "cup", xicara: "cup", xicaras: "cup",
  graus: "c", grau: "c",
};

function normalizeUnit(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/°/g, "");
  return ALIASES[key] ?? key;
}

/** Unidades válidas, para mensajes de error y para el esquema de la herramienta. */
export function validUnits(): string[] {
  return Object.keys(UNITS).sort();
}

/**
 * Convierte `value` de `from` a `to`. Lanza ConvertError (español) si las
 * unidades son desconocidas o de categorías distintas.
 */
export function convertUnits(
  value: number,
  from: string,
  to: string
): { value: number; category: UnitCategory; from: string; to: string } {
  if (!Number.isFinite(value)) throw new ConvertError("valor no numérico", "nan");
  const fromKey = normalizeUnit(from);
  const toKey = normalizeUnit(to);
  const fromDef = UNITS[fromKey];
  const toDef = UNITS[toKey];
  if (!fromDef) {
    throw new ConvertError(
      `unidad desconocida: «${from}». Válidas: ${validUnits().join(", ")}`,
      "unknownUnit",
      { unit: from },
    );
  }
  if (!toDef) {
    throw new ConvertError(
      `unidad desconocida: «${to}». Válidas: ${validUnits().join(", ")}`,
      "unknownUnit",
      { unit: to },
    );
  }
  if (fromDef.category !== toDef.category) {
    throw new ConvertError(
      `no se puede convertir ${fromKey} (${fromDef.category}) a ${toKey} (${toDef.category})`,
      "mismatch",
      { from: fromKey, to: toKey },
    );
  }
  const base = fromDef.toBase(value);
  // -10 K o -500 °F no existen: por debajo del cero absoluto (−273,15 °C)
  // no hay temperatura. Antes se convertían sin aviso. Margen de redondeo
  // para «0 K» y «-459.67 °F».
  if (fromDef.category === "temperature" && base < -273.15 - 1e-9) {
    throw new ConvertError("por debajo del cero absoluto (−273,15 °C)", "belowAbsoluteZero");
  }
  return { value: toDef.fromBase(base), category: fromDef.category, from: fromKey, to: toKey };
}

export type ConvertLang = "es" | "en" | "pt";

/**
 * ROMPER F2-3 (2026-12-21): el texto honesto de un error de conversión,
 * en la lengua de quien pregunta. Es la ÚNICA redacción de ese error:
 * la usa el handler de la herramienta y la vía determinista del
 * router (que antes tragaba el error y caía al modelo, capaz de
 * «convertir» lo físicamente imposible).
 */
export function convertErrorMessage(e: ConvertError, lang: ConvertLang): string {
  const prefix =
    lang === "en" ? "I couldn't convert that" : lang === "pt" ? "Não consegui converter isso" : "No pude convertir eso";
  const d = e.detail;
  const why =
    e.code === "belowAbsoluteZero"
      ? lang === "en"
        ? "it is below absolute zero (−273.15 °C); that temperature doesn't exist"
        : lang === "pt"
          ? "está abaixo do zero absoluto (−273,15 °C); essa temperatura não existe"
          : "está por debajo del cero absoluto (−273,15 °C); esa temperatura no existe"
      : e.code === "unknownUnit"
        ? lang === "en"
          ? `I don't know the unit “${d.unit}”. Valid: ${validUnits().join(", ")}`
          : lang === "pt"
            ? `não conheço a unidade “${d.unit}”. Válidas: ${validUnits().join(", ")}`
            : `no conozco la unidad «${d.unit}». Válidas: ${validUnits().join(", ")}`
        : e.code === "mismatch"
          ? lang === "en"
            ? `${d.from} and ${d.to} measure different things`
            : lang === "pt"
              ? `${d.from} e ${d.to} medem coisas diferentes`
              : `${d.from} y ${d.to} miden cosas distintas`
          : lang === "en"
            ? "the value isn't a number"
            : lang === "pt"
              ? "o valor não é um número"
              : "el valor no es un número";
  return `${prefix}: ${why}.`;
}
