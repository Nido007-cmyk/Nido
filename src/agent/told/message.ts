/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * message.ts: «Escribe un mensaje para mi jefe: no puedo ir mañana porque mi
 * hija está enferma».
 *
 * Quien lo pide ya dijo lo que va dentro. Lo difícil es a quién se le habla:
 * «sus hijos» son «tus hijos» para el hermano que lo lee, y «mi casa» sigue
 * siendo «mi casa». Los modelos pequeños lo mezclaban («ya recogí a mis
 * hijos»). Aquí se escribe con lo dicho, sin añadir nada que la persona no
 * contara.
 *
 * Solo cuando hay una lectura. Con otra persona dentro que también podría ser
 * el «su» («mi hijo dejó su gorra en su carro»), o si se pide un tono («largo»,
 * «formal», «cariñoso»), null, y lo escribe el modelo.
 */
import { attachEs, conjugate, readVerb, thirdToSecond, wishInf } from "../../lang/persons";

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

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const w = (re: string): RegExp => new RegExp(`(?<!\\p{L})(?:${re})(?!\\p{L})`, "iu");

const PLEASE = "(?:(?:oye|hola|nido|por favor|porfa|porfavor)[,\\s]+)*";
const CAN = "(?:(?:me\\s+)?(?:puedes|podrías|podrias)\\s+(?:ayudarme\\s+a\\s+)?|ay[uú]dame\\s+a\\s+|quiero\\s+(?:que\\s+)?|necesito\\s+(?:que\\s+)?|quisiera\\s+)?";
const NOUN = "(?:mensaj(?:e|ito)|sms|whats\\s?app|recado|nota|texto|aviso|respuesta)";
/** Lo que no pide un tono: con «formal», «bonito» o «largo» lo escribe el modelo. */
const PLAIN_ADJ = "(?:\\s+(?:cort[oa]|cortit[oa]|breve|sencill[oa]|rápid[oa]|simple|amable|educad[oa]|de\\s+usted|de\\s+texto|de\\s+whats\\s?app))*";
const SAYING =
  "(?:\\s*:\\s*(?:que\\s+)?|\\s*[,:]?\\s+(?:(?:diciéndo|diciendo|avisándo|avisando|contándo|contando|explicándo|explicando|informándo|informando|recordándo|recordando|pidiéndo|pidiendo)(?:le|les)?|(?:y\\s+)?(?:dile|p[ií]dele|av[ií]sale|recu[eé]rdale|cu[eé]ntale|expl[ií]cale)|para\\s+(?:decir|avisar|contar|pedir|recordar|explicar)(?:le|les)?|(?:que|donde)\\s+(?:le\\s+)?(?:diga|digas|avise|explique|pida))\\s+(?:que\\s+)?)";
const TO = "((?:(?!\\s(?:que|dici|avis|pidi|para|y)(?:\\p{L}*)?\\s)[^:«»\"“”.\\n]){2,60}?)";
const WITH_NOUN = new RegExp(`^${PLEASE}${CAN}(?:escrib(?:e|eme|ir|irme|as|irle|ele)|escríb(?:e|eme|ele)|redact(?:a|ame|ar|arme)|red[aá]ctame|haz(?:me|le)?|hacer(?:me|le)?|prepar(?:a|ame|ar)|prep[aá]rame|manda(?:le)?|m[aá]ndale)?\\s*(?:(?:un|una|el)\\s+)?${NOUN}(${PLAIN_ADJ})\\s+(?:para|al|a)\\s+${TO}${SAYING}(.{4,400})$`, "isu");
const WRITE_TO = new RegExp(`^${PLEASE}${CAN}(?:escr[ií]b(?:ele|eles|irle|irles)|decir(?:le|les))()(?:\\s+por\\s+(?:mensaje|whats\\s?app|escrito))?\\s+(?:al|a)\\s+${TO}(?:\\s*[,:]\\s*|\\s+)que\\s+(.{4,400})$`, "isu");
const BY_MESSAGE = new RegExp(`^${PLEASE}(?:dile|av[ií]sale)()\\s+por\\s+(?:mensaje|whats\\s?app|escrito)\\s+(?:al|a)\\s+${TO}(?:\\s*[,:]\\s*|\\s+)que\\s+(.{4,400})$`, "isu");

/** «Un amigo me escribió: «…». Escribe una respuesta diciéndole que no puedo». */
const REPLY = new RegExp(`^(?:(.{2,60}?)\\s+me\\s+(?:escribi[oó]|mand[oó]|dijo|pregunt[oó]|envi[oó]|pone|dice)[^«"“]{0,30}[«"“][^»"”]{2,300}[»"”][.\\s]*)${PLEASE}(?:escr[ií]be(?:le|me)?|prepara|red[aá]cta(?:me)?|cont[eé]sta(?:le)?|resp[oó]nde(?:le)?)(?:\\s+(?:un\\s+mensaje|una\\s+(?:respuesta|nota|contestación)))?${PLAIN_ADJ}(?:\\s+(?:diciéndo|diciendo|avisándo|explicándo)(?:le)?|\\s+para\\s+decirle)?\\s+que\\s+(.{4,400})$`, "isu");

export function readMessageAsk(query: string): MessageAsk | null {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length > 500) return null;
  const back = REPLY.exec(q);
  if (back && !/[«»“”"¿?]/.test(back[2]!)) return { to: back[1]!.trim(), content: back[2]!.replace(/[.\s]+$/, ""), usted: false, reply: true };
  const m = WITH_NOUN.exec(q) ?? WRITE_TO.exec(q) ?? BY_MESSAGE.exec(q);
  if (!m) return null;
  const adj = m[1] ?? "";
  let to = m[2]!.trim().replace(/,$/, "");
  const usted = /de usted/iu.test(adj) || /,?\s*de usted$/iu.test(to);
  to = to.replace(/,?\s*de usted$/iu, "").trim();
  const content = m[3]!.trim().replace(/^(?:que|p[ií]dele que|dile que)\s+/iu, "").replace(/[.\s]+$/, "");
  if (!to || to.split(/\s+/).length > 8 || /[«»“”"¿?]/.test(content) || w("poema|chiste|cuento|canción").test(content)) return null;
  return { to, content, usted };
}

/**
 * Lo mismo con un tono pedido («un correo formal», «una carta bonita»): lo
 * escribe el modelo, pero con lo que hay que decir ya dirigido a quien lo lee.
 */
const ANY_TONE = new RegExp(`^(${PLEASE}${CAN}(?:escr[ií]b\\p{L}+|redact\\p{L}+|red[aá]ct\\p{L}+|haz\\p{L}*|hacer\\p{L}*|prep[aá]r\\p{L}+)?\\s*(?:(?:un|una|el)\\s+)?(?:${NOUN}|correo|e-?mail|carta)(?:\\s+(?!para\\s|al?\\s)\\p{L}+){0,5})\\s+(?:para|al|a)\\s+${TO}${SAYING}(.{4,400})$`, "isu");
export function tonedAsk(query: string): string | null {
  const m = ANY_TONE.exec(query.trim().replace(/\s+/g, " "));
  if (!m || /[«»“”"¿?]/.test(m[3]!)) return null;
  const to = m[2]!.trim();
  const body = contentToReader({ to, content: m[3]!.replace(/[.\s]+$/, ""), usted: /formal|usted/iu.test(m[1]!) });
  return body && `${m[1]!.trim()} para ${to}. Tiene que decir esto: «${body}»`;
}

/** A estas personas se les habla de usted. */
const FORMAL = w("jef[ea]|patr[oó]na?|doctora?|dra?|señora?|señorita|sra?|don|doña|profesora?|maestr[oa]|licenciad[oa]|abogad[oa]|caser[oa]|arrendadora?|due[ñn][oa]|director(?:a)?|client[ea]|gerente|supervisora?|técnic[oa]|plomer[oa]|electricista|dentista|seguro|banco|escuela|oficina|agente");
const MANY = /^(?:mis|los|las|unos|unas|el grupo|la familia|tod[oa]s)(?!\p{L})/iu;
/** Alguien más dentro de la frase: ese «su» podría ser suyo. */
const SOMEONE = /(?<!\p{L})(?:mi|el|la|un|una|nuestr[oa]|mis|los|las)\s+(?:hij[oa]s?|herman[oa]s?|mam[aá]|madre|pap[aá]|padres?|espos[oa]|marido|mujer|novi[oa]|prim[oa]s?|t[ií][oa]s?|abuel[oa]s?|suegr[oa]s?|cuñad[oa]s?|sobrin[oa]s?|niet[oa]s?|amig[oa]s?|jef[ea]|vecin[oa]s?|compañer[oa]s?|doctora?|maestr[oa]|niñ[oa]s?|señora?|bebé|perr[oa]|gat[oa])(?!\p{L})|(?<=[\p{L},]\s)(?!(?:Dios|WhatsApp|Facebook|Navidad|Zoom|Internet|Gmail|Google)(?!\p{L}))\p{Lu}\p{Ll}+/u;
const HUMAN = /^(?:querer|amar|adorar|extrañar|echar|esperar|llamar|ver|recoger|visitar|invitar|acompañar|felicitar|necesitar|abrazar|buscar|perdonar|ayudar|admirar|cubrir|llevar|conocer|avisar|saludar|entender|recordar|besar|cuidar|apoyar)$/u;
/** De esos, los que también se hacen con una cosa: «lo necesito» puede ser el carro. */
const THING_TOO = /^(?:esperar|ver|recoger|necesitar|buscar|cubrir|llevar|conocer|entender|recordar|cuidar)$/u;
/** Lo que hace una persona, no una cosa: «me duele» se queda. */
const DEED = /^(?:prestar|llamar|dar|decir|regalar|mandar|enviar|pedir|contar|ayudar|invitar|contestar|responder|escribir|esperar|traer|llevar|devolver|pagar|deber|enseñar|comprar|dejar|cobrar|prometer|hablar|avisar|recomendar|explicar|cuidar|visitar|apoyar|perdonar|mentir|gritar|ofrecer)$/u;
const FIRST = new Set(["pres", "pret", "fut", "impf", "cond"]);
const isFirst = (v: string): string | null => {
  const f = readVerb(v, "es");
  const mine = f.find((x) => x.person === 0 && FIRST.has(x.tense));
  return mine && !f.some((x) => x.person === 2 && FIRST.has(x.tense)) ? mine.inf : null;
};

/** La frase dicha a quien la lee, de tú. null si no queda claro. */
export function toReader(clause: string, usted: boolean, reply = false): string | null {
  let t = clause.trim().replace(/[.\s]+$/, "");
  const own = t.replace(/(?<!\p{L})sus?\s+\p{L}+(?:\s+(?:y|e)\s+\p{L}+)?/giu, " · ");
  const theirs = /(?<!\p{L})(?:sus?|él|ella)(?!\p{L})/iu;
  if (SOMEONE.test(own) && (theirs.test(t) || /(?<!\p{L})(?:lo|la|le)(?!\p{L})(?=\s+\p{L})/iu.test(own.replace(/(?<!\p{L})la\s+(?!\p{L}+[éóoí]\b)/giu, " ")) && theirs.test(t))) return null;
  // «su hijo perdió su mochila»: el segundo «su» ya puede ser del hijo.
  if (/(?<!\p{L})su\s+(?:hij[oa]|herman[oa]|espos[oa]|mam[aá]|pap[aá]|perr[oa]|gat[oa])(?!\p{L}).*(?<!\p{L})sus?(?!\p{L})/iu.test(t)) return null;
  const wish = /^((?:no|ya no|nunca)\s+)?((?:(?:se|me|nos|lo|la|los|las|le|les)\s+){0,2})(\p{L}+)(?!\p{L})(.*)$/isu.exec(t);
  const inf = wish && wishInf(wish[3]!, "es");
  if (wish && inf && !isFirst(wish[3]!)) {
    const clitics = wish[2]!.trim().split(/\s+/).filter(Boolean).map((x) => (!usted && x.toLowerCase() === "se" ? "te" : x.toLowerCase()));
    const rest = usted ? wish[4]! : reader(wish[4]!, reply);
    if (rest === null) return null;
    // «que no se le olvide llevar…»: quien olvida es quien lee.
    if (clitics.includes("le") && !usted) return cap(`${wish[1] ?? ""}${clitics.map((x) => (x === "te" ? "se" : x === "le" ? "te" : x)).join(" ")} ${wish[3]!.toLowerCase()}${rest}`);
    if (wish[1]) return cap(`${wish[1]}${clitics.length ? `${clitics.join(" ")} ` : ""}${usted ? wish[3]!.toLowerCase() : conjugate(inf, "subj", 1, "es")}${rest}`);
    return cap(`${attachEs(usted ? wish[3]!.toLowerCase() : conjugate(inf, "imper", 1, "es"), ...clitics)}${rest}, por favor`);
  }
  if (usted) {
    t = t.replace(/(?<!\p{L})(?:él|ella)(?!\p{L})/giu, "usted");
    return cap(t);
  }
  const out = reader(t, reply);
  return out && cap(out);
}

/** Pronombres y verbos de «él/ella» → «tú» dentro de una frase. */
function reader(text: string, reply = false): string | null {
  let t = text;
  // «pero él me cubre el viernes» → «pero tú me cubres».
  t = t.replace(/(?<!\p{L}|(?<!\p{L})(?:con|para|por|de|a|sin|en|contra|sobre|hacia|que)\s)(?:él|ella)(\s+(?:(?:no|ya|también|sí|siempre|nunca|me|se|nos|lo|la|le|te)\s+){0,3})(\p{L}+)(?!\p{L})/giu, (all, mid: string, v: string) => {
    const to = thirdToSecond(v);
    return to ? `tú${mid.replace(/(?<!\p{L})se(?!\p{L})/iu, "te")}${to}` : all;
  });
  // «mi reloj… quiero pasar por él»: es el reloj, no quien lee.
  const fetched = /(?<!\p{L})(?:pasar?|pas[eo]|ir|voy|vengo|venir|volver|vuelvo|mandar|iré|pasaré)\s+(?:mañana\s+|hoy\s+|luego\s+)?por\s+(?:él|ella)(?!\p{L})/iu.exec(t);
  if (fetched) {
    const before = t.slice(0, fetched.index).replace(/(?<!\p{L})sus?(?!\p{L})/giu, "su");
    if (!/(?<!\p{L})(?:mi|el|la|un|una|su)\s+\p{L}+/iu.test(before)) return null;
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
  t = t.replace(/(?<!\p{L})(le|lo|la)\s+((?:he|había|voy a|quiero|puedo|debo)\s+(?=\p{L}+(?:[aei]r|[aií]do|dicho|hecho|visto|escrito)(?!\p{L})))?(\p{L}+)(?!\p{L})(\s+a(?:l)?\s+(?!\p{L}+[aei]r(?!\p{L}))\p{L}+)?/giu, (all, c: string, aux: string | undefined, v: string, other: string | undefined) => {
    const verb = aux ? (readVerb(v, "es")[0]?.inf ?? v.toLowerCase()) : isFirst(v);
    if (!verb) return all;
    if (c.toLowerCase() === "le") return other ? all : `te ${aux ?? ""}${v}`;
    if (!HUMAN.test(verb) || (reply && THING_TOO.test(verb))) return all;
    // «perdí su libro y lo busqué»: ¿a la persona o al libro?
    if (THING_TOO.test(verb) && /(?<!\p{L})(?:el|un|mi|su|la|una)\s+\p{L}+.*$/iu.test(t.slice(0, t.indexOf(all)))) { unclear = true; return all; }
    return `te ${aux ?? ""}${v}${other ?? ""}`;
  });
  if (unclear) return null;
  // «paso a dejarle el pastel», «quiero decirle una cosa».
  t = t.replace(/(?<!\p{L})(\p{L}+[aei]r)le(?!\p{L})(?!\s+a(?:l)?\s+(?!\p{L}+[aei]r(?!\p{L}))\p{L})/giu, "$1te");
  // «el libro que me prestó», «no me llamó», «mamá pregunta si viene».
  if (!SOMEONE.test(t)) {
    t = t.replace(/(?<!\p{L})((?:me|nos)\s+(?:lo\s+|la\s+|los\s+|las\s+|ha\s+|había\s+)?)(\p{L}+)(?!\p{L})(?!\s+(?:el|la|los|las|mis?|un|una|\p{Lu}\p{Ll}+)\s*(?:\p{L}+)?\s*$)/gu, (all, c: string, v: string) => {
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
  // «cuando pueda», «y que puede pasar mañana», «si tiene tiempo».
  t = t.replace(/(?<!\p{L})(cuando|si|en cuanto|apenas)(\s+(?:no\s+|ya\s+)?)(pued[ea]|quier[ea]|teng?a|tiene|llegu?[ea]|necesit[ea]|sal[eg]a?|venga|viene|vaya)(?!\p{L})(?!\s+(?:el|la|los|las|mi|un|una|al(?:guien|go))(?!\p{L}))/giu, (all, c: string, mid: string, v: string) => {
    const f = readVerb(v, "es").find((x) => x.person === 2);
    return f ? `${c}${mid}${conjugate(f.inf, f.tense, 1, "es")}` : all;
  });
  t = t.replace(/(?<!\p{L})sus(?!\p{L})/giu, "tus").replace(/(?<!\p{L})su(?!\p{L})/giu, "tu");
  return t;
}

/** «puede pasar mañana», «tiene que venir»: sin decir quién, es quien lee. */
const DOES = /^((?:ya\s+|no\s+|ya\s+no\s+|también\s+)?(?:me\s+|se\s+)?)(puede|tiene|debe|necesita|podría|debería|olvidó|dejó|ganó|perdió)(?!\p{L})/iu;

const NAMED = /(?<!\p{L})(?:(?:el|la)\s+)?((?:(?:señora?|señorita|don|doña|doctora?|profesora?|maestr[oa])\s+)?\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?)\s*$/u;
const CALLED = /^(?:mi|la|el|al)\s+(mam[aá]|mami|pap[aá]|papi|herman[oa]|hermanit[oa]|prim[oa]|t[ií][oa]|abuel[oa]|abuelit[oa]|jef[ea]|maestr[oa]|profesora?|doctora?|amig[oa]|hij[oa]|compadre|comadre|suegr[oa]|cuñad[oa]|vecin[oa]|sobrin[oa]|niet[oa]|padrino|madrina)(?!\p{L})/iu;
export function greeting(to: string): string {
  if (MANY.test(to)) return "Hola a todos.";
  const name = NAMED.exec(to)?.[1];
  if (name && !/^(?:Mi|El|La)$/.test(name)) return `Hola, ${name}.`;
  const role = CALLED.exec(to)?.[1]?.toLowerCase();
  return role ? `Hola, ${role.replace(/^mama$/, "mamá").replace(/^papa$/, "papá")}.` : "Hola.";
}

/** Lo que la persona quiere decir, ya hablándole a quien lo lee. */
export function contentToReader(ask: MessageAsk): string | null {
  const formal = ask.usted || FORMAL.test(ask.to) || MANY.test(ask.to);
  const clauses = ask.content.split(/\s*,?\s+y\s+que\s+(?=\p{L})/iu);
  const out: string[] = [];
  for (const [i, c] of clauses.entries()) {
    let said = c;
    if (!formal) {
      const d = DOES.exec(c);
      if (d) said = `${d[1]!.replace(/(?<!\p{L})se\s/iu, "te ")}${thirdToSecond(d[2]!) ?? d[2]}${c.slice(d[0].length)}`;
    }
    const r = toReader(said, formal, ask.reply);
    if (!r) return null;
    const order = /, por favor$/.test(r);
    if (i > 0 && !order && !/, por favor$/.test(out[out.length - 1]!)) out[out.length - 1] += ` y ${r.charAt(0).toLowerCase()}${r.slice(1)}`;
    else out.push(r);
  }
  const text = out.map((x) => `${x}.`).join(" ");
  return text;
}

/** El mensaje listo para mandar, o null si es mejor que lo escriba el modelo. */
export function composeMessage(query: string): string | null {
  const ask = readMessageAsk(query);
  if (!ask) return null;
  const body = contentToReader(ask);
  return body && `${greeting(ask.to)} ${body}`;
}
