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
import { askReader, contentToReader, MANY, type MessageAsk } from "../../lang/reader";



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

/** «…preguntándole si puede cambiarme el turno». */
const ASKING = new RegExp(`^${PLEASE}${CAN}(?:escr[ií]b\\p{L}+|redact\\p{L}+|red[aá]ct\\p{L}+|haz\\p{L}*|hacer\\p{L}*|prep[aá]r\\p{L}+|m[aá]nda\\p{L}*)?\\s*(?:(?:un|una|el)\\s+)?${NOUN}(${PLAIN_ADJ})\\s+(?:para|al|a)\\s+${TO}\\s*[,:]?\\s+(?:pregunt[aá]ndo(?:le|les)?|para\\s+pregunta(?:r|rle|rles)|(?:y\\s+)?preg[uú]nta(?:le|les))\\s+(.{4,300})$`, "isu");
/** «Necesito avisarle a mi jefa que voy a llegar tarde. Escríbeme el mensaje». */
const NEED = new RegExp(`^${PLEASE}(?:necesito|quiero|tengo\\s+que|quisiera|debo)\\s+(?:decir|avisar|contar|explicar|escribir)le()\\s+(?:al|a)\\s+${TO}\\s+que\\s+([^.;:]{4,300})[.;,]\\s*(?:(?:por favor,?\\s+)?(?:escr[ií]be|ay[uú]da|haz|red[aá]cta|prepara)(?:me|lo|melo)?(?:\\s+a\\s+escribir(?:lo|le)?)?(?:\\s+(?:el|un)\\s+${NOUN})?)[.\\s]*$`, "isu");

/** «Un amigo me escribió: «…». Escribe una respuesta diciéndole que no puedo». */
const REPLY = new RegExp(`^(?:(.{2,60}?)\\s+me\\s+(?:escribi[oó]|mand[oó]|dijo|pregunt[oó]|envi[oó]|pone|dice)[^«"“]{0,30}[«"“][^»"”]{2,300}[»"”][.\\s]*)${PLEASE}(?:escr[ií]be(?:le|me)?|prepara|red[aá]cta(?:me)?|cont[eé]sta(?:le)?|resp[oó]nde(?:le)?)(?:\\s+(?:un\\s+mensaje|una\\s+(?:respuesta|nota|contestación)))?${PLAIN_ADJ}(?:\\s+(?:diciéndo|diciendo|avisándo|explicándo)(?:le)?|\\s+para\\s+decirle)?\\s+que\\s+(.{4,400})$`, "isu");

export function readMessageAsk(query: string): MessageAsk | null {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length > 500) return null;
  const back = REPLY.exec(q);
  if (back && !/[«»“”"¿?]/.test(back[2]!)) return { to: back[1]!.trim(), content: back[2]!.replace(/[.\s]+$/, ""), usted: false, reply: true };
  const m = NEED.exec(q) ?? WITH_NOUN.exec(q) ?? WRITE_TO.exec(q) ?? BY_MESSAGE.exec(q);
  if (!m) return null;
  const adj = m[1] ?? "";
  let to = m[2]!.trim().replace(/,$/, "");
  const usted = /de usted/iu.test(adj) || /,?\s*de usted$/iu.test(to);
  to = to.replace(/,?\s*de usted$/iu, "").trim();
  const content = m[3]!.trim().replace(/^(?:que|p[ií]dele que|dile que)\s+/iu, "").replace(/[.\s]+$/, "");
  // «Una nota para mí», «para mañana»: es para guardar, no para mandar.
  if (/^(?:m[ií]|mí mism[oa]|mañana|hoy|luego|después|el (?:lunes|martes|miércoles|jueves|viernes|sábado|domingo)|esta (?:tarde|noche)|no olvidar|recordar)$/iu.test(to)) return null;
  if (!to || to.split(/\s+/).length > 8 || /[«»“”"¿?]/.test(content) || /(?<!\p{L})(?:poema|chiste|cuento|canción)(?!\p{L})/iu.test(content)) return null;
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

const NAMED = /(?<!\p{L})(?:(?:el|la)\s+)?((?:(?:señora?|señorita|don|doña|doctora?|profesora?|maestr[oa])\s+)?\p{Lu}\p{Ll}+(?:\s+\p{Lu}\p{Ll}+)?)\s*$/u;
const CALLED = /^(?:mi|la|el|al)\s+(mam[aá]|mami|pap[aá]|papi|herman[oa]|hermanit[oa]|prim[oa]|t[ií][oa]|abuel[oa]|abuelit[oa]|jef[ea]|maestr[oa]|profesora?|doctora?|amig[oa]|hij[oa]|compadre|comadre|suegr[oa]|cuñad[oa]|vecin[oa]|sobrin[oa]|niet[oa]|padrino|madrina)(?!\p{L})/iu;
export function greeting(to: string): string {
  if (MANY.test(to)) return /(?:grupo|familia|tod[oa]s|compañer|vecin|amig|client|alumn|padres de)/iu.test(to) ? "Hola a todos." : "Hola.";
  const name = NAMED.exec(to)?.[1];
  if (name && !/^(?:Mi|El|La)$/.test(name)) return `Hola, ${name}.`;
  const role = CALLED.exec(to)?.[1]?.toLowerCase();
  return role ? `Hola, ${role.replace(/^mama$/, "mamá").replace(/^papa$/, "papá")}.` : "Hola.";
}

/** El mensaje listo para mandar, o null si es mejor que lo escriba el modelo. */
export function composeMessage(query: string): string | null {
  const about = ASKING.exec(query.trim().replace(/\s+/g, " "));
  if (about) {
    if (/[«»“”"¿?:]/.test(about[3]!)) return null;
    const to = about[2]!.trim().replace(/,?\s*de usted$/iu, "");
    const asked = askReader({ to, content: about[3]!.replace(/[.\s]+$/, ""), usted: /de usted/iu.test(`${about[1] ?? ""} ${about[2]}`) });
    return asked && `${greeting(to)} ${asked}`;
  }
  const ask = readMessageAsk(query);
  if (!ask) return null;
  const body = contentToReader(ask);
  return body && `${greeting(ask.to)} ${body}`;
}
