/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * math.ts (respuestas al momento): las cuentas que la gente dice con
 * palabras. Propinas, descuentos, porcentajes, promedios, regla de tres,
 * sueldo por horas, y elegir al azar.
 *
 * El modelo pequeño se equivoca sumando; estas las hace la app. La
 * calculadora (tools/calc.ts) sigue siendo quien resuelve expresiones.
 */
import { joinAnd } from "./calendar";
import { money, NUM, readNumber, show, tr, usesComma, type InstantCtx, type Lang } from "./text";

const PCT = `(${NUM}) ?(?:%|por ciento|por cento|percent|pct)`;

/** Símbolo de moneda si la persona lo escribió. Sin símbolo, el número solo. */
function moneyFormat(raw: string, comma: boolean): (x: number) => string {
  if (/r\$/i.test(raw)) return (x) => `R$ ${money(x, comma)}`;
  if (/\$/.test(raw)) return (x) => `$${money(x, comma)}`;
  if (/€|\beuros?\b/i.test(raw)) return (x) => `${money(x, comma)} €`;
  if (/£/.test(raw)) return (x) => `£${money(x, comma)}`;
  return (x) => money(x, comma);
}

export const CURRENCY = /(?:us\$|r\$|[$€£])|\b(?:dolares?|dollars?|bucks|pesos?|euros?|reais|real|soles|quetzales|lempiras|colones|usd|mxn|eur|brl)\b/g;

/** Todas las palabras que quedan tienen que ser de la familia: «recuérdame dejar propina» no es una cuenta. */
function onlyWords(rest: string, allowed: Set<string>): boolean {
  return rest.split(/[\s,.;:]+/).filter(Boolean).every((w) => allowed.has(w));
}
const setOf = (s: string): Set<string> => new Set(s.split(" "));

const TIP_WORDS: Record<Lang, Set<string>> = {
  es: setOf("propina propinas de del el la un una para por sobre en a al y e con cuanto cuanta es son seria sale dejo dejar doy dar tengo que debo pago pagar paga pagamos pagaria cada uno una quien toca nos tocan le calcula calculame dame dime cuenta total fue salio entre somos personas persona gente amigos dividido dividida dividir divide dividelo dividela divididos partes iguales incluida incluyendo incluye mas suma si queremos quiero restaurante comida cena servicio"),
  en: setOf("tip tips gratuity a an the of on for to and with plus how much is whats what should i we leave give pay each person everyone calculate bill total check was is comes split between among by into ways people persons friends dinner lunch meal restaurant including included were are there theres add if my our do would be per"),
  pt: setOf("gorjeta gorjetas de do da o a um uma para por sobre em no na e com quanto quanta e sao seria fica deixo deixar dou dar devo pago pagar paga pagamos cada um calcule calcula me diga conta total foi deu entre somos pessoas pessoa amigos dividido dividida dividir divida dividindo divide partes iguais incluida incluindo mais soma se queremos quero restaurante jantar almoco servico"),
};
const TIP_KEY: Record<Lang, RegExp> = { es: /\bpropinas?\b/, en: /\b(?:tips?|gratuity)\b/, pt: /\bgorjetas?\b/ };
const SPLIT_WORDS: Record<Lang, Set<string>> = {
  es: setOf("divide dividir dividelo dividela reparte repartir cuanto cuanta paga pagamos toca le nos tocan es son a cada uno una quien persona si somos la el cuenta de fue salio total entre por y en partes iguales personas amigos gente para dividido"),
  en: setOf("split divide bill the check total of is was comes to between among by into for in and we are were there theres people persons friends ways equal parts how much does do would each one person pay owe a if"),
  pt: setOf("divide divida dividir divida reparta quanto quanta paga pagamos fica da para e sao a o cada um uma pessoa se somos conta de foi deu total entre por em partes iguais pessoas amigos gente dividido dividida"),
};
const PEOPLE = "(?:personas?|people|persons|pessoas?|amigos|friends|ways|partes(?: iguales| iguais)?|equal parts|gente)";
const SPLIT_BY = /(?:\b(?:somos|entre|between|among|we are|were|were|by|into|dividid[oa] (?:por|entre|en|em)|split (?:in|into|by|between|among)?|there are|theres|para|for|por) (\d{1,3})(?![\d.,%]*\d)(?: PEOPLE)?|\b(\d{1,3}) PEOPLE)(?=$|[\s,.;:])/
  .source.replace(/PEOPLE/g, PEOPLE);

/** Propina, con o sin reparto: importe, porcentaje y personas en cualquier orden. */
export function tipAnswer(p: string, raw: string, l: Lang): string | null {
  const isTip = TIP_KEY[l].test(p);
  let t = ` ${p.replace(CURRENCY, " ").replace(/\s+/g, " ")} `;
  const pm = new RegExp(PCT).exec(t);
  const pct = pm ? readNumber(pm[1]) : null;
  if (pm) t = t.replace(pm[0], " ");
  // «Propina del 15 de 84»: sin el «por ciento», el primero es el porcentaje.
  const bare = pct === null && isTip ? new RegExp(`^(.*?\\b(?:propina|gorjeta|tip)s? (?:del? )?)(\\d{1,2}) (de|para|en|sobre|em|on|of) (${NUM})\\s*$`).exec(t.trim()) : null;
  if (bare) return tipAnswer(`${bare[1]}${bare[2]}% ${bare[3]} ${bare[4]}`, raw, l);
  let sm = new RegExp(SPLIT_BY).exec(t);
  // «Propina para 84»: con un solo número, es la cuenta y no la gente.
  if (isTip && sm && (t.match(new RegExp(NUM, "g")) ?? []).length === 1) sm = null;
  const people = sm ? Number(sm[1] ?? sm[2]) : null;
  if (sm) t = t.replace(sm[0], " ");
  const nums = t.match(new RegExp(NUM, "g")) ?? [];
  if (nums.length !== 1) return null;
  const total = readNumber(nums[0]!);
  if (total === null || total <= 0 || total > 1e9) return null;
  t = t.replace(nums[0]!, " ");
  if (!onlyWords(t, isTip ? TIP_WORDS[l] : SPLIT_WORDS[l])) return null;
  // «25 por 48» y «144 entre 12» son cuentas, no repartos: hace falta que hable de gente o de repartir.
  const shares = /\b(?:somos|cada un[oa]|personas?|pessoas?|people|persons|friends|amigos|gente|divide|divid[ea]|dividir|reparte|split|cuenta|conta|bill|each)\b/.test(p);
  if (!isTip && (!shares || people === null || people < 2 || pct !== null)) return null;
  if (people !== null && (people < 1 || people > 500)) return null;
  const comma = usesComma(raw);
  const $ = moneyFormat(raw, comma);
  if (!isTip) return tr(l, `${$(total)} entre ${people} son ${$(total / people!)} cada uno.`, `${$(total)} split ${people} ways is ${$(total / people!)} each.`, `${$(total)} dividido por ${people} dá ${$(total / people!)} para cada um.`);
  if (pct === null) {
    const row = [10, 15, 18, 20].map((q) => `• ${q}%: ${$((total * q) / 100)} (${tr(l, "total", "total", "total")} ${$(total * (1 + q / 100))}${people && people > 1 ? tr(l, `, ${$((total * (1 + q / 100)) / people)} cada uno`, `, ${$((total * (1 + q / 100)) / people)} each`, `, ${$((total * (1 + q / 100)) / people)} cada um`) : ""})`);
    return `${tr(l, `Propina para una cuenta de ${$(total)}:`, `Tip on ${$(total)}:`, `Gorjeta para uma conta de ${$(total)}:`)}\n${row.join("\n")}`;
  }
  if (pct < 0 || pct > 100) return null;
  const tip = (total * pct) / 100;
  const sum = total + tip;
  const each = people && people > 1 ? tr(l, ` Entre ${people}, ${$(sum / people)} cada uno.`, ` Split ${people} ways, ${$(sum / people)} each.`, ` Para ${people}, ${$(sum / people)} cada um.`) : "";
  return tr(l, `El ${show(pct, comma)}% de ${$(total)} son ${$(tip)}. Total con propina: ${$(sum)}.${each}`, `A ${show(pct, comma)}% tip on ${$(total)} is ${$(tip)}. Total with tip: ${$(sum)}.${each}`, `${show(pct, comma)}% de ${$(total)} são ${$(tip)}. Total com gorjeta: ${$(sum)}.${each}`);
}

const PRICE_KEY: Record<Lang, RegExp> = { es: /\b(?:descuento|rebaja|oferta)\b/, en: /\b(?:off|discount)\b/, pt: /\bdesconto\b/ };
const PRICE_WORDS: Record<Lang, Set<string>> = {
  es: setOf("si algo un una unos unas el la los las que y a con de del por en para me lo le se tiene tienen trae traen hay esta estan cuesta cuestan vale valen costaba valia precio original descuento rebaja oferta cuanto cuanta es son seria sale queda quedaria pago pagar pagaria pagaria cuesta final total entonces ya dan hacen aplican aplico calcula dime producto articulo cosa"),
  en: setOf("if something an a the it its is are was with has have and at of for on to in get i there costs cost costing price original discount off sale how much whats what do does would will should pay be final total then item thing after that takes calculate"),
  pt: setOf("se algo um uma uns umas o a os as que e com de do da por em para me tem ha esta estao custa custam vale valem custava preco original desconto oferta quanto quanta sao seria sai fica ficaria pago pagar pagaria final total entao calcule diga produto artigo coisa dao"),
};
/** «Si algo cuesta 80 y tiene 25 % de descuento, ¿cuánto pago?»: precio y porcentaje en cualquier orden. */
export function discountAnswer(p: string, raw: string, l: Lang): string | null {
  if (!PRICE_KEY[l].test(p)) return null;
  let t = ` ${p.replace(CURRENCY, " ").replace(/\s+/g, " ")} `;
  const pm = new RegExp(PCT).exec(t);
  if (!pm) return null;
  t = t.replace(pm[0], " ");
  const nums = t.match(new RegExp(NUM, "g")) ?? [];
  // El nombre de lo que se compra puede ser cualquiera: «unos zapatos», «a jacket».
  const rest = t.replace(nums[0] ?? "", " ").replace({ es: /\b(?:un|una|unos|unas|el|la|los|las) (?!precio|descuento|total|rebaja|oferta)[a-zñ]+/, en: /\b(?:an?|the|some) (?!price|discount|total|sale)[a-z]+/, pt: /\b(?:um|uma|uns|umas|o|a|os|as) (?!preco|desconto|total)[a-z]+/ }[l], " ");
  if (nums.length !== 1 || !onlyWords(rest, PRICE_WORDS[l])) return null;
  return discountText(readNumber(nums[0]!), readNumber(pm[1]), l, raw);
}
function discountText(price: number | null, pct: number | null, l: Lang, raw: string): string | null {
  if (pct === null || price === null || pct > 100) return null;
  const $ = moneyFormat(raw, usesComma(raw));
  const off = (price * pct) / 100;
  return tr(l, `Queda en ${$(price - off)}. El ${show(pct)}% de ${$(price)} son ${$(off)} de descuento.`, `It comes to ${$(price - off)}. ${show(pct)}% of ${$(price)} is ${$(off)} off.`, `Fica em ${$(price - off)}. ${show(pct)}% de ${$(price)} são ${$(off)} de desconto.`);
}

const TAX = { es: "(?: de)?(?: (?:el )?(?:iva|impuestos?|igv|itbis))?", en: "(?: (?:sales )?(?:tax|taxes|vat))?", pt: "(?: de)?(?: (?:impostos?|iva|icms))?" };

interface R {
  re: Partial<Record<Lang, RegExp[]>>;
  run: (m: RegExpExecArray, l: Lang, raw: string, ctx: InstantCtx) => string | null;
  kind: string;
}

const Q_ES = "(?:cuanto (?:es|son|seria|sale|queda|cuesta)|calcula|a cuanto (?:queda|sale)|en cuanto (?:queda|sale)|dame|saca)?";
const Q_EN = "(?:how much (?:is|would)|what(?:s| is)|calculate|work out)?";
const Q_PT = "(?:quanto (?:e|sao|seria|fica|custa|da)|calcule|calcula)?";

export const MATH_RULES: R[] = [
  {
    kind: "discount",
    re: {
      es: [new RegExp(`^${Q_ES} ?(?:el |un )?${PCT} de (?:descuento|rebaja) (?:de|en|a|sobre|para) (?:algo de |un precio de )?(${NUM})$`), new RegExp(`^${Q_ES} ?(${NUM}) (?:con|menos) (?:el |un )?(?:descuento del?|rebaja del?)? ?${PCT}(?: de (?:descuento|rebaja))$`), new RegExp(`^${Q_ES} ?(${NUM}) con (?:un |el )?descuento del? ${PCT}$`)],
      en: [new RegExp(`^${Q_EN} ?(?:a )?${PCT} (?:off|discount)(?: of| on)? (${NUM})$`), new RegExp(`^${Q_EN} ?(${NUM}) (?:with|at|minus|less)? ?(?:a )?${PCT} (?:off|discount)$`)],
      pt: [new RegExp(`^${Q_PT} ?${PCT} de desconto (?:de|em|sobre|para) (${NUM})$`), new RegExp(`^${Q_PT} ?(${NUM}) com ${PCT} de desconto$`), new RegExp(`^${Q_PT} ?(${NUM}) com desconto de ${PCT}$`)],
    },
    run: (m, l, raw) => {
      // En la primera forma va antes el porcentaje; en las demás, el precio.
      const pctFirst = new RegExp(`${PCT}.*\\d`).test(m[0]) && m[0].indexOf(m[1]) < m[0].indexOf(m[2], m[0].indexOf(m[1]) + m[1].length) && new RegExp(`(?:^|\\s)${m[1].replace(/[.,]/g, "\\$&")} ?(?:%|por ciento|por cento|percent|pct)`).test(m[0]);
      return discountText(readNumber(pctFirst ? m[2] : m[1]), readNumber(pctFirst ? m[1] : m[2]), l, raw);
    },
  },
  {
    kind: "plusTax",
    re: {
      es: [new RegExp(`^${Q_ES} ?(${NUM}) (?:mas|con|y|\\+) (?:el |un )?(?:iva |impuesto )?(?:del? )?${PCT}${TAX.es}$`), new RegExp(`^${Q_ES} ?(${NUM}) (?:mas|con) (?:el )?(?:iva|igv|itbis|impuestos?) (?:del? |al )?(${NUM})$`)],
      en: [new RegExp(`^${Q_EN} ?(${NUM}) (?:plus|with|and|\\+) (?:a )?${PCT}${TAX.en}$`), new RegExp(`^${Q_EN} ?(${NUM}) (?:plus|with) (?:sales )?(?:tax|vat) (?:of |at )?(${NUM})$`)],
      pt: [new RegExp(`^${Q_PT} ?(${NUM}) (?:mais|com|e|\\+) (?:o |um )?(?:imposto )?(?:de )?${PCT}${TAX.pt}$`), new RegExp(`^${Q_PT} ?(${NUM}) (?:mais|com) (?:o )?(?:iva|icms|impostos?) (?:de |a )?(${NUM})$`)],
    },
    run: (m, l, raw) => {
      const a = readNumber(m[1]);
      const q = readNumber(m[2]);
      if (a === null || q === null) return null;
      const $ = moneyFormat(raw, usesComma(raw));
      const x = (a * q) / 100;
      return tr(l, `${$(a)} más el ${show(q)}% son ${$(a + x)} (el ${show(q)}% son ${$(x)}).`, `${$(a)} plus ${show(q)}% is ${$(a + x)} (${show(q)}% is ${$(x)}).`, `${$(a)} mais ${show(q)}% são ${$(a + x)} (${show(q)}% são ${$(x)}).`);
    },
  },
  {
    kind: "fraction",
    re: {
      es: [new RegExp(`^${Q_ES} ?(un|dos|1|2) (tercios?) del? (${NUM})$`), new RegExp(`^${Q_ES} ?(?:la )?(un|una|tres|1|3) (cuart[oa]s?(?: partes?)?) del? (${NUM})$`)],
      en: [new RegExp(`^${Q_EN} ?(an?|one|two|1|2) (thirds?) of (${NUM})$`), new RegExp(`^${Q_EN} ?(an?|one|three|1|3) (quarters?|fourths?) of (${NUM})$`)],
      pt: [new RegExp(`^${Q_PT} ?(um|dois|1|2) (tercos?) de (${NUM})$`), new RegExp(`^${Q_PT} ?(um|tres|1|3) (quartos?) de (${NUM})$`)],
    },
    run: (m, l, raw) => {
      const top = /^(?:dos|dois|two|2)$/.test(m[1]) ? 2 : /^(?:tres|three|3)$/.test(m[1]) ? 3 : 1;
      const by = /^t/.test(m[2]) ? 3 : 4;
      const x = readNumber(m[3]);
      if (x === null) return null;
      const c = usesComma(raw);
      const [a, b] = [show(x, c), show((x * top) / by, c)];
      const i = by === 3 ? top - 1 : top === 1 ? 2 : 3; // 1/3, 2/3, 1/4, 3/4
      const es = ["Un tercio", "Dos tercios", "Un cuarto", "Tres cuartos"][i];
      const en = ["A third", "Two thirds", "A quarter", "Three quarters"][i];
      const pt = ["Um terço", "Dois terços", "Um quarto", "Três quartos"][i];
      return tr(l, `${es} de ${a} son ${b}.`, `${en} of ${a} is ${b}.`, `${pt} de ${a} são ${b}.`);
    },
  },
  {
    kind: "power",
    re: {
      es: [new RegExp(`^${Q_ES} ?(?:potencia )?(?:de )?(\\d{1,6}) a la (?:potencia )?(?:de )?(\\d{1,3})$`)],
      en: [new RegExp(`^${Q_EN} ?(\\d{1,6}) to the (?:power (?:of )?)?(\\d{1,3})(?:st|nd|rd|th)(?: power)?$`)],
      pt: [new RegExp(`^${Q_PT} ?(\\d{1,6}) (?:a|na) potencia (?:de )?(\\d{1,3})$`)],
    },
    run: (m) => {
      const x = Number(m[1]) ** Number(m[2]);
      return Number.isSafeInteger(x) ? `${m[1]} ^ ${m[2]} = ${show(x)}` : null;
    },
  },
  {
    kind: "circle",
    re: {
      es: [new RegExp(`^(?:cuanto es |cual es |calcula )?(?:el )?(area|superficie|perimetro|circunferencia)(?: de(?:l| un)? (?:circulo|circunferencia))? (?:de|con) (?:un )?(radio|diametro)(?: de| es| igual a)? (${NUM})(?: ?(m|cm|mm|km|metros?|centimetros?))?$`)],
      en: [new RegExp(`^(?:whats |what is |calculate )?(?:the )?(area|circumference|perimeter)(?: of (?:an? |the )?circle)? (?:with|of) (?:an? )?(radius|diameter)(?: of| is)? (${NUM})(?: ?(m|cm|mm|km|ft|in|inches|feet|meters?))?$`)],
      pt: [new RegExp(`^(?:quanto e |qual (?:e )?|calcule |calcula )?(?:a |o )?(area|superficie|perimetro|circunferencia)(?: d[eo](?: um)? (?:circulo|circunferencia))? (?:de|com) (?:um )?(raio|diametro)(?: de| e| igual a)? (${NUM})(?: ?(m|cm|mm|km|metros?|centimetros?))?$`)],
    },
    run: (m, l, raw) => {
      const x = readNumber(m[3]);
      if (!x) return null;
      const r = /^d/.test(m[2]) ? x / 2 : x;
      const area = /^(?:area|sup)/.test(m[1]);
      const c = usesComma(raw);
      const u = m[4] ? ` ${m[4]}${area ? (/^(?:m|cm|mm|km|ft|in)$/.test(m[4]) ? "²" : tr(l, " cuadrados", " squared", " quadrados")) : ""}` : "";
      const v = show(area ? Math.PI * r * r : 2 * Math.PI * r, c);
      return area
        ? tr(l, `Unos ${v}${u}. Es π por el radio al cuadrado: π × ${show(r, c)}².`, `About ${v}${u}. It's π times the radius squared: π × ${show(r, c)}².`, `Cerca de ${v}${u}. É π vezes o raio ao quadrado: π × ${show(r, c)}².`)
        : tr(l, `Unos ${v}${u}. Es π por el diámetro: π × ${show(r * 2, c)}.`, `About ${v}${u}. It's π times the diameter: π × ${show(r * 2, c)}.`, `Cerca de ${v}${u}. É π vezes o diâmetro: π × ${show(r * 2, c)}.`);
    },
  },
  {
    kind: "whatPercent",
    re: {
      es: [new RegExp(`^(?:que|cual) (?:porcentaje|por ciento|%) (?:es|son|representa) (${NUM}) (?:de|sobre|respecto (?:a|de)) (${NUM})$`), new RegExp(`^(${NUM}) (?:es|son|representa) (?:que|el que|cuanto) (?:porcentaje|por ciento|%) de (${NUM})$`), new RegExp(`^(?:que|cual) (?:porcentaje|por ciento|%) de (?<b>${NUM}) (?:es|son|representa) (?<a>${NUM})$`), new RegExp(`^(?:porcentaje de|saca el porcentaje de) (${NUM}) (?:de|sobre|en) (${NUM})$`)],
      en: [new RegExp(`^what (?:percent|percentage|%) (?:is|are) (${NUM}) (?:of|out of) (${NUM})$`), new RegExp(`^(${NUM}) is what (?:percent|percentage|%) of (${NUM})$`), new RegExp(`^what (?:percent|percentage|%) of (?<b>${NUM}) is (?<a>${NUM})$`)],
      pt: [new RegExp(`^(?:que|qual)(?: e)? (?:a |o )?(?:porcentagem|percentual|por cento|%)(?: e| de| representa)? (${NUM}) (?:de|em|sobre) (${NUM})$`), new RegExp(`^(${NUM}) (?:e|sao|representa) (?:que|qual|quantos) (?:porcentagem|percentual|por cento|%) de (${NUM})$`)],
    },
    run: (m, l, raw) => {
      const a = readNumber(m.groups?.a ?? m[1]);
      const b = readNumber(m.groups?.b ?? m[2]);
      if (a === null || !b) return null;
      const c = usesComma(raw);
      return tr(l, `${show(a, c)} es el ${show((a / b) * 100, c)}% de ${show(b, c)}.`, `${show(a, c)} is ${show((a / b) * 100, c)}% of ${show(b, c)}.`, `${show(a, c)} é ${show((a / b) * 100, c)}% de ${show(b, c)}.`);
    },
  },
  {
    kind: "percentChange",
    re: {
      es: [new RegExp(`^(?:que |cual es el |cuanto es el )?(?:porcentaje de )?(?:aumento|cambio|incremento|subida|baja|diferencia)(?: en porcentaje| porcentual)? (?:de|hay de|entre) (${NUM}) (?:a|y) (${NUM})(?: en porcentaje)?$`), new RegExp(`^(?:que porcentaje|cuanto(?: en porcentaje)?) (?:subio|sube|aumento|bajo|baja|cambio) (?:de|si paso de|si pasa de) (${NUM}) a (${NUM})$`)],
      en: [new RegExp(`^(?:whats |what is )?(?:the )?(?:percent(?:age)? (?:change|increase|decrease|difference)) (?:from|between) (${NUM}) (?:to|and) (${NUM})$`)],
      pt: [new RegExp(`^(?:qual (?:e )?(?:o |a )?)?(?:aumento|variacao|diferenca)(?: em porcentagem| percentual) (?:de|entre) (${NUM}) (?:a|para|e) (${NUM})$`)],
    },
    run: (m, l, raw) => {
      const a = readNumber(m[1]);
      const b = readNumber(m[2]);
      if (!a || b === null) return null;
      const c = usesComma(raw);
      const q = ((b - a) / a) * 100;
      const up = q >= 0;
      return tr(l, `De ${show(a, c)} a ${show(b, c)} ${up ? "sube" : "baja"} un ${show(Math.abs(q), c)}% (${show(Math.abs(b - a), c)}).`, `From ${show(a, c)} to ${show(b, c)} is ${up ? "up" : "down"} ${show(Math.abs(q), c)}% (${show(Math.abs(b - a), c)}).`, `De ${show(a, c)} a ${show(b, c)} ${up ? "sobe" : "cai"} ${show(Math.abs(q), c)}% (${show(Math.abs(b - a), c)}).`);
    },
  },
  {
    kind: "average",
    re: {
      es: [/^(?:cual es |saca |calcula |dame )?(?:el |la )?(?:promedio|media) (?:de|entre) ([\d.,\sy]+)$/],
      en: [/^(?:whats |what is |calculate |find )?(?:the )?(?:average|mean) of ([\d.,\sand]+)$/],
      pt: [/^(?:qual (?:e )?|calcule |calcula )?(?:a |o )?media (?:de|entre) ([\d.,\se]+)$/],
    },
    run: (m, l, raw) => {
      const xs = m[1].replace(/\b(?:y|and|e)\b/g, " ").split(/,\s+|\s+/).map((x) => x.replace(/,$/, "")).filter(Boolean);
      // «8,9,7,10» sin espacios: comas de lista, no decimales.
      const list = xs.length === 1 && /^\d+(?:,\d+){2,}$/.test(xs[0]) ? xs[0].split(",") : xs;
      const ns = list.map(readNumber);
      if (ns.length < 2 || ns.some((x) => x === null)) return null;
      const sum = (ns as number[]).reduce((a, b) => a + b, 0);
      const c = usesComma(raw) && !/\d,\s/.test(raw);
      return tr(l, `El promedio es ${show(sum / ns.length, c)} (suman ${show(sum, c)} y son ${ns.length}).`, `The average is ${show(sum / ns.length, c)} (they add up to ${show(sum, c)} and there are ${ns.length}).`, `A média é ${show(sum / ns.length, c)} (somam ${show(sum, c)} e são ${ns.length}).`);
    },
  },
  {
    kind: "ruleOfThree",
    re: {
      es: [new RegExp(`^(?:regla de (?:tres|3):? ?)?(?:si )?(${NUM}) ?([a-z]*) (?:cuestan?|valen?|son|pesan?|equivalen? a|salen? en|salen?|costaron|costo) (?:[$€] ?)?(${NUM})(?: [a-z]+)?,? (?:entonces )?(?:cuanto|cuantos|a cuanto) (?:cuestan?|valen?|son|pesan?|equivalen?|salen?|costaran?|costarian?|seran?|serian?) (${NUM})(?: ([a-z]+))?$`)],
      en: [new RegExp(`^(?:rule of (?:three|3):? ?)?if (${NUM}) ?([a-z]*) (?:costs?|weighs?|is|are|equals?) (?:[$€] ?)?(${NUM})(?: [a-z]+)?,? (?:then )?how much (?:do|does|would|will|is|are) (${NUM})(?: ([a-z]+))?(?: cost| weigh| be)?$`)],
      pt: [new RegExp(`^(?:regra de (?:tres|3):? ?)?(?:se )?(${NUM}) ?([a-z]*) (?:custam?|valem?|sao|pesam?|custaram|custou) (?:(?:r\\$|[$€]) ?)?(${NUM})(?: [a-z]+)?,? (?:entao )?quanto (?:custam?|valem?|sao|pesam?|custarao|custariam) (${NUM})(?: ([a-z]+))?$`)],
    },
    run: (m, l, raw) => {
      const a = readNumber(m[1]);
      const b = readNumber(m[3]);
      const c = readNumber(m[4]);
      if (!a || b === null || c === null) return null;
      const u = m[2] || m[5] || "";
      const $ = moneyFormat(raw, usesComma(raw));
      const cc = usesComma(raw);
      const x = (b / a) * c;
      const thing = u ? ` ${u}` : "";
      return tr(l, `${show(c, cc)}${thing} son ${$(x)} (${$(b / a)} por unidad).`, `${show(c, cc)}${thing} is ${$(x)} (${$(b / a)} each).`, `${show(c, cc)}${thing} são ${$(x)} (${$(b / a)} por unidade).`);
    },
  },
  {
    kind: "factorial",
    re: {
      es: [/^(?:cuanto es |calcula )?(?:el )?(?:factorial de (\d{1,3})|(\d{1,3}) factorial)$/],
      en: [/^(?:whats |what is |calculate )?(?:the )?(?:factorial of (\d{1,3})|(\d{1,3}) factorial)$/],
      pt: [/^(?:quanto e |calcule )?(?:o )?(?:fatorial de (\d{1,3})|(\d{1,3}) fatorial)$/],
    },
    run: (m, l) => {
      const n = Number(m[1] ?? m[2]);
      if (n > 170) return tr(l, `El factorial de ${n} es demasiado grande para mostrarlo.`, `The factorial of ${n} is too large to show.`, `O fatorial de ${n} é grande demais para mostrar.`);
      if (n <= 18) {
        let f = 1;
        for (let i = 2; i <= n; i++) f *= i;
        return `${n}! = ${show(f)}`;
      }
      // Exacto con enteros grandes: el número de coma flotante perdería cifras.
      let f = BigInt(1);
      for (let i = 2; i <= n; i++) f *= BigInt(i);
      const s = f.toString();
      const e = s.length - 1;
      return n <= 25 ? `${n}! = ${s.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}` : `${n}! ≈ ${s[0]}.${s.slice(1, 5)} × 10^${e} (${tr(l, `${s.length} cifras`, `${s.length} digits`, `${s.length} algarismos`)})`;
    },
  },
  {
    kind: "round",
    re: {
      es: [new RegExp(`^(?:redondea|redondear|redondeame|redondeo de) (${NUM})(?: a (?:(\\d) )?(?:decimales?|cifras?)| al? (entero)(?: mas cercano)?)?$`)],
      en: [new RegExp(`^round (${NUM})(?: to (?:(\\d) )?(?:decimal places?|decimals?|places?)| to (?:the )?(?:nearest )?(whole number|integer))?$`)],
      pt: [new RegExp(`^(?:arredonde|arredonda|arredondar) (${NUM})(?: para (?:(\\d) )?(?:casas? decima(?:l|is)|casas?|decimais)| para (?:o )?(inteiro)(?: mais proximo)?)?$`)],
    },
    run: (m, l, raw) => {
      const x = Number(m[1].replace(",", "."));
      if (!Number.isFinite(x)) return null;
      const d = m[2] ? Number(m[2]) : 0;
      const c = usesComma(raw) || /\d,\d/.test(raw);
      const y = (Math.round((x + Number.EPSILON) * 10 ** d) / 10 ** d).toFixed(d);
      return `${m[1]} ≈ ${c ? y.replace(".", ",") : y}`;
    },
  },
  {
    kind: "wage",
    re: {
      es: [new RegExp(`^(?:si )?(?:gano|me pagan|cobro) (${NUM}) (?:la|por|a la) hora(?: y)?(?:,)? (?:trabajo|trabajando|hago) (${NUM}) horas(?: (?:a la|por) semana)?,? (?:cuanto (?:gano|es|seria|cobro|son))(?: (?:a la semana|por semana|al mes|al ano|semanal|mensual|anual))?$`), new RegExp(`^cuanto gano (?:a la semana |al mes |al ano )?si (?:gano|me pagan|cobro) (${NUM}) (?:la|por|a la) hora(?: y)?(?:,)? (?:trabajo|trabajando|hago) (${NUM}) horas(?: (?:a la|por) semana)?$`)],
      en: [new RegExp(`^(?:if )?(?:i )?(?:make|earn|get paid) (${NUM}) (?:an|per|a) hour(?: and)?,? (?:i )?(?:work|working) (${NUM}) hours(?: (?:a|per) week)?,? how much (?:do i (?:make|earn)|is that|would i (?:make|earn))(?: (?:a|per) (?:week|month|year))?$`), new RegExp(`^how much (?:do|would|will) i (?:make|earn) (?:a week |a month |a year )?(?:if i (?:make|earn) |at )(${NUM}) (?:an|per|a) hour(?: and)?,? (?:if i |i )?(?:work|working|for) (${NUM}) hours(?: (?:a|per) week)?$`)],
      pt: [new RegExp(`^(?:se )?(?:eu )?(?:ganho|recebo) (${NUM}) por hora(?: e)?,? (?:trabalho|trabalhando|faco) (${NUM}) horas(?: por semana)?,? quanto (?:eu )?(?:ganho|recebo|e)(?: (?:por semana|por mes|por ano))?$`)],
    },
    run: (m, l, raw) => {
      const h = readNumber(m[1]);
      const n = readNumber(m[2]);
      if (h === null || n === null || n > 168) return null;
      const $ = moneyFormat(raw, usesComma(raw));
      const w = h * n;
      return tr(l, `${$(w)} a la semana. Son unos ${$(Math.round((w * 52) / 12))} al mes y ${$(w * 52)} al año, antes de impuestos.`, `${$(w)} a week. That's about ${$(Math.round((w * 52) / 12))} a month and ${$(w * 52)} a year, before taxes.`, `${$(w)} por semana. São cerca de ${$(Math.round((w * 52) / 12))} por mês e ${$(w * 52)} por ano, antes dos impostos.`);
    },
  },
  // ── al azar ──
  {
    kind: "dice",
    re: {
      es: [/^(?:tira|lanza|echa|rueda|tirar|lanzar|avienta)(?:me)? (?:un|el|los|unos|(\d{1,2})) dados?$/],
      en: [/^roll(?: me)? (?:a|the|some|(\d{1,2}))? ?(?:die|dice|d6)$/, /^throw (?:a|the|(\d{1,2})) (?:die|dice)$/],
      pt: [/^(?:joga|jogue|lanca|lance|role|rola|jogar|lancar) (?:um|o|os|uns|(\d{1,2})) dados?$/],
    },
    run: (m, l, raw, ctx) => {
      const n = m[1] ? Number(m[1]) : /\b(?:los|unos|os|uns|some)\b/.test(m[0]) || /\bdice\b/.test(m[0]) && !/\b(?:a|the) dice\b/.test(m[0]) ? 2 : 1;
      if (n < 1 || n > 20) return null;
      const r = ctx.random ?? Math.random;
      const xs = Array.from({ length: n }, () => 1 + Math.floor(r() * 6));
      return n === 1 ? tr(l, `Salió un ${xs[0]}.`, `You rolled a ${xs[0]}.`, `Deu ${xs[0]}.`) : tr(l, `Salieron ${joinAnd(xs.map(String), l)}. Suman ${xs.reduce((a, b) => a + b, 0)}.`, `You rolled ${joinAnd(xs.map(String), l)}. Total: ${xs.reduce((a, b) => a + b, 0)}.`, `Deu ${joinAnd(xs.map(String), l)}. Somam ${xs.reduce((a, b) => a + b, 0)}.`);
    },
  },
  {
    kind: "coin",
    re: {
      es: [/^(?:tira|lanza|echa|avienta|tirar|lanzar)(?:me)? (?:una|la) moneda$/, /^(?:cara o cruz|cara o sello|aguila o sol|cara o ceca)$/, /^(?:echa|echemos|echar) (?:un )?volado$/],
      en: [/^(?:flip|toss)(?: me)? a coin$/, /^heads or tails$/, /^coin (?:flip|toss)$/],
      pt: [/^(?:joga|jogue|lanca|lance|vira) (?:uma|a) moeda$/, /^cara ou coroa$/],
    },
    run: (m, l, _raw, ctx) => {
      const heads = (ctx.random ?? Math.random)() < 0.5;
      const mx = /aguila|volado/.test(m[0]) || (l === "es" && ctx.region === "MX");
      const other = /sello/.test(m[0]) ? "sello" : /ceca/.test(m[0]) ? "ceca" : "cruz";
      return tr(l, mx ? (heads ? "Salió águila." : "Salió sol.") : heads ? "Salió cara." : `Salió ${other}.`, heads ? "Heads." : "Tails.", heads ? "Deu cara." : "Deu coroa.");
    },
  },
  {
    kind: "randomNumber",
    re: {
      es: [/^(?:dame|dime|elige|escoge|genera|piensa(?: en)?|saca)? ?un numero(?: (?:al azar|aleatorio|cualquiera))?(?: (?:del?|entre|desde)(?: el)? (\d{1,9}) (?:al?|y|hasta)(?: el)? (\d{1,9}))?$/, /^numero (?:al azar|aleatorio)(?: (?:del?|entre)(?: el)? (\d{1,9}) (?:al?|y)(?: el)? (\d{1,9}))?$/],
      en: [/^(?:give me|pick|choose|generate|think of|tell me)? ?a (?:random )?number(?: (?:between|from) (\d{1,9}) (?:and|to) (\d{1,9}))?$/, /^random number(?: (?:between|from) (\d{1,9}) (?:and|to) (\d{1,9}))?$/],
      pt: [/^(?:me de|de|escolha|escolhe|gere|diga|sorteie|sorteia)? ?um numero(?: (?:aleatorio|ao acaso|qualquer))?(?: (?:de|entre) (\d{1,9}) (?:a|e|ate) (\d{1,9}))?$/, /^numero aleatorio(?: (?:de|entre) (\d{1,9}) (?:a|e|ate) (\d{1,9}))?$/],
    },
    run: (m, l, _raw, ctx) => {
      let a = m[1] ? Number(m[1]) : 1;
      let b = m[2] ? Number(m[2]) : 100;
      if (a > b) [a, b] = [b, a];
      const n = a + Math.floor((ctx.random ?? Math.random)() * (b - a + 1));
      return m[1] ? `${n}` : tr(l, `${n} (del 1 al 100).`, `${n} (from 1 to 100).`, `${n} (de 1 a 100).`);
    },
  },
  {
    kind: "choose",
    re: {
      es: [/^(?:elige|escoge|decide|elige tu|escoge tu)(?: por mi)?(?: uno)?(?: entre|:) (.+)$/, /^(?:que (?:elijo|escojo)|cual (?:elijo|escojo))(?: entre|:) (.+)$/],
      en: [/^(?:choose|pick|decide)(?: one)?(?: for me)?(?: between| from|:) (.+)$/, /^(?:which one )?should i (?:choose|pick)(?: between|:) (.+)$/],
      pt: [/^(?:escolha|escolhe|decida|decide)(?: por mim)?(?: um)?(?: entre|:) (.+)$/],
    },
    run: (m, l, raw, ctx) => {
      // Las opciones se leen del texto original, con sus acentos.
      const tail = raw.replace(/[¿?¡!.]+$/g, "").replace(/^.*?(?:entre|between|from|:)\s+/i, "");
      const xs = tail.split(/\s*,\s*(?:(?:y|o|and|or|e|ou)\s+)?|\s+(?:y|o|and|or|e|ou)\s+/i).map((x) => x.trim()).filter(Boolean);
      if (xs.length < 2 || xs.length > 12) return null;
      const pick = xs[Math.floor((ctx.random ?? Math.random)() * xs.length)];
      return tr(l, `${pick.charAt(0).toUpperCase() + pick.slice(1)}. Lo elegí al azar; si te dio pena por la otra opción, ya sabes cuál querías.`, `${pick.charAt(0).toUpperCase() + pick.slice(1)}. Picked at random; if you felt a little sorry for the other one, you know which you wanted.`, `${pick.charAt(0).toUpperCase() + pick.slice(1)}. Escolhi ao acaso; se deu pena da outra opção, você já sabe qual queria.`);
    },
  },
  {
    kind: "password",
    re: {
      es: [/^(?:genera|generame|crea|creame|dame|haz|hazme|inventa|necesito) una (?:nueva )?contrasena(?: (?:segura|fuerte|aleatoria|nueva|dificil))*(?: (?:de|con) (\d{1,2}) (?:caracteres|letras|digitos))?$/],
      en: [/^(?:generate|create|make|give)(?: me)? a (?:new )?(?:(?:strong|secure|random|safe|good) )*password(?: (?:of|with) (\d{1,2}) characters)?$/],
      pt: [/^(?:gere|gera|crie|cria|me de|faca|invente|preciso de) uma (?:nova )?senha(?: (?:segura|forte|aleatoria|nova))*(?: (?:de|com) (\d{1,2}) (?:caracteres|letras|digitos))?$/],
    },
    run: (m, l, _raw, ctx) => {
      const r = ctx.random;
      if (!r) return null; // Sin el generador seguro del teléfono no se inventa una contraseña.
      const n = Math.min(64, Math.max(12, m[1] ? Number(m[1]) : 16));
      // Sin caracteres que se confunden al copiarlos (0 O 1 l I).
      const A = ["abcdefghijkmnpqrstuvwxyz", "ABCDEFGHJKLMNPQRSTUVWXYZ", "23456789", "!#%+-=?@_"];
      const all = A.join("");
      const one = (from: string) => from[Math.floor(r() * from.length)];
      // Una de cada clase y el resto de cualquiera, barajadas (Fisher-Yates).
      const letters = [...A.map(one), ...Array.from({ length: n - A.length }, () => one(all))];
      for (let i = letters.length - 1; i > 0; i--) {
        const j = Math.floor(r() * (i + 1));
        [letters[i], letters[j]] = [letters[j], letters[i]];
      }
      const s = letters.join("");
      return tr(
        l,
        `${s}\n\nTiene ${n} caracteres y salió del generador seguro de tu teléfono. Guárdala en tu gestor de contraseñas y borra este mensaje: el chat la conserva.`,
        `${s}\n\nIt has ${n} characters and came from your phone's secure generator. Save it in your password manager and delete this message: the chat keeps it.`,
        `${s}\n\nTem ${n} caracteres e saiu do gerador seguro do seu telefone. Guarde no seu gerenciador de senhas e apague esta mensagem: o chat a conserva.`,
      );
    },
  },
  {
    kind: "bmi",
    re: {
      es: [/^(?:calcula(?:me)? |cual es |dime |saca )?(?:mi |el )?(?:imc|indice de masa corporal)[ ,:]*(?:si )?(?:peso |con )?(.+)$/, /^(?:si )?peso (.+?),? (?:cual es mi|que) (?:imc|indice de masa corporal)(?: tengo)?$/],
      en: [/^(?:calculate |whats |what is )?(?:my |the )?(?:bmi|body mass index)[ ,:]*(?:if )?(?:i )?(?:weigh |for |at )?(.+)$/, /^(?:if )?i weigh (.+?),? whats my bmi$/],
      pt: [/^(?:calcule |calcula |qual (?:e )?)?(?:o )?(?:meu )?(?:imc|indice de massa corporal)[ ,:]*(?:se )?(?:peso |com )?(.+)$/],
    },
    run: (m, l, raw) => bmiAnswer(m[1], l, raw),
  },
];

/** Índice de masa corporal: peso y altura en las unidades en que se dicen. */
export function bmiAnswer(body: string, l: Lang, raw: string): string | null {
  const w = /(\d{2,3}(?:[.,]\d+)?) ?(kg|kilos?|quilos?|lbs?|libras?|pounds?)?/.exec(body);
  if (!w) return null;
  const rest = body.slice(w.index + w[0].length);
  let kg = Number(w[1].replace(",", "."));
  if (/^l|^p/.test(w[2] ?? "")) kg *= 0.45359237;
  let mts: number | null = null;
  const ft = /(\d) ?(?:ft|feet|foot|pies?|pes)?[ ']+(\d{1,2})? ?(?:in|inches|pulgadas?|polegadas?)?/.exec(rest);
  const me = /(1[.,]\d{1,2}|2[.,][0-2]\d?) ?(?:m|mts?|metros?|meters?)?(?!\d)/.exec(rest);
  const cm = /(1[0-9]\d|2[0-2]\d) ?(?:cm|centimetros?|centimeters?)?(?!\d)/.exec(rest);
  if (me) mts = Number(me[1].replace(",", "."));
  else if (cm) mts = Number(cm[1]) / 100;
  else if (ft && /ft|feet|foot|pies?|pes|'/.test(rest)) mts = Number(ft[1]) * 0.3048 + Number(ft[2] ?? 0) * 0.0254;
  if (mts === null || kg < 25 || kg > 350 || mts < 1.2 || mts > 2.3) return null;
  const v = kg / (mts * mts);
  const c = usesComma(raw);
  // En portugués el decimal va con coma, aunque la pregunta venga con punto.
  const range =
    v < 18.5
      ? tr(l, "por debajo de 18.5, que la OMS llama bajo peso", "below 18.5, which the WHO calls underweight", "abaixo de 18,5, que a OMS chama de baixo peso")
      : v < 25
        ? tr(l, "entre 18.5 y 24.9, que la OMS llama peso normal", "between 18.5 and 24.9, which the WHO calls normal weight", "entre 18,5 e 24,9, que a OMS chama de peso normal")
        : v < 30
          ? tr(l, "entre 25 y 29.9, que la OMS llama sobrepeso", "between 25 and 29.9, which the WHO calls overweight", "entre 25 e 29,9, que a OMS chama de sobrepeso")
          : tr(l, "30 o más, que la OMS llama obesidad", "30 or above, which the WHO calls obesity", "30 ou mais, que a OMS chama de obesidade");
  return tr(
    l,
    `Tu índice de masa corporal es ${show(v, c, 1)}: ${range}. Es una referencia para adultos: no distingue músculo de grasa y no vale en el embarazo. Un médico puede decirte qué significa en tu caso.`,
    `Your body mass index is ${show(v, c, 1)}: ${range}. It's a reference for adults: it can't tell muscle from fat and doesn't apply in pregnancy. A doctor can tell you what it means for you.`,
    `Seu índice de massa corporal é ${show(v, c, 1)}: ${range}. É uma referência para adultos: não distingue músculo de gordura e não vale na gravidez. Um médico pode dizer o que significa no seu caso.`,
  );
}
