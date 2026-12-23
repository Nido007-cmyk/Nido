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

import { show } from "../instant/text";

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

export type ConvertLang = "es" | "en" | "pt";

export type UnitCategory =
  | "length" | "weight" | "temperature" | "volume" | "time"
  | "area" | "speed" | "pressure" | "energy" | "power" | "data" | "fuel" | "angle";

/** Factor a la unidad base de su categoría (o funciones para temperatura y consumo). */
interface UnitDef {
  category: UnitCategory;
  toBase: (x: number) => number;
  fromBase: (x: number) => number;
  /** Cómo se lee: «metro|metros». Un solo nombre si no cambia con el plural («km/h»). */
  names: Record<ConvertLang, string>;
}

const mul = (f: number): Pick<UnitDef, "toBase" | "fromBase"> => ({
  toBase: (x) => x * f,
  fromBase: (x) => x / f,
});
/** El consumo va al revés: más millas por galón son menos litros cada 100 km. */
const inverse = (f: number): Pick<UnitDef, "toBase" | "fromBase"> => ({
  toBase: (x) => f / x,
  fromBase: (x) => f / x,
});

/**
 * clave | categoría | factor a la base | es | en | pt | otros nombres (sin acentos)
 *
 * Factores exactos por definición: la pulgada mide 2,54 cm, la libra pesa
 * 0,45359237 kg, el galón de EE. UU. son 231 pulgadas cúbicas. Las medidas de
 * cocina (taza, cucharada) son las de EE. UU., que son las de casi todas las
 * recetas: 16 cucharadas en una taza y 3 cucharaditas en una cucharada.
 */
const TABLE = `
m|length|1|metro|metros|meter|meters|metro|metros|mts,mt,metre,metres
km|length|1000|kilómetro|kilómetros|kilometer|kilometers|quilômetro|quilômetros|kms,kilometre,kilometres
cm|length|0.01|centímetro|centímetros|centimeter|centimeters|centímetro|centímetros|cms,centimetre,centimetres
mm|length|0.001|milímetro|milímetros|millimeter|millimeters|milímetro|milímetros|millimetre,millimetres
mi|length|1609.344|milla|millas|mile|miles|milha|milhas|
yd|length|0.9144|yarda|yardas|yard|yards|jarda|jardas|yds
ft|length|0.3048|pie|pies|foot|feet|pé|pés|
in|length|0.0254|pulgada|pulgadas|inch|inches|polegada|polegadas|pulg
nmi|length|1852|milla náutica|millas náuticas|nautical mile|nautical miles|milha náutica|milhas náuticas|
kg|weight|1|kilo|kilos|kilogram|kilograms|quilo|quilos|kilogramo,kilogramos,quilograma,quilogramas,kgs,kilo,kilos
g|weight|0.001|gramo|gramos|gram|grams|grama|gramas|gr,grs,gm
mg|weight|0.000001|miligramo|miligramos|milligram|milligrams|miligrama|miligramas|
lb|weight|0.45359237|libra|libras|pound|pounds|libra|libras|lbs
oz|weight|0.028349523125|onza|onzas|ounce|ounces|onça|onças|onz
t|weight|1000|tonelada|toneladas|metric ton|metric tons|tonelada|toneladas|tonne,tonnes,tonelada metrica,toneladas metricas
ton|weight|907.18474|tonelada de EE. UU.|toneladas de EE. UU.|US ton|US tons|tonelada dos EUA|toneladas dos EUA|tons,short ton,short tons
st|weight|6.35029318|stone|stone|stone|stone|stone|stone|stones
l|volume|1|litro|litros|liter|liters|litro|litros|lt,lts,litre,litres
ml|volume|0.001|mililitro|mililitros|milliliter|milliliters|mililitro|mililitros|millilitre,millilitres
cl|volume|0.01|centilitro|centilitros|centiliter|centiliters|centilitro|centilitros|
m3|volume|1000|metro cúbico|metros cúbicos|cubic meter|cubic meters|metro cúbico|metros cúbicos|m³
cm3|volume|0.001|centímetro cúbico|centímetros cúbicos|cubic centimeter|cubic centimeters|centímetro cúbico|centímetros cúbicos|cc,cm³
ft3|volume|28.316846592|pie cúbico|pies cúbicos|cubic foot|cubic feet|pé cúbico|pés cúbicos|ft³
gal|volume|3.785411784|galón|galones|gallon|gallons|galão|galões|gals
qt|volume|0.946352946|cuarto de galón|cuartos de galón|quart|quarts|quarto de galão|quartos de galão|
pt|volume|0.473176473|pinta|pintas|pint|pints|pinta|pintas|
cup|volume|0.2365882365|taza|tazas|cup|cups|xícara|xícaras|
floz|volume|0.0295735295625|onza líquida|onzas líquidas|fluid ounce|fluid ounces|onça líquida|onças líquidas|fl oz,oz liquidas,onzas fluidas
tbsp|volume|0.01478676478125|cucharada|cucharadas|tablespoon|tablespoons|colher de sopa|colheres de sopa|cda,cdas,cucharadas soperas,cucharada sopera,tbsps
tsp|volume|0.00492892159375|cucharadita|cucharaditas|teaspoon|teaspoons|colher de chá|colheres de chá|cdta,cdtas,cucharita,cucharitas,tsps
ms|time|0.001|milisegundo|milisegundos|millisecond|milliseconds|milissegundo|milissegundos|
s|time|1|segundo|segundos|second|seconds|segundo|segundos|seg,segs,sec,secs
min|time|60|minuto|minutos|minute|minutes|minuto|minutos|mins
h|time|3600|hora|horas|hour|hours|hora|horas|hr,hrs,hs
day|time|86400|día|días|day|days|dia|dias|
week|time|604800|semana|semanas|week|weeks|semana|semanas|
year|time|31536000|año|años|year|years|ano|anos|
m2|area|1|metro cuadrado|metros cuadrados|square meter|square meters|metro quadrado|metros quadrados|m²,mts2,mt2,sq m,sqm
km2|area|1000000|kilómetro cuadrado|kilómetros cuadrados|square kilometer|square kilometers|quilômetro quadrado|quilômetros quadrados|km²,sq km
cm2|area|0.0001|centímetro cuadrado|centímetros cuadrados|square centimeter|square centimeters|centímetro quadrado|centímetros quadrados|cm²
ha|area|10000|hectárea|hectáreas|hectare|hectares|hectare|hectares|
acre|area|4046.8564224|acre|acres|acre|acres|acre|acres|
ft2|area|0.09290304|pie cuadrado|pies cuadrados|square foot|square feet|pé quadrado|pés quadrados|ft²,sq ft,sqft
in2|area|0.00064516|pulgada cuadrada|pulgadas cuadradas|square inch|square inches|polegada quadrada|polegadas quadradas|in²
yd2|area|0.83612736|yarda cuadrada|yardas cuadradas|square yard|square yards|jarda quadrada|jardas quadradas|
mi2|area|2589988.110336|milla cuadrada|millas cuadradas|square mile|square miles|milha quadrada|milhas quadradas|sq mi
kmh|speed|0.2777777777777778|km/h|km/h|km/h|km/h|km/h|km/h|kph,kmph,kilometros por hora,kilometro por hora,quilometros por hora,kilometers per hour,kilometers an hour,km por hora,km hora
mph|speed|0.44704|mph|mph|mph|mph|mph|mph|mi/h,millas por hora,milla por hora,miles per hour,miles an hour,milhas por hora
kn|speed|0.5144444444444445|nudo|nudos|knot|knots|nó|nós|kt,kts
mps|speed|1|m/s|m/s|m/s|m/s|m/s|m/s|metros por segundo,meters per second
psi|pressure|6894.757293168|psi|psi|psi|psi|psi|psi|libras por pulgada,libras por pulgada cuadrada,pounds per square inch,libras de presion
bar|pressure|100000|bar|bares|bar|bar|bar|bares|bars
atm|pressure|101325|atmósfera|atmósferas|atmosphere|atmospheres|atmosfera|atmosferas|
kpa|pressure|1000|kPa|kPa|kPa|kPa|kPa|kPa|kilopascal,kilopascales,kilopascals,kilopascais
mmhg|pressure|133.322387415|mmHg|mmHg|mmHg|mmHg|mmHg|mmHg|milimetros de mercurio
kcal|energy|4184|caloría|calorías|calorie|calories|caloria|calorias|cal,cals,kcals,kilocaloria,kilocalorias,kilocalorie,kilocalories
kj|energy|1000|kilojulio|kilojulios|kilojoule|kilojoules|quilojoule|quilojoules|kilojoule,kilojoules
joule|energy|1|julio|julios|joule|joules|joule|joules|j
kwh|energy|3600000|kWh|kWh|kWh|kWh|kWh|kWh|kilovatio hora,kilovatios hora,kilovatios por hora,kilowatt hour,kilowatt hours,kilowatts hora
btu|energy|1055.05585262|BTU|BTU|BTU|BTU|BTU|BTU|btus
w|power|1|vatio|vatios|watt|watts|watt|watts|
kw|power|1000|kilovatio|kilovatios|kilowatt|kilowatts|quilowatt|quilowatts|
hp|power|745.6998715822702|caballo de fuerza|caballos de fuerza|horsepower|horsepower|cavalo-vapor (hp)|cavalos-vapor (hp)|caballos,caballo de vapor,caballos de vapor,cavalos
byte|data|1|byte|bytes|byte|bytes|byte|bytes|
kb|data|1000|KB|KB|KB|KB|KB|KB|kilobyte,kilobytes
mb|data|1000000|MB|MB|MB|MB|MB|MB|megabyte,megabytes,mega,megas
gb|data|1000000000|GB|GB|GB|GB|GB|GB|gigabyte,gigabytes,giga,gigas,gig,gigs
tb|data|1000000000000|TB|TB|TB|TB|TB|TB|terabyte,terabytes,tera,teras
deg|angle|1|grado (ángulo)|grados (ángulo)|degree (angle)|degrees (angle)|grau (ângulo)|graus (ângulo)|grados de angulo
rad|angle|57.29577951308232|radián|radianes|radian|radians|radiano|radianos|
`;

const fold = (x: string): string => x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const UNITS: Record<string, UnitDef> = {};
const ALIASES: Record<string, string> = {};
for (const line of TABLE.trim().split("\n")) {
  const [id, category, factor, es1, es2, en1, en2, pt1, pt2, more] = line.split("|");
  UNITS[id] = { category: category as UnitCategory, ...mul(Number(factor)), names: { es: `${es1}|${es2}`, en: `${en1}|${en2}`, pt: `${pt1}|${pt2}` } };
  for (const a of [es1, es2, en1, en2, pt1, pt2, ...(more ? more.split(",") : [])]) ALIASES[fold(a)] ??= id;
}
// «tonelada» a secas es la métrica; en inglés «ton» es la de EE. UU.
// Consumo: base, litros cada 100 km.
UNITS.l100 = { category: "fuel", toBase: (x) => x, fromBase: (x) => x, names: { es: "litros cada 100 km", en: "liters per 100 km", pt: "litros por 100 km" } };
UNITS.mpg = { category: "fuel", ...inverse(235.214583), names: { es: "millas por galón", en: "miles per gallon", pt: "milhas por galão" } };
UNITS.kml = { category: "fuel", ...inverse(100), names: { es: "kilómetros por litro", en: "kilometers per liter", pt: "quilômetros por litro" } };
for (const a of ["l/100 km", "l/100km", "litros por 100 km", "litros cada 100 km", "litros cada 100 kilometros", "litros por 100 kilometros", "liters per 100 km", "liters per 100 kilometers", "litros por cada 100 km"]) ALIASES[a] = "l100";
for (const a of ["millas por galon", "miles per gallon", "milhas por galao", "miles a gallon"]) ALIASES[a] = "mpg";
for (const a of ["km/l", "km por litro", "kilometros por litro", "quilometros por litro", "kilometers per liter"]) ALIASES[a] = "kml";
// Temperatura: base, grados Celsius (con desplazamiento, no solo factor).
UNITS.c = { category: "temperature", toBase: (x) => x, fromBase: (x) => x, names: { es: "°C", en: "°C", pt: "°C" } };
UNITS.f = { category: "temperature", toBase: (x) => ((x - 32) * 5) / 9, fromBase: (x) => (x * 9) / 5 + 32, names: { es: "°F", en: "°F", pt: "°F" } };
UNITS.k = { category: "temperature", toBase: (x) => x - 273.15, fromBase: (x) => x + 273.15, names: { es: "K", en: "K", pt: "K" } };
for (const a of ["celsius", "centigrado", "centigrados", "grado", "grados", "degree", "degrees", "grau", "graus", "grados celsius", "grados centigrados", "grados c", "degrees celsius", "degrees c", "graus celsius", "graus centigrados", "centigrade"]) ALIASES[a] = "c";
for (const a of ["fahrenheit", "grados fahrenheit", "grados f", "degrees fahrenheit", "degrees f", "graus fahrenheit", "farenheit", "grados farenheit", "farenhait"]) ALIASES[a] = "f";
for (const a of ["kelvin", "kelvins", "grados kelvin"]) ALIASES[a] = "k";
// «libra» y «onza» son peso; «pe» y «pes» llegan sin acento.
ALIASES.pe = "ft";
ALIASES.pes = "ft";

function normalizeUnit(raw: string): string {
  const key = fold(raw.trim()).replace(/[°º]/g, "").replace(/\s+/g, " ").trim();
  return ALIASES[key] ?? key;
}

/** Todos los nombres con que se puede pedir una unidad (sin acentos), para las frases. */
export function unitAliases(): string[] {
  return [...new Set([...Object.keys(ALIASES), ...Object.keys(UNITS)])];
}

/** La unidad a la que se refiere un nombre, o null. */
export function unitId(raw: string): string | null {
  const id = normalizeUnit(raw);
  return id in UNITS ? id : null;
}

/** El nombre de la unidad para leer, en singular o plural. */
export function unitName(id: string, value: number, lang: ConvertLang): string {
  const [one, many] = UNITS[id].names[lang].split("|");
  return Math.abs(value) === 1 ? one : (many ?? one);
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

/** Cuántos decimales pide cada cosa: un termómetro no enseña milésimas. */
function decimals(id: string, x: number): number {
  if (UNITS[id].category === "temperature") return 1;
  return Math.abs(x) >= 100 ? 1 : 2;
}

/** «2 horas y 15 minutos», «5 pies y 9 pulgadas»: lo que se dice cuando el resultado no es redondo. */
function mixed(id: string, x: number, fromId: string, lang: ConvertLang, comma: boolean): string {
  const next: Record<string, [string, number]> = { h: ["min", 60], min: ["s", 60], day: ["h", 24], week: ["day", 7], ft: ["in", 12], lb: ["oz", 16] };
  const n = next[id];
  if (!n || x < 1 || Number.isInteger(x)) return "";
  if ((id === "ft" || id === "lb") && (x > 20 || !["m", "cm", "in", "kg", "g", "oz"].includes(fromId))) return "";
  let whole = Math.floor(x + 1e-9);
  let rest = (x - whole) * n[1];
  rest = id === "ft" || id === "lb" ? Math.round(rest * 10) / 10 : Math.round(rest);
  if (rest >= n[1]) {
    whole++;
    rest = 0;
  }
  if (rest <= 0) return "";
  const y = lang === "en" ? "and" : lang === "pt" ? "e" : "y";
  return ` (${show(whole, comma)} ${unitName(id, whole, lang)} ${y} ${show(rest, comma, 1)} ${unitName(n[0], rest, lang)})`;
}

/**
 * La conversión como la diría una persona: «5 metros son 16.4 pies»,
 * «100 °F son 37.8 °C», «135 minutos son 2.25 horas (2 horas y 15 minutos)».
 */
export function conversionText(value: number, r: { value: number; from: string; to: string }, lang: ConvertLang, comma = false, said?: string): string {
  const from = said ?? `${show(value, comma, 4)} ${unitName(r.from, value, lang)}`;
  const to = `${show(r.value, comma, decimals(r.to, r.value))} ${unitName(r.to, Number(r.value.toFixed(2)), lang)}`;
  // «1 taza son 16 cucharadas», «1 pulgada son 2.54 centímetros»: en
  // español y portugués el verbo va con lo que resulta.
  const one = !said && Math.abs(value) === 1;
  const oneOut = Math.abs(Number(r.value.toFixed(2))) === 1;
  const verb = lang === "en" ? "is" : lang === "pt" ? (one && oneOut ? "é" : "são") : one && oneOut ? "es" : "son";
  const byTwo = UNITS[r.from].category === "data" && r.from !== r.to ? binaryNote(value, r, lang, comma) : "";
  return `${from} ${verb} ${to}${mixed(r.to, r.value, r.from, lang, comma)}${byTwo}.`;
}

/** Los programas que cuentan de 1024 en 1024 dan otra cifra, y la gente compara las dos. */
function binaryNote(value: number, r: { from: string; to: string }, lang: ConvertLang, comma: boolean): string {
  const step: Record<string, number> = { byte: 0, kb: 1, mb: 2, gb: 3, tb: 4 };
  const x = value * 1024 ** (step[r.from] - step[r.to]);
  if (!Number.isFinite(x) || Math.abs(step[r.from] - step[r.to]) > 1) return "";
  const n = show(x, comma);
  return lang === "en" ? ` (${n} in programs that count by 1024)` : lang === "pt" ? ` (${n} nos programas que contam de 1024 em 1024)` : ` (${n} en los programas que cuentan de 1024 en 1024)`;
}

/**
 * ROMPER F2-3 (2026-12-21): el texto honesto de un error de conversión,
 * en la lengua de quien pregunta. Es la ÚNICA redacción de ese error:
 * la usa el handler de la herramienta y la vía determinista del
 * router (que antes tragaba el error y caía al modelo, capaz de
 * «convertir» lo físicamente imposible).
 */
const plural = (id: string | undefined, lang: ConvertLang): string => (id && id in UNITS ? unitName(id, 2, lang) : (id ?? ""));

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
          ? `I don't know the unit “${d.unit}”. I can do length, weight, volume, area, temperature, speed, pressure, energy, data and time`
          : lang === "pt"
            ? `não conheço a unidade “${d.unit}”. Sei de comprimento, peso, volume, área, temperatura, velocidade, pressão, energia, dados e tempo`
            : `no conozco la unidad «${d.unit}». Sé de longitud, peso, volumen, superficie, temperatura, velocidad, presión, energía, datos y tiempo`
        : e.code === "mismatch"
          ? lang === "en"
            ? `${plural(d.from, lang)} and ${plural(d.to, lang)} measure different things`
            : lang === "pt"
              ? `${plural(d.from, lang)} e ${plural(d.to, lang)} medem coisas diferentes`
              : `${plural(d.from, lang)} y ${plural(d.to, lang)} miden cosas distintas`
          : lang === "en"
            ? "the value isn't a number"
            : lang === "pt"
              ? "o valor não é um número"
              : "el valor no es un número";
  return `${prefix}: ${why}.`;
}
