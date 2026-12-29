/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * sums.ts: cuentas contadas. «Tenía 100 dólares, gasté 35 en comida y 20 en
 * gasolina. ¿Cuánto me queda?»
 *
 * Los modelos pequeños entendían la historia y fallaban la resta (contestaban
 * 35, o 8:20 en vez de 7:40). La cuenta la hace el teléfono.
 *
 * Solo si todos los números de la historia se han usado y cada uno va con un
 * verbo que suma o resta. Un «cada», un «mitad» o un tanto por ciento que no se
 * espera, null.
 */
import { readVerb } from "../../lang/persons";
import { plain, readNumber, show, wordsToDigits } from "../instant/text";
import { splitTold } from "./who";

const LESS = /^(?:gastar|usar|regalar|dar|perder|comer|vender|pagar|prestar|romper|quitar|tirar|sacar|donar|devolver|beber|tomar|consumir|botar|entregar|repartir|mandar|enviar)$/;
const MORE = /^(?:recibir|ganar|encontrar|comprar|cobrar|agregar|añadir|juntar|conseguir|sumar|meter|recoger|hallar)$/;
const START = /^(?:tener|haber|comprar|llevar|traer|cocinar|hornear|recibir|ganar|juntar|ahorrar|cobrar)$/;

const LEFT = /^(?:cuant[oa]s?)(?: \p{L}+){0,2} (?:me |nos |le |les )?(?:queda|quedan|quedaron|quedo|sobra|sobran|sobraron|tengo ahora|tengo|hay ahora)(?: ahora| en total)?$/u;
const SPENT = /^(?:cuanto|cuanto dinero) (?:gaste|pague|costo todo|costaron|cuesta todo|cuestan|pago|gasto|tengo que pagar|es en total|fue en total)(?: en total| por todo)?$/;
const ARRIVE = /^a que hora (?:llego|llegue|llegare|termino|termine|acabo|acabe|llega|llego a \p{L}+|termina|acaba|sale del horno|estara list[oa]|esta list[oa])$/u;
const LEAVE = /^a que hora (?:salgo|tengo que salir|debo salir|hay que salir|deberia salir|me voy|tengo que irme)(?:,? a mas tardar| para llegar a tiempo)?$/;
const HOURS = /^cuantas horas (?:trabajo|trabaje|son|estuvo abiert[oa]|esta abiert[oa]|dormi|duermo|dura|duro|pase \p{L}+|estuve \p{L}+)(?: en total| al dia)?$/u;

/** «7», «7:15», «las 3 y media», con «de la tarde» si se dijo. En minutos. */
const CLOCK = /(?:a |de |desde |hasta |a eso de )?las? (\d{1,2})(?::(\d{2}))?(?: y (media|cuarto|\d{1,2})(?! (?:minutos|horas)))?(?: (?:de la|por la) (manana|tarde|noche|madrugada)| ([ap]) ?m)?/;
const minutesOf = (m: RegExpExecArray): number | null => {
  const h = Number(m[1]);
  if (h > 23) return null;
  const min = m[2] ? Number(m[2]) : m[3] === "media" ? 30 : m[3] === "cuarto" ? 15 : m[3] ? Number(m[3]) : 0;
  const late = m[4] === "tarde" || m[4] === "noche" || m[5] === "p";
  return (late && h < 12 ? h + 12 : h) * 60 + min;
};
const LASTS = /(?:(\d+) horas? y (media|\d+ minutos?)|(\d+) horas?|(\d+) minutos?|(media) hora|(\d+) hora y (media)|una hora y media)/;
function lasting(s: string): { min: number; text: string } | null {
  const all = [...s.matchAll(new RegExp(LASTS, "g"))];
  if (all.length !== 1) return null;
  const m = all[0]!;
  const min = m[1] ? Number(m[1]) * 60 + (m[2] === "media" ? 30 : parseInt(m[2]!, 10)) : m[3] ? Number(m[3]) * 60 : m[4] ? Number(m[4]) : m[5] ? 30 : 90;
  return min > 0 && min < 24 * 60 ? { min, text: m[0] } : null;
}
const clockText = (total: number, wide: boolean): string => {
  const t = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(t / 60);
  const shown = wide ? h : h % 12 || 12;
  return `${shown === 1 ? "la" : "las"} ${shown}:${String(t % 60).padStart(2, "0")}`;
};

const verbOf = (w: string): string[] => [...new Set(readVerb(w, "es").filter((f) => f.tense !== "subj" && f.tense !== "imper").map((f) => f.inf))];
/** «compré» sin tilde es «compre»: aquí el texto llega sin tildes. */
const accents = (told: string): Map<string, string> => new Map((told.toLowerCase().match(/\p{L}+/gu) ?? []).map((w) => [plain(w), w]));

function times(told: string, ask: string): string | null {
  const clocks = [...told.matchAll(new RegExp(CLOCK, "g"))].filter((m) => /las? \d/.test(m[0]));
  if (HOURS.test(ask)) {
    const pair = clocks.length === 2 ? clocks : null;
    const bare = /(?<!\S)(?:de|desde las?) (\d{1,2})(?::(\d{2}))? (?:a|hasta las?) (\d{1,2})(?::(\d{2}))?$/.exec(told);
    let a: number | null = null;
    let b: number | null = null;
    if (pair) [a, b] = [minutesOf(pair[0]!), minutesOf(pair[1]!)];
    else if (bare) [a, b] = [Number(bare[1]) * 60 + Number(bare[2] ?? 0), Number(bare[3]) * 60 + Number(bare[4] ?? 0)];
    if (a === null || b === null) return null;
    if (b <= a) b += b + 720 > a && b < 720 && a < 780 ? 720 : 1440;
    const d = b - a;
    return `Son ${Math.floor(d / 60)} horas${d % 60 ? ` y ${d % 60} minutos` : ""}.`;
  }
  if (clocks.length !== 1) return null;
  const at = minutesOf(clocks[0]!);
  const span = lasting(told.replace(clocks[0]![0], " "));
  if (at === null || !span) return null;
  const others = told.replace(clocks[0]![0], " ").replace(span.text, " ");
  if (/\d/.test(others)) return null;
  const wide = Number(clocks[0]![1]) > 12;
  if (LEAVE.test(ask) && /(?:tard|demor|hago|son|estoy a|queda a|llev)/.test(told)) return `Sal a ${clockText(at - span.min, wide)}, como muy tarde.`;
  if (ARRIVE.test(ask) && !/(?:antes|atras|temprano)/.test(told)) return `A ${clockText(at + span.min, wide)}.`;
  return null;
}

export function sumAnswer(query: string): string | null {
  const s = splitTold(query);
  if (!s) return null;
  const raw = accents(s.told);
  const told = wordsToDigits(plain(s.told).replace(/(?<!\p{L})una docena(?: de)?(?!\p{L})/gu, "12").replace(/(?<!\p{L})(?:un par de)(?!\p{L})/gu, "2"), "es");
  const ask = plain(s.ask);
  const clock = times(told, ask);
  if (clock) return clock;
  if (/(?:mitad|tercio|%|por ciento|doble|triple|cada (?:dia|semana|mes|hora)|menos|mas de|casi|como \d)/.test(told)) return null;

  // «3 camisas a 12 dólares cada una».
  const each = /^(?:\p{L}+ )*?(\d+) (\p{L}+(?: de \p{L}+)?) (?:a|por|de|que cuestan|que costaban) \$?(\d+(?:[.,]\d+)?) ?(\p{L}+)? ?cada un[oa]$/u.exec(told);
  if (each && SPENT.test(ask)) {
    const a = Number(each[1]);
    const b = readNumber(each[3]!);
    if (b === null) return null;
    const money = (x: number): string => (Number.isInteger(x) ? show(x) : x.toFixed(2));
    return `En total, ${money(a * b)}${each[4] ? ` ${raw.get(each[4]) ?? each[4]}` : ""}: ${each[1]} × ${money(b)}.`;
  }
  if (!LEFT.test(ask) || /cada/.test(told)) return null;

  let total: number | null = null;
  let sign = 0;
  let thing = "";
  const line: string[] = [];
  const words = told.replace(/\$ ?(?=\d)/g, "").split(/\s+/);
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!.replace(/[,;.]+$/, "");
    if (/^\d/.test(w)) {
      const n = readNumber(w);
      if (n === null || sign === 0) return null;
      const next = (words[i + 1] ?? "").replace(/[,;.]+$/, "");
      if (/^(?:anos|horas|minutos|dias|semanas|meses|veces|personas|de$|kilometros)/.test(next)) return null;
      if (total === null) {
        total = n;
        thing = /^\p{L}{3,}$/u.test(next) && !/^(?:para|con|por|pero)$/.test(next) ? next : "";
        line.push(show(n));
        sign = 0;
      } else {
        // «3 hijos y 2 perros»: son otra cosa.
        if (thing && /^\p{L}{4,}$/u.test(next) && next !== thing && !/^(?:para|entre|sobre|pero|porque|ayer|anoche|esta|este)$/.test(next)) return null;
        // «gasté 35 pesos» de «100 dólares»: no se restan.
        if (/^(?:dolares|pesos|euros|reales|soles)$/.test(next) && thing && next !== thing) return null;
        total += sign * n;
        line.push(`${sign > 0 ? "+" : "−"} ${show(n)}`);
      }
      continue;
    }
    const inf = verbOf(raw.get(w) ?? w);
    if (inf.length === 0) continue;
    if (total === null) {
      if (inf.some((v) => START.test(v))) sign = 1;
    } else if (/^(?:me|nos)$/.test(words[i - 1] ?? "") && inf.some((v) => /^(?:dar|regalar|prestar|pagar|mandar|enviar|devolver)$/.test(v))) sign = 1;
    else if (inf.some((v) => LESS.test(v))) sign = -1;
    else if (inf.some((v) => MORE.test(v))) sign = 1;
    else if (inf.some((v) => START.test(v))) sign = 0;
  }
  if (total === null || line.length < 2 || total < 0) return null;
  const what = thing ? ` ${raw.get(thing) ?? thing}` : "";
  // «me encontré 20: ¿cuánto tengo?»: nada se fue, así que nada «queda».
  if (/(?:tengo|hay ahora)/.test(ask) && !line.some((x) => x.startsWith("−"))) return `Tienes ${show(total)}${what}: ${line.join(" ")}.`;
  return `Te ${total === 1 ? "queda" : "quedan"} ${show(total)}${total === 1 ? "" : what}: ${line.join(" ")}.`;
}
