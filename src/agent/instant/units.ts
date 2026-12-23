/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * units.ts (respuestas al momento): las conversiones como las dice la gente.
 * «Cuántos centímetros son 5 pies 9 pulgadas», «350 Fahrenheit en Celsius
 * para el horno», «cuántas cucharadas tiene una taza», «cuántos gramos son
 * dos tazas de harina». La aritmética vive en tools/convert.ts.
 */
import { ConvertError, conversionText, convertErrorMessage, convertUnits, unitAliases, unitId, unitName } from "../tools/convert";
import { commaStyle, NUM, readNumber, show, tr, type InstantCtx, type Lang } from "./text";

let unitRe: string | null = null;
function U(): string {
  if (!unitRe) {
    const esc = (x: string) => x.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    // De más largo a más corto: «millas por hora» antes que «millas».
    unitRe = `(${unitAliases().sort((a, b) => b.length - a.length).map(esc).join("|")})`;
  }
  return unitRe;
}

/** Cantidad: «3», «3 y media», «media», «un cuarto de», «una». Devuelve el número. */
const HALF: Record<Lang, string> = { es: "(?: y medi[oa])", en: "(?: and a half)", pt: "(?: e mei[oa])" };
const FRACTION: Record<Lang, Array<[RegExp, number]>> = {
  es: [[/^(?:un )?cuarto de /, 0.25], [/^(?:tres|3) cuartos de /, 0.75], [/^medi[oa] /, 0.5], [/^un tercio de /, 1 / 3], [/^dos tercios de /, 2 / 3], [/^una? /, 1]],
  en: [[/^(?:a |one )?quarter (?:of an? |of |an? )?/, 0.25], [/^(?:three|3)[ -]quarters? (?:of an? |of |an? )?/, 0.75], [/^(?:a )?half (?:of an? |of |an? )?/, 0.5], [/^(?:a |one )third (?:of an? |of |an? )?/, 1 / 3], [/^two[ -]thirds (?:of an? |of |an? )?/, 2 / 3], [/^(?:an?|one) /, 1]],
  pt: [[/^(?:um )?quarto de /, 0.25], [/^(?:tres|3) quartos de /, 0.75], [/^mei[oa] /, 0.5], [/^um terco de /, 1 / 3], [/^dois tercos de /, 2 / 3], [/^uma? /, 1]],
};

interface Amount {
  value: number;
  unit: string;
  /** Cómo se dice cuando no es un número y una unidad: «5 pies y 9 pulgadas». */
  said?: (l: Lang, comma: boolean) => string;
}
const two = (a: number, ua: string, b: number, ub: string) => (l: Lang, comma: boolean): string =>
  `${show(a, comma)} ${unitName(ua, a, l)} ${tr(l, "y", "and", "e")} ${show(b, comma)} ${unitName(ub, b, l)}`;
const half = (a: number, u: string) => (l: Lang, comma: boolean): string => {
  const one = unitName(u, 2, l);
  const fem = /[aã]s?$|horas|xícaras|colheres/.test(one) && !/(?:días|gramas|dias)$/.test(one);
  return tr(l, `${show(a, comma)} ${unitName(u, a, l)} y ${fem ? "media" : "medio"}`, `${show(a, comma)} and a half ${one}`, `${show(a, comma)} ${unitName(u, a, l)} e ${fem ? "meia" : "meio"}`);
};

/** Lee «3 horas y media», «5 pies 9 pulgadas», «media taza», «150 libras». */
export function readAmount(raw: string, l: Lang): Amount | null {
  let t = raw.trim().replace(/[°º]/g, " ").replace(/\s+/g, " ");
  let m = new RegExp(`^(${NUM})${HALF[l]} ?${U()}$`).exec(t) ?? null;
  if (m) {
    const v = readNumber(m[1]);
    const u = unitId(m[2]);
    return v !== null && u ? { value: v + 0.5, unit: u, said: half(v, u) } : null;
  }
  // 5'9", 5 pies 9 pulgadas, 1 hora y 30 minutos, 5 pies 9.
  const feet = /^(\d)' ?(\d{1,2})(?:"|''| )*$/.exec(raw.trim());
  if (feet) return { value: Number(feet[1]) + Number(feet[2]) / 12, unit: "ft", said: two(Number(feet[1]), "ft", Number(feet[2]), "in") };
  m = new RegExp(`^(${NUM}) ?${U()}(?:,| y| con| and| e| com)? (${NUM}) ?${U()}$`).exec(t);
  if (m) {
    const a = readNumber(m[1]);
    const b = readNumber(m[3]);
    const ua = unitId(m[2]);
    const ub = unitId(m[4]);
    if (a === null || b === null || !ua || !ub || ua === ub) return null;
    try {
      const second = convertUnits(b, ub, ua);
      if (second.category === "temperature" || second.category === "fuel") return null;
      return { value: a + second.value, unit: ua, said: two(a, ua, b, ub) };
    } catch {
      return null;
    }
  }
  m = new RegExp(`^(\\d) ?(?:pies?|feet|foot|ft|pes?)(?: y| and| e)? (\\d{1,2})$`).exec(t);
  if (m) return { value: Number(m[1]) + Number(m[2]) / 12, unit: "ft", said: two(Number(m[1]), "ft", Number(m[2]), "in") };
  m = new RegExp(`^(-?${NUM}) ?${U()}${HALF[l]}$`).exec(t);
  if (m) {
    const v = readNumber(m[1]);
    const u = unitId(m[2]);
    return v !== null && u ? { value: v + 0.5, unit: u, said: half(v, u) } : null;
  }
  m = new RegExp(`^(-?)(${NUM}) ?${U()}$`).exec(t);
  if (m) {
    // «1.234 km» con tres decimales es raro pero real en ciencia; en la calle son mil.
    const v = readNumber(m[2]);
    const u = unitId(m[3]);
    return v !== null && u ? { value: m[1] ? -v : v, unit: u } : null;
  }
  m = /^(\d+)\/(\d+) (?:de )?(.+)$/.exec(t);
  if (m && Number(m[2]) > 0) {
    const u = unitId(m[3]);
    return u ? { value: Number(m[1]) / Number(m[2]), unit: u } : null;
  }
  for (const [re, k] of FRACTION[l]) {
    const f = re.exec(t);
    if (!f) continue;
    const u = unitId(t.slice(f[0].length));
    if (u) return { value: k, unit: u };
  }
  return null;
}

const LEAD: Record<Lang, string> = {
  es: "(?:convierte(?:me)?|convertir|conversion de|pasa(?:me)?|pasar|cambia|transforma|cuant[oa]s? (?:es|son|seria|serian|equivalen?|miden?|pesan?)|a (?:cuanto|cuantos|cuantas) equivalen?|dime)",
  en: "(?:convert|change|turn|how (?:much|tall|long|far|heavy|hot|cold|big) (?:is|are)|what(?:s| is| are)|whats)",
  pt: "(?:convert[ae]|converter|passa|passe|mude|muda|transforme|quant[oa]s? (?:e|sao|da|seria|equivale))",
};
const TO: Record<Lang, string> = { es: "(?:a|en|son|equivale a)", en: "(?:to|in|into|as)", pt: "(?:para|em|a)" };
const MANY: Record<Lang, RegExp> = {
  es: /^(?:a )?cuant[oa]s /,
  en: /^how (?:many|much) /,
  pt: /^(?:a )?quant[oa]s /,
};
const LINK: Record<Lang, string> = {
  es: "(?:son|es|hay en|tiene|tienen|equivalen?(?: a)?|caben en|hacen|trae|mide|miden|pesa|pesan|dura|duran|lleva)",
  en: "(?:are there in|are in|are|is in|is|in|does|do|per|equals?|equal|make|makes)",
  pt: "(?:sao|e|ha em|tem|tem em|equivalem?(?: a)?|cabem em|da|dao|faz|fazem|pesa|mede|dura)",
};
const EN_TAIL = /(?: have| has| make| makes| weigh| equal| hold| last)$/;
const OVEN = /(?: (?:para|en|del|no|do) (?:el |o )?(?:horno|forno)| (?:for|in) (?:the |my )?oven)$/;
const FAMILY_NOTE = /(?: (?:de|del) (?:agua|leche|aceite)| of (?:water|milk|oil)| de (?:leite|oleo))$/;

/** Gramos por taza de EE. UU. (236,6 ml), con el margen que da llenarla de una forma u otra. */
const COOK: Array<{ names: Record<Lang, string[]>; label: Record<Lang, string>; g: [number, number] }> = [
  { names: { es: ["harina", "harina de trigo", "harina comun"], en: ["flour", "all purpose flour", "wheat flour"], pt: ["farinha", "farinha de trigo"] }, label: { es: "harina", en: "flour", pt: "farinha de trigo" }, g: [120, 130] },
  { names: { es: ["azucar", "azucar blanca"], en: ["sugar", "white sugar", "granulated sugar"], pt: ["acucar", "acucar branco"] }, label: { es: "azúcar", en: "sugar", pt: "açúcar" }, g: [200, 200] },
  { names: { es: ["azucar morena", "azucar moreno"], en: ["brown sugar"], pt: ["acucar mascavo"] }, label: { es: "azúcar morena apretada", en: "packed brown sugar", pt: "açúcar mascavo apertado" }, g: [213, 220] },
  { names: { es: ["azucar glass", "azucar glas", "azucar impalpable", "azucar en polvo"], en: ["powdered sugar", "icing sugar", "confectioners sugar"], pt: ["acucar de confeiteiro"] }, label: { es: "azúcar glas", en: "powdered sugar", pt: "açúcar de confeiteiro" }, g: [115, 125] },
  { names: { es: ["mantequilla", "margarina", "manteca"], en: ["butter", "margarine"], pt: ["manteiga", "margarina"] }, label: { es: "mantequilla", en: "butter", pt: "manteiga" }, g: [227, 227] },
  { names: { es: ["arroz", "arroz crudo", "arroz blanco"], en: ["rice", "uncooked rice", "white rice"], pt: ["arroz", "arroz cru"] }, label: { es: "arroz crudo", en: "uncooked rice", pt: "arroz cru" }, g: [185, 200] },
  { names: { es: ["avena"], en: ["oats", "rolled oats", "oatmeal"], pt: ["aveia"] }, label: { es: "avena en hojuelas", en: "rolled oats", pt: "aveia em flocos" }, g: [85, 95] },
  { names: { es: ["agua"], en: ["water"], pt: ["agua"] }, label: { es: "agua", en: "water", pt: "água" }, g: [237, 237] },
  { names: { es: ["leche"], en: ["milk"], pt: ["leite"] }, label: { es: "leche", en: "milk", pt: "leite" }, g: [240, 245] },
  { names: { es: ["aceite"], en: ["oil", "vegetable oil", "olive oil"], pt: ["oleo", "azeite"] }, label: { es: "aceite", en: "oil", pt: "óleo" }, g: [215, 220] },
  { names: { es: ["miel"], en: ["honey"], pt: ["mel"] }, label: { es: "miel", en: "honey", pt: "mel" }, g: [335, 340] },
  { names: { es: ["cacao", "cacao en polvo", "cocoa"], en: ["cocoa", "cocoa powder"], pt: ["cacau", "cacau em po"] }, label: { es: "cacao en polvo", en: "cocoa powder", pt: "cacau em pó" }, g: [80, 90] },
  { names: { es: ["maicena", "fecula de maiz"], en: ["cornstarch", "corn starch"], pt: ["maisena", "amido de milho"] }, label: { es: "maicena", en: "cornstarch", pt: "amido de milho" }, g: [120, 128] },
  { names: { es: ["sal"], en: ["salt", "table salt"], pt: ["sal"] }, label: { es: "sal fina", en: "table salt", pt: "sal fino" }, g: [280, 290] },
  { names: { es: ["queso rallado"], en: ["shredded cheese", "grated cheese"], pt: ["queijo ralado"] }, label: { es: "queso rallado", en: "shredded cheese", pt: "queijo ralado" }, g: [100, 115] },
  { names: { es: ["frijoles", "frijol", "frijoles crudos"], en: ["beans", "dry beans"], pt: ["feijao"] }, label: { es: "frijoles crudos", en: "dry beans", pt: "feijão cru" }, g: [180, 200] },
  { names: { es: ["cafe molido", "cafe"], en: ["ground coffee", "coffee"], pt: ["cafe em po", "cafe"] }, label: { es: "café molido", en: "ground coffee", pt: "café em pó" }, g: [80, 90] },
];

function cooking(from: Amount, toRaw: string, food: string, l: Lang, comma: boolean): string | null {
  const item = COOK.find((c) => c.names[l].includes(food));
  const to = unitId(toRaw);
  if (!item || !to) return null;
  const VOL = new Set(["cup", "tbsp", "tsp", "ml", "l", "floz", "cl"]);
  const WGT = new Set(["g", "kg", "oz", "lb", "mg"]);
  const cup = 0.2365882365;
  const mid = (item.g[0] + item.g[1]) / 2;
  const range = item.g[0] !== item.g[1];
  if (VOL.has(from.unit) && WGT.has(to)) {
    const cups = convertUnits(from.value, from.unit, "l").value / cup;
    const lo = convertUnits(cups * item.g[0], "g", to).value;
    const hi = convertUnits(cups * item.g[1], "g", to).value;
    const r = (x: number) => (to === "g" ? show(x < 20 ? Math.round(x * 2) / 2 : Math.round(x), comma, 1) : show(x, comma, 2));
    const amount = r(lo) === r(hi) ? r(lo) : tr(l, `entre ${r(lo)} y ${r(hi)}`, `${r(lo)} to ${r(hi)}`, `entre ${r(lo)} e ${r(hi)}`);
    const src = `${show(from.value, comma, 2)} ${unitName(from.unit, from.value, l)}`;
    const why = range && r(lo) !== r(hi) ? tr(l, " Depende de lo llena que quede; si la receta es delicada, mejor pesarlo.", " It depends on how packed it is; weigh it if the recipe is fussy.", " Depende de quanto você enche; se a receita é delicada, melhor pesar.") : "";
    const one = from.value === 1;
    return tr(l, `${src} de ${item.label.es} ${one ? "pesa" : "pesan"} ${amount} ${unitName(to, 2, l)}.${why}`, `${src} of ${item.label.en} ${one ? "weighs" : "weigh"} ${amount} ${unitName(to, 2, l)}.${why}`, `${src} de ${item.label.pt} ${one ? "pesa" : "pesam"} ${amount} ${unitName(to, 2, l)}.${why}`);
  }
  if (WGT.has(from.unit) && VOL.has(to)) {
    const g = convertUnits(from.value, from.unit, "g").value;
    const v = convertUnits((g / mid) * cup, "l", to).value;
    // En la cocina se mide en cuartos de taza.
    const q = to === "cup" ? Math.round(v * 4) / 4 : Math.round(v * 2) / 2;
    if (q === 0) return null;
    const src = `${show(from.value, comma, 2)} ${unitName(from.unit, from.value, l)}`;
    return tr(l, `${src} de ${item.label.es} son más o menos ${show(q, comma)} ${unitName(to, q, l)}.`, `${src} of ${item.label.en} is about ${show(q, comma)} ${unitName(to, q, l)}.`, `${src} de ${item.label.pt} são mais ou menos ${show(q, comma)} ${unitName(to, q, l)}.`);
  }
  return null;
}

/** Conversiones dichas con palabras. `p` viene sin acentos y en minúsculas. */
export function unitsAnswer(p: string, raw: string, ctx: InstantCtx, l: Lang): string | null {
  if (p.length > 90) return null;
  const comma = commaStyle(raw, l, ctx.region);
  let t = p.replace(/[°º]/g, " ").replace(/\s+/g, " ").trim();
  const oven = OVEN.test(t);
  t = t.replace(OVEN, "").trim();
  let from: Amount | null = null;
  let toRaw: string | null = null;
  let food: string | null = null;

  // «cuántas cucharadas hay en una taza (de harina)»
  if (MANY[l].test(t)) {
    const body = t.replace(MANY[l], "").replace(l === "en" ? EN_TAIL : /$^/, "");
    const m = new RegExp(`^${U()} ${LINK[l]} (?:there )?(?:in )?(.+)$`).exec(body);
    if (m) {
      toRaw = m[1];
      let rest = m[2].trim();
      const f = / (?:de|of) ([a-z ]+)$/.exec(rest);
      from = readAmount(rest, l);
      if (!from && f) {
        food = f[1].trim();
        rest = rest.slice(0, f.index);
        from = readAmount(rest, l);
      }
    }
  }
  if (!from) {
    // «150 libras cuántos kilos son», «150 libras son cuántos kilos»
    const ask = { es: "(?:a |en |son |es |equivalen? a )?(?:cuant[oa]s)", en: "(?:is |are |equals? )?(?:how many)", pt: "(?:em |sao |e |equivalem? a )?(?:quant[oa]s)" }[l];
    const m = new RegExp(`^(.+?),? ${ask} ${U()}(?: (?:son|es|equivalen?|hay|is that|are that|is it|sao|e|da|dao))?$`).exec(t);
    if (m) {
      from = readAmount(m[1], l);
      toRaw = m[2];
    }
  }
  if (!from) {
    // «convierte 5 millas a kilómetros», «6 pies en metros», «5'9" en cm»
    const m = new RegExp(`^(?:${LEAD[l]} )?(.+?) ${TO[l]} ${U()}$`).exec(t);
    if (m) {
      let body = m[1].trim();
      toRaw = m[2];
      from = readAmount(body, l);
      const f = / (?:de|of) ([a-z ]+)$/.exec(body);
      if (!from && f) {
        food = f[1].trim();
        body = body.slice(0, f.index);
        from = readAmount(body, l);
      }
    }
  }
  if (!from || !toRaw) return null;
  if (food) return cooking(from, toRaw, food, l, comma);
  let to = unitId(toRaw);
  // «¿Cuántas onzas hay en una taza?»: con un volumen al otro lado, son onzas líquidas.
  const VOLUME = /^(?:cup|tbsp|tsp|ml|l|cl|dl|gal|pint|quart|m3|floz)$/;
  if (to === "oz" && VOLUME.test(from.unit)) to = "floz";
  else if (from.unit === "oz" && to && VOLUME.test(to)) from = { ...from, unit: "floz", said: undefined };
  if (!to || to === from.unit) return null;
  try {
    const r = convertUnits(from.value, from.unit, to);
    let text = conversionText(from.value, r, l, comma, from.said?.(l, comma));
    if (from.unit === "year" || to === "year") text += tr(l, " Es para un año de 365 días.", " That's for a 365-day year.", " É para um ano de 365 dias.");
    if (oven && to === "c") {
      const ten = Math.round(r.value / 10) * 10;
      text += tr(l, ` En la perilla del horno, ${ten} °C.`, ` On the oven dial, ${ten} °C.`, ` No botão do forno, ${ten} °C.`);
    }
    return text;
  } catch (e) {
    // Una temperatura imposible se dice; dos medidas de cosas distintas, también.
    if (e instanceof ConvertError && (e.code === "belowAbsoluteZero" || e.code === "mismatch")) {
      if (e.code === "mismatch" && FAMILY_NOTE.test(t)) return null;
      return convertErrorMessage(e, l);
    }
    return null;
  }
}
