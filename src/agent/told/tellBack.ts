/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * tellBack.ts: lo que la persona cuenta de sí misma, dicho a ella.
 *
 * «Mañana voy a visitar a mi padrino» → «Mañana vas a visitar a tu padrino».
 * Es donde más tropezaban los modelos pequeños: contestaban «mi padrino», como
 * si fuera el suyo. Aquí se hace con los verbos de src/lang.
 *
 * secondPerson.ts cambia un recuerdo suelto. Esto le añade lo que lleva una
 * frase contada: «mañana», «ayer», «el lunes» delante; «mi hermana y yo»; y el
 * encargo, «me pidió que lo recoja» → «te pidió que lo recojas».
 *
 * Si queda una parte que no se sabe cambiar, null.
 */
import { conjugate, readVerb } from "../../lang/persons";
import { toSecondPerson, type PersonLang } from "../loop/secondPerson";

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const low = (s: string): string => (/^(?:\p{Lu}\p{Lu}|\p{Lu}\p{Ll}+\s+\p{Lu})/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

const DAY_ES = "lunes|martes|miércoles|miercoles|jueves|viernes|sábado|sabado|domingo";
const WHEN_ES = new RegExp(
  `^((?:mañana|ayer|hoy|anoche|anteayer|antier|ahora|ahorita|esta (?:mañana|tarde|noche|semana)|este (?:mes|año|lunes|fin de semana|${DAY_ES})|el (?:${DAY_ES}|otro día|mes pasado|año pasado|próximo mes)(?: pasado| que viene| próximo)?|la semana (?:pasada|que viene|próxima)|hace (?:\\p{L}+|\\d+) (?:días?|semanas?|mes(?:es)?|años?|horas?|minutos?|rato)|en (?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)|de (?:niñ[oa]|chic[oa]|joven)|todos los (?:días|${DAY_ES}|años)|a veces|siempre|casi siempre|últimamente|al final|de repente|por fin|cuando era niñ[oa])(?: por la (?:mañana|tarde|noche)| en la (?:mañana|tarde|noche)| temprano| a las \\S+)?),?\\s+(.+)$`,
  "isu",
);

const WHEN_EN = /^((?:yesterday|today|tomorrow|tonight|last (?:night|week|month|year)|this (?:morning|afternoon|week|month|year)|next (?:week|month|year)|on (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:a|two|three|\d+) (?:days?|weeks?|months?|years?) ago),?)\s+(.+)$/isu;
const WHEN_PT = /^((?:amanhã|ontem|hoje|anteontem|agora|esta (?:manhã|tarde|noite|semana)|este (?:mês|ano)|n[ao] (?:segunda|terça|quarta|quinta|sexta|sábado|domingo)(?:-feira)?|(?:semana|mês|ano) passad[oa]|(?:na )?semana que vem|há (?:\p{L}+|\d+) (?:dias?|semanas?|meses|anos?)),?)\s+(.+)$/isu;

/** Inglés y portugués: secondPerson.ts y el «mañana» de delante. */
function other(sentence: string, lang: "en" | "pt"): string | null {
  const s = sentence.trim();
  const at = (lang === "en" ? WHEN_EN : WHEN_PT).exec(s);
  const out = toSecondPerson(at ? at[2]! : s, lang)?.replace(/\.$/, "");
  if (!out || (lang === "pt" && /(?<!\p{L})(?:vou|sou|estou|tenho|mim|meus?|minhas?)(?!\p{L})/iu.test(out)) || (lang === "en" && /(?<!\p{L})(?:I|my|me|mine)(?!\p{L})/u.test(out))) return null;
  return at ? `${cap(at[1]!)} ${lang === "en" ? out.replace(/^You/, "you") : low(out)}` : out;
}

/** «me pidió que lo recoja», «me dijo que no cerrara»: el encargo es para quien lo cuenta. */
const ASKED_ES = /(?<!\p{L})(te\s+(?:ha\s+|había\s+)?(?:pid\p{L}+|dij\p{L}+|dice[ns]?|dicho|mand\p{L}+|orden\p{L}+|rog\p{L}+|rueg\p{L}+|recomend\p{L}+|recomiend\p{L}+|aconsej\p{L}+|exig\p{L}+|suplic\p{L}+|suger\p{L}+|sugir\p{L}+|sugier\p{L}+|advirti\p{L}+|insisti\p{L}+)(?:\s+(?:hoy|ayer|anoche|siempre))?\s+que\s+(?:no\s+|ya\s+no\s+|nunca\s+)?)((?:(?:se|me|te|nos|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})/giu;

function asked(t: string): string {
  return t.replace(ASKED_ES, (all, head: string, clitics: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 0 && (x.tense === "subj" || x.tense === "subjImpf"));
    // «te dijo que te llame»: quien llama puede ser cualquiera; se deja.
    return f && !/(?:^|\s)te\s/iu.test(clitics) ? `${head}${clitics}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });
}

/** Queda un verbo que solo puede ser «yo». */
const loose = (t: string): boolean => (t.match(/(?<!\p{L})\p{Ll}+(?!\p{L})/gu) ?? []).some((w) => w.length > 2 && !/^(?:como|sal|ven|para|vino)$/u.test(w) && readVerb(w, "es").length > 0 && readVerb(w, "es").every((f) => f.person === 0));
const PLURAL_TENSES = new Set(["pres", "pret", "impf", "fut", "cond"]);
/** «Mi mamá quiere que vaya»: si no dice quién, es quien lo cuenta. */
const WANTS_ES = /^((?:tus?\s+\p{L}+(?:\s+\p{Lu}\p{Ll}+)?|\p{Lu}\p{Ll}+)\s+(?:no\s+)?(?:quiere|quieren|quería|querían|necesita|necesitan|prefiere|prefieren|espera|esperan|insiste en|insisten en)\s+que\s+(?:no\s+|ya\s+no\s+)?)((?:(?:se|me|nos|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})/iu;
const wanted = (t: string): string =>
  t.replace(WANTS_ES, (all, head: string, clitics: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 0 && (x.tense === "subj" || x.tense === "subjImpf"));
    return f ? `${head}${clitics}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });

/** «vivimos» y «compramos» son presente y pasado. Con «ayer» es pasado; con «cada mañana», presente; sin pista, según el verbo. */
const LONG_AGO = /(?<!\p{L})(?:ayer|anoche|anteayer|antier|pasad[oa]s?|hace\s+(?:un|una|dos|tres|\p{L}+|\d+)\s+\p{L}+|en\s+(?:19|20)\d\d|cuando)(?!\p{L})/iu;
const USUALLY = /(?<!\p{L})(?:cada|todos los|todas las|siempre|nunca|a veces|los\s+(?:lunes|martes|miércoles|jueves|viernes|sábados|domingos|fines)|desde|ahora|hoy en día|por la (?:mañana|tarde|noche)s?|junt[oa]s\s+los)(?!\p{L})/iu;
const LASTING = new Set("vivir trabajar estudiar cuidar dormir hablar usar llevar jugar necesitar ocupar esperar amar odiar extrañar desear gustar pagar rentar compartir ayudar".split(" "));
function pastNow(whole: string, inf: string): "pres" | "pret" {
  if (USUALLY.test(whole)) return "pres";
  if (LONG_AGO.test(whole)) return "pret";
  if ((whole.match(/\p{Ll}+/gu) ?? []).some((w) => { const f = readVerb(w, "es"); return f.length > 0 && f.every((x) => x.tense === "pret"); })) return "pret";
  return LASTING.has(inf) ? "pres" : "pret";
}

/** «mi hermana y yo compramos» → «tu hermana y tú compraron»; «nosotros llegamos» → «ustedes llegaron». */
function together(s: string): string | null {
  const m = /^(?:([Nn]osotr[oa]s)|([Mm]is?\s+\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?|\p{Lu}\p{Ll}+)\s+y\s+yo)\s+/u.exec(s);
  // «Ganamos el partido», «no fuimos con mi tía»: nosotros sin decirlo.
  const bare = m ? null : /^((?:(?:no|ya|ya no|nunca|siempre|también)\s+)?(?:(?:nos|se|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})/iu.exec(s);
  // «Nos robaron el carro» también es de los dos.
  if (!m && !(bare && (/^nos\s/iu.test(bare[1]!) && readVerb(bare[2]!, "es").some((x) => x.person === 2 || x.person === 5))) && !(bare && readVerb(bare[2]!, "es").some((x) => x.person === 3 && PLURAL_TENSES.has(x.tense)))) return null;
  const lead = m ? s.slice(m[0].length) : s.charAt(0).toLowerCase() + s.slice(1);
  /** Los verbos que eran de «nosotros»: ahí «nos» es «se». */
  const ours = new Set<string>();
  const rest = lead.replace(/(?<!\p{L})\p{Ll}+(?!\p{L})/gu, (w) => {
    const f = readVerb(w, "es").filter((x) => PLURAL_TENSES.has(x.tense) && x.person === 3);
    if (f.length === 0) return w;
    const pick = f.find((x) => f.length > 1 && x.tense === pastNow(s, x.inf)) ?? f[0]!;
    const to = conjugate(pick.inf, pick.tense, 5, "es");
    ours.add(to);
    return to;
  }).replace(/(?<!\p{L})nos(?=\s+(?:(?:lo|la|los|las)\s+)?(\p{L}+))/giu, (_m, v: string) => (readVerb(v, "es").some((x) => x.person === 5) && readVerb(v, "es").length > 0 && ours.has(v.toLowerCase()) ? "se" : "les")).replace(/(?<!\p{L})nuestr([oa]s?)(?!\p{L})/giu, (_m, e: string) => (e.endsWith("s") ? "sus" : "su"))
    .replace(/(?<!\p{L})mis(?!\p{L})/giu, "tus").replace(/(?<!\p{L})mi(?!\p{L})/giu, "tu").replace(/(?<!\p{L})me(?!\p{L})/giu, "te");
  if (/(?<!\p{L})(?:yo|m[ií]|conmigo|nosotr[oa]s)(?!\p{L})/iu.test(rest) || loose(rest)) return null;
  if (!m) return rest;
  const who = m[1] ? "ustedes" : `${m[2]!.replace(/^mis/iu, "tus").replace(/^mi(?=\s)/iu, "tu")} y tú`;
  return `${who} ${rest}`;
}

/** «Vienen mis suegros a mi casa»: el verbo va delante de quien lo hace. */
function verbFirst(body: string): string | null {
  const v = /^(?:(?:no|ya|se|le|les|lo|la)\s+)*(\p{L}+)/iu.exec(body)?.[1];
  const f = v ? readVerb(v, "es") : [];
  if (f.length === 0 || f.some((x) => x.person === 0) || !f.some((x) => x.person === 2 || x.person === 5)) return null;
  return toSecondPerson(`Ana ${low(body)}`, "es")?.replace(/^Ana /, "") ?? null;
}

function spanish(sentence: string): string | null {
  const s = sentence.trim().replace(/^(?:pues|bueno|oye|mira|y|es que|resulta que|fíjate que),?\s+/iu, "");
  const at = WHEN_ES.exec(s);
  const body = at ? at[2]! : s;
  const plural = together(body);
  // «más joven que yo», «y yo tampoco», «nací en Cuba pero vivo en Tucson».
  const eased = body
    .replace(/(?<!\p{L})(que|como|menos|y|e|pero|ni)\s+yo(?=$|[.,;]|\s+(?:no|sí|también|tampoco)(?:$|[.,;])|\s+(?:el\s+(?:\d|lunes|martes|miércoles|jueves|viernes|sábado|domingo)|en\s|a\s|de\s|con\s|un\s|una\s))/giu, "$1 tú")
    // «tenía 100, gasté 35»: la coma también empieza otra parte.
    .replace(/(?<=\p{L}|\d),\s+(?=(?:(?:no|ya|me|se|le|les|lo|la|los|las)\s+){0,3}(\p{L}+))/giu, (all, v: string) => (readVerb(v, "es").some((f) => f.person === 0 && PLURAL_TENSES.has(f.tense)) && !/^(?:como|nada|para|sobre|entre)$/iu.test(v) ? "\u0002 y " : all))
    .replace(/(?<=(?:\s(?:y|pero|donde|e)|,)\s+(?:ahora\s+|ya\s+|ya\s+no\s+|no\s+)?)vivo(?=\s+(?:en|con|sol[oa]|cerca|lejos)(?!\p{L}))/giu, "vives")
    // «vivo en Tucson y trabajo en Nogales»; «busco casa y trabajo», no.
    .replace(/(?<=(?:(?<!\p{L})(?:en|con|de|a|por|para)\s+(?:\p{L}+\s+)?\p{L}+|[,\d])\s+(?:y|pero)\s+(?:no\s+|ya\s+no\s+|también\s+)?)(trabajo|estudio|juego|practico|gano|llevo|pago|toco)(?=\s+(?:en|con|de|por|para|a|como|un|una|el|la|los|las|mucho|poco|muy|\d+)(?!\p{L}))/giu, (w) => conjugate(readVerb(w, "es").find((f) => f.person === 0)!.inf, "pres", 1, "es"));
  let out = plural ?? toSecondPerson(eased, "es") ?? verbFirst(eased);
  if (!out) return null;
  out = wanted(asked(out.replace(/[.\s]+$/, "").replace(/\u0002 y /gu, ", ")));
  if (!plural) {
    if (/(?<=(?:y|pero|e)\s+(?:no\s+)?)(?:trabajo|estudio|juego|practico|gano|llevo|pago|toco)(?!\p{L})/iu.test(out)) return null;
    // «fui con mi hermano y perdimos»: perdieron los dos.
    let unsure = false;
    out = out.replace(/(?<!\p{L})((?:el|la|los|las|mis|tus|sus|un|una|unos|unas)\s+)?(\p{Ll}+mos)(?!\p{L})/gu, (all, det: string | undefined, w: string) => {
      const f = readVerb(w, "es");
      if (det || f.length === 0 || f.some((x) => x.person !== 3)) return all;
      const pick = f.find((x) => x.tense === pastNow(eased, x.inf)) ?? f[0]!;
      if (pick.tense === "subj" || pick.tense === "subjImpf" || pick.tense === "imper") unsure = true;
      return conjugate(pick.inf, pick.tense, 5, "es");
    });
    // «le dije a mi mamá que no iba»: ¿quien lo cuenta o la mamá?
    if (/(?<!\p{L})les?\s+(?:dijiste|contaste|avisaste|prometiste|explicaste|escribiste)(?:\s+a(?:l)?\s+[^,;]{2,40}?)?\s+que\s+(?:(?:no|ya|ya no|también)\s+)?(?:(?:me|te|se|lo|la|le)\s+)*(\p{L}+)(?!\p{L})/iu.test(out)) {
      const v = /\s+que\s+(?:(?:no|ya|ya no|también)\s+)?(?:(?:me|te|se|lo|la|le)\s+)*(\p{L}+)(?!\p{L})/iu.exec(out)![1]!;
      const f = readVerb(v, "es");
      if (f.some((x) => x.person === 0) && f.some((x) => x.person === 2)) return null;
    }
    if (unsure || (/(?<!\p{L})(?:nos|nuestr[oa]s?)(?!\p{L})/iu.test(out))) return null;
  }
  // «y yo corregí» pierde el «yo»: sin «tú» no se sabe quién.
  if (!plural && /(?<!\p{L})(?:y|pero|e)\s+yo\s+/iu.test(eased)) {
    const v = /(?<!\p{L})(y|pero|e)\s+yo\s+((?:(?:no|ya|sí|también|se|me|te|lo|la|los|las|le|les)\s+){0,3})/iu.exec(eased)!;
    const kept = `${v[1]} ${v[2]!.replace(/(?<!\p{L})me(?!\p{L})/giu, "te")}`;
    const i = out.toLowerCase().indexOf(` ${kept.toLowerCase()}`, Math.max(0, v.index - 6));
    if (i >= 0) out = `${out.slice(0, i)} ${v[1]} tú ${out.slice(i + 2 + v[1]!.length)}`;
  }
  if (/^yo\s/iu.test(body) && /(?<!\p{L})(?:y|pero)\s/iu.test(body)) out = `tú ${low(out)}`;
  return cap(at ? `${at[1]} ${low(out)}` : out);
}

/** Dos o tres frases como mucho: lo que alguien cuenta antes de preguntar. */
export function tellBack(told: string, lang: PersonLang): string | null {
  const parts = told.trim().match(/[^.!;]+(?:[.!;]+(?=\s|$)|$)/gu)?.map((x) => x.trim()).filter(Boolean) ?? [];
  if (parts.length === 0 || parts.length > 3 || told.length > 320) return null;
  const out = parts.map((x) => {
    const line = x.replace(/[.!;\s]+$/, "");
    const said = lang === "es" ? spanish(line) : other(line, lang);
    return said ? `${said}.` : null;
  });
  return out.every(Boolean) ? out.join(" ") : null;
}
