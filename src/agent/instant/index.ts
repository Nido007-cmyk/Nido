/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Respuestas al momento: lo que NIDO contesta con exactitud sin pasar por
 * el modelo (2026-12-22).
 *
 * De 268 preguntas de todos los días escritas en español, unas 90 tenían
 * respuesta exacta y acababan en un modelo de medio giga, que no sabe qué
 * día es, suma mal las propinas y se inventa si va a llover. Aquí se
 * contestan con el calendario, los husos y la aritmética del teléfono, o se
 * dice con franqueza que hace falta internet.
 *
 * Disciplina: cada regla casa el mensaje COMPLETO. «Recuérdame dejar
 * propina» o «escribe un cuento sobre mi perro» no son de aquí y siguen su
 * camino. Ante la duda, null.
 *
 * Va DETRÁS de las respuestas de seguridad y de las emergencias, y no mira
 * nada que la persona haya pegado o compartido desde otra app.
 */
import { between } from "./apart";
import { singularOne } from "./clock";
import { toldAnswer } from "../told";
import { conjugateAnswer } from "./conjugate";
import { caloriesAnswer } from "./foods";
import { phraseAnswer } from "./phrases";
import { extractCalcAction } from "../loop/actionRouter";
import { atlasAnswer } from "./atlas";
import { clockChangeAnswer, clockText, DATE_RULES, readClock } from "./dates";
import { knownAnswer } from "./known";
import { whyAnswer } from "./whys";
import { aboutAnswer, liveAnswer } from "./live";
import { CURRENCY, discountAnswer, MATH_RULES, tipAnswer } from "./math";
import { findMany, findPlace } from "./places";
import { moonAnswer, moonIsAnswer, phaseAnswer, sunAnswer } from "./sky";
import { riddleReply, talkAnswer, type TalkKind } from "./talk";
import { commaStyle, LANGS, plain, readNumber, show, strip, tr, unhyphenNumbers, wordsToDigits, type InstantCtx, type InstantHit, type Lang } from "./text";
import { unitsAnswer } from "./units";
import { firstSentences, splitLengthAsk } from "./lengthAsk";
import { timeDifference, timeInPlace } from "./zones";

export type { InstantCtx, InstantHit } from "./text";

/** Más largo que esto es una petición con contexto, no una pregunta suelta. */
const MAX = 180;

const TIME_IN: Record<Lang, RegExp[]> = {
  es: [/^(?:que hora (?:es|son|sera|tienen|hay)(?: ahora| ahorita| actualmente)?|que horas? son|(?:(?:dime|dame|cual es|sabes) )?(?:la )?hora(?: actual| exacta)?(?: es)?) (?:en|de) (.+?)(?: ahora| ahorita| en este momento)?$/, /^(?:en )(.+?) que hora (?:es|son|sera)(?: ahora)?$/],
  en: [/^(?:whats|what is|what)(?: the)? time(?: is it)?(?: right now| now| currently)?(?: is it)? in (.+?)(?: right now| now)?$/, /^(?:the )?(?:current |local )?time in (.+?)(?: now)?$/],
  pt: [/^(?:que horas? (?:sao|e|tem)(?: agora)?|(?:a )?hora(?: atual| certa)?) (?:em|no|na|nos|nas|de|do|da) (.+?)(?: agora)?$/],
};
const TIME_DIFF: Record<Lang, RegExp[]> = {
  es: [/^(?:(?:que|cual es la|cuanta|cuanta es la|la) )?diferencia (?:de (?:hora|horas|horario|tiempo)|horaria)(?: (?:hay|existe|es))?(?: (?:entre|de|con))? (.+?) (?:y|a|con) (.+)$/, /^cuantas horas (?:de diferencia )?(?:hay|son|existen)(?: de diferencia)? (?:entre|de) (.+?) (?:y|a) (.+)$/],
  en: [/^(?:whats |what is |how much is )?(?:the )?(?:time difference|difference in time|hour difference) (?:between|from) (.+?) (?:and|to) (.+)$/, /^how many hours (?:apart are|difference(?: is there)? between|are there between|between) (.+?) and (.+)$/],
  pt: [/^(?:qual (?:e )?)?(?:a )?diferenca (?:de (?:hora|horas|horario|fuso)(?: horario)?|horaria)(?: ha)?(?: entre| de) (.+?) (?:e|para|a) (.+)$/, /^quantas horas (?:de diferenca )?(?:ha|tem|sao)(?: de diferenca)? entre (.+?) e (.+)$/],
};
const TIME_DIFF_HERE: Record<Lang, RegExp[]> = {
  es: [/^(?:(?:que|cual es la|cuanta|la) )?diferencia (?:de (?:hora|horas|horario)|horaria)(?: (?:hay|tengo|tenemos))? con (.+)$/, /^cuantas horas (?:de diferencia )?(?:hay|tengo|tenemos)(?: de diferencia)? con (.+)$/, /^cuantas horas (?:mas|menos) (?:son|hay|tienen) en (.+)$/],
  en: [/^(?:whats |what is )?(?:the )?time difference (?:with|to) (.+)$/, /^how many hours (?:ahead|behind) is (.+)$/],
  pt: [/^(?:qual (?:e )?)?(?:a )?diferenca de (?:hora|horas|horario|fuso)(?: horario)? com (.+)$/, /^quantas horas a (?:mais|menos) (?:sao|tem) em (.+)$/],
};
/** «Si en Madrid son las 5 de la tarde, ¿qué hora es en Nueva York?» */
const CONVERT_CLOCK: Record<Lang, RegExp[]> = {
  es: [/^(?:si|cuando) (?:en )?(.+?) (?:son|es) (?:las?|la) (.+?),? (?:que hora|a que hora) (?:es|son|sera) (?:en )?(.+)$/, /^(?:las|la) (.+?) (?:en|de|hora de) (.+?),? (?:que hora|a que hora) (?:es|son|sera|corresponde) (?:en |a )?(.+)$/],
  en: [/^(?:if|when) its (.+?) in (.+?),? what time is it in (.+)$/, /^(.+?) in (.+?) is what time in (.+)$/, /^(?:if|when) its (.+?) (here),? what time is it in (.+)$/, /^(.+?) (here) is what time in (.+)$/],
  pt: [/^(?:se|quando) (?:em |no |na )?(.+?) (?:sao|e) (?:as )?(.+?),? que horas? (?:sao|e) (?:em |no |na )?(.+)$/],
};
const SUN: Record<Lang, Array<{ re: RegExp; what: "rise" | "set" }>> = {
  es: [
    { re: /^(?:a que hora|cuando|hora de(?:l| la)?) ?(?:va a |se )?(?:sale|salir|salida|amanece|amanecer|amanecera|alba)(?: (?:el|del) sol)?((?: (?:hoy|manana))?)(?: en (.+?))?((?: (?:hoy|manana))?)$/, what: "rise" },
    { re: /^(?:a que hora|cuando|hora de(?:l| la)?) ?(?:va a |se )?(?:se )?(?:pone|oculta|mete|esconde|puesta|anochece|anochecer|atardece|atardecer|oscurece|oscurecer|hace de noche|ocaso|ponerse|ocultarse|meterse)(?: (?:el|del) sol)?((?: (?:hoy|manana))?)(?: en (.+?))?((?: (?:hoy|manana))?)$/, what: "set" },
  ],
  en: [
    { re: /^(?:whats |what is )?(?:what time |when )?(?:is |does |will )?(?:the )?(?:sunrise|sun ?rise|sun come up|sun rise|dawn|it get light)(?: time)?((?: (?:today|tomorrow))?)(?: in (.+?))?((?: (?:today|tomorrow))?)$/, what: "rise" },
    { re: /^(?:whats |what is )?(?:what time |when )?(?:is |does |will )?(?:the )?(?:sunset|sun ?set|sun go down|sun set|dusk|it get dark)(?: time)?((?: (?:today|tomorrow|tonight))?)(?: in (.+?))?((?: (?:today|tomorrow|tonight))?)$/, what: "set" },
  ],
  pt: [
    { re: /^(?:a )?(?:que horas|quando)(?: o sol)? (?:nasce|amanhece|sai)(?: o sol)?((?: (?:hoje|amanha))?)(?: (?:em|no|na) (.+?))?((?: (?:hoje|amanha))?)$/, what: "rise" },
    { re: /^(?:a )?(?:que horas|quando)(?: o sol)? (?:se poe|poe|anoitece|escurece)(?: o sol)?((?: (?:hoje|amanha))?)(?: (?:em|no|na) (.+?))?((?: (?:hoje|amanha))?)$/, what: "set" },
  ],
};
const MOON_NOW: Record<Lang, RegExp> = {
  es: /^(?:(?:en )?(?:que|cual es la) fase(?: de la luna| lunar)?(?: (?:hay|esta|es|tenemos|toca|tiene|lleva|se encuentra))?(?: la luna)?|como (?:esta|se ve|va) la luna|(?:la )?fase (?:de la luna|lunar)|que luna (?:hay|es|tenemos|toca|tiene))(?: (?:hoy|esta noche|ahora))?$/,
  en: /^(?:(?:whats|what is|what) (?:the )?(?:current )?(?:moon phase|phase of the moon|phase is the moon(?: in)?|moon(?: is it| like| today| tonight))|moon phase|phase of the moon|(?:hows|how does|how is) the moon(?: look(?:ing)?)?)(?: (?:today|tonight|now|right now))?$/,
  pt: /^(?:(?:qual (?:e )?a|em que|que) fase(?: da lua| lunar)?(?: (?:esta|e|tem|se encontra))?(?: a lua)?(?: (?:esta|e|tem|se encontra))?|como (?:esta|se ve) a lua|(?:a )?fase da lua|que lua (?:e|tem))(?: (?:hoje|esta noite|agora))?$/,
};
/** «¿Hay luna llena hoy?»: un sí o un no, y cómo está. */
const MOON_IS: Record<Lang, RegExp> = {
  es: /^(?:(?:hoy|esta noche) )?(?:hay|es|tenemos|toca|habra|va a haber) (?:la )?(luna llena|luna nueva)(?: (?:hoy|esta noche|ahora))?$/,
  en: /^(?:(?:is|will) (?:there|it|tonight|today)(?: be)?|do we have) (?:an? |the )?(full moon|new moon)(?: (?:today|tonight|now))?$/,
  pt: /^(?:(?:hoje|esta noite) )?(?:tem|ha|e|temos|teremos|vai ter) (?:a )?(lua cheia|lua nova)(?: (?:hoje|esta noite|agora))?$/,
};
const MOON_NEXT: Record<Lang, RegExp> = {
  es: /^(?:(?:cuando|que dia) (?:es|sera|hay|habra|toca|cae) )?(?:la |el )?(?:proxim[ao] )?(luna llena|luna nueva|cuarto creciente|cuarto menguante)$/,
  en: /^(?:when(?: is|s| will be)? )?(?:the )?(?:next )?(full moon|new moon|first quarter(?: moon)?|last quarter(?: moon)?|third quarter(?: moon)?)$/,
  pt: /^(?:(?:quando|que dia) (?:e|sera|tem|cai) )?(?:a |o )?(?:proxim[ao] )?(lua cheia|lua nova|quarto crescente|quarto minguante)$/,
};
const CLOCK_CHANGE: Record<Lang, RegExp> = {
  es: /^(?:cuando|que dia|en que fecha) (?:es (?:el )?|sera (?:el )?|se |nos )?(?:proximo )?(?:cambi(?:a|o|an) (?:la hora|el horario|el reloj|de hora|de horario|los relojes)|(?:empieza|comienza|inicia|termina|acaba|entra) (?:el )?(?:horario de (?:verano|invierno)|nuevo horario)|(?:adelanta|atrasa)n? (?:la hora|el reloj|los relojes))(?: este ano)?$/,
  en: /^(?:when (?:do|does|is|will|are) (?:the |we )?(?:next )?(?:clocks?|time|clock)?(?: ?change)?(?: change| going to change| go (?:forward|back|ahead)| spring forward| fall back)?(?: daylight savings?(?: time)?)?(?: start| end| begin| over)?|when (?:does|is|will) daylight savings?(?: time)?(?: (?:start|end|begin|over))?)(?: this year)?$/,
  pt: /^(?:quando|que dia) (?:e (?:a )?|sera (?:a )?)?(?:muda(?:nca)? (?:a |de |o )?(?:hora|horario|relogio)|(?:comeca|termina|acaba) o horario de (?:verao|inverno))(?: este ano)?$/,
};

const ASK_ES = "(?:(?:me )?(?:cuentas?|cuentame|dime|di|dame|echame|sabes|recitame|recita|leeme|lee|ponme|pon|haz|hazme|quiero(?: (?:oir|escuchar|leer))?|escribe|escribeme|inventa|tienes|conoces) )?";
const ASK_EN = "(?:(?:can you |could you )?(?:please )?(?:tell|give|read|write|do|share|show|know|hear)?(?: me)? ?(?:do you (?:know|have) )?(?:i want (?:to hear )?)?)?";
const ASK_PT = "(?:(?:me )?(?:conta|conte|diga|diz|de|fala|fale|recite|leia|le|quero(?: ouvir| ler)?|escreva|escreve|invente|sabe|tem|conhece)(?: me)?(?: pra mim)? )?";
const TALK: Record<Lang, Array<{ re: RegExp; kind: TalkKind }>> = {
  es: [
    { re: new RegExp(`^(?:${ASK_ES}(?:un |otro |algun |el |algunos |mas |unos )?(?:buen )?chistes?(?: (?:bueno|corto|mas|malo|nuevo|gracioso|para ninos|de papa|por favor))*|hazme reir|dime algo (?:gracioso|chistoso|divertido))$`), kind: "joke" },
    { re: new RegExp(`^${ASK_ES}(?:un |otro |algun |una |otra |alguna |mas )?(?:dato|datos|dato curioso|datos curiosos|curiosidad|curiosidades|algo (?:curioso|interesante|que no sepa)|dato interesante|sabias que)(?: (?:del dia|mas))?$`), kind: "fact" },
    { re: new RegExp(`^${ASK_ES}(?:una |otra |alguna |mas )?(?:adivinanzas?|acertijos?|un acertijo)(?: (?:facil|dificil|corta|mas|para ninos))*$`), kind: "riddle" },
    { re: new RegExp(`^${ASK_ES}(?:un |otro |algun )?trabalenguas(?: (?:corto|dificil|facil))?$`), kind: "twister" },
    { re: new RegExp(`^${ASK_ES}(?:un |otro |algun )?(?:poema|poesia|verso|una poesia)(?: (?:corto|bonito))*$`), kind: "poem" },
    { re: new RegExp(`^${ASK_ES}(?:un |otro |algun |una |otra )?(?:cuento|historia|cuentito)(?: (?:corto|corta|bonito|bonita|infantil))*(?: para (?:dormir|ninos|ninas|mis? hij[oa]s?|antes de dormir|los ninos))?$`), kind: "story" },
  ],
  en: [
    { re: new RegExp(`^(?:${ASK_EN}(?:an? |another |some |any |one more |more )?(?:good |funny |dad |short |bad |clean )*jokes?(?: for kids)?|make me laugh|say something funny)$`), kind: "joke" },
    { re: new RegExp(`^${ASK_EN}(?:an? |another |some |any |one more |more )?(?:(?:fun|random|interesting|cool) )*(?:facts?|trivia|something (?:interesting|i dont know))(?: of the day)?$`), kind: "fact" },
    { re: new RegExp(`^${ASK_EN}(?:an? |another |some |one more )?(?:easy |hard |good )?(?:riddles?|brain teasers?)(?: for kids)?$`), kind: "riddle" },
    { re: new RegExp(`^${ASK_EN}(?:an? |another |one more )?(?:hard |easy )?tongue ?twisters?$`), kind: "twister" },
    { re: new RegExp(`^${ASK_EN}(?:an? |another |some |one more )?(?:short |nice )?(?:poem|poetry|verse)$`), kind: "poem" },
    { re: new RegExp(`^${ASK_EN}(?:an? |another |one more )?(?:short |bedtime |good )*(?:story|tale|bedtime story)(?: for (?:kids|children|my (?:kids?|son|daughter)|bed ?time))?$`), kind: "story" },
  ],
  pt: [
    { re: new RegExp(`^(?:${ASK_PT}(?:uma |outra |alguma |mais uma |umas )?(?:boa )?piadas?(?: (?:boa|curta|ruim|para criancas|de pai|nova))*|me faca rir|me faz rir)$`), kind: "joke" },
    { re: new RegExp(`^${ASK_PT}(?:uma |outra |um |outro |alguma |mais uma )?(?:curiosidades?|fato curioso|dado curioso|algo (?:curioso|interessante))(?: do dia)?$`), kind: "fact" },
    { re: new RegExp(`^${ASK_PT}(?:uma |outra |um |outro |mais uma )?(?:adivinhas?|adivinhacao|charadas?|enigma)(?: (?:facil|dificil|para criancas))*$`), kind: "riddle" },
    { re: new RegExp(`^${ASK_PT}(?:um |outro |mais um )?trava[- ]?linguas?(?: (?:curto|dificil|facil))?$`), kind: "twister" },
    { re: new RegExp(`^${ASK_PT}(?:um |outro |mais um |uma )?(?:poema|poesia|verso)(?: (?:curto|bonito))*$`), kind: "poem" },
    { re: new RegExp(`^${ASK_PT}(?:uma |outra |um |mais uma )?(?:historia|historinha|conto)(?: (?:curta|curto|bonita|infantil))*(?: para (?:dormir|criancas|meus? filh[oa]s?))?$`), kind: "story" },
  ],
};
/** «Otro», «otra más»: repite la clase de lo último que se dio, durante cinco minutos. */
const AGAIN: Record<Lang, RegExp> = {
  es: /^(?:otr[oa](?: mas| vez)?|uno mas|una mas|dame otr[oa]|cuentame otr[oa]|dime otr[oa]|mas)$/,
  en: /^(?:another(?: one)?|one more|again|more|tell me another(?: one)?|give me another(?: one)?)$/,
  pt: /^(?:outr[oa](?: mais)?|mais um[a]?|conte outr[oa]|conta outr[oa]|mais)$/,
};
let last: { kind: TalkKind; at: number } | null = null;

const TOMORROW = /manana|tomorrow|amanha/;
const MIDDAY: Record<string, 0 | 1 | 2 | 3> = {
  "luna nueva": 0, "new moon": 0, "lua nova": 0,
  "cuarto creciente": 1, "first quarter": 1, "first quarter moon": 1, "quarto crescente": 1,
  "luna llena": 2, "full moon": 2, "lua cheia": 2,
  "cuarto menguante": 3, "last quarter": 3, "last quarter moon": 3, "third quarter": 3, "third quarter moon": 3, "quarto minguante": 3,
};

function zoneFamily(t: string, ctx: InstantCtx, l: Lang): { kind: string; text: string } | null {
  for (const re of TIME_DIFF[l]) {
    const m = re.exec(t);
    const text = m && timeDifference(m[1], m[2], ctx, l);
    if (text) return { kind: "timeDifference", text };
  }
  for (const re of TIME_DIFF_HERE[l]) {
    const m = re.exec(t);
    const text = m && timeDifference(tr(l, "aqui", "here", "aqui"), m[1], ctx, l);
    if (text) return { kind: "timeDifference", text };
  }
  for (const [i, re] of CONVERT_CLOCK[l].entries()) {
    const m = re.exec(t);
    if (!m) continue;
    const [place, at, where] = i === 0 && l !== "en" ? [m[1], m[2], m[3]] : [m[2], m[1], m[3]];
    const text = convertClock(place, at, where, ctx, l);
    if (text) return { kind: "timeConvert", text };
  }
  for (const re of TIME_IN[l]) {
    const m = re.exec(t);
    if (!m) continue;
    const text = timeInPlace(m[1], ctx, l);
    if (text) return { kind: "timeInPlace", text };
  }
  return null;
}

const HERE = /^(?:aqui|aca|here|mi ciudad|mi pais)$/;
function convertClock(a: string, at: string, b: string, ctx: InstantCtx, l: Lang): string | null {
  if (!ctx.offset) return null;
  const zone = (x: string) => (HERE.test(x.trim()) ? (ctx.zone ? { zone: ctx.zone, name: "" } : null) : (() => {
    const p = findMany(x)?.places[0] ?? findPlace(x);
    return p ? { zone: p.zone, name: p.name[l] } : null;
  })());
  const A = zone(a);
  const B = zone(b);
  const min = readClock(at.replace(/^(?:las|la|as) /, ""), new Date(2026, 0, 1, 0, 0));
  if (!A || !B || min === null) return null;
  const t = ctx.now.getTime();
  const oa = ctx.offset(A.zone, t);
  const ob = ctx.offset(B.zone, t);
  if (oa === null || ob === null) return null;
  const raw = min + ob - oa;
  const out = ((raw % 1440) + 1440) % 1440;
  const shift = raw >= 1440 ? tr(l, " del día siguiente", " the next day", " do dia seguinte") : raw < 0 ? tr(l, " del día anterior", " the day before", " do dia anterior") : "";
  const inA = A.name ? tr(l, `en ${A.name}`, `in ${A.name}`, `em ${A.name}`) : tr(l, "aquí", "here", "aqui");
  const inB = B.name ? tr(l, `en ${B.name}`, `in ${B.name}`, `em ${B.name}`) : tr(l, "aquí", "here", "aqui");
  const one = Math.floor(out / 60) === 1 || (Math.floor(out / 60) === 13 && l === "en");
  return tr(l, `Cuando ${inA} son las ${clockText(min, l)}, ${inB} ${one ? "es la" : "son las"} ${clockText(out, l)}${shift}.`, `When it's ${clockText(min, l)} ${inA}, it's ${clockText(out, l)}${shift} ${inB}.`, `Quando ${inA} são ${clockText(min, l)}, ${inB} ${one ? "é" : "são"} ${clockText(out, l)}${shift}.`);
}

function skyFamily(t: string, ctx: InstantCtx, l: Lang): { kind: string; text: string } | null {
  for (const { re, what } of SUN[l]) {
    const m = re.exec(t);
    if (!m) continue;
    const text = sunAnswer(what, m[2] ?? null, TOMORROW.test(`${m[1]}${m[3]}`), ctx, l);
    if (text) return { kind: "sun", text };
  }
  if (MOON_NOW[l].test(t)) return { kind: "moon", text: moonAnswer(ctx, l) };
  const isIt = MOON_IS[l].exec(t);
  if (isIt) return { kind: "moon", text: moonIsAnswer(MIDDAY[isIt[1]], ctx, l) };
  const next = MOON_NEXT[l].exec(t);
  if (next) return { kind: "moonPhase", text: phaseAnswer(MIDDAY[next[1]], ctx, l) };
  if (CLOCK_CHANGE[l].test(t)) {
    const text = clockChangeAnswer(ctx, l);
    if (text) return { kind: "clockChange", text };
  }
  return null;
}

/** «2 mas 2» → «2 + 2»: la cuenta, con sus signos. */
const signs = (x: string): string =>
  x
    .replace(/ (?:(?:dividid[oa]|divided) (?:por|entre|by)|entre|over|\/) /g, " ÷ ")
    .replace(/ (?:(?:multiplicad[oa]|multiplied) (?:por|by)|por|times|vezes|x|\*) /g, " × ")
    .replace(/ (?:mas|plus|mais) /g, " + ")
    .replace(/ (?:menos|minus) /g, " − ");

function inLang(p: string, raw: string, ctx: InstantCtx, l: Lang): InstantHit | null {
  const s = strip(l === "en" ? unhyphenNumbers(p) : p, l);
  if (!s) return null;
  // «por ciento» antes que los números: «ciento» también es 100.
  const digits = wordsToDigits(s.replace(/ ?\b(?:por ciento|por cento|percent)\b/g, " %"), l).replace(/(\d) %/g, "$1%");
  const sums = digits.replace(CURRENCY, " ").replace(/\s+/g, " ").replace(/\s+([,.;:])/g, "$1").trim();
  const hit = (kind: string, text: string): InstantHit => ({ kind, lang: l, text });

  for (const r of DATE_RULES) {
    for (const re of r.re[l] ?? []) {
      const m = re.exec(s) ?? (digits !== s ? re.exec(digits) : null);
      const text = m && r.run(m, ctx, l);
      if (text) return hit(r.kind, text);
    }
  }
  const place = zoneFamily(s, ctx, l) ?? skyFamily(s, ctx, l);
  if (place) return hit(place.kind, place.text);

  const apart = between(raw, l, commaStyle(raw, l, ctx.region));
  if (apart) return { kind: "between", lang: apart.lang, text: apart.text };

  const tip = tipAnswer(digits, raw, l);
  if (tip) return hit("tip", tip);
  for (const r of MATH_RULES) {
    for (const re of r.re[l] ?? []) {
      const m = re.exec(sums);
      const text = m && r.run(m, l, raw, ctx);
      if (text) return hit(r.kind, text);
    }
  }
  const less = discountAnswer(digits, raw, l);
  if (less) return hit("discount", less);
  const units = unitsAnswer(digits, raw, ctx, l);
  if (units) return hit("units", units);

  // Una cuenta con los números escritos con letra («mil doscientos entre
  // tres») o con la unidad en medio («1500 al mes por 12»).
  const bare = sums.replace(/\b(?:al mes|al ano|a la semana|al dia|por mes|por semana|mensuales|a month|a week|a year|a day|por ano|por dia|mensais)\b/g, " ").replace(/\s+/g, " ").trim().replace(/^(?:whats|what is|how much is) /, "");
  if (bare !== s && /\d/.test(bare)) {
    const c = extractCalcAction(bare);
    // «cuántos dólares son 500 pesos» solo trae un número y sale él mismo: no es una cuenta.
    const said = c?.expression.match(/\d+(?:[.,]\d+)*/g) ?? [];
    if (c && Number.isFinite(c.result) && (said.length > 1 || readNumber(said[0] ?? "") !== c.result)) return hit("calcWords", `${signs(c.expression)} = ${show(c.result, commaStyle(raw, l, ctx.region), 6)}`);
  }
  const verbs = conjugateAnswer(s, l);
  if (verbs) return hit("conjugate", verbs);
  const fact = atlasAnswer(s, l) ?? knownAnswer(s, l) ?? whyAnswer(s, l);
  if (fact) return hit(fact.kind, fact.text);
  const live = liveAnswer(s, l);
  if (live) return hit(`live:${live.kind}`, live.text);
  const about = aboutAnswer(s, l);
  if (about) return hit(`about:${about.kind}`, about.text);
  for (const { re, kind } of TALK[l]) {
    if (!re.test(s)) continue;
    last = { kind, at: ctx.now.getTime() };
    return hit(kind, talkAnswer(kind, ctx, l));
  }
  if (last && ctx.now.getTime() - last.at < 5 * 60_000 && AGAIN[l].test(s)) {
    last = { kind: last.kind, at: ctx.now.getTime() };
    return hit(last.kind, talkAnswer(last.kind, ctx, l));
  }
  return null;
}

/** La respuesta exacta a una pregunta de todos los días, o null si no es de aquí. */
export function instantAnswer(raw: string, ctx: InstantCtx): InstantHit | null {
  const hit = find(raw, ctx);
  if (hit) return { ...hit, text: singularOne(hit.text) };
  // Lo que la persona contó, o el mensaje que ya dictó: va tal como quedó.
  const said = toldAnswer(raw, ctx.uiLang);
  if (said) return said;
  // «Why is the sky blue? Answer in two sentences.»: la coletilla de largo
  // tapaba la respuesta escrita. Se busca sin ella y se respeta lo pedido.
  // Lo mismo con el verbo delante: «explícame por qué el cielo es azul».
  const ask = splitLengthAsk(raw);
  const why = (ask?.rest ?? raw ?? "").replace(EXPLAIN_WHY, "");
  if (why === raw) return null;
  const bare = find(why, ctx) ?? (ask && find(ask.rest, ctx));
  if (!bare) return null;
  const text = singularOne(bare.text);
  return { ...bare, text: ask ? firstSentences(text, ask.sentences) : text };
}

const EXPLAIN_WHY =
  /^[¿¡\s]*(?:(?:por favor|please)[,\s]+)?(?:expl[ií]ca(?:me)?|dime|cu[eé]ntame|explain(?: to me)?|tell me|(?:me )?(?:explica|explique|diz|diga))\s+(?=(?:por\s?qu[eéê]|why)(?![\p{L}]))/iu;

function find(raw: string, ctx: InstantCtx): InstantHit | null {
  const text = (raw ?? "").trim();
  if (!text || text.length > MAX || text.includes("\n")) return null;
  const p = plain(text);
  if (!p) return null;
  // Primero el idioma de la app; si la frase no es de ese idioma, los otros.
  for (const l of [ctx.uiLang, ...LANGS.filter((x) => x !== ctx.uiLang)]) {
    const h = inLang(p, text, ctx, l);
    if (h) return h;
  }
  const kcal = caloriesAnswer(text, ctx.uiLang);
  if (kcal) return { kind: "calories", lang: kcal.lang, text: kcal.text };
  const said = phraseAnswer(text, ctx.uiLang);
  if (said) return { kind: "phrase", lang: said.lang, text: said.text };
  // La respuesta a una adivinanza va al final: «una curiosidad» es pedir otra cosa.
  const guess = riddleReply(p, ctx.now);
  if (guess) return { kind: "riddleReply", lang: guess.lang, text: guess.text };
  return null;
}

/** Para las pruebas y al borrar todo: olvida la adivinanza abierta y lo último que se contó. */
export function resetInstant(): void {
  last = null;
}
