/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * reader.ts: una frase sobre alguien, dicha a ese alguien.
 *
 * «Ya recogí a sus hijos y que están en mi casa», para el hermano que lo lee,
 * es «Ya recogí a tus hijos y están en mi casa». Lo usan los mensajes que NIDO
 * escribe (agent/told/message.ts) y los que manda (relay.ts).
 *
 * null cuando ese «su» o ese «él» podría ser de otra persona.
 */
import { attachEs, conjugate, readVerb, thirdToSecond, wishInf } from "./persons";

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const w = (re: string): RegExp => new RegExp(`(?<!\\p{L})(?:${re})(?!\\p{L})`, "iu");

export interface MessageAsk {
  /** A quién va, como lo dijo la persona: «mi jefe», «Ana». */
  to: string;
  /** Lo que hay que decirle, como lo dijo la persona. */
  content: string;
  /** Se pidió hablarle de usted. */
  usted: boolean;
  /** Contesta a lo que otro escribió: «lo» puede ser lo que pidió. */
  reply?: boolean;
}

/** A estas personas se les habla de usted. */
const FORMAL = w("jef[ea]|patr[oó]na?|doctora?|dra?|señora?|señorita|sra?|don|doña|profesora?|maestr[oa]|licenciad[oa]|abogad[oa]|caser[oa]|arrendadora?|due[ñn][oa]|director(?:a)?|client[ea]|gerente|supervisora?|técnic[oa]|plomer[oa]|electricista|dentista|seguro|banco|escuela|oficina|agente");
export const MANY = /^(?:mis|los|las|unos|unas|el grupo|la familia|tod[oa]s)(?!\p{L})/iu;
/** Alguien más dentro de la frase: ese «su» podría ser suyo. */
const SOMEONE = /(?<!\p{L})(?:mi|el|la|un|una|nuestr[oa]|mis|los|las)\s+(?:hij[oa]s?|herman[oa]s?|mam[aá]|madre|pap[aá]|padres?|espos[oa]|marido|mujer|novi[oa]|prim[oa]s?|t[ií][oa]s?|abuel[oa]s?|suegr[oa]s?|cuñad[oa]s?|sobrin[oa]s?|niet[oa]s?|amig[oa]s?|jef[ea]|vecin[oa]s?|compañer[oa]s?|doctora?|maestr[oa]|niñ[oa]s?|señora?|bebé|perr[oa]|gat[oa])(?!\p{L})|(?<=[\p{L},]\s)(?!(?:Dios|WhatsApp|Facebook|Navidad|Zoom|Internet|Gmail|Google)(?!\p{L}))\p{Lu}\p{Ll}+/u;
const HUMAN = /^(?:querer|amar|adorar|extrañar|echar|esperar|llamar|ver|recoger|visitar|invitar|acompañar|felicitar|necesitar|abrazar|buscar|perdonar|ayudar|admirar|cubrir|llevar|conocer|avisar|saludar|entender|recordar|besar|cuidar|apoyar)$/u;
/** De esos, los que también se hacen con una cosa: «lo necesito» puede ser el carro. */
const THING_TOO = /^(?:esperar|ver|recoger|necesitar|buscar|cubrir|llevar|conocer|entender|recordar|cuidar)$/u;
/** Lo que hace una persona, no una cosa: «me duele» se queda. */
const DEED = /^(?:prestar|llamar|dar|decir|regalar|mandar|enviar|pedir|contar|ayudar|invitar|contestar|responder|escribir|esperar|traer|llevar|devolver|pagar|deber|enseñar|comprar|dejar|cobrar|prometer|hablar|avisar|recomendar|explicar|cuidar|visitar|apoyar|perdonar|mentir|gritar|ofrecer)$/u;
const CHOSE = /^(?:comprar|pedir|dejar|olvidar|elegir|vender|mandar|enviar|traer|preparar|escribir|perder|hacer|encargar|recomendar|querer|guardar|prestar|regalar|pintar)$/u;
const FIRST = new Set(["pres", "pret", "fut", "impf", "cond"]);
const isFirst = (v: string): string | null => {
  const f = readVerb(v, "es");
  const mine = f.find((x) => x.person === 0 && FIRST.has(x.tense));
  return mine && !f.some((x) => x.person === 2 && FIRST.has(x.tense)) ? mine.inf : null;
};

/** La frase dicha a quien la lee, de tú. null si no queda claro. */
export function toReader(clause: string, usted: boolean, reply = false, before = "", someone = false): string | null {
  let t = clause.trim().replace(/[.\s]+$/, "");
  const own = t.replace(/(?<!\p{L})sus?\s+\p{L}+(?:\s+(?:y|e)\s+\p{L}+)?/giu, " · ");
  const theirs = /(?<!\p{L})(?:sus?|él|ella)(?!\p{L})/iu;
  // «Pedro perdió su cartera»: empieza por un nombre y su verbo.
  const lead = /^(\p{Lu}\p{Ll}+)\s+(?:(?:no|ya|se|me|le|lo|la)\s+)*(\p{L}+)/u.exec(t);
  if (lead && readVerb(lead[1]!, "es").length === 0 && !/^(?:Ya|No|Sí|Hoy|Ayer|Mañana|Que|Si|Yo|Me|Le|Se|Lo|La|El|Mi|Su|Tu|Aquí|Ahora|También|Todo|Todavía|Nada|Gracias|Feliz|Dios)$/u.test(lead[1]!) && readVerb(lead[2]!, "es").some((f) => f.person === 2) && theirs.test(t)) return null;
  if (SOMEONE.test(own) && (theirs.test(t) || /(?<!\p{L})(?:lo|la|le)(?!\p{L})(?=\s+\p{L})/iu.test(own.replace(/(?<!\p{L})la\s+(?!\p{L}+[éóoí]\b)/giu, " ")) && theirs.test(t))) return null;
  // «su hijo perdió su mochila»: el segundo «su» ya puede ser del hijo.
  if (/(?<!\p{L})su\s+(?:hij[oa]|herman[oa]|espos[oa]|mam[aá]|pap[aá]|perr[oa]|gat[oa])(?!\p{L}).*(?<!\p{L})sus?(?!\p{L})/iu.test(t)) return null;
  const wish = /^((?:no|ya no|nunca)\s+)?((?:(?:se|me|nos|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})(.*)$/isu.exec(t);
  const inf = wish && wishInf(wish[3]!, "es");
  if (wish && inf && !isFirst(wish[3]!)) {
    const clitics = wish[2]!.trim().split(/\s+/).filter(Boolean).map((x) => (!usted && x.toLowerCase() === "se" ? "te" : x.toLowerCase()));
    const rest = usted ? wish[4]! : reader(wish[4]!, reply, before);
    if (rest === null) return null;
    // «que no se le olvide llevar…»: quien olvida es quien lee.
    // «que no le diga nada a mi mamá»: ese «le» es mamá, y quien lee no dice.
    const toThird = /^[^.,;]*?\sa(?:l|\s+(?:mis?|la|las|los|\p{Lu}\p{Ll}+))(?!\p{L})/u.test(wish[4]!);
    if (clitics.includes("le") && !usted && !toThird) return cap(`${wish[1] ?? ""}${clitics.map((x) => (x === "te" ? "se" : x === "le" ? "te" : x)).join(" ")} ${wish[3]!.toLowerCase()}${rest}`);
    if (wish[1]) return cap(`${wish[1]}${clitics.length ? `${clitics.join(" ")} ` : ""}${usted ? wish[3]!.toLowerCase() : conjugate(inf, "subj", 1, "es")}${rest}`);
    return cap(`${attachEs(usted ? wish[3]!.toLowerCase() : conjugate(inf, "imper", 1, "es"), ...clitics)}${rest}, por favor`);
  }
  if (usted) {
    if (someone && /(?<!\p{L})(?:él|ella)(?!\p{L})/iu.test(t)) return null;
    t = t.replace(/(?<!\p{L})(?:él|ella)(?!\p{L})/giu, "usted");
    return cap(t);
  }
  const out = reader(t, reply, before);
  return out && cap(out);
}

/** Pronombres y verbos de «él/ella» → «tú» dentro de una frase. */
function reader(text: string, reply = false, earlier = ""): string | null {
  let t = text;
  // «pero él me cubre el viernes» → «pero tú me cubres».
  t = t.replace(/(?<!\p{L}|(?<!\p{L})(?:con|para|por|de|a|sin|en|contra|sobre|hacia|que)\s)(?:él|ella)(\s+(?:(?:no|ya|también|sí|siempre|nunca|me|se|nos|lo|la|le|te)\s+){0,3})(\p{L}+)(?!\p{L})/giu, (all, mid: string, v: string) => {
    const to = thirdToSecond(v);
    return to ? `tú${mid.replace(/(?<!\p{L})se(?!\p{L})/iu, "te")}${to}` : all;
  });
  // «mi reloj… quiero pasar por él»: es el reloj, no quien lee.
  const fetched = /(?<!\p{L})(?:pasar?|pas[eo]|ir|voy|vengo|venir|volver|vuelvo|mandar|iré|pasaré)\s+(?:mañana\s+|hoy\s+|luego\s+)?por\s+(?:él|ella)(?!\p{L})/iu.exec(t);
  if (fetched) {
    const before = `${earlier} ${t.slice(0, fetched.index)}`.replace(/(?<!\p{L})sus?(?!\p{L})/giu, "su");
    // «la película empieza a las 8 y paso por ella»: ¿por quién lee o por la película?
    if (!/(?<!\p{L})(?:mi|su)\s+\p{L}+/iu.test(before)) return null;
    t = t.replace(/por\s+(él|ella)(?!\p{L})/iu, "por \u0001$1");
  }
  t = t.replace(/(?<!\p{L})con\s+(?:él|ella)(?!\p{L})/giu, "contigo").replace(/(?<!\p{L})(para|por|de|a|sin|en|contra|sobre|hacia)\s+(?:él|ella)(?!\p{L})/giu, "$1 ti");
  if (/(?<![\p{L}\u0001])(?:él|ella)(?!\p{L})/iu.test(t)) return null;
  t = t.replace("\u0001", "");
  // «quiero que me devuelva» → «quiero que me devuelvas».
  t = t.replace(/(?<!\p{L})((?:quiero|quisiera|necesito|espero|prefiero|agradezco|agradecería|me gustaría|me encantaría|ojalá|para)\s+(?:que\s+)?(?:no\s+)?)((?:(?:se|me|nos|lo|la|los|las|le)\s+){0,2})(\p{L}+)(?!\p{L})/giu, (all, head: string, clitics: string, v: string) => {
    if (!/que\s/iu.test(head) && !/^ojalá/iu.test(head)) return all;
    const f = readVerb(v, "es").find((x) => x.person === 2 && (x.tense === "subj" || x.tense === "subjImpf"));
    return f ? `${head}${clitics.replace(/(?<!\p{L})se(?!\p{L})/iu, "te")}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });
  // «le devuelvo», «la extraño»: quien escribe, a quien lee.
  let unclear = false;
  // «le mandé el dinero a Pedro»: «le» es Pedro.
  const toOther = (from: number): boolean => /^[^.,;]*?\s+(?:al(?!\p{L})|a\s+(?:(?:mis?|la|los|las|un|una)(?!\p{L})|\p{Lu}))/u.test(t.slice(from).split(/\s+(?:y|pero|porque)\s+/u)[0]!);
  t = t.replace(/(?<!\p{L})(le|lo|la)\s+((?:he|había|voy a|quiero|puedo|debo)\s+(?=\p{L}+(?:[aei]r|[aií]do|dicho|hecho|visto|escrito)(?!\p{L})))?(\p{L}+)(?!\p{L})(\s+a(?:l)?\s+(?!\p{L}+[aei]r(?!\p{L}))\p{L}+)?/giu, (all, c: string, aux: string | undefined, v: string, other: string | undefined, at: number) => {
    const verb = aux ? (readVerb(v, "es")[0]?.inf ?? v.toLowerCase()) : isFirst(v);
    if (!verb) return all;
    if (c.toLowerCase() === "le") return other || toOther(at + all.length) ? all : `te ${aux ?? ""}${v}`;
    if (!HUMAN.test(verb) || (reply && THING_TOO.test(verb))) return all;
    // «perdí su libro y lo busqué»: ¿a la persona o al libro?
    if (THING_TOO.test(verb) && /(?<!\p{L})(?:el|un|mi|su|la|una)\s+(?!lunes|martes|miércoles|jueves|viernes|sábado|domingo|mes|año|día|próxim|semana|tarde|noche|mañana|otro)\p{L}+.*$/iu.test(t.slice(0, t.indexOf(all)))) { unclear = true; return all; }
    return `te ${aux ?? ""}${v}${other ?? ""}`;
  });
  if (unclear) return null;
  // «paso a dejarle el pastel», «quiero decirle una cosa».
  t = t.replace(/(?<!\p{L})(\p{L}+[aei]r)le(?!\p{L})(?!\s+a(?:l)?\s+(?!\p{L}+[aei]r(?!\p{L})|sus?\s)\p{L})/giu, "$1te");
  // «el libro que me prestó», «no me llamó», «mamá pregunta si viene».
  if (!SOMEONE.test(t)) {
    t = t.replace(/(?<!\p{L})((?:me|nos)\s+(?:lo\s+|la\s+|los\s+|las\s+|ha\s+|había\s+)?)(\p{L}+)(?!\p{L})(?!\s+(?:el|la|los|las|mis?|un|una|\p{Lu}\p{Ll}+)\s*(?:\p{L}+)?\s*$)/gu, (all, c: string, v: string, at: number, whole: string) => {
      // «su mamá me llamó»: llamó la mamá.
      if (/(?<!\p{L})(?:sus?|tus?|el|la|los|las|un|una|nadie|alguien)\s+(?!que(?!\p{L}))\p{L}+(?:\s+de\s+(?:\p{L}+\s+)?\p{L}+|\s+(?!que(?!\p{L}))\p{L}+)?\s+(?:(?:ya|no|también|todavía no|siempre|nunca)\s+)?$|(?:^|[,;]\s*|\sy\s+)(?:nadie|alguien|eso|esto|todo)\s+$/iu.test(whole.slice(0, at))) return all;
      if (/ha\s|había\s/u.test(c)) return all.replace(/(?<=\s)ha(?=\s)/u, "has").replace(/había/u, "habías");
      const f = readVerb(v, "es").find((x) => x.person === 2 && FIRST.has(x.tense));
      return f && DEED.test(f.inf) ? `${c}${conjugate(f.inf, f.tense, 1, "es")}` : all;
    });
  }
  t = t.replace(/(?<!\p{L})(pregunta(?:n)?\s+(?:si|cuándo|dónde|a qué hora|cómo)\s+(?:ya\s+|no\s+)?)(\p{L}+)(?!\p{L})/giu, (all, head: string, v: string) => {
    const to = thirdToSecond(v);
    return to ? `${head}${to}` : all;
  });
  t = t.replace(/(?<!\p{L})((?:quiero|puedo|voy a|debo|tengo que|quisiera|necesito|me gustaría)\s+(?:poder\s+|ir\s+a\s+)?(?:ver|visitar|llamar|invitar|ayudar|acompañar|recoger|buscar|felicitar|abrazar|esperar))l[oa](?!\p{L})/giu, "$1te");
  // «quiere verlo», «vino a buscarla»: ¿a quien lee? Sin saberlo, no se manda así.
  if (/(?<!\p{L})(?:ver|visitar|llamar|invitar|ayudar|acompañar|recoger|buscar|felicitar|abrazar|esperar|conocer|saludar|molestar)l[oa](?!\p{L})/iu.test(t)) return null;
  // «cuando pueda», «y que puede pasar mañana», «si tiene tiempo».
  t = t.replace(/(?<!\p{L})(cuando|si|en cuanto|apenas)(\s+(?:no\s+|ya\s+)?)(pued[ea]|quier[ea]|teng?a|tiene|llegu?[ea]|necesit[ea]|sal[eg]a?|venga|viene|vaya)(?!\p{L})(?!\s+(?:el|la|los|las|mi|un|una|al(?:guien|go))(?!\p{L}))/giu, (all, c: string, mid: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 2);
    return f ? `${c}${mid}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });
  // «la cama que compró» → «que compraste», si no se dice quién la compró.
  if (!SOMEONE.test(t)) t = t.replace(/(?<!\p{L})((?:el|la|los|las|un|una)\s+\p{L}+\s+que\s+)(\p{L}+)(?!\p{L})(?!\s+(?:el|la|los|las|un|una|mis?|tus?|sus?|nuestr[oa]s?|\p{Lu}\p{Ll}+)(?!\p{L}))/gu, (all, head: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 2 && x.tense === "pret");
    return f && CHOSE.test(f.inf) ? `${head}${conjugate(f.inf, "pret", 1, "es")}` : all;
  });
  // «estoy orgulloso de ti porque terminó la prepa»: ¿terminó quién?
  if (/(?<!\p{L})(?:contigo|ti)(?!\p{L})/iu.test(t)) {
    const why = /(?<!\p{L})(?:porque|ya que|desde que|cuando)\s+(?:(?:no|ya|lo|la|le)\s+)*(\p{L}+)(?!\p{L})/iu.exec(t)?.[1];
    if (why && readVerb(why, "es").some((f) => f.person === 2 && FIRST.has(f.tense)) && !isFirst(why)) return null;
  }
  // «mi mamá quiere que venga el domingo»: quien viene es quien lee.
  t = t.replace(/(?<!\p{L})((?:quiere|quieren|pide|piden|pidió|dice|dicen|dijo|necesita|necesitan|espera|esperan)\s+que\s+(?:no\s+|ya\s+no\s+)?)((?:(?:se|me|nos|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})/giu, (all, head: string, clitics: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 2 && (x.tense === "subj" || x.tense === "subjImpf"));
    return f ? `${head}${clitics.replace(/(?<!\p{L})se(?!\p{L})/iu, "te")}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });
  // «su tío y yo la queremos mucho».
  t = t.replace(/(?<!\p{L})l[oa]\s+(\p{L}+mos)(?!\p{L})/giu, (all, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 3);
    if (f && HUMAN.test(f.inf)) { if (THING_TOO.test(f.inf)) unclear = true; return `te ${v}`; }
    return all;
  });
  // «mi papá y yo lo vamos a visitar».
  t = t.replace(/(?<!\p{L})l[oa]\s+((?:vamos|íbamos|queremos|podemos|van|quieren)\s+(?:a\s+)?(?:visitar|llamar|invitar|ayudar|acompañar|felicitar|abrazar|extrañar|ver|esperar|recoger))(?!\p{L})/giu, "te $1");
  if (unclear) return null;
  const alone = !SOMEONE.test(t);
  t = t.replace(/(?<!\p{L})(lo que|qué)\s+le(?=\s+\p{L})/giu, (all, c: string) => (alone ? `${c} te` : all));
  // «si necesita dinero, que me diga», «le pasó»: queda alguien sin nombrar.
  const wishes = [...t.matchAll(/(?<!\p{L})(?<!(?:para|sin|hasta|antes de)\s)que\s+(?:no\s+)?(?:(?:me|te|se|lo|la|le|nos|los|las|les)\s+)*(\p{L}+)(?!\p{L})/giu)];
  if (wishes.some((m) => { const f = readVerb(m[1]!, "es"); return f.some((x) => x.person === 2 && x.tense === "subj") && f.every((x) => x.tense === "subj" || x.tense === "imper"); })) return null;
  if (alone && [...t.matchAll(/(?<!\p{L})le\s+(\p{L}+)(?!\p{L})/giu)].some((m) => readVerb(m[1]!, "es").some((f) => f.person === 2 || f.person === 5) && !isFirst(m[1]!) && !toOther(m.index + m[0].length))) return null;
  t = t.replace(/(?<!\p{L})sus(?!\p{L})/giu, "tus").replace(/(?<!\p{L})su(?!\p{L})/giu, "tu");
  return t;
}

/** «puede pasar mañana», «tiene que venir»: sin decir quién, es quien lee. */
const DOES = /^((?:ya\s+|no\s+|ya\s+no\s+|también\s+)?(?:me\s+|se\s+)?)(puede|tiene|debe|necesita|podría|debería|olvidó|dejó|ganó|perdió)(?!\p{L})/iu;

/** Lo que se pregunta a alguien es de él: «si puede», «cuándo viene». */
const ASKABLE = /^(?:ir|venir|poder|querer|tener|saber|necesitar|recibir|vivir|trabajar|pensar|conocer|preferir|acordar|recordar|traer|llevar|comer|dormir|hacer|decir|volver|salir|regresar|seguir|estar)$/;
/** «si puede cambiarme el turno» → «¿Puedes cambiarme el turno?» */
export function askReader(ask: MessageAsk): string | null {
  const m = /^(si|cu[aá]ndo|d[oó]nde|a qu[eé] hora|qu[eé]|c[oó]mo|por qu[eé]|cu[aá]nt[oa]s?|cu[aá]nto|con qui[eé]n)\s+(.{3,200})$/iu.exec(ask.content.trim());
  if (!m || /(?<!\p{L})(?:él|ella|le)(?!\p{L})/iu.test(m[2]!)) return null;
  const formal = ask.usted || FORMAL.test(ask.to) || MANY.test(ask.to);
  const v = /^((?:(?:no|ya|todavía|también|me|se|lo|la|los|las|nos|hoy|mañana)\s+)*)(\p{L}+)(?!\p{L})(.*)$/isu.exec(m[2]!);
  if (!v) return null;
  const f = readVerb(v[2]!, "es");
  if (f.length === 0) return null;
  let said = m[2]!;
  if (!isFirst(v[2]!) && !formal) {
    const third = f.find((x) => x.person === 2 && FIRST.has(x.tense));
    if (!third) { if (!f.some((x) => x.person === 5 || x.person === 3)) return null; }
    // «si ya está listo mi carro», «cuándo sale el camión»: el sujeto va detrás.
    else if (!/^\s+(?:list[oa]\s+|abiert[oa]\s+|bien\s+)?(?:mis?|el|los|las|un|una|nuestr[oa]s?)\s+\p{L}+/iu.test(v[3]!) || /^(?:poder|querer|tener|saber|necesitar|recibir|conocer|preferir|traer|llevar|hacer)$/.test(third.inf)) {
      if (!ASKABLE.test(third.inf)) return null;
      said = `${v[1]!.replace(/(?<!\p{L})se(?!\p{L})/iu, "te")}${conjugate(third.inf, third.tense, 1, "es")}${v[3]!}`;
    }
  }
  if (!formal) said = said.replace(/(?<!\p{L})sus(?!\p{L})/giu, "tus").replace(/(?<!\p{L})su(?!\p{L})/giu, "tu").replace(/(?<!\p{L})(\p{L}+[aei]r)se(?!\p{L})/giu, "$1te").replace(/(?<!\p{L})con\s+(?:él|ella)(?!\p{L})/giu, "contigo");
  if (SOMEONE.test(said) && /(?<!\p{L})(?:tus?|sus?)(?!\p{L})/iu.test(said)) return null;
  const word = m[1]!.toLowerCase();
  const tilde: Record<string, string> = { cuando: "cuándo", donde: "dónde", como: "cómo", que: "qué", "a que hora": "a qué hora", "por que": "por qué" };
  const head = word === "si" ? "" : `${tilde[word] ?? word} `;
  return `¿${cap(`${head}${said.trim()}`)}?`;
}

/** Lo que la persona quiere decir, ya hablándole a quien lo lee. */
export function contentToReader(ask: MessageAsk): string | null {
  const formal = ask.usted || FORMAL.test(ask.to) || MANY.test(ask.to);
  const clauses = ask.content.split(/\s*,?\s+y\s+que\s+(?=\p{L})/iu);
  const out: string[] = [];
  for (const [i, c] of clauses.entries()) {
    // «que se abrigue»: con un verbo que no conozco no sé si es un deseo.
    const wish = /^(?:no\s+)?se\s+(\p{L}+[ea])(?!\p{L})/iu.exec(c);
    if (wish && readVerb(wish[1]!, "es").length === 0) return null;
    let said = c;
    if (!formal) {
      const d = DOES.exec(c);
      if (d) said = `${d[1]!.replace(/(?<!\p{L})se\s/iu, "te ")}${thirdToSecond(d[2]!) ?? d[2]}${c.slice(d[0].length)}`;
    }
    const r = toReader(said, formal, ask.reply, clauses.slice(0, i).join(" "), SOMEONE.test(ask.content) || /(?<!\p{L})(?:de|del)\s+(?:mi\s|\p{Lu})/u.test(ask.to));
    if (!r) return null;
    const order = /, por favor$/.test(r);
    if (i > 0 && !order && !/, por favor$/.test(out[out.length - 1]!)) out[out.length - 1] += ` y ${r.charAt(0).toLowerCase()}${r.slice(1)}`;
    else out.push(r);
  }
  const text = out.map((x) => `${x}.`).join(" ");
  return text;
}
