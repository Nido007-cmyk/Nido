/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * toolRouter.ts — NIDO: pre-router determinista para las herramientas que
 * todavía dependían de que el modelo 0.5B escribiera la llamada (es/en/pt).
 *
 * Auditoría 2026-10-11 de "Acerca de → permisos del agente": de 24
 * herramientas, solo recordatorios, memoria, calculadora y (desde 0.1.7)
 * contactos/llamadas/SMS se resolvían por código. El resto dependía del
 * 0.5B, que a menudo no genera la llamada, se equivoca de parámetros o la
 * convierte en prosa. Además:
 *  - "crea una nota…" / "crea un evento…" caían en el atajo de
 *    RECORDATORIOS (su regex acepta "crea …" sin exigir "recordatorio");
 *  - read_note exige un id interno que el usuario nunca ve.
 *
 * Mismo patrón que contactRouter/actionRouter: frase explícita y anclada →
 * acción por la compuerta única (dispatchToolCallDetailed: interruptor del
 * usuario, política, confirmación). Ante la duda, null y el flujo normal.
 *
 * Puro salvo las dependencias inyectadas. 100% testeable.
 */

import { wordsToDigits } from "../instant/text";
import { plainHour } from "./cuandoLlano";
import { classifyPeelingCourtesy, isContentIntroducerTail, isPureCourtesy } from "./courtesy";
import { mentionsTerm } from "./memoryEquiv";
import { nextOccurrence } from "../memory/reminderRepeat";
import { clockLabel, singularOne } from "../instant/clock";
import { listToDelete } from "../instant/lists";
import { convertUnits, ConvertError, convertErrorMessage, type ConvertErrorCode } from "../tools/convert";
import {
  extractCalcAction,
  extractReminderAction,
  extractTimerAction,
  parseReminderDateTime,
  readReminderWhen,
  reminderMissingText,
  stripDateWords,
  takeDstNote,
  whenProblem,
  type DstNote,
  type InvalidWhen,
} from "./actionRouter";
import type { ReminderRepeat } from "../memory/reminderRepeat";
import { extractImplicitFact, extractPeople, extractRememberFact } from "./rememberRouter";
import type { DispatchStatus } from "./contactRouter";
import { jointBefore, relayQuestion, relayText } from "../../lang/relay";
import { BUILT_IN_SKILLS } from "../skills/builtIn";

export type RouterLang = "es" | "en" | "pt";

/**
 * 0.1.43 (vigilancia del router): la lista canónica de «kinds» que
 * extractToolAction puede devolver. Hasta aquí la única enumeración era
 * la unión de ToolAction, invisible fuera de este archivo: el barrido
 * del router no podía saber qué rutas existían, y 17 quedaron sin
 * ejercitar sin que ningún test lo notara (la promesa pública del hilo
 * de Reddit). El tipo del kind deriva de esta lista (ToolKind y la
 * guarda tras la unión): un kind nuevo que no entre aquí es un error
 * de compilación, no una sorpresa en producción.
 */
export const TOOL_KINDS = [
  "calendarCreate",
  "calendarList",
  "convert",
  "convertError",
  "countdown",
  "currencyInfo",
  "memoryForgetHelp",
  "memoryForget",
  "messageStarter",
  "messageStarterFill",
  "nidoCode",
  "nidoInbox",
  "nidoSend",
  "nidoSendNoContact",
  "nidoTasks",
  "skillUseUnnamed",
  "noteDelete",
  "noteList",
  "noteRead",
  "noteSave",
  "noteSearch",
  "noteStarter",
  "noteStarterFill",
  "openLink",
  "pickFile",
  "reminderDelete",
  "reminderFill",
  "reminderList",
  "reminderOfferCreate",
  "reminderStarter",
  "reminderStarterFill",
  "time",
  "timeOtherCity",
  "weekday",
] as const;

export type ToolKind = (typeof TOOL_KINDS)[number];

export type ToolAction =
  | { kind: "time"; what: "time" | "date"; lang: RouterLang }
  /** ROMPER F2-8 (2026-12-21): «qué hora es en Tokio» — sin conexión no
   *  hay reloj mundial: la respuesta honesta sale del router, como la
   *  de moneda. Un reloj mundial real sería función nueva, aparte. */
  | { kind: "timeOtherCity"; city: string; lang: RouterLang }
  /** ROMPER F2-3 (2026-12-21): la conversión tiene forma pero es
   *  imposible o desconocida: el error honesto de convertUnits se
   *  responde determinista, no se cae al modelo. */
  | { kind: "convertError"; code: ConvertErrorCode; unit?: string; fromUnit?: string; toUnit?: string; lang: RouterLang }
  /** 0.1.41: «qué día cae el 25 de diciembre» → día de la semana, calculado. */
  | { kind: "weekday"; year: number; month: number; day: number; lang: RouterLang }
  | { kind: "noteSave"; title: string; body: string; lang: RouterLang }
  | { kind: "noteList"; lang: RouterLang }
  | { kind: "noteRead"; query: string; lang: RouterLang; directId?: string }
  | { kind: "noteSearch"; query: string; lang: RouterLang }
  | { kind: "convert"; value: number; from: string; to: string; lang: RouterLang }
  | { kind: "currencyInfo"; lang: RouterLang }
  | { kind: "memoryForgetHelp"; lang: RouterLang }
  | { kind: "memoryForget"; query: string; lang: RouterLang }
  | { kind: "countdown"; target: string; label: string; lang: RouterLang }
  | { kind: "reminderOfferCreate"; range: "today" | "tomorrow" | null; lang: RouterLang }
  | { kind: "reminderFill"; text: string; dueAt: string; lang: RouterLang; repeat?: ReminderRepeat | null }
  | { kind: "calendarList"; from: string; to: string; label: CalendarRange; lang: RouterLang; rangeText?: string }
  | { kind: "calendarCreate"; title: string; start: string | null; end?: string | null; invalidWhen?: boolean; invalidReason?: InvalidWhen; nextYear?: number; dstNote?: DstNote; lang: RouterLang }
  | { kind: "nidoSend"; to: string; text: string | null; lang: RouterLang }
  | { kind: "nidoInbox"; lang: RouterLang }
  | { kind: "nidoCode"; lang: RouterLang }
  | { kind: "nidoTasks"; lang: RouterLang }
  | { kind: "nidoSendNoContact"; lang: RouterLang }
  | { kind: "skillUseUnnamed"; lang: RouterLang }
  | { kind: "openLink"; url: string; lang: RouterLang }
  | { kind: "pickFile"; analyze: boolean; lang: RouterLang }
  | { kind: "reminderList"; lang: RouterLang; range?: "today" | "tomorrow" }
  | { kind: "noteDelete"; target: DeleteTarget; lang: RouterLang }
  | { kind: "reminderDelete"; target: DeleteTarget; range?: "today" | "tomorrow"; /** RO-1: «la alarma de las 6», en minutos del día (6:00 y 18:00). */ clock?: number[]; lang: RouterLang }
  // 0.1.106 (Defecto E): arrancadores incompletos (ver STARTER_RULES):
  // la intención empezada y su relleno en el turno siguiente.
  | { kind: "noteStarter"; lang: RouterLang }
  | { kind: "noteStarterFill"; title: string; body: string; lang: RouterLang }
  | { kind: "reminderStarter"; lang: RouterLang }
  | { kind: "reminderStarterFill"; text: string; lang: RouterLang }
  | { kind: "messageStarter"; lang: RouterLang }
  | { kind: "messageStarterFill"; to: string; lang: RouterLang };

/**
 * La unión y TOOL_KINDS no pueden desajustarse: si un kind entra en la
 * unión sin estar en la lista (o al revés), esta igualdad de tipos vale
 * `false` y la constante de debajo deja de compilar.
 */
type ToolKindsMatchUnion = (<T>() => T extends ToolAction["kind"] ? 1 : 2) extends <T>() => T extends ToolKind ? 1 : 2
  ? true
  : false;
export const TOOL_KINDS_IN_SYNC: ToolKindsMatchUnion = true;

/**
 * 0.1.20 (P3-9): destino de un borrado.
 * - one: identificado por título/texto ("la nota de la receta").
 * - all: el conjunto completo (o el del día, si hay range).
 * - ask: el usuario no dijo cuál ("borra la nota"): si solo hay uno se
 *   borra ese (la confirmación protege); si hay varios, se listan.
 */
export type DeleteTarget = { type: "one"; query: string; directId?: string } | { type: "all" } | { type: "ask" };

export type CalendarRange = "today" | "tomorrow" | "week" | "day";

/**
 * 0.1.31 (auditoría del loop): el español y el portugués comparten verbos
 * («anota que…», «cancela…», «lista…»). La regla que casa primero fija el
 * idioma de la respuesta, así que «anota que preciso pagar a luz» con la
 * app en portugués respondía «Listo, guardé la nota». Si el idioma de la
 * regla es es/pt, el de la app es el otro y el texto no trae marcas propias
 * del idioma de la regla, se responde en el idioma de la app.
 */
// Lote 0.1.132 (S-D1): «comprar» fuera de ES_ONLY — es palabra
// compartida es/pt («comprar leite» es portugués), y como marca
// «solo española» bloqueaba el desempate por el idioma de la
// interfaz: «anota: comprar leite» con la interfaz en pt se
// confirmaba en español. Las marcas con artículo («pagar la»,
// «comprar o» en PT_ONLY) sí son de un solo idioma y se quedan.
const ES_ONLY = /[ñ¿¡]|\b(?:que diga|tengo|mis|mi|el|los|las|del|para el|hoy|mañana|ahora|llamar|pagar la|y)\b/i;
const PT_ONLY = /[ãõç]|\b(?:preciso|tenho|minhas?|meus?|você|não|amanhã|hoje|agora|ligar|comprar o|pagar a|e)\b|\bé\b/i;
export function settleSharedLang<T extends { lang: RouterLang }>(action: T, text: string, uiLang: RouterLang | undefined): T {
  if (!uiLang || uiLang === action.lang) return action;
  if (action.lang === "es" && uiLang === "pt" && !ES_ONLY.test(text)) return { ...action, lang: "pt" };
  if (action.lang === "pt" && uiLang === "es" && !PT_ONLY.test(text)) return { ...action, lang: "es" };
  return action;
}

/** Herramienta del manifiesto que ejecuta cada acción (para interruptores y tareas programadas). */
export function toolForAction(a: ToolAction): string {
  switch (a.kind) {
    case "time":
    case "timeOtherCity":
    case "weekday":
      return "device_time";
    case "noteSave":
    case "noteStarter":
    case "noteStarterFill":
      return "save_note";
    case "noteList":
      return "list_notes";
    case "noteRead":
      return "read_note";
    case "convert":
    case "convertError":
      return "convert_units";
    case "calendarList":
      return "list_calendar_events";
    case "calendarCreate":
      return "create_calendar_event";
    case "nidoSend":
    case "messageStarter":
    case "messageStarterFill":
      return "nido_send_message";
    case "nidoInbox":
      return "nido_read_inbox";
    case "nidoCode":
      return "nido_my_code";
    case "nidoTasks":
      return "nido_review_tasks";
    case "nidoSendNoContact":
      // 3.T19 (paridad con PC): sin herramienta propia; la respuesta
      // sale del enrutador. Va con el interruptor de los mensajes NIDO.
      return "nido_send_message";
    case "skillUseUnnamed":
      // 15-bis (paridad con PC): sin herramienta propia; la respuesta
      // sale del enrutador. Va con el interruptor de las habilidades.
      return "use_skill";
    case "openLink":
      return "open_app";
    case "pickFile":
      return "read_picked_file";
    // No separate tool: listing belongs to the reminders switch.
    case "reminderList":
      return "create_reminder";
    case "noteDelete":
      return "delete_note";
    case "reminderDelete":
      return "delete_reminder";
    case "noteSearch":
      return "list_notes";
    case "currencyInfo":
      // Sin herramienta propia: la respuesta honesta sale del router.
      // Se mapea a convert_units para el interruptor del usuario.
      return "convert_units";
    case "memoryForgetHelp":
      // Sin lista de recuerdos (tareas programadas, pruebas): se explica
      // dónde se borra. Va con el interruptor de la memoria.
      return "remember_fact";
    case "memoryForget":
      return "delete_memory";
    case "countdown":
      return "device_time";
    case "reminderOfferCreate":
    case "reminderFill":
    case "reminderStarter":
    case "reminderStarterFill":
      return "create_reminder";
  }
}

function clean(text: string): string {
  return text
    .trim()
    .replace(/^[¡¿]+/, "")
    .replace(/(?<![?!.¡¿])[?!.¡¿]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
}

const POLITE = "(?:(?:por favor|please|nido),?\\s+)?";

// 0.1.32: «¿cuánto falta para Navidad?» lo respondía el modelo, que no
// sabe la fecha de hoy y podía inventar los días. Es una resta de fechas.
const COUNTDOWN_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:cu[aá]nto(?:\s+tiempo)?\s+(?:falta|queda)n?|cu[aá]ntos\s+d[ií]as\s+(?:faltan|quedan))\s+para\s+(?:el\s+|la\s+|los\s+)?(.+)$/i, lang: "es" },
  { re: /^(?:how\s+(?:long|many\s+days)(?:\s+(?:is\s+it|are\s+there|left))?\s+(?:until|till|to|before)|days\s+(?:until|till|left\s+until))\s+(.+)$/i, lang: "en" },
  { re: /^(?:quanto(?:\s+tempo)?\s+falta|quantos\s+dias\s+faltam)\s+(?:para|pro|pra)\s+(?:o\s+|a\s+)?(.+)$/i, lang: "pt" },
];

const NAMED_DAYS: Array<{ re: RegExp; month: number; day: number; label: Record<RouterLang, string> }> = [
  { re: /^(?:navidad|christmas(?:\s+day)?|natal)$/i, month: 11, day: 25, label: { es: "Navidad", en: "Christmas", pt: "o Natal" } },
  { re: /^(?:nochebuena|christmas\s+eve|v[eé]spera\s+de\s+natal)$/i, month: 11, day: 24, label: { es: "Nochebuena", en: "Christmas Eve", pt: "a véspera de Natal" } },
  { re: /^(?:a[ñn]o\s+nuevo|new\s+year'?s?(?:\s+day)?|ano\s+novo)$/i, month: 0, day: 1, label: { es: "Año Nuevo", en: "New Year's Day", pt: "o Ano Novo" } },
  { re: /^(?:nochevieja|new\s+year'?s\s+eve|r[eé]veillon)$/i, month: 11, day: 31, label: { es: "Nochevieja", en: "New Year's Eve", pt: "o Réveillon" } },
  { re: /^halloween$/i, month: 9, day: 31, label: { es: "Halloween", en: "Halloween", pt: "o Halloween" } },
];

/**
 * 0.1.34 (prueba física, Tab A9+): el autocorrector cambió «Cuánto» por
 * «Canton» y «Canton falta para navidad» acabó en la búsqueda offline
 * (citó «Cheti Chand»). Con una FECHA CON NOMBRE detrás, la palabra de
 * delante da igual: «falta para navidad», «cuanto falta pa navidad»,
 * «days till christmas», «falta pro natal». Solo para días con nombre:
 * con fechas sueltas se sigue exigiendo la pregunta completa.
 */
const LENIENT_COUNTDOWN_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:\S+\s+){0,2}(?:falta|queda)n?(?:\s+\S+)?\s+(?:para|pa)\s+(?:el\s+|la\s+)?(.+)$/i, lang: "es" },
  { re: /^(?:\S+\s+){0,3}(?:until|till|til|to)\s+(.+)$/i, lang: "en" },
  { re: /^(?:\S+\s+){0,2}falta(?:m)?(?:\s+\S+)?\s+(?:para|pro|pra)\s+(?:o\s+|a\s+)?(.+)$/i, lang: "pt" },
];

/**
 * 0.1.34 (prueba física, Tab A9+): tras «No tienes recordatorios para
 * mañana», «Haz uno» caía a la enciclopedia y respondía sobre el juego
 * UNO, en inglés. Durante 3 minutos tras una lista vacía, «haz uno» /
 * «crea uno» / «make one» / «faz um» es la oferta de crear uno: se explica
 * cómo pedirlo (sin inventar qué ni cuándo).
 */
let emptyReminderList: { range: "today" | "tomorrow" | null; lang: RouterLang; at: number; turn: number } | null = null;
/** Lote 0.1.132 (D-7): la oferta gemela para notas — ver noteEmptyNoteList. */
let emptyNoteList: { lang: RouterLang; at: number; turn: number } | null = null;
const OFFER_WINDOW_MS = 3 * 60_000;

/**
 * 0.1.37 (auditoría del loop): los estados de seguimiento («¿qué te
 * recuerdo?», «Haz uno») valían 3 minutos para CUALQUIER mensaje, así que
 * «pon un temporizador de 5 minutos» dicho después se convertía en un
 * recordatorio para el lunes, incluso tras «Nuevo chat». Ahora solo valen
 * para el turno SIGUIENTE: la app llama a beginUserTurn() al empezar cada
 * envío (sin esa llamada —tests, tareas— rige solo la ventana de tiempo).
 */
let followupTurn = 0;
export function beginUserTurn(): void {
  followupTurn++;
}
/** Nuevo chat, cambio de conversación o de idioma: se olvida todo seguimiento. */
export function resetConversationState(): void {
  pendingAsk = null;
  pendingStarter = null;
  emptyReminderList = null;
  emptyNoteList = null;
}
function followupExpired(at: number, turn: number, now: Date): boolean {
  const t = now.getTime();
  return t - at > OFFER_WINDOW_MS || t < at || followupTurn > turn + 1;
}
export function noteEmptyReminderList(range: "today" | "tomorrow" | null, lang: RouterLang, now: Date): void {
  emptyReminderList = { range, lang, at: now.getTime(), turn: followupTurn };
}
/**
 * Lote 0.1.132 (auditoría n.º 2, D-7): la oferta de crear una
 * nota tras la lista vacía, gemela de la de recordatorios. La
 * de recordatorios existía desde la 0.1.34 y la de notas no:
 * tras «Todavía no tienes notas guardadas», el «haz una» del
 * usuario caía al modelo. Se arma al salir la lista de notas
 * vacía (solo con persona, como su gemela) y su aceptación
 * abre el arrancador de nota, que pregunta qué guardar.
 */
export function noteEmptyNoteList(lang: RouterLang, now: Date): void {
  emptyNoteList = { lang, at: now.getTime(), turn: followupTurn };
}
const OFFER_CREATE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:s[ií],?\s+|vale,?\s+|ok,?\s+|bueno,?\s+)?(?:haz(?:me)?|crea(?:me)?|cr[eé]ame|pon(?:me)?|agr[eé]ga(?:me)?|a[ñn][aá]de(?:me)?)\s+(?:uno|un\s+recordatorio)$/i, lang: "es" },
  { re: /^(?:yes,?\s+|ok,?\s+|sure,?\s+)?(?:make|create|add|set)\s+(?:me\s+)?(?:one|a\s+reminder)$/i, lang: "en" },
  { re: /^(?:sim,?\s+|ok,?\s+)?(?:faz|fa[cç]a|cria|crie|p[oõ]e|coloca)\s+(?:um|um\s+lembrete)$/i, lang: "pt" },
];
function offerCreateAction(t: string, now: Date): ToolAction | null {
  const offer = emptyReminderList;
  if (!offer || followupExpired(offer.at, offer.turn, now)) return null;
  for (const { re, lang } of OFFER_CREATE_RULES) {
    if (re.test(t)) return { kind: "reminderOfferCreate", range: offer.range, lang };
  }
  return null;
}

const NOTE_OFFER_CREATE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:s[ií],?\s+|vale,?\s+|ok,?\s+|bueno,?\s+)?(?:haz(?:me)?|crea(?:me)?|cr[eé]ame|pon(?:me)?|agr[eé]ga(?:me)?|a[ñn][aá]de(?:me)?)\s+una$/i, lang: "es" },
  { re: /^(?:yes,?\s+|ok,?\s+|sure,?\s+)?(?:make|create|add|write)\s+(?:me\s+)?one$/i, lang: "en" },
  { re: /^(?:sim,?\s+|ok,?\s+)?(?:faz|fa[cç]a|cria|crie|p[oõ]e|coloca|escreve)\s+uma$/i, lang: "pt" },
];
function noteOfferCreateAction(t: string, now: Date): ToolAction | null {
  const offer = emptyNoteList;
  if (!offer || followupExpired(offer.at, offer.turn, now)) return null;
  for (const { re, lang } of NOTE_OFFER_CREATE_RULES) {
    if (re.test(t)) return { kind: "noteStarter", lang };
  }
  return null;
}

/**
 * 0.1.35: «ponme un recordatorio para el lunes» → NIDO pregunta «¿Qué
 * quieres que te recuerde el lunes?». La respuesta («pagar la luz») era un
 * mensaje suelto que caía al modelo y el recordatorio nunca se creaba.
 * Durante 3 minutos, una respuesta corta que no es otra cosa se toma como
 * el contenido de ese recordatorio. «no», «cancela», «olvídalo» lo anulan.
 */
let pendingAsk: { dueAt: string; lang: RouterLang; at: number; turn: number; repeat: ReminderRepeat | null } | null = null;
export function notePendingReminderAsk(dueAt: string, lang: RouterLang, now: Date, repeat: ReminderRepeat | null = null): void {
  pendingAsk = { dueAt, lang, at: now.getTime(), turn: followupTurn, repeat };
  // Una sola pregunta abierta a la vez: esta cierra un arrancador abierto.
  pendingStarter = null;
}
/** Se creó el recordatorio por otra vía: la pregunta ya no está abierta. */
export function clearPendingReminderAsk(): void {
  pendingAsk = null;
}
// 0.1.37: «no, gracias», «no quiero nada», «no thanks», «não, obrigado»
// también anulan (antes solo la palabra exacta y se guardaba «no, gracias»).
const ASK_CANCEL_RE =
  /^(?:(?:no|nada|nope|nah|n[aã]o)(?:$|[\s,.!]+(?!olvid|te\s+olvid|forget|esque[cç])\S*)|cancela(?:r)?|olv[ií]dalo|d[eé]jalo|nevermind|never\s+mind|cancel|forget\s+it|nothing|deixa|esquece|cancelar)/iu;
// Acuses que no son contenido («sí», «ok», «espera», «gracias»).
const ASK_ACK_RE =
  /^(?:s[ií]|ok(?:ay)?|vale|bueno|claro|espera|un\s+momento|gracias|yes|yeah|sure|wait|thanks|thank\s+you|sim|t[aá]|beleza|obrigad[oa]|perai|espera\s+a[ií])$/iu;
// Peticiones creativas o de conversación: no son lo que hay que recordar.
const ASK_NOT_CONTENT_RE =
  /^(?:escr[ií]be(?:me)?|crea(?:me)?|cu[eé]nta(?:me)?|dime|h[aá]blame|expl[ií]ca(?:me)?|traduce|resume|write|tell\s+me|make\s+up|explain|translate|summari[sz]e|escreva|conte|me\s+conta|fale|explique|traduza|resuma)(?![\p{L}])/iu;
function pendingFillAction(t: string, now: Date, peek = false): ToolAction | null {
  const p = pendingAsk;
  if (!p || followupExpired(p.at, p.turn, now)) return null;
  const s = t.trim().replace(/(?<![.!])[.!]+$/, "");
  if (ASK_CANCEL_RE.test(s)) {
    // V-4 (paridad con PC): la anulación se consume donde se
    // ejecuta, no donde se clasifica: en modo peek (la pasada que
    // prepara el envío sin ejecutarlo) se mira sin borrar.
    if (!peek) pendingAsk = null;
    return null;
  }
  const words = s.split(/\s+/).filter(Boolean);
  if (words.length < 1 || words.length > 10 || /\?/.test(s)) return null;
  if (ASK_ACK_RE.test(s) || ASK_NOT_CONTENT_RE.test(s)) return null;
  // Una orden completa (temporizador, otro recordatorio, un dato para
  // recordar, una cuenta) es un mensaje nuevo, no la respuesta.
  if (
    extractTimerAction(s) ||
    extractReminderAction(s, now) ||
    reminderMissingText(s) ||
    extractCalcAction(s) ||
    extractPeople(s).length > 0 ||
    extractRememberFact(s) ||
    extractImplicitFact(s)
  ) {
    return null;
  }
  if (/^(?:qu[eé]|c[oó]mo|cu[aá]nto|cu[aá]ndo|d[oó]nde|por qu[eé]|qui[eé]n|cu[aá]l|what|how|when|where|why|who|which|o que|como|quanto|quando|onde|quem|qual)(?![\p{L}])/iu.test(s)) return null;
  const text = s.replace(/^(?:(?:para|de|to|for|que|that|about|sobre)\s+)+/i, "").trim();
  if (text.length < 2) return null;
  // No se consume aquí: la puerta del chat y el loop lo consultan los dos;
  // se borra al crear el recordatorio.
  return { kind: "reminderFill", text, dueAt: p.dueAt, lang: p.lang, repeat: p.repeat };
}

/**
 * 0.1.106 (Defecto E): los ARRANCADORES incompletos — entre ellos los
 * ejemplos que el PROPIO app sugiere («remind me to», «save a note:»,
 * «guarda una nota:», «manda un mensaje a» y sus equivalentes). Todas
 * las reglas de contenido exigen el texto tras el verbo, así que el
 * arrancador pelado no lo capturaba nadie: caía al bucle del modelo y
 * en el peldaño de 1024 moría en la guarda de presupuesto, mientras
 * el mensaje COMPLETO pasaba por la vía determinista. Ahora el
 * arrancador se reconoce como intención empezada: se responde con la
 * pregunta de SU herramienta (la del dueño para la nota: «¿Qué nota
 * quieres salvar?») y la respuesta del usuario, en el turno
 * siguiente, completa la intención — el mismo trato que la casa ya
 * daba al recordatorio con fecha sin texto (pendingAsk).
 */
let pendingStarter: { tool: "note" | "reminder" | "message"; lang: RouterLang; at: number; turn: number } | null = null;
export function notePendingStarter(tool: "note" | "reminder" | "message", lang: RouterLang, now: Date): void {
  pendingStarter = { tool, lang, at: now.getTime(), turn: followupTurn };
  // Una sola pregunta abierta a la vez: la nueva cierra la anterior.
  pendingAsk = null;
}
/** El arrancador se consumió o se anuló: la pregunta ya no está abierta. */
export function clearPendingStarter(): void {
  pendingStarter = null;
}

// Solo la forma PELADA (el verbo y nada más, con la puntuación que
// teclea una persona): un arrancador jamás roba un mensaje con
// contenido, que ya capturaron las reglas de contenido de arriba.
const STARTER_RULES: Array<{ re: RegExp; tool: "note" | "reminder" | "message"; lang: RouterLang }> = [
  { re: new RegExp(`^${POLITE}remind me(?: to)?$`, "i"), tool: "reminder", lang: "en" },
  { re: new RegExp(`^${POLITE}recu[ée]rdame(?: que)?$`, "i"), tool: "reminder", lang: "es" },
  { re: new RegExp(`^${POLITE}(?:ponme|crea|cr[eé]a|haz|hacer|agrega|a[ñn]ade)(?:me)? un recordatorio$`, "i"), tool: "reminder", lang: "es" },
  { re: new RegExp(`^${POLITE}lembra-me de$`, "i"), tool: "reminder", lang: "pt" },
  { re: new RegExp(`^${POLITE}lembre-me de$`, "i"), tool: "reminder", lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:cria|faz|fa[çc]a|p[õo]e|coloca) um lembrete$`, "i"), tool: "reminder", lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:save|take|make|write|add|create)(?:\\s+a)?\\s+note:?\\s*$`, "i"), tool: "note", lang: "en" },
  // Auditoría 0.1.146 (A-04): gemelas de «ponme un recordatorio» y de
  // «nota:» que el inglés no tenía.
  { re: new RegExp(`^${POLITE}(?:set|create|make|add)(?:\\s+me)?\\s+a\\s+reminder$`, "i"), tool: "reminder", lang: "en" },
  { re: new RegExp(`^${POLITE}note\\s*:$`, "i"), tool: "note", lang: "en" },
  // Sin verbos pelados de una palabra («anota», «apunta»): la suite
  // adversaria de la casa los sella como demasiado ambiguos para
  // disparar nada. Solo formas con su objeto o la locución entera.
  // Lote 0.1.132 (D-6): el artículo es opcional en el arrancador
  // como en la captura («crea nota» abre la pregunta igual que
  // «crea una nota»); el objeto «nota» sigue exigido.
  { re: new RegExp(`^${POLITE}(?:toma nota|(?:guarda|crea|haz|escribe|agrega|a[ñn]ade)(?:\\s+una)?\\s+nota):?\\s*$`, "i"), tool: "note", lang: "es" },
  { re: new RegExp(`^${POLITE}(?:toma nota|tome nota|(?:salva|salve|cria|crie|escreve|escreva|guarda|guarde)(?:\\s+uma)?\\s+nota):?\\s*$`, "i"), tool: "note", lang: "pt" },
  // «nota:» pelado, como la regla de contenido de la casa: solo con
  // los dos puntos («nota» sola es demasiado común). La palabra es
  // igual en es y pt; el idioma fino lo fija la interfaz al llamar.
  { re: new RegExp(`^${POLITE}nota\\s*:$`, "i"), tool: "note", lang: "es" },
  { re: new RegExp(`^${POLITE}send (?:a )?message(?: to)?$`, "i"), tool: "message", lang: "en" },
  { re: new RegExp(`^${POLITE}(?:manda|env[ií]a)(?:me)? un mensaje(?: a)?$`, "i"), tool: "message", lang: "es" },
  { re: new RegExp(`^${POLITE}(?:envia|envie|manda|mande) uma mensagem(?: (?:ao|a|para))?$`, "i"), tool: "message", lang: "pt" },
];
function starterAction(t: string): ToolAction | null {
  for (const { re, tool, lang } of STARTER_RULES) {
    if (!re.test(t)) continue;
    return tool === "note"
      ? { kind: "noteStarter", lang }
      : tool === "reminder"
        ? { kind: "reminderStarter", lang }
        : { kind: "messageStarter", lang };
  }
  return null;
}

/**
 * La respuesta a la pregunta del arrancador, en el turno siguiente:
 * el contenido que faltaba. Las guardas son las de pendingFillAction
 * (anulación que CONSUME la pregunta, acuses, peticiones creativas,
 * preguntas), con dos diferencias de fondo: las órdenes completas ya
 * las capturaron las reglas de arriba (esto solo se consulta al
 * final, como pendingFillAction), y el contenido de un recordatorio
 * PUEDE traer su cuándo («call mom tomorrow at 5»): el bucle lo
 * reparsea como la frase completa, así que aquí no se rechaza por
 * parecer una orden de recordatorio. Como en pendingFillAction, el
 * estado no se consume aquí: lo limpia quien ejecuta el relleno.
 */
function starterFillAction(t: string, now: Date, peek = false): ToolAction | null {
  const p = pendingStarter;
  if (!p || followupExpired(p.at, p.turn, now)) return null;
  const s = t.trim().replace(/(?<![.!])[.!]+$/, "");
  if (ASK_CANCEL_RE.test(s)) {
    // V-4 (paridad con PC): como en pendingFillAction.
    if (!peek) pendingStarter = null;
    return null;
  }
  if (ASK_ACK_RE.test(s) || ASK_NOT_CONTENT_RE.test(s)) return null;
  if (/\?/.test(s)) return null;
  if (/^(?:qu[eé]|c[oó]mo|cu[aá]nto|cu[aá]ndo|d[oó]nde|por qu[eé]|qui[eé]n|cu[aá]l|what|how|when|where|why|who|which|o que|como|quanto|quando|onde|quem|qual)(?![\p{L}])/iu.test(s)) return null;
  if (p.tool === "note") {
    if (s.length < 2 || s.length > 600) return null;
    return { kind: "noteStarterFill", title: noteTitleFrom(s), body: s, lang: p.lang };
  }
  const words = s.split(/\s+/).filter(Boolean);
  if (p.tool === "reminder") {
    if (words.length < 1 || words.length > 20) return null;
    return { kind: "reminderStarterFill", text: s, lang: p.lang };
  }
  if (words.length < 1 || words.length > 4) return null;
  return { kind: "messageStarterFill", to: s, lang: p.lang };
}

/** Fecha (00:00 local) de un día con nombre (Navidad, Año Nuevo…), o null. */
export function namedDayTarget(raw: string, now: Date, lang: RouterLang): { target: Date; label: string } | null {
  const t = raw.trim().replace(/(?<![?.!])[?.!]+$/, "");
  for (const n of NAMED_DAYS) {
    if (!n.re.test(t)) continue;
    const d = new Date(now.getFullYear(), n.month, n.day);
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (d.getTime() < today.getTime()) d.setFullYear(d.getFullYear() + 1);
    return { target: d, label: n.label[lang] };
  }
  return null;
}

/** Fecha (00:00 local) de lo nombrado, o null si no se entiende. */
export function countdownTarget(raw: string, now: Date, lang: RouterLang): { target: Date; label: string } | null {
  const t = raw.trim().replace(/(?<![?.!])[?.!]+$/, "");
  {
    const named = namedDayTarget(t, now, lang);
    if (named) return named;
  }
  // Desde el inicio del día: «el 13 de octubre» dicho el 13 a las 10 es HOY
  // (con la hora real, la hora por defecto de las 9 ya habría pasado y la
  // fecha saltaba a mañana).
  const iso = parseReminderDateTime(t, new Date(now.getFullYear(), now.getMonth(), now.getDate()));
  if (!iso) return null;
  const at = new Date(iso);
  // Una fecha («el 25 de diciembre», «el viernes») no lleva etiqueta: la
  // respuesta ya nombra el día.
  return { target: new Date(at.getFullYear(), at.getMonth(), at.getDate()), label: "" };
}

const TIMER_CANCEL_RULES: Array<{ re: RegExp; q: string; lang: RouterLang }> = [
  { re: /^(?:cancela|cancelar|quita|quitar|borra|borrar|para|det[eé]n|apaga)\s+(?:el\s+|mi\s+)?temporizador$/i, q: "temporizador", lang: "es" },
  { re: /^(?:cancel|stop|delete|remove|turn off)\s+(?:the\s+|my\s+)?timer$/i, q: "timer", lang: "en" },
  { re: /^(?:cancela|cancele|cancelar|para|pare|parar|apaga|apague|desliga|desligue)\s+(?:o\s+|meu\s+)?temporizador$/i, q: "temporizador", lang: "pt" },
];

const MEMORY_FORGET_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:olvida|olv[ií]date de|borra de (?:tu|mi|la) memoria)\s+(?!(?:eso|esto|lo)$).{2,}/i, lang: "es" },
  // ADV-M2 (2026-11-01): las familias elimina/quita/apaga con «de la
  // memoria» quedaban en silencio (el modelo asentía sin borrar nada).
  // Misma guía honesta, misma guardia: un resto que es solo «eso» no
  // dispara («déjalo» no es una orden de memoria).
  { re: /^(?:elimina|quita|apaga|borra)\s+de\s+(?:la|tu|mi)\s+memoria\s+(?!(?:eso|esto|lo)$).{2,}/i, lang: "es" },
  // El objeto directo «el hecho»: «borra el hecho de la clínica».
  { re: /^(?:borra|elimina|quita)\s+(?:el|ese|este)\s+hecho\s+(?!(?:eso|esto|lo)$).{2,}/i, lang: "es" },
  // Objeto primero, memoria al final: «elimina mi dirección de la memoria».
  { re: /^(?:borra|elimina|quita|apaga)\s+(?:mi|tu|la|el|esa|esta)\s+.{2,}?\s+de\s+(?:la|tu|mi)\s+memoria$/i, lang: "es" },
  // «forget it» / «forget about it» es «déjalo», no una orden de memoria.
  { re: /^(?:forget|delete from your memory|erase from your memory)\s+(?!(?:it|that|about it|about that|this)$).{2,}/i, lang: "en" },
  // EN con el objeto primero: «delete my address from your memory».
  { re: /^(?:delete|erase|remove)\s+(?:my|the)\s+.{2,}?\s+from\s+(?:your|the)\s+memory$/i, lang: "en" },
  // Auditoría 0.1.146 (A-04): las gemelas de las dos familias que solo
  // tenía el español: «remove from your memory …» y «delete the fact …».
  { re: /^(?:remove|delete|erase|clear)\s+from\s+(?:your|my|the)\s+memory\s+(?!(?:it|that|this)$).{2,}/i, lang: "en" },
  { re: /^(?:delete|remove|erase)\s+(?:the|that|this)\s+fact\s+(?!(?:it|that|this)$).{2,}/i, lang: "en" },
  { re: /^(?:esque[cç]a|esquece|apaga da (?:sua )?mem[oó]ria|apague da mem[oó]ria)\s+(?!(?:isso|isto)$).{2,}/i, lang: "pt" },
  // B18 (barrido «revisa todo», clase 1): PT con el objeto primero,
  // espejo de es/en: «apaga meu endereço da memória» y «exclui meu
  // endereço da memória» daban null y la orden caía al modelo.
  // ROMPER F4-6 (2026-12-21): la misma regla gana «tira/tire», como la
  // gemela «tira da memória» y el «quita» español.
  { re: /^(?:apaga|apague|exclui|exclua|elimina|deleta|remove|tira|tire)\s+(?:meu|minha|o|a|esse|essa|este|esta)\s+.{2,}?\s+da\s+(?:sua\s+)?mem[oó]ria$/i, lang: "pt" },
  // Auditoría 0.1.146 (A-04): gemelas de «elimina de la memoria …» y
  // «borra el hecho …».
  { re: /^(?:exclui|exclua|remove|remova|tira|tire|deleta|delete)\s+da\s+(?:sua\s+|minha\s+)?mem[oó]ria\s+(?!(?:isso|isto)$).{2,}/i, lang: "pt" },
  { re: /^(?:apaga|apague|exclui|exclua|remove|remova|deleta)\s+(?:o|esse|este)\s+fato\s+(?!(?:isso|isto)$).{2,}/i, lang: "pt" },
];

// --------------------------------------------------------------- tiempo

const TIME_RULES: Array<{ re: RegExp; what: "time" | "date"; lang: RouterLang }> = [
  // 0.1.30: «dime la hora» caía al conocimiento y el modelo inventaba la hora.
  { re: /^(?:qu[eé] hora es(?: ahora)?|qu[eé] horas son|tienes la hora|me (?:dices|das) la hora|d[ií]me la hora|la hora|hora|hora actual)$/i, what: "time", lang: "es" },
  { re: /^(?:qu[eé] (?:d[ií]a|fecha) es(?: hoy)?|a qu[eé] (?:d[ií]a|fecha) estamos|qu[eé] d[ií]a es hoy|cu[aá]l es la fecha(?: de hoy)?)$/i, what: "date", lang: "es" },
  { re: /^(?:what time is it(?: now)?|what(?:'s| is) the time(?: now)?|do you have the time|tell me the time|current time|time please|the time)$/i, what: "time", lang: "en" },
  { re: /^(?:what(?:'s| is) (?:the date|today'?s date|the day)(?: today)?|what day is (?:it|today)(?: today)?|what(?:'s| is) today)$/i, what: "date", lang: "en" },
  // ROMPER F4-7 (2026-12-21): la forma de posesión «você tem horas?»,
  // espejo del «tienes la hora» español.
  { re: /^(?:que horas s[aã]o(?: agora)?|me diz as horas|diga as horas|hora atual|(?:você\s+)?tem\s+(?:as\s+)?horas)$/i, what: "time", lang: "pt" },
  { re: /^(?:que dia [eé] hoje|qual [eé] a data(?: de hoje)?|que dia [eé] hoje\??)$/i, what: "date", lang: "pt" },
];

// ROMPER F2-8 (2026-12-21): la hora de OTRA ciudad. No existe
// herramienta de zona horaria y la ruta «time» solo cubre la hora
// local: las 9 frases auditadas (3 ciudades × 3 idiomas) daban null
// en las tres rutas y caían al modelo, que inventaba la hora. La
// cura asentada es la honestidad determinista (como la de moneda):
// sin conexión no se puede saber la hora de otro lugar. Un reloj
// mundial real sería función nueva, decisión aparte del dueño.
const TIME_CITY_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:qu[eé] hora es|qu[eé] horas son)(?: ahora)? en (.+)$/i, lang: "es" },
  { re: /^(?:what time is it(?: now)?|what(?:'s| is) the time) in (.+)$/i, lang: "en" },
  { re: /^que horas s[aã]o(?: agora)? em (.+)$/i, lang: "pt" },
];

// ------------------------------------------------- día de la semana

// 0.1.41 (prueba física): «que dia cae el 25 de diciembre» caía al modelo,
// que contestó «está en el día de la Navidad» sin decir el día. Es una
// cuenta de calendario: se resuelve aquí, sin modelo.
const MONTH_LOOKUP: Record<string, number> = (() => {
  const names: Array<[string[], number]> = [
    [["enero", "january", "jan", "janeiro"], 1],
    [["febrero", "february", "feb", "fevereiro"], 2],
    [["marzo", "march", "mar", "marco", "março"], 3],
    [["abril", "april", "apr"], 4],
    [["mayo", "may", "maio"], 5],
    [["junio", "june", "jun", "junho"], 6],
    [["julio", "july", "jul", "julho"], 7],
    [["agosto", "august", "aug"], 8],
    [["septiembre", "setiembre", "september", "sep", "sept", "setembro"], 9],
    [["octubre", "october", "oct", "outubro"], 10],
    [["noviembre", "november", "nov", "novembro"], 11],
    [["diciembre", "december", "dec", "dezembro"], 12],
    // 0.1.99 (auditoría carril 3, A-M2): las abreviaturas es/pt que
    // faltaban — la tabla solo traía las inglesas (jan, dec…) y
    // «qué día cae el 25 de dic» / «que dia cai 25 de dez» daban null.
    // Son las de rag/dates.ts: ene, fev, abr, mai, ago, set, out,
    // dic, dez (las en ya estaban arriba).
    [["ene"], 1],
    [["fev"], 2],
    [["abr"], 4],
    [["mai"], 5],
    [["ago"], 8],
    [["set"], 9],
    [["out"], 10],
    [["dic"], 12],
    [["dez"], 12],
  ];
  const out: Record<string, number> = {};
  for (const [list, n] of names) for (const w of list) out[w] = n;
  return out;
})();

const WEEKDAY_RULES: Array<{ re: RegExp; lang: RouterLang; order: "dm" | "md-or-dm" }> = [
  {
    // 0.1.99 (T-33): la desnuda sin «de» («qué día cae el 15
    // ene») entra igual que con «de», como en el recordatorio.
    re: /^(?:en\s+)?qu[eé]\s+d[ií]a(?:\s+de\s+la\s+semana)?\s+(?:cae|es|ser[aá]|fue|toca)\s+(?:el\s+)?(\d{1,2})\s+(?:de\s+)?([\p{L}]+)(?:\s+(?:de|del)\s+(\d{4}))?$/iu,
    lang: "es",
    order: "dm",
  },
  {
    re: /^(?:em\s+)?que\s+dia(?:\s+da\s+semana)?\s+(?:cai|[eé]|ser[aá]|foi)\s+(?:o\s+(?:dia\s+)?)?(\d{1,2})\s+(?:de\s+)?([\p{L}]+)(?:\s+de\s+(\d{4}))?$/iu,
    lang: "pt",
    order: "dm",
  },
  {
    re: /^what\s+day(?:\s+of\s+the\s+week)?\s+(?:is|was|will\s+be|does)\s+(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+of\s+([a-z]+)(?:,?\s+(\d{4}))?(?:\s+fall\s+on)?$/i,
    lang: "en",
    order: "dm",
  },
  {
    // 0.1.99 (T-28, H-Z4-3): la abreviatura con punto («what day is
    // Sept. 15») entra igual que sin punto, como en el recordatorio.
    re: /^what\s+day(?:\s+of\s+the\s+week)?\s+(?:is|was|will\s+be|does)\s+([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?(?:\s+fall\s+on)?$/i,
    lang: "en",
    order: "md-or-dm",
  },
];

function stripAccents(w: string): string {
  return w.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** «qué día cae el 25 de diciembre» → { year, month, day } o null. */
export function weekdayAction(t: string, now: Date): ToolAction | null {
  const q = t.replace(/^[¿\s]+/, "").replace(/(?<![?\s.])[?\s.]+$/, "");
  for (const { re, lang, order } of WEEKDAY_RULES) {
    const m = re.exec(q);
    if (!m) continue;
    const dayRaw = order === "dm" ? m[1] : m[2];
    const monthRaw = order === "dm" ? m[2] : m[1];
    const month = MONTH_LOOKUP[stripAccents(monthRaw)] ?? MONTH_LOOKUP[monthRaw.toLowerCase()];
    const day = Number(dayRaw);
    if (!month || !day) return null;
    let year = m[3] ? Number(m[3]) : now.getFullYear();
    const daysInMonth = new Date(year, month, 0).getDate();
    if (day > daysInMonth && !(month === 2 && day === 29 && !m[3])) return null;
    if (!m[3]) {
      // Sin año: la próxima vez que llegue esa fecha (hoy cuenta).
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      while (new Date(year, month - 1, day) < today || new Date(year, month, 0).getDate() < day) year += 1;
    }
    return { kind: "weekday", year, month, day, lang };
  }
  return null;
}

// ---------------------------------------------------------------- notas

// Lote 0.1.132 (auditoría n.º 2, D-6): el artículo es opcional
// en la captura con sustantivo («crea nota: …», «create
// note: …», «cria nota: …», «take note: …») como ya lo era
// en las formas sin sustantivo («anota: …»): los seis verbos
// medidos daban null sin artículo y la frase caía al modelo.
const NOTE_SAVE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  {
    re: new RegExp(
      // 0.1.42 (barrido): «apúntame» con tilde; «anota en tu memoria…» es
      // memoria (rememberRouter), no una nota.
      `^${POLITE}(?!(?:anota|apunta|guarda)(?:lo)?\\s+en\\s+(?:tu|la)\\s+memoria)(?!anota\\s+a[ií](?:\\s|:))(?:an[oó]ta(?:me)?|ap[uú]nta(?:me)?|toma nota|(?:guarda|crea|haz|escribe|agrega|a[ñn]ade)(?:\\s+una)?\\s+nota)(?:\\s+(?:que diga|diciendo|que|de|con)|:)?\\s+(.+)$`,
      "is",
    ),
    lang: "es",
  },
  {
    re: new RegExp(
      `^${POLITE}(?:(?:take|make|write|save|add|create)(?:\\s+a)?\\s+note|write down|jot down|note)(?:\\s+(?:saying|that|of)|:)?\\s+(.+)$`,
      "is",
    ),
    lang: "en",
  },
  {
    re: new RegExp(
      `^${POLITE}(?:anota a[ií]|anote|tome nota|toma nota|(?:salva|salve|cria|crie|escreve|escreva|guarda|guarde)(?:\\s+uma)?\\s+nota)(?:\\s+(?:dizendo|que|de)|:)?\\s+(.+)$`,
      "is",
    ),
    lang: "pt",
  },
  // Pruebas adversarias del 2026-11-03: «nota: llamar a Juan» y «nota:
  // ligar para o João» caían al chat mientras «note: call John» guardaba
  // la nota. Solo con los dos puntos: «nota» sola es demasiado común.
  // La palabra es igual en es y pt; settleSharedLang fija el idioma.
  { re: new RegExp(`^${POLITE}nota\\s*:\\s*(.+)$`, "is"), lang: "es" },
];

const NOTE_LIST_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:(?:mu[eé]strame|lista|listar|ver|dame|ens[eé][ñn]ame|abre)\s+)?(?:mis|las|todas las|todas mis)\s+notas(?: guardadas)?$|^qu[eé] notas tengo(?: guardadas)?$|^cu[aá]les son mis notas$|^notas$|^l[eé]e(?:me)? (?:todas )?mis notas$/i, lang: "es" },
  // ROMPER F4-3 (2026-12-21): «what are my notes» y «quais são minhas
  // notas» no tenían espejo del «cuáles son mis notas» español.
  { re: /^(?:(?:show|list|see|open)(?: me)?\s+)?(?:my|all|all my)\s+notes$|^what notes do i have(?: saved)?$|^what are my notes(?: saved)?$|^read (?:me )?(?:all )?my notes$/i, lang: "en" },
  { re: /^(?:(?:mostra|mostre|lista|listar|ver|abre)\s+)?(?:minhas|as minhas|as|todas as)\s+notas$|^quais notas eu tenho$|^que notas (?:eu )?tenho(?: salvas)?$|^quais s[aã]o (?:as )?minhas notas$|^(?:l[eê]|leia)(?: todas)?(?: as)? minhas notas$/i, lang: "pt" },
];

// 0.1.14 (guía de usuario): "qué recordatorios tengo" no tenía camino propio.
// 0.1.19: el alcance temporal ("…hoy", "…mañana", "…para hoy") rompía el
// anclaje y la frase caía al modelo (evidencia física en tablet + sonda de
// routing 2026-10-12). El alcance se separa ANTES de aplicar estas reglas
// (splitReminderScope) y la lista se filtra por día en el handler.
const REMINDER_LIST_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  {
    re: /^(?:(?:mu[eé]strame|lista|listar|ver|dame|ens[eé][ñn]ame)\s+)?(?:mis|los|todos los|todos mis)\s+recordatorios(?: pendientes)?$|^(?:(?:dime|d[ií]game)\s+)?(?:qu[eé]|cu[aá]les)\s+recordatorios\s+(?:tengo|hay)(?: pendientes)?$|^(?:(?:dime|d[ií]game)\s+)?cu[aá]les son mis recordatorios$|^recordatorios$|^lista de recordatorios$|^tengo alg[uú]n recordatorio$|^qu[eé] tengo pendiente$|^qu[eé] (?:me )?(?:queda|falta) pendiente$|^qu[eé] hay pendiente$/i,
    lang: "es",
  },
  {
    // ROMPER F4-3 (2026-12-21): «what are my reminders», espejo del
    // «cuáles son mis recordatorios».
    re: /^(?:(?:show|list|see)(?: me)?\s+)?(?:my|all|all my)\s+reminders$|^(?:tell me\s+)?what reminders (?:do i have|i have)$|^(?:tell me\s+)?what (?:are my reminders|my reminders are)$|^do i have any reminders$|^what'?s pending$|^what do i have pending$/i,
    lang: "en",
  },
  {
    // ROMPER F4-3 (2026-12-21): «quais são meus lembretes», espejo del
    // «cuáles son mis recordatorios».
    re: /^(?:(?:mostra|mostre|lista|listar|ver)\s+)?(?:meus|os|todos os)\s+lembretes$|^(?:(?:me\s+diz|me\s+diga|diga-me)\s+)?(?:que|quais)\s+lembretes\s+(?:eu\s+)?tenho$|^(?:(?:me\s+diz|me\s+diga|diga-me)\s+)?quais s[aã]o (?:os )?meus lembretes$|^tenho algum lembrete$|^o que (?:eu )?tenho pendente$|^o que (?:tem|h[aá]) pendente$/i,
    lang: "pt",
  },
];

const NOTE_READ_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:lee|leer|l[eé]eme|abre|mu[eé]strame|qu[eé] dice)\s+(?:la|mi)\s+nota\s+(?:de\s+|del\s+|sobre\s+|llamada\s+|que se llama\s+)?(.+)$/i, lang: "es" },
  { re: /^(?:read|open|show(?: me)?)\s+(?:the|my)\s+note\s+(?:about\s+|called\s+|named\s+|on\s+|for\s+)?(.+)$/i, lang: "en" },
  // 0.1.34: «read the shopping note» (el título delante de «note»).
  { re: /^(?:read|open|show(?: me)?)\s+(?:the|my)\s+(.+?)\s+note$/i, lang: "en" },
  { re: /^(?:l[eê]|ler|leia|abre|abra|mostra|mostre)\s+(?:a|minha)\s+nota\s+(?:de\s+|do\s+|da\s+|sobre\s+|chamada\s+)?(.+)$/i, lang: "pt" },
];

/**
 * Auditoría final (F-6): el marco de título explícito de
 * una nota («titulada X con el texto Y» y sus gemelos
 * en/pt). Sin partirlo, el marco entero caía al cuerpo y
 * el título derivado salía con el andamiaje dentro
 * («titulada Compras con el texto…», medido en
 * superficie). Devuelve {title, body} o null si la nota
 * no trae el marco. Paridad con NIDO PC.
 */
const TITLED_NOTE_RES: RegExp[] = [
  /^titulada?\s+(.+?)\s+con\s+(?:el\s+)?texto\s+(.+)$/i,
  /^titled\s+(.+?)\s+with\s+(?:the\s+)?text\s+(.+)$/i,
  /^intitulada?\s+(.+?)\s+com\s+(?:o\s+)?texto\s+(.+)$/i,
  // Segunda auditoría (F-6, el resto): el marco con el sustantivo
  // «título» y «que diga» — la forma de la evidencia original de
  // af3b y de af21 («con el título «X» que diga: Y»). Sin partirlo,
  // el título derivado salía «el título «X» que». El título puede
  // venir entre comillas («», " o ') o a pelo.
  /^(?:con\s+)?(?:el\s+)?t[íi]tulo\s+(?:«|"|')?(.+?)(?:»|"|')?\s+que\s+diga:?\s+(.+)$/i,
  /^(?:with\s+)?(?:the\s+)?title\s+(?:«|"|')?(.+?)(?:»|"|')?\s+(?:that\s+says|saying):?\s+(.+)$/i,
  /^(?:com\s+)?(?:o\s+)?t[íi]tulo\s+(?:«|"|')?(.+?)(?:»|"|')?\s+que\s+diga:?\s+(.+)$/i,
  // Y la forma adjetiva con «que diga» en vez de «con el texto».
  /^titulada?\s+(.+?)\s+que\s+diga:?\s+(.+)$/i,
  /^titled\s+(.+?)\s+(?:that\s+says|saying):?\s+(.+)$/i,
  /^intitulada?\s+(.+?)\s+que\s+diga:?\s+(.+)$/i,
];
export function splitTitledNote(body: string): { title: string; body: string } | null {
  for (const re of TITLED_NOTE_RES) {
    const m = re.exec(body.trim());
    if (m) return { title: m[1].trim(), body: m[2].trim() };
  }
  return null;
}

/** Título corto a partir del texto de la nota: primeras palabras, sin puntuación final. */
export function noteTitleFrom(body: string): string {
  const words = body.replace(/[\r\n]+/g, " ").trim().split(/\s+/).slice(0, 6).join(" ");
  const t = words.replace(/(?<![.,;:!?¡¿])[.,;:!?¡¿]+$/, "");
  return t.length > 50 ? `${t.slice(0, 47)}…` : t;
}

// ---------------------------------------------------------- conversión

const NUM = "(-?\\d+(?:[.,]\\d+)?)";
// 0.1.41 (prueba física): «cuantos grades fahrenheit son 30 grados» (con
// la errata «grades») no casaba, caía al modelo y éste contestó al revés
// («30 °F son 86 °C»). El prefijo admite las erratas habituales.
const UNIT = "((?:grad[oe]s? |degrees? |graus? )?[a-záéíóúâêôãõçñº°µ]+)";
// 0.1.19 (sonda de routing): la forma de PREGUNTA no llegaba — "cuántos
// pies son 2 metros" pone la unidad destino delante (reglas inv) y "cuánto
// es 70 kg en libras" no estaba entre los prefijos. La forma imperativa
// ("pasa 5 km a millas") sí funcionaba, así que el éxito en tablet
// dependía de cómo lo pidiera el usuario (o del modelo).
const CONVERT_RULES: Array<{ re: RegExp; lang: RouterLang; inv?: boolean }> = [
  { re: new RegExp(`^(?:convierte|pasa|cambia|transforma|cu[aá]nto(?:s|as)? son|cu[aá]nto es)?\\s*${NUM}\\s*${UNIT}\\s+(?:a|en)\\s+${UNIT}$`, "i"), lang: "es" },
  { re: new RegExp(`^(?:convert|change|turn|how much is|what is)?\\s*${NUM}\\s*${UNIT}\\s+(?:to|in|into)\\s+${UNIT}$`, "i"), lang: "en" },
  { re: new RegExp(`^(?:converte|converta|muda|mude|passa|passe|transforma|transforme|quanto(?:s|as)? s[aã]o)?\\s*${NUM}\\s*${UNIT}\\s+(?:para|em)\\s+${UNIT}$`, "i"), lang: "pt" },
  // 0.1.30: también femenino («cuántas millas son 10 km»).
  { re: new RegExp(`^cu[aá]nt(?:o|a|os|as)\\s+${UNIT}\\s+(?:son|hay(?:\\s+en)?)\\s+${NUM}\\s+${UNIT}$`, "i"), lang: "es", inv: true },
  { re: new RegExp(`^how many\\s+${UNIT}\\s+(?:are|is)(?:\\s+in)?\\s+${NUM}\\s+${UNIT}$`, "i"), lang: "en", inv: true },
  { re: new RegExp(`^quant(?:o|a|os|as)\\s+${UNIT}\\s+s[aã]o\\s+${NUM}\\s+${UNIT}$`, "i"), lang: "pt", inv: true },
];

function unitWord(raw: string): string {
  // "grados celsius" → "celsius"; "°F" → "f".
  const w = raw.trim().toLowerCase().replace(/^(?:grad[oe]s?|degrees?|graus?)\s+/, "").replace(/[º°]/g, "");
  // «grades»/«grado» solos son la misma unidad que «grados».
  return /^grad[oe]s?$/.test(w) ? "grados" : w;
}

// ROMPER F2-9 (2026-12-21): las conversiones COMPUESTAS cotidianas
// («5 pies 6 pulgadas a cm», «1 hora 30 minutos a minutos») daban
// null en las tres lenguas y caían al modelo: el extractor solo
// admitía un valor y un par de unidades. Aquí se acepta la suma de
// dos términos de la MISMA dimensión y se convierte el total: la
// acción sale como una conversión simple del total expresado en la
// primera unidad (5 pies 6 pulgadas = 5,5 pies → cm). La temperatura
// queda fuera: sus unidades llevan desplazamiento y no se suman.
const COMPOUND_CONVERT_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^(?:convierte|pasa|cambia|transforma|cu[aá]nto(?:s|as)? son|cu[aá]nto es)?\\s*${NUM}\\s*${UNIT}\\s+${NUM}\\s*${UNIT}\\s+(?:a|en)\\s+${UNIT}$`, "i"), lang: "es" },
  { re: new RegExp(`^(?:convert|change|turn|how much is|what is)?\\s*${NUM}\\s*${UNIT}\\s+${NUM}\\s*${UNIT}\\s+(?:to|in|into)\\s+${UNIT}$`, "i"), lang: "en" },
  { re: new RegExp(`^(?:converte|converta|muda|mude|passa|passe|transforma|transforme|quanto(?:s|as)? s[aã]o)?\\s*${NUM}\\s*${UNIT}\\s+${NUM}\\s*${UNIT}\\s+(?:para|em)\\s+${UNIT}$`, "i"), lang: "pt" },
];

function compoundConvertAction(t: string): Extract<ToolAction, { kind: "convert" }> | null {
  for (const { re, lang } of COMPOUND_CONVERT_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    if (isAmbiguousThousandsNumber(m[1]) || isAmbiguousThousandsNumber(m[3])) return null;
    const v1 = Number(m[1].replace(",", "."));
    const v2 = Number(m[3].replace(",", "."));
    const u1 = unitWord(m[2]);
    const u2 = unitWord(m[4]);
    const to = unitWord(m[5]);
    try {
      // El segundo término se expresa en la primera unidad y se suma;
      // convertUnits valida unidades y que la dimensión sea la misma.
      const second = convertUnits(v2, u2, u1);
      if (second.category === "temperature") return null;
      convertUnits(v1 + second.value, u1, to); // valida el destino
      return { kind: "convert", value: v1 + second.value, from: u1, to, lang };
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Auditoría completa 2026-10-31 (F1 M-2): un separador seguido de
 * exactamente tres cifras («1,000», «1.000», «12,500») es ambiguo:
 * ¿mil con separador de miles o uno con tres decimales? La ruta de
 * cálculo ya lo rechaza (normalizeCalcText devuelve null); la de
 * conversión lo leía siempre como decimal y «convierte 1,000 metros
 * a kilómetros» respondía 0,001 km en vez de 1 km o de preguntar.
 * Con la ambigüedad presente no hay acción determinista.
 */
export function isAmbiguousThousandsNumber(raw: string): boolean {
  return /^-?\d+[.,]\d{3}$/.test(raw.trim());
}

// ----------------------------------------------------------- calendario

// 0.1.31: «desta semana» (pt) — «minha agenda desta semana» caía al modelo.
const DAY_RE = "(hoy|ma[ñn]ana|esta semana|today|tomorrow|this week|hoje|amanh[aã]|esta semana|desta semana|nesta semana)";
const WEEKDAY_WORDS_RE =
  "(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|monday|tuesday|wednesday|thursday|friday|saturday|sunday|segunda(?:-feira)?|ter[cç]a(?:-feira)?|quarta(?:-feira)?|quinta(?:-feira)?|sexta(?:-feira)?|s[aá]bado|domingo)";
const WEEKDAY_INDEX: Record<string, number> = {
  domingo: 0, sunday: 0, lunes: 1, monday: 1, segunda: 1, martes: 2, tuesday: 2, terça: 2, terca: 2,
  miércoles: 3, miercoles: 3, wednesday: 3, quarta: 3, jueves: 4, thursday: 4, quinta: 4,
  viernes: 5, friday: 5, sexta: 5, sábado: 6, sabado: 6, saturday: 6,
};
const CAL_DAY_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^(?:qu[eé] tengo|tengo algo|tengo alguna cita|qu[eé] hay en (?:mi|la) agenda|mi agenda|mis (?:eventos|citas)|mi calendario)(?: en (?:el|mi|la) (?:calendario|agenda))?(?: (?:de|para))?(?: el)? ${WEEKDAY_WORDS_RE}$`, "i"), lang: "es" },
  { re: new RegExp(`^(?:what do i have|do i have anything|do i have something|what'?s on my (?:calendar|agenda|schedule)|my (?:calendar|agenda|events|schedule))(?: for| on)? ${WEEKDAY_WORDS_RE}$`, "i"), lang: "en" },
  { re: new RegExp(`^(?:o que (?:eu )?tenho|tenho algo|tenho algum compromisso|minha agenda|meus (?:eventos|compromissos))(?: (?:na (?:minha )?agenda|no (?:meu )?calend[aá]rio))?(?: (?:de|para))?(?: (?:na|no|a|o))? ${WEEKDAY_WORDS_RE}$`, "i"), lang: "pt" },
];
/**
 * La semana que viene y el mes (0.1.75): «what's on my calendar next
 * week», «qué tengo la semana que viene», «o que tenho na próxima
 * semana», «qué tengo este mes» caían al modelo, que no ve el calendario.
 */
const CAL_PERIOD_WORDS = "((?:la |a |na )?(?:semana que viene|pr[oó]xima semana|semana que vem)|next week|(?:este|esse|neste|nesse) m[eê]s|this month|(?:el )?mes que viene|(?:o )?m[eê]s que vem|pr[oó]ximo m[eê]s|next month)";
const CAL_PERIOD_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^(?:qu[eé] tengo|tengo algo|qu[eé] hay en (?:mi|la) agenda|mi agenda|mis (?:eventos|citas)|mi calendario)(?: en (?:el|mi|la) (?:calendario|agenda))?(?: (?:de|para))? ${CAL_PERIOD_WORDS}(?: en (?:mi|la|el) (?:agenda|calendario))?$`, "i"), lang: "es" },
  { re: new RegExp(`^(?:what do i have|do i have anything|what'?s on my (?:calendar|agenda|schedule)|my (?:calendar|agenda|events|schedule))(?: for)? ${CAL_PERIOD_WORDS}$`, "i"), lang: "en" },
  { re: new RegExp(`^(?:o que (?:eu )?tenho|tenho algo|minha agenda|meus (?:eventos|compromissos))(?: (?:na (?:minha )?agenda|no (?:meu )?calend[aá]rio))?(?: (?:de|para|para a))? ${CAL_PERIOD_WORDS}$`, "i"), lang: "pt" },
];

/** Inicio y fin de «la semana que viene» (lunes a lunes) o del mes. */
function calendarPeriod(word: string, now: Date, lang: RouterLang): { from: string; to: string; rangeText: string } {
  const w = word.toLowerCase();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (/semana|week/.test(w)) {
    // Próximo lunes (si hoy es lunes, el de la semana siguiente).
    start.setDate(start.getDate() + (((1 - start.getDay() + 7) % 7) || 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 7);
    return { from: start.toISOString(), to: end.toISOString(), rangeText: lang === "en" ? "next week" : lang === "pt" ? "na próxima semana" : "la semana que viene" };
  }
  const next = /viene|vem|pr[oó]ximo|next/.test(w);
  start.setDate(1);
  if (next) start.setMonth(start.getMonth() + 1);
  const end = new Date(start);
  end.setMonth(end.getMonth() + 1);
  const from = !next && now.getTime() > start.getTime() ? now : start;
  return {
    from: from.toISOString(),
    to: end.toISOString(),
    rangeText: next ? (lang === "en" ? "next month" : lang === "pt" ? "no próximo mês" : "el mes que viene") : lang === "en" ? "this month" : lang === "pt" ? "neste mês" : "este mes",
  };
}

const CAL_LIST_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  // 0.1.34 (barrido de paridad): «qué tengo en el calendario hoy» y «o que
  // tenho na agenda hoje» caían al modelo; el inglés sí casaba.
  { re: new RegExp(`^(?:qu[eé] tengo|tengo algo|tengo alguna cita|qu[eé] hay en (?:mi|la) agenda|mi agenda|mis (?:eventos|citas)|mi calendario)(?: en (?:el|mi|la) (?:calendario|agenda))?(?: (?:de|para))? ${DAY_RE}(?: en (?:mi|la|el) (?:agenda|calendario))?$`, "i"), lang: "es" },
  { re: /^(?:mi agenda|mis eventos|mis citas|mi calendario)$/i, lang: "es" },
  { re: new RegExp(`^(?:what do i have|do i have anything|what'?s on my (?:calendar|agenda|schedule)|my (?:calendar|agenda|events|schedule))(?: for)? ${DAY_RE}$`, "i"), lang: "en" },
  { re: /^(?:my calendar|my agenda|my events|my schedule)$/i, lang: "en" },
  { re: new RegExp(`^(?:o que (?:eu )?tenho|tenho algo|minha agenda|meus (?:eventos|compromissos))(?: (?:na (?:minha )?agenda|no (?:meu )?calend[aá]rio))?(?: (?:de|para|para a))? ${DAY_RE}$`, "i"), lang: "pt" },
  { re: /^(?:minha agenda|meus eventos|meus compromissos)$/i, lang: "pt" },
];

/** «de 3 a 5 de diciembre», «del 3 al 5 de mayo», «de 3 a 5 de março». */
const CAL_DAY_RANGE_RE = /(?<![\p{L}])(?:del?|from|dos?)\s+(\d{1,2})\s+(?:al?|to|até|aos?)\s+(\d{1,2})\s+(?:de|of)\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|janeiro|fevereiro|mar[çc]o|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro)(?![\p{L}])/iu;

/** «de 3 a 5», «de 10:30 a 12», «from 3 to 5», «das 3 às 5», «de 3 a 5 de la tarde». */
const CAL_TIME_RANGE_RE = /(?<![\p{L}])(?:de\s+(?:las\s+)?|from\s+|das\s+|entre\s+(?:las\s+)?|between\s+)(\d{1,2})(?::(\d{2}))?\s*(?:a\s+(?:las\s+)?|to\s+|-\s*|[àa]s\s+|y\s+(?:las\s+)?|and\s+|e\s+)(\d{1,2})(?::(\d{2}))?(?![\d:])(?!\s*(?:de|of|del)\s+(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre|january|february|march|april|may|june|july|august|september|october|november|december|janeiro|fevereiro|mar[çc]o|maio|junho|julho|setembro|outubro|novembro|dezembro)(?![\p{L}]))(?!\s*(?:personas|people|pessoas|invitados|guests|convidados|años|years|anos))/iu;

const CAL_CREATE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  // X-12: el evento en medio («put dinner with Ana on the calendar
  // saturday at 8»). Se une lo de antes y lo de después.
  { re: /^(?:put|add)\s+(.+?\s+(?:on|to|in)\s+(?:my|the)\s+(?:calendar|agenda|schedule)\s+(?!of\b|in\b|for the\b).+)$/i, lang: "en" },
  { re: /^(?:pon|agrega|a[ñn]ade|apunta|anota)\s+(.+?\s+en\s+(?:el|mi|la)\s+(?:calendario|agenda)\s+(?!del?\b).+)$/i, lang: "es" },
  { re: /^(?:coloca|coloque|p[õo]e|adiciona|adicione|bota)\s+(.+?\s+(?:no|na)\s+(?:meu\s+|minha\s+)?(?:calend[aá]rio|agenda)\s+(?!d[aeo]s?\b).+)$/i, lang: "pt" },
  // IN-13 (auditoría 2026-12-23): «agenda uma reunião…» es portugués
  // (el artículo lo dice); la regla de abajo lo recoge con su idioma.
  { re: new RegExp(`^${POLITE}(?:ag[eé]ndame|agenda(?!\\s+(?:um|uma)\\s)|crea(?: un)? evento|crea una cita|a[ñn]ade (?:un |una )?(?:evento|cita)|agrega (?:un |una )?(?:evento|cita)|pon en (?:mi |el )?calendario)(?: (?:al|en (?:mi|el)) calendario)?(?::)?\\s+(.+)$`, "is"), lang: "es" },
  // 0.1.35 (barrido de paridad): «agrega una reunión el lunes a las 9» y
  // «adiciona uma reunião segunda às 9» (el inglés ya casaba).
  { re: new RegExp(`^${POLITE}(?:agr[eé]ga(?:me)?|a[ñn][aá]de(?:me)?|pon(?:me)?|crea(?:me)?|h[aá]zme)\\s+(?:una?\\s+)?((?:reuni[oó]n|cita|llamada|junta)\\s+.+)$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}(?:adiciona|adicione|cria|crie|coloca)\\s+(?:uma\\s+|um\\s+)?((?:reuni[aã]o|consulta|encontro|compromisso)\\s+.+)$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:schedule|create an event|add (?:an? )?(?:event|appointment)(?: to my calendar)?|put on my calendar)(?::)?\\s+(.+)$`, "is"), lang: "en" },
  // 0.1.31: «add a meeting on monday at 9» / «marca reunião segunda às 9»
  // caían al conocimiento. El título conserva la palabra (meeting/reunião).
  // B15 (barrido «revisa todo», clase 1): «create» entra junto a «add» —
  // «create a meeting…» daba null mientras «create an event» sí vivía.
  { re: new RegExp(`^${POLITE}(?:add|create)\\s+(?!.*\\slist(?:$|\\W))(?:an?\\s+)?((?:meeting|call|appointment|event|lunch|dinner|breakfast|brunch)\\s+.+)$`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}(?:marca|marque|agenda)\\s+(?:uma\\s+|um\\s+)?((?:reuni[aã]o|consulta|encontro|compromisso)\\s+.+)$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:agende|agenda(?=\\s+(?:um|uma)\\s)|marca um compromisso|marque um compromisso|cria um evento|crie um evento|adiciona um evento|adicione um evento)(?::)?\\s+(.+)$`, "is"), lang: "pt" },
];

export function calendarRange(
  label: CalendarRange,
  now: Date,
): { from: string; to: string } {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (label === "tomorrow") start.setDate(start.getDate() + 1);
  const end = new Date(start);
  end.setDate(end.getDate() + (label === "week" ? 7 : 1));
  const from = label === "today" ? now : start;
  return { from: from.toISOString(), to: end.toISOString() };
}

function rangeLabel(word: string | undefined): CalendarRange {
  const w = (word ?? "").toLowerCase();
  if (/ma[ñn]ana|tomorrow|amanh/.test(w)) return "tomorrow";
  if (/semana|week/.test(w)) return "week";
  if (!w) return "week";
  return "today";
}

// ------------------------------------------------------------ mensajería

// 3.T19 (forma A, §B-282): la familia «mensaje a otro
// aparato/dispositivo…» (y sus gemelas en/pt, incluida la
// mención del relevo) no nombra un contacto. En el móvil
// (paridad con PC, auditoría 2026-12-15) la regla sin marca
// la capturaba como destinatario («otro aparato») y el turno
// preguntaba «¿Qué le escribo a otro aparato?».
// Esta familia se cobra ANTES de las reglas de envío: el
// enrutador responde la declaración gobernada de ausencia
// (la letra del handler de nido_send_message, adelantada)
// sin despachar herramienta alguna. El envío a un contacto
// nombrado no pasa por aquí: sigue por NIDO_SEND_RULES.
const NIDO_OTHER_DEVICE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?|escr[ií]be(?:le)?)\\s+(?:un\\s+)?mensaje\\s+(?:a|para)\\s+otro\\s+(?:aparato|dispositivo)\\b`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}(?:send|write)\\s+(?:a\\s+)?message\\s+to\\s+another\\s+device\\b`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie|escreve|escreva)\\s+(?:uma\\s+)?mensagem\\s+(?:para|pra|pro)\\s+(?:o\\s+)?outro\\s+(?:aparelho|dispositivo)\\b`, "is"), lang: "pt" },
];

// 15-bis (3.T17, §B-368): la petición GENÉRICA de usar una
// habilidad («usa una de tus habilidades para ayudarme») no
// nombra ninguna: la intención solo trae la forma singular
// («usa la habilidad») y el enrutador no tenía familia, así
// que el turno caía al modelo y consumía la ventana entera
// sin responder. Esta familia se cobra con la declaración
// gobernada: las disponibles por su nombre y la petición
// del nombre. Si la frase nombra una habilidad disponible,
// la familia declina y la ruta viva del bucle la carga con
// use_skill.
const SKILL_USE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^${POLITE}(?:usa|utiliza|quiero usar)\\s+(?:una de tus |una de mis |tus |mis |una |la )?(?:habilidades|habilidad|skills|skill)\\b`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}(?:use|i want to use)\\s+(?:one of your |your |a |the )?(?:skills|skill)\\b`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}(?:usa|utiliza|quero usar)\\s+(?:uma das tuas |uma das suas |as tuas |tuas |suas |uma |a )?(?:habilidades|habilidade|skills|skill)\\b`, "is"), lang: "pt" },
];

// 0.1.60: «diciendo que llego tarde» dejaba el texto «que llego tarde»: las
// formas con «que» van antes que las cortas.
const SEP = "(?:\\s*:\\s*|\\s+que diga\\s+|\\s+diciendo\\s+que\\s+|\\s+dizendo\\s+que\\s+|\\s+saying\\s+that\\s+|\\s+diciendo\\s+|\\s+que\\s+|\\s+saying\\s+|\\s+that\\s+|\\s+dizendo\\s+)";
/** Los verbos con que se encarga un recado: «avísale a Ana que…», «pídele que…». */
const TELL_ES = "(?:d[ií]le|av[ií]sale|p[ií]dele|com[eé]ntale|cu[eé]ntale)";
/** «Pregúntale a Ana si viene mañana»: el recado es una pregunta, dicha a ella. */
const NIDO_ASK_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^${POLITE}preg[uú]ntale\\s+a(?:\\s+|(?=l\\s))(?!(?:l\\s+)?(?:nido|google|chatgpt|él|ella|la\\s+gente)(?!\\p{L}))((?:l\\s+)?(?:(?:mi|la|el)\\s+)?\\p{L}+(?:\\s+(?!a\\s)\\p{L}+)?)\\s+(si|a\\s+qu[eé]\\s+hora|qu[eé]|cu[aá]ndo|d[oó]nde|c[oó]mo|cu[aá]nto|qui[eé]n)\\s+(.+)$`, "isu"), lang: "es" },
  { re: new RegExp(`^${POLITE}ask\\s+(?!me\\s|us\\s|the\\s|an?\\s|them\\s|him\\s|her\\s|it\\s|nido\\s|google\\s|chatgpt\\s|yourself\\s|people\\s)((?:my\\s+)?\\p{L}+(?:\\s+(?!if\\s|whether\\s|what\\s|when\\s|where\\s|how\\s|who\\s)\\p{L}+)?)\\s+(if|whether|what\\s+time|what|when|where|how|who)\\s+(.+)$`, "isu"), lang: "en" },
  { re: new RegExp(`^${POLITE}pergunt[ae]\\s+(?:para|pra|pro|à|ao)\\s+(?:o\\s+|a\\s+)?(?!(?:nido|google|chatgpt|ele|ela)(?!\\p{L}))((?:minha\\s+|meu\\s+)?\\p{L}+(?:\\s+(?!se\\s|a\\s)\\p{L}+)?)\\s+(se|(?:a\\s+)?que\\s+horas|o\\s+que|quando|onde|como|quanto|quem)\\s+(.+)$`, "isu"), lang: "pt" },
];
/** «mi mamá», «my mom», «minha mãe»: el contacto se llama «mamá», «mom», «mãe». */
const contactName = (to: string): string => to.replace(/^al?\s+(?=\p{L})/iu, "").replace(/^(?:mis?|my|minha|meu)\s+(?=\p{L})/iu, "");
const NIDO_SEND_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  // 0.1.31 (auditoría del loop): la forma que la PROPIA app enseña cuando
  // falta el texto («Dímelo así: manda por nido a Ana que …») caía al
  // modelo y respondía «No supe qué acción hacer». También «envía por nido
  // a Ana: …» y «mándale a Ana por nido que …».
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?|escr[ií]bele)\\s+(?:por|v[ií]a|con)\\s+nido\\s+(?:a|para)\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?|escr[ií]bele)\\s+(?:a|para)\\s+(.+?)\\s+(?:por|v[ií]a|con)\\s+nido(?:${SEP}(.+))?$`, "is"), lang: "es" },
  // 0.1.60: también «mándale un mensaje NIDO a Ana…» y «…un mensaje de nido a…».
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?|escr[ií]bele)\\s+(?:un\\s+)?mensaje\\s+(?:(?:por|con|en|v[ií]a|de)\\s+)?nido\\s+(?:a|para)\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?)\\s+(?:a|para)\\s+(.+?)\\s+(?:un\\s+)?mensaje\\s+(?:por|con|en|v[ií]a)\\s+nido(?:${SEP}(.+))?$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}d[ií]le\\s+a\\s+(.+?)\\s+(?:por|v[ií]a)\\s+nido(?:${SEP}|\\s+)(.+)$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}send\\s+(?:a\\s+)?nido\\s+message\\s+to\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}(?:send|message)\\s+(.+?)\\s+(?:on|via|through|by)\\s+nido(?:${SEP}(.+))?$`, "is"), lang: "en" },
  // Bloque 5 (auditoría 0.1.112): también «mensagem NIDO para…» sin
  // preposición, gemela de «mensaje NIDO a…» y «NIDO message to…».
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie)\\s+(?:uma\\s+)?mensagem\\s+(?:(?:pelo|no|via|do)\\s+)?nido\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)(?:${SEP}(.+))?$`, "is"), lang: "pt" },
  // 0.1.32 (paridad es/en/pt): las formas con marca que solo tenía un idioma.
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie|escreve|escreva)\\s+(?:pelo|via)\\s+nido\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)(?:${SEP}(.+))?$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:send|write)\\s+(?:on|via|through|by)\\s+nido\\s+to\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "en" },
  // Auditoría 0.1.146 (A-04): el portugués tenía 5 formas frente a las 9
  // del español y el inglés. Estas cuatro son las gemelas marcadas que
  // faltaban: el destinatario antes de «pelo NIDO», la mensaje antes de
  // «pelo NIDO», y «diz para a Ana pelo NIDO que…». Van ANTES de las
  // formas sin marca, que si no se quedaban «Ana pelo nido» como nombre.
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie)\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)\\s+(?:uma\\s+)?mensagem\\s+(?:pelo|no|via)\\s+nido(?:${SEP}(.+))?$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie|escreve|escreva)\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)\\s+(?:pelo|no|via)\\s+nido(?:${SEP}(.+))?$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie)\\s+(?:uma\\s+)?mensagem\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)\\s+(?:pelo|no|via)\\s+nido(?:${SEP}(.+))?$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:diz|diga|fala|fale)\\s+(?:para|pra|pro|à|ao)\\s+(?:o\\s+|a\\s+)?(.+?)\\s+(?:pelo|via)\\s+nido(?:${SEP}|\\s+)(.+)$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}send\\s+(.+?)\\s+(?:a\\s+)?nido\\s+message(?:${SEP}(.+))?$`, "is"), lang: "en" },
  // 0.1.20 (P3-12): sin la marca «por NIDO». NIDO es el ÚNICO canal de
  // mensajería del agente (llamar y buscar contactos ya resuelven por
  // nombre sin pedir el canal), así que «manda un mensaje a Juan» es
  // este envío. La seguridad no cambia: nido_send_message es
  // irreversible y CONFIRMA antes de enviar, y si el nombre no es un
  // contacto NIDO emparejado el handler falla con honestidad.
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?|escr[ií]bele)\\s+(?:un\\s+)?mensaje\\s+(?:a|para)\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}(?:m[aá]nda(?:le)?|env[ií]a(?:le)?)\\s+(?:a|para)\\s+(.+?)\\s+(?:un\\s+)?mensaje(?:${SEP}(.+))?$`, "is"), lang: "es" },
  // «dile a mi mamá que la quiero»: con la regla de abajo el contacto era «mi»
  // y el mensaje empezaba por «mamá».
  { re: new RegExp(`^${POLITE}${TELL_ES}\\s+(?:a\\s+)?((?:al?\\s+)?(?:mi|la|el|mis)\\s+\\S+(?:\\s+(?!que\\s)\\S+)?|al\\s+\\S+|\\S+)(?:\\s+que\\s+)(.+)$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}d[ií]le\\s+a\\s+((?:mi|la|el|mis)\\s+\\S+|.+?)(?:${SEP}|\\s+)(.+)$`, "is"), lang: "es" },
  // 0.1.32 (paridad): «escríbele a Ana que…», «write to Ana that…»,
  // «diz/fala/escreve para a Ana que…» — antes solo «dile a» tenía forma corta.
  { re: new RegExp(`^${POLITE}escr[ií]bele\\s+a\\s+(.+?)(?:${SEP})(.+)$`, "is"), lang: "es" },
  { re: new RegExp(`^${POLITE}write\\s+to\\s+(.+?)(?:${SEP})(.+)$`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}(?:diz|diga|fala|fale|escreve|escreva)\\s+(?:para|pra|pro|à|ao)\\s+(?:o\\s+|a\\s+)?(.+?)(?:${SEP})(.+)$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}send\\s+(?:a\\s+)?message\\s+to\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}send\\s+(.+?)\\s+(?:a\\s+)?message(?:${SEP}(.+))?$`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}message\\s+(.+?)(?:${SEP}(.+))?$`, "is"), lang: "en" },
  { re: new RegExp(`^${POLITE}tell\\s+(.+?)(?:${SEP})(.+)$`, "is"), lang: "en" },
  // «hazle saber a Ana que ya llegué», gemela de «let Ana know».
  { re: new RegExp(`^${POLITE}h[aá]zle\\s+saber\\s+a\\s+((?:(?:mi|la|el)\\s+)?\\S+)\\s+que\\s+(.+)$`, "is"), lang: "es" },
  // «tell Ana to call me», «ask my brother not to wait».
  { re: new RegExp(`^${POLITE}(?:tell|ask)\\s+(?!me\\s|us\\s|the\\s|an?\\s|them\\s|him\\s|her\\s|it\\s)((?:my\\s+)?\\p{L}+)\\s+(?:not\\s+)?to\\s+(.+)$`, "isu"), lang: "en" },
  { re: new RegExp(`^${POLITE}let\\s+(?!me\\s|us\\s|the\\s|them\\s|him\\s|her\\s|it\\s)((?:my\\s+)?\\p{L}+)\\s+know\\s+(?:that\\s+)?(?!if\\s|when\\s|what\\s|how\\s|where\\s)(.+)$`, "isu"), lang: "en" },
  // «diz para a Ana me ligar», «pede pra Ana não esperar».
  { re: new RegExp(`^${POLITE}(?:diz|diga|fala|fale|pede|pe[çc]a|avisa|avise)\\s+(?:(?:para|pra|pro|à|ao)\\s+(?:o\\s+|a\\s+)?|a\\s+)((?:minha\\s+|meu\\s+)?\\p{L}+)\\s+(?:para\\s+)?(?=(?:n[ãa]o\\s+)?(?:me\\s+|nos\\s+)?\\p{L}+[aeio]r(?!\\p{L}))(.+)$`, "isu"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:pede|pe[çc]a|avisa|avise)\\s+(?:(?:para|pra|pro|à|ao)\\s+(?:o\\s+|a\\s+)?|a\\s+)(.+?)\\s+que\\s+(.+)$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie)\\s+(?:uma\\s+)?mensagem\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)(?:${SEP}(.+))?$`, "is"), lang: "pt" },
  { re: new RegExp(`^${POLITE}(?:manda|mande|envia|envie)\\s+(?:para|pra|pro)\\s+(?:o\\s+|a\\s+)?(.+?)\\s+(?:uma\\s+)?mensagem(?:${SEP}(.+))?$`, "is"), lang: "pt" },
];

// C1-H3 (barrido 0.1.96): la forma de pregunta en los tres idiomas. Antes
// solo la española la tenía («¿tengo mensajes de nido?»); en y pt solo
// llegaban por imperativo o nominal.
const NIDO_INBOX_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:(?:lee|leer|l[eé]eme|revisa|mu[eé]strame|ver|abre)\s+)?(?:mis\s+)?mensajes(?:\s+(?:de\s+)?nido)?(?:\s+nuevos)?$|^(?:tengo|hay)\s+mensajes(?:\s+nuevos)?(?:\s+de\s+nido)?$|^(?:tengo|hay)\s+alg[uú]n\s+mensaje(?:\s+nuevo)?(?:\s+de\s+nido)?$|^(?:mi\s+)?bandeja(?:\s+de\s+entrada)?(?:\s+de\s+nido)?$/i, lang: "es" },
  { re: /^(?:(?:read|check|show(?: me)?|open)\s+)?my\s+(?:nido\s+)?(?:messages|inbox)$|^do i have (?:any )?(?:new )?(?:nido )?messages(?: from nido)?$|^any (?:new )?nido messages$/i, lang: "en" },
  // ROMPER F4-8 (2026-12-21): el inbox PT gana «verifica/confere»,
  // espejo del «revisa» español y el «check» inglés.
  { re: /^(?:(?:l[eê]|ler|leia|ver|mostra|mostre|abre|verifica|verifique|confere|confira)\s+)?(?:minhas\s+)?mensagens(?:\s+(?:do\s+)?nido)?$|^(?:eu\s+)?tenho\s+(?:mensagens(?:\s+novas)?|alguma\s+mensagem(?:\s+nova)?)(?:\s+do\s+nido)?$/i, lang: "pt" },
];

const NIDO_CODE_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:(?:mu[eé]strame|dame|ens[eé][ñn]ame|cu[aá]l es|ver)\s+)?mi\s+c[oó]digo(?:\s+(?:de\s+emparejamiento|nido|qr|de\s+nido))?$|^mi\s+qr$/i, lang: "es" },
  { re: /^(?:(?:show(?: me)?|what(?:'s| is)|get)\s+)?my\s+(?:pairing|nido|qr)\s+code$|^my\s+qr$/i, lang: "en" },
  // C1-H4 (barrido 0.1.96): también con el artículo («o meu») y «do nido»,
  // la forma natural en pt (en es, «mi código de nido»).
  { re: /^(?:(?:mostra|mostre|qual [eé])\s+)?(?:o\s+)?meu\s+c[oó]digo(?:\s+(?:de\s+(?:pareamento|emparelhamento)|nido|qr|do\s+nido))?$/i, lang: "pt" },
];

const NIDO_TASKS_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(?:(?:mu[eé]strame|revisa|ver)\s+)?(?:mis\s+|las\s+)?tareas\s+(?:pendientes|remotas)(?:\s+de\s+nido)?$/i, lang: "es" },
  { re: /^(?:(?:show(?: me)?|review|check)\s+)?(?:my\s+)?pending\s+(?:nido\s+)?tasks$/i, lang: "en" },
  // Bloque 5 (auditoría 0.1.112): «remotas» y «do nido», como el español.
  { re: /^(?:(?:mostra|mostre|ver|revisa|revise)\s+)?(?:minhas\s+|as\s+)?tarefas\s+(?:pendentes|remotas)(?:\s+(?:do|no)\s+nido)?$/i, lang: "pt" },
];

// --------------------------------------------------------- enlaces/archivos

const OPEN_LINK_RE: Array<{ re: RegExp; lang: RouterLang }> = [
  // 0.1.30: también un dominio sin esquema («abre youtube.com»), que se
  // abre como https://. El diálogo de confirmación sigue mostrando la
  // dirección completa antes de abrir. Un nombre de archivo («notas.pdf»)
  // no cuenta como dominio.
  { re: /^(?:abre|abrir|abre el enlace|abre la p[aá]gina|ve a)\s+((?:https?:\/\/\S+|www\.\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?!(?:pdf|txt|csv|docx?|xlsx?|pptx?|jpe?g|png|gif|mp[34]|json|md|zip|apk)(?:\/|$))[a-z]{2,}(?:\/\S*)?))$/i, lang: "es" },
  { re: /^(?:open|open the link|go to|visit)\s+((?:https?:\/\/\S+|www\.\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?!(?:pdf|txt|csv|docx?|xlsx?|pptx?|jpe?g|png|gif|mp[34]|json|md|zip|apk)(?:\/|$))[a-z]{2,}(?:\/\S*)?))$/i, lang: "en" },
  // ROMPER F4-9 (2026-12-21): el PT gana «visita», espejo del «visit»
  // inglés: «visita youtube.com» daba null solo en PT.
  { re: /^(?:abra|abrir|abre o link|visita|visite|visitar|v[aá] para)\s+((?:https?:\/\/\S+|www\.\S+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?!(?:pdf|txt|csv|docx?|xlsx?|pptx?|jpe?g|png|gif|mp[34]|json|md|zip|apk)(?:\/|$))[a-z]{2,}(?:\/\S*)?))$/i, lang: "pt" },
];

const PICK_FILE_RE: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^(lee|leer|abre|abrir|analiza|analizar|revisa|elige|escoge|selecciona)\s+(?:un|el|este|mi|una)\s+(?:archivo|documento|csv|excel|tabla)$/i, lang: "es" },
  { re: /^(read|open|analy[sz]e|check|pick|choose|select)\s+(?:a|the|this|my)\s+(?:file|document|csv|spreadsheet|table)$/i, lang: "en" },
  // ROMPER F4-9 (2026-12-21): el PT gana «revisa», espejo del español:
  // «revisa um arquivo» daba null solo en PT.
  { re: /^(l[eê]|ler|leia|abre|abra|abrir|analisa|analise|analisar|revisa|revise|revisar|escolha|escolhe|seleciona|selecione)\s+(?:um|o|este|meu|uma)\s+(?:arquivo|documento|csv|planilha|tabela)$/i, lang: "pt" },
];

/**
 * 0.1.19: separa el alcance temporal FINAL de una consulta de recordatorios
 * ("qué recordatorios tengo hoy" → texto "qué recordatorios tengo" + rango
 * "today"). Sin esto, el anclaje `$` de REMINDER_LIST_RULES rechazaba la
 * frase y caía al modelo 0.5B (que respondía con la base de conocimiento).
 * El alcance solo se busca al final y solo con hoy/mañana (+ de/para/for).
 */
export function splitReminderScope(t: string): { text: string; range: "today" | "tomorrow" | null } {
  const m = /(?<!\s)\s+(?:(?:de|para|for)\s+)?(hoy|ma[ñn]ana|hoje|amanh[ãa]|today|tomorrow)$/i.exec(t);
  if (!m) return { text: t, range: null };
  const range = /ma[ñn]ana|amanh|tomorrow/i.test(m[1]) ? "tomorrow" : "today";
  return { text: t.slice(0, m.index).trim(), range };
}

const DELETE_VERB_ES = "(?:borra|borrar|elimina|eliminar|quita|quitar)";
const DELETE_VERB_ES_C = "(?:borra|borrar|elimina|eliminar|cancela|cancelar|quita|quitar)";
const DELETE_VERB_EN = "(?:delete|remove)";
const DELETE_VERB_EN_C = "(?:delete|remove|cancel)";
// ROMPER F4-4 (2026-12-21): el PT ganaba «elimina/deleta» en las
// reglas de olvidar pero no en las de borrar: «elimina todas as
// minhas notas» caía al modelo.
const DELETE_VERB_PT = "(?:apaga|apague|exclui|exclua|remove|remova|elimina|elimine|deleta|delete)";
const DELETE_VERB_PT_C = "(?:apaga|apague|exclui|exclua|remove|remova|elimina|elimine|deleta|delete|cancela|cancele)";

const ALARM_DELETE_RE = new RegExp(`^${POLITE}(?:${DELETE_VERB_ES_C}|${DELETE_VERB_EN_C}|${DELETE_VERB_PT_C})\\s+(?:tod[ao]s\\s+|all\\s+(?:of\\s+)?)?(?:(?:la|las|mis?|the|my|os?|meus?)\\s+)?(?:alarmas?|alarms?|alarmes?)(?!\\p{L})`, "iu");
const CLOCK_DELETE: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: new RegExp(`^${POLITE}${DELETE_VERB_ES_C}\\s+(?:el|mi)\\s+recordatorio\\s+(?:de|a)\\s+las?\\s+(.+)$`, "iu"), lang: "es" },
  { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:the|my)\\s+(?:reminder\\s+(?:at|for)\\s+(.+)|(\\d{1,2}(?::\\d{2})?\\s*(?:am|pm)?)\\s+reminder)$`, "iu"), lang: "en" },
  { re: new RegExp(`^${POLITE}${DELETE_VERB_PT_C}\\s+(?:o|meu)\\s+lembrete\\s+d?[aà]s\\s+(.+)$`, "iu"), lang: "pt" },
];
/** «… de las 6», «… de las 7:30 de la mañana»: qué horas del día son esas. */
function clockToDelete(t: string): ToolAction | null {
  for (const { re, lang } of CLOCK_DELETE) {
    const m = re.exec(t);
    if (!m) continue;
    const said = wordsToDigits(plainForDigits((m[1] ?? m[2])!), lang);
    const c = /^(\d{1,2})(?:[:h](\d{2})?| (?:y|e) (media|meia|cuarto|\d{1,2}))?\s*(am|pm|de la (?:manana|madrugada|tarde|noche)|da (?:manha|madrugada|tarde|noite)|in the (?:morning|afternoon|evening)|at night)?$/.exec(said);
    if (!c) continue;
    const h = Number(c[1]);
    const mi = c[2] ? Number(c[2]) : c[3] ? (/^me/.test(c[3]) ? 30 : c[3] === "cuarto" ? 15 : Number(c[3])) : 0;
    if (h > 23 || mi > 59) return null;
    const part = c[4] ?? "";
    const am = /^am|man|madr|morn/.test(part);
    const pm = !am && part !== "";
    const hours = h > 12 || h === 0 ? [h] : am ? [h % 12] : pm ? [(h % 12) + 12] : [h % 12, (h % 12) + 12];
    return { kind: "reminderDelete", target: { type: "ask" }, clock: hours.map((x) => x * 60 + mi), lang };
  }
  return null;
}
const plainForDigits = (x: string): string => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * 0.1.20 (P3-9): borrados por chat. La auditoría de routing confirmó
 * que no existía NINGUNA ruta para borrar («borra la nota del súper»
 * caía al modelo, que no tiene con qué). Las reglas exigen el sustantivo
 * (nota/recordatorio): «borra el mensaje» o «cancela el evento» no son
 * de esta ruta. El borrado real pasa siempre por el dispatcher con la
 * política irreversible (confirmación que nombra el ítem).
 */
function extractDeleteAction(said: string): ToolAction | null {
  // RO-1 (auditoría 2026-12-29): una alarma es un recordatorio, y «cancela la
  // alarma de las 6» dependía del modelo, que no tiene con qué borrarla.
  const t = ALARM_DELETE_RE.test(said)
    ? said
        .replace(/(?<!\p{L})(?:la|mi)\s+alarma(?!\p{L})/iu, "el recordatorio")
        .replace(/(?<!\p{L})(?:las|mis)\s+alarmas(?!\p{L})/iu, "los recordatorios")
        .replace(/(?<!\p{L})todas(?=\s+los\s+recordatorios)/iu, "todos")
        .replace(/(?<!\p{L})(?:o|meu)\s+alarme(?!\p{L})/iu, "o lembrete")
        .replace(/(?<!\p{L})(?:os|meus)\s+alarmes(?!\p{L})/iu, "os lembretes")
        .replace(/(?<!\p{L})alarm(s?)(?!\p{L})/iu, "reminder$1")
    : said;
  type Rule = { re: RegExp; lang: RouterLang };
  const allRules: Array<{ re: RegExp; action: ToolAction }> = [
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES_C}\\s+(?:todos\\s+|todas\\s+)?(?:mis|los|las)\\s+recordatorios$`, "i"), action: { kind: "reminderDelete", target: { type: "all" }, lang: "es" } },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES}\\s+(?:todas\\s+)?(?:mis|las)\\s+notas$`, "i"), action: { kind: "noteDelete", target: { type: "all" }, lang: "es" } },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:all\\s+)?my\\s+reminders$`, "i"), action: { kind: "reminderDelete", target: { type: "all" }, lang: "en" } },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN}\\s+(?:all\\s+)?my\\s+notes$`, "i"), action: { kind: "noteDelete", target: { type: "all" }, lang: "en" } },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT_C}\\s+(?:todos\\s+)?(?:os\\s+)?meus\\s+lembretes$`, "i"), action: { kind: "reminderDelete", target: { type: "all" }, lang: "pt" } },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT}\\s+(?:todas\\s+)?(?:as\\s+)?minhas\\s+notas$`, "i"), action: { kind: "noteDelete", target: { type: "all" }, lang: "pt" } },
  ];
  for (const { re, action } of allRules) if (re.test(t)) return action;

  const bareRemSing: Rule[] = [
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES_C}\\s+(?:el|mi)?\\s*recordatorio$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:the|my)?\\s*reminder$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT_C}\\s+(?:o|meu)?\\s*lembrete$`, "i"), lang: "pt" },
  ];
  const bareRemPlur: Rule[] = [
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES_C}\\s+(?:todos\\s+)?(?:los|mis)\\s+recordatorios$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:all\\s+(?:of\\s+)?)?(?:the|my)?\\s*reminders$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT_C}\\s+(?:todos\\s+)?(?:os\\s+)?(?:meus)?\\s*lembretes$`, "i"), lang: "pt" },
  ];
  const titleRem: Rule[] = [
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES_C}\\s+(?:el|la|mi)?\\s*recordatorio\\s+(?:de|del|para|sobre)\\s+(.+)$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:the|my)\\s+reminder\\s+(?:to|about|for)\\s+(.+)$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT_C}\\s+(?:o|meu)\\s+lembrete\\s+(?:de|do|da|para|sobre)\\s+(.+)$`, "i"), lang: "pt" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES_C}\\s+(?:el|mi)\\s+recordatorio\\s+(.+)$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:the|my)\\s+reminder\\s+(.+)$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT_C}\\s+(?:o|meu)\\s+lembrete\\s+(.+)$`, "i"), lang: "pt" },
    // 0.1.24 (auditoría de alcanzabilidad, H-2): el inglés pone el
    // adjetivo ANTES del sustantivo — «delete the dentist reminder».
    // Sin esta regla la forma natural no casaba ninguna y el turno se
    // desviaba a conocimiento sin ni siquiera pedir confirmación.
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN_C}\\s+(?:the|my)\\s+(.+?)\\s+reminder$`, "i"), lang: "en" },
  ];
  const titleNote: Rule[] = [
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES}\\s+(?:la|mi)?\\s*nota\\s+(?:de|del|sobre|llamada)\\s+(.+)$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN}\\s+(?:the|my)\\s+note\\s+(?:about|called|named|on|for)\\s+(.+)$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT}\\s+(?:a|minha)\\s+nota\\s+(?:de|do|da|sobre|chamada)\\s+(.+)$`, "i"), lang: "pt" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES}\\s+(?:la|mi)\\s+nota\\s+(.+)$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN}\\s+(?:the|my)\\s+note\\s+(.+)$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT}\\s+(?:a|minha)\\s+nota\\s+(.+)$`, "i"), lang: "pt" },
    // 0.1.24 (H-2): «delete the birthday note» — adjetivo antes de
    // «note», la forma natural en inglés (ver titleRem).
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN}\\s+(?:the|my)\\s+(.+?)\\s+note$`, "i"), lang: "en" },
  ];
  const bareNote: Rule[] = [
    { re: new RegExp(`^${POLITE}${DELETE_VERB_ES}\\s+(?:la|mi)?\\s*nota$`, "i"), lang: "es" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_EN}\\s+(?:the|my)\\s+note$`, "i"), lang: "en" },
    { re: new RegExp(`^${POLITE}${DELETE_VERB_PT}\\s+(?:a|minha)?\\s*nota$`, "i"), lang: "pt" },
  ];

  const titleOf = (rules: Rule[], text: string): { q: string; lang: RouterLang } | null => {
    for (const { re, lang } of rules) {
      const m = re.exec(text);
      if (m && m[1].trim().length >= 2) {
        // «la nota de la receta»: la captura trae el artículo de la
        // segunda mención; fuera, o no casa con el título guardado.
        const q = m[1].trim().replace(/^(?:el|la|los|las|the|a|o|um|uma)\s+/i, "");
        if (q.length >= 2) return { q, lang };
      }
    }
    return null;
  };
  const bareOf = (rules: Rule[], text: string): RouterLang | null => {
    for (const { re, lang } of rules) if (re.test(text)) return lang;
    return null;
  };

  const byClock = clockToDelete(t);
  if (byClock) return byClock;

  // Con alcance de día: «cancela el recordatorio de mañana».
  const scoped = splitReminderScope(t);
  if (scoped.range) {
    const sing = bareOf(bareRemSing, scoped.text);
    if (sing) return { kind: "reminderDelete", target: { type: "ask" }, range: scoped.range, lang: sing };
    const plur = bareOf(bareRemPlur, scoped.text);
    if (plur) return { kind: "reminderDelete", target: { type: "all" }, range: scoped.range, lang: plur };
    const tt = titleOf(titleRem, scoped.text);
    if (tt) return { kind: "reminderDelete", target: { type: "one", query: tt.q }, lang: tt.lang };
  }

  const list = listToDelete(t);
  if (list) return { kind: "noteDelete", target: { type: "one", query: list.title }, lang: list.lang };
  const tr = titleOf(titleRem, t);
  if (tr) return { kind: "reminderDelete", target: { type: "one", query: tr.q }, lang: tr.lang };
  const tn = titleOf(titleNote, t);
  if (tn) return { kind: "noteDelete", target: { type: "one", query: tn.q }, lang: tn.lang };

  const bn = bareOf(bareNote, t);
  if (bn) return { kind: "noteDelete", target: { type: "ask" }, lang: bn };
  const bs = bareOf(bareRemSing, t);
  if (bs) return { kind: "reminderDelete", target: { type: "ask" }, lang: bs };
  const bp = bareOf(bareRemPlur, t);
  if (bp) return { kind: "reminderDelete", target: { type: "all" }, lang: bp };
  return null;
}

// 0.1.33: estas tablas vivían DENTRO de extractToolAction y se volvían a
// construir (con la interpolación de CUR_SRC) en cada mensaje.
const NOTE_SEARCH_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  { re: /^busca(?:r)?\s+(.+?)\s+en\s+(?:mis\s+|tus\s+)?notas$/i, lang: "es" },
  { re: /^busca(?:r)?\s+(?:en\s+)?(?:mis\s+|las\s+)?notas?\s+(?:sobre\s+|de\s+|la\s+|el\s+)?(.+)$/i, lang: "es" },
  { re: /^encuentra\s+(?:en\s+)?(?:mis\s+)?notas?\s+(?:sobre\s+|de\s+)?(.+)$/i, lang: "es" },
  // Auditoría 0.1.146 (A-04): gemela de «find X in my notes».
  { re: /^encuentra\s+(.+?)\s+en\s+(?:mis\s+)?notas$/i, lang: "es" },
  { re: /^search\s+(.+?)\s+in\s+(?:my\s+)?notes$/i, lang: "en" },
  { re: /^search\s+(?:my\s+)?notes?\s+(?:for\s+|about\s+)?(.+)$/i, lang: "en" },
  { re: /^find\s+(.+?)\s+in\s+(?:my\s+)?notes$/i, lang: "en" },
  { re: /^find\s+(?:in\s+)?(?:my\s+)?notes?\s+(?:about\s+|for\s+)?(.+)$/i, lang: "en" },
  { re: /^procur(?:a|e|ar)\s+(.+?)\s+nas\s+(?:minhas\s+)?notas$/i, lang: "pt" },
  { re: /^procur(?:a|e|ar)\s+(?:nas\s+)?(?:minhas\s+)?notas?\s+(?:sobre\s+|por\s+)?(.+)$/i, lang: "pt" },
  { re: /^busc(?:a|e|ar)\s+(?:nas\s+)?(?:minhas\s+)?notas?\s+(?:sobre\s+)?(.+)$/i, lang: "pt" },
  // Auditoría 0.1.146 (A-04): gemela de «busca X en mis notas».
  { re: /^(?:busc|encontr)(?:a|e|ar)\s+(.+?)\s+nas\s+(?:minhas\s+)?notas$/i, lang: "pt" },
];
const CUR_SRC = "pesos?|d[oó]lar(?:es)?|dollars?|euros?|reales|reais|libras?|pounds?|yenes?|yens?|francos?|francs?|soles|quetzales|bol[ií]vares|usd|mxn|eur|brl|gbp|jpy|cad|chf";
const CURRENCY_RULES: Array<{ re: RegExp; lang: RouterLang }> = [
  // Dos monedas con verbo entre ellas, o el precio de UNA moneda
  // («¿cuánto vale un dólar?»): «¿cuántos pesos son 5 kilos?» no entra.
  { re: new RegExp(`\\bcu[aá]nt[oa]s?\\b[^.?!]{0,40}\\b(?:${CUR_SRC})\\b[^.?!]{0,30}\\b(?:son|es|vale|valen|equivale)\\b[^.?!]{0,40}\\b(?:${CUR_SRC})\\b`, "i"), lang: "es" },
  { re: new RegExp(`\\bcu[aá]nt[oa]s?\\b[^.?!]{0,30}\\b(?:vale|valen|cuesta)\\b[^.?!]{0,30}\\b(?:${CUR_SRC})\\b`, "i"), lang: "es" },
  { re: new RegExp(`\\b\\d+(?:[.,]\\d+)?\\s*(?:${CUR_SRC})\\s+(?:en|a)\\s+(?:${CUR_SRC})\\b`, "i"), lang: "es" },
  { re: new RegExp(`\\b(?:convierte|convertir|cambi[ao]r?)\\b[^.?!]{0,40}\\b(?:${CUR_SRC})\\b`, "i"), lang: "es" },
  { re: /\b(?:tipo de cambio|cotizaci[oó]n del)\b/i, lang: "es" },
  { re: new RegExp(`\\bhow\\s+(?:much|many)\\b[^.?!]{0,60}\\b(?:${CUR_SRC})\\b`, "i"), lang: "en" },
  { re: new RegExp(`\\b\\d+(?:[.,]\\d+)?\\s*(?:${CUR_SRC})\\s+(?:in|to)\\s+(?:${CUR_SRC})\\b`, "i"), lang: "en" },
  { re: new RegExp(`\\bconvert\\b[^.?!]{0,40}\\b(?:${CUR_SRC})\\b`, "i"), lang: "en" },
  { re: /\bexchange rate\b/i, lang: "en" },
  { re: new RegExp(`\\bquant[oa]s?\\b[^.?!]{0,60}\\b(?:${CUR_SRC})\\b`, "i"), lang: "pt" },
  { re: new RegExp(`\\b\\d+(?:[.,]\\d+)?\\s*(?:${CUR_SRC})\\s+(?:em|para)\\s+(?:${CUR_SRC})\\b`, "i"), lang: "pt" },
  { re: new RegExp(`\\b(?:converter|converta|trocar)\\b[^.?!]{0,40}\\b(?:${CUR_SRC})\\b`, "i"), lang: "pt" },
  { re: /\btaxa de c[aâ]mbio\b/i, lang: "pt" },
];

/**
 * Detecta una petición explícita para una de las herramientas cubiertas.
 * null si no hay patrón claro (el flujo normal sigue igual).
 */
/**
 * C-1 (re-auditoría del PR #426): los tipos que capturan texto libre del
 * usuario en un campo (el conjunto cerrado de la doble pasada de PC,
 * adaptado a esta unión). Si la cortesía iba tras la cópula y el texto
 * sin pelar clasifica a uno de estos tipos igual que el pelado, la
 * captura íntegra (con la cortesía dentro) es la buena. Fuera: los de
 * valor derivado o numérico (time, weekday, convert, countdown), los
 * arrancadores sin campos, openLink (su campo es una URL) y los que no
 * capturan nada.
 */
const COURTESY_CAPTURE_KINDS: ReadonlySet<ToolAction["kind"]> = new Set([
  "noteSave",
  "noteRead",
  "noteSearch",
  "memoryForget",
  "reminderFill",
  "calendarCreate",
  "nidoSend",
  "noteDelete",
  "reminderDelete",
  "noteStarterFill",
  "reminderStarterFill",
  "messageStarterFill",
]);

export function extractToolAction(
  userText: string,
  now: Date = new Date(),
  opts?: { fills?: boolean; peek?: boolean }
): ToolAction | null {
  // 0.1.128 (auditoría profunda M-1/M-2): la cortesía al cerrar se pela con doble pasada.
  // Un mensaje con su cuerpo dictado («manda a Ana: ven, por favor»): la
  // cortesía es para quien lo recibe y se queda.
  // Lote de la casa (L-23, V-2): opts.fills — con fills: false, la
  // cola no consulta los rellenos de lo pendiente (la pregunta de
  // recordatorio ni el arrancador): es la forma de un turno sin
  // persona (tarea programada), que no puede robar el relleno que
  // el usuario dejó abierto.
  // opts.peek (V-4, paridad con PC): ojear sin ejecutar (la pasada
  // que prepara el envío): la extracción responde lo mismo, pero la
  // anulación no se consume al clasificar; se consume donde se ejecuta.
  return classifyPeelingCourtesy(
    userText ?? "",
    (t) => extractToolActionCore(t, now, opts),
    (raw) => raw.kind === "nidoSend" && typeof raw.text === "string" && raw.text.trim().length > 0,
    (peeled, raw) => peeled.kind === raw.kind && peeled.lang === raw.lang && COURTESY_CAPTURE_KINDS.has(peeled.kind),
  );
}

function extractToolActionCore(userText: string, now: Date, opts?: { fills?: boolean; peek?: boolean }): ToolAction | null {
  const t = clean(userText ?? "");
  if (!t || t.length > 600) return null;

  // ROMPER F2-8: la hora de otra ciudad se cobra ANTES que la local:
  // su respuesta es la honestidad determinista, no el modelo.
  for (const { re, lang } of TIME_CITY_RULES) {
    const mCity = re.exec(t);
    if (mCity) return { kind: "timeOtherCity", city: mCity[1].trim(), lang };
  }
  for (const { re, what, lang } of TIME_RULES) if (re.test(t)) return { kind: "time", what, lang };
  const weekday = weekdayAction(t, now);
  if (weekday) return weekday;

  // 0.1.31 (auditoría del loop): «cancela el temporizador» caía al
  // conocimiento y el modelo podía decir que lo había cancelado sin hacer
  // nada. Un temporizador es un recordatorio llamado «Temporizador»/«Timer»:
  // se cancela por la ruta de borrado (con su confirmación y su «¿cuál?»).
  // Lote 0.1.132 (partida 2 del acumulado y D-7): las ofertas
  // de lista vacía solo se consultan CON persona. La de
  // recordatorios se consultaba aquí sin mirar opts.fills, y
  // en el turno sin persona (tarea programada) una instrucción
  // con la forma de aceptación («haz uno») ejecutaba la
  // oferta que el usuario había dejado armada; la gemela de
  // notas nace con la misma puerta. La guarda de los rellenos
  // al final de esta función ya hacía esto para los otros dos
  // pendientes desde L-23: la oferta era la excepción.
  if (opts?.fills !== false) {
    const offer = offerCreateAction(t, now);
    if (offer) return offer;
    const noteOffer = noteOfferCreateAction(t, now);
    if (noteOffer) return noteOffer;
  }
  for (const { re, lang } of COUNTDOWN_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const c = countdownTarget(m[1], now, lang);
    if (c) return { kind: "countdown", target: c.target.toISOString(), label: c.label, lang };
  }
  for (const { re, lang } of LENIENT_COUNTDOWN_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const c = namedDayTarget(m[1], now, lang);
    if (c) return { kind: "countdown", target: c.target.toISOString(), label: c.label, lang };
  }
  for (const { re, q, lang } of TIMER_CANCEL_RULES) if (re.test(t)) return { kind: "reminderDelete", target: { type: "one", query: q }, lang };
  // «olvida mi color favorito»: el agente no borra memoria por sí solo. Antes
  // caía al modelo, que podía responder «listo, lo olvidé» sin borrar nada.
  // Respuesta honesta: dónde se borra.
  for (const { re, lang } of MEMORY_FORGET_RULES) {
    if (!re.test(t)) continue;
    // Arreglos «todo es todo» (2026-11-03): olvidar desde el chat. Lo que
    // se nombra es la consulta; el borrado lo confirma la persona viendo
    // el recuerdo exacto (delete_memory es irreversible).
    const query = forgetQueryOf(t);
    return query.length >= 2 ? { kind: "memoryForget", query, lang } : { kind: "memoryForgetHelp", lang };
  }

  for (const { re, lang } of NOTE_LIST_RULES) if (re.test(t)) return { kind: "noteList", lang };
  const reminderQuery = splitReminderScope(t);
  for (const { re, lang } of REMINDER_LIST_RULES)
    if (re.test(reminderQuery.text))
      return reminderQuery.range
        ? { kind: "reminderList", lang, range: reminderQuery.range }
        : { kind: "reminderList", lang };
  for (const { re, lang } of NOTE_READ_RULES) {
    const m = re.exec(t);
    // 0.1.75: «lee la nota de la receta» buscaba «la receta» y no
    // encontraba «Receta de pan»: el artículo inicial sale, como en el
    // borrado. Una palabra que solo sea artículo se conserva.
    const query = m ? m[1].trim().replace(/^(?:el|la|los|las|the|o|a|os|as)\s+(?=\S{2,})/i, "") : "";
    if (m && query.length >= 2) return { kind: "noteRead", query, lang };
  }
  for (const { re, lang } of NOTE_SAVE_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const body = m[1].trim();
    // "anota que" sin nada, o una orden de recordatorio/calendario disfrazada: no.
    if (body.length < 2 || /^(?:un recordatorio|a reminder|um lembrete)\b/i.test(body)) return null;
    // Lote de la casa (L-19, X-1): el «cuerpo» capturado es SOLO la
    // cortesía («crea una nota gracias», «save a note thanks»,
    // «crea una nota por favor gracias»). La pela se abstiene a
    // propósito ante el agradecimiento sin coma, porque a menudo
    // es el contenido de un cuerpo mayor («la carta dice
    // gracias»); pero cuando el cuerpo entero es la forma, no
    // hay nota que guardar: manda la cabeza sin ella (el
    // arranque, si la cabeza es el arranque). Tres frenos, los
    // de la doctrina del módulo: tras dos puntos la palabra es
    // lo dictado («anota: gracias» se guarda, gobernado en
    // courtesy.test.ts); tras palabra de lo dicho o lo nombrado
    // también («save a note saying please» guarda «please»); y
    // si la cabeza reclasifica a otra nota, no se resucita
    // ninguna: el resultado es null, no la nota basura.
    if (isPureCourtesy(body)) {
      const bodyStart = m.index + m[0].length - m[1].length;
      const head = t.slice(0, bodyStart);
      if (!/:\s*$/.test(head) && !isContentIntroducerTail(head)) {
        const candidate = head.replace(/(?<![\s,;:])[\s,;:]+$/, "").trim();
        const b = candidate ? extractToolActionCore(candidate, now) : null;
        return b?.kind === "noteSave" ? null : b;
      }
    }
    // F-6 (paridad con PC): con marco de título explícito, el
    // título es el nombrado y el cuerpo es el texto, sin el andamiaje.
    const titled = splitTitledNote(body);
    if (titled) return { kind: "noteSave", title: noteTitleFrom(titled.title), body: titled.body, lang };
    return { kind: "noteSave", title: noteTitleFrom(body), body, lang };
  }
  // 0.1.20 (P3-10): buscar DENTRO de las notas. Listar y abrir ya
  // existían; «busca en mis notas la receta» caía al modelo, que no
  // puede buscar en una base que no ve.
  for (const { re, lang } of NOTE_SEARCH_RULES) {
    const m = re.exec(t);
    if (m && m[1].trim().length >= 2) {
      // «busca la receta en mis notas»: el artículo inicial no es
      // parte de lo buscado.
      // 0.1.24: tampoco el relleno «algo sobre…» / «something
      // about…» / «alguma coisa sobre…» — con él dentro, la consulta
      // multitérmino exigía «algo» y «sobre» en la nota y no
      // encontraba nada (lo cazó el test de composición de H-10).
      const q = m[1]
        .trim()
        .replace(/^(?:algo\s+(?:sobre|de)|something\s+about|alguma\s+coisa\s+(?:sobre|de))\s+/i, "")
        .replace(/^(?:la|el|los|las|the|a|o|um|uma)\s+/i, "");
      if (q.length >= 2) return { kind: "noteSearch", query: q, lang };
    }
  }
  // 0.1.20 (P3-9): borrados (tras guardar/leer notas, antes de convertir).
  const deleteAction = extractDeleteAction(t);
  if (deleteAction) return deleteAction;
  // 0.1.20 (P3-15): moneda. Las conversiones de unidades excluyen la
  // moneda A PROPÓSITO, pero sin ruta la pregunta caía al modelo y el
  // modelo INVENTABA un tipo de cambio. Aquí la respuesta honesta es
  // determinista: sin conexión no hay tasas, y no se inventan.
  // «libras» es moneda y también peso: si la frase ES una conversión
  // de unidades válida («convierte 3,5 kilos a libras»), manda la
  // conversión. Se replica la validación del bucle de abajo sin su
  // «return null» (esa salida mataría preguntas de moneda con la misma
  // forma: «cuántos dólares son 100 pesos»).
  let isConversion = false;
  for (const { re, inv } of CONVERT_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    if (isAmbiguousThousandsNumber(inv ? m[2] : m[1])) break;
    const value = Number((inv ? m[2] : m[1]).replace(",", "."));
    try {
      convertUnits(value, unitWord(inv ? m[3] : m[2]), unitWord(inv ? m[1] : m[3]));
      isConversion = true;
    } catch {
      /* forma de conversión, unidades no: puede ser moneda */
    }
    break;
  }
  // ROMPER F2-9: la compuesta válida también es conversión a efectos
  // de la moneda («libras» como peso, no como divisa).
  if (!isConversion && compoundConvertAction(t)) isConversion = true;
  if (!isConversion) {
    for (const { re, lang } of CURRENCY_RULES) {
      if (re.test(t)) return { kind: "currencyInfo", lang };
    }
  }

  // ROMPER F2-9: la compuesta se cobra antes que la simple.
  const compound = compoundConvertAction(t);
  if (compound) return compound;

  for (const { re, lang, inv } of CONVERT_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    // F1 M-2: número ambiguo (separador de miles o decimal): sin
    // acción determinista, igual que en la ruta de cálculo.
    if (isAmbiguousThousandsNumber(inv ? m[2] : m[1])) return null;
    // inv: la pregunta nombra primero la unidad DESTINO ("cuántos pies son
    // 2 metros" → grupos: destino, valor, origen).
    const value = Number((inv ? m[2] : m[1]).replace(",", "."));
    const from = unitWord(inv ? m[3] : m[2]);
    const to = unitWord(inv ? m[1] : m[3]);
    try {
      convertUnits(value, from, to); // valida unidades y categoría
      return { kind: "convert", value, from, to, lang };
    } catch (e) {
      // ROMPER F2-3: el error honesto de conversión se responde como
      // acción determinista (debajo del cero absoluto, categorías
      // distintas, unidad desconocida); antes el catch lo tragaba y
      // la frase caía al modelo, que podía «convertir» lo imposible.
      if (e instanceof ConvertError) {
        return {
          kind: "convertError",
          code: e.code,
          unit: e.detail.unit,
          fromUnit: e.detail.from,
          toUnit: e.detail.to,
          lang,
        };
      }
      return null;
    }
  }

  for (const { re, lang } of CAL_PERIOD_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const { from, to, rangeText } = calendarPeriod(m[1], now, lang);
    return { kind: "calendarList", from, to, label: "week", lang, rangeText };
  }
  for (const { re, lang } of CAL_LIST_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const label = rangeLabel(m[1]);
    const { from, to } = calendarRange(label, now);
    return { kind: "calendarList", from, to, label, lang };
  }
  // Pruebas adversarias del 2026-11-03: la agenda de un día de la
  // semana («qué tengo el viernes», «what do I have on friday», «o que
  // tenho na sexta») caía al modelo en las tres lenguas, y el modelo no
  // ve el calendario.
  for (const { re, lang } of CAL_DAY_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const wd = WEEKDAY_INDEX[m[1].toLowerCase().replace(/-feira$/, "")];
    if (wd === undefined) continue;
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() + ((wd - now.getDay() + 7) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const from = start.getTime() < now.getTime() ? now : start;
    const rangeText = onDay(start, lang);
    return { kind: "calendarList", from: from.toISOString(), to: end.toISOString(), label: "day", lang, rangeText };
  }

  // 3.T19 (paridad con PC): la familia de otro aparato/dispositivo
  // se cobra antes que las reglas de envío: no es un contacto.
  for (const { re, lang } of NIDO_OTHER_DEVICE_RULES) {
    if (re.test(t)) return { kind: "nidoSendNoContact", lang };
  }

  // 15-bis (paridad con PC): la petición genérica de habilidades se
  // cobra aquí; la nombrada y disponible declina y sigue su ruta viva
  // (el bucle la carga con use_skill).
  for (const { re, lang } of SKILL_USE_RULES) {
    if (!re.test(t)) continue;
    const named = BUILT_IN_SKILLS.some((sk) => t.toLowerCase().includes(sk.name.toLowerCase()));
    if (!named) return { kind: "skillUseUnnamed", lang };
  }

  // Mensajería NIDO antes que calendario: "manda por nido…" nunca es un evento.
  for (const { re, lang } of NIDO_ASK_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    const to = m[1]!.trim().replace(/^l\s+/i, "");
    return { kind: "nidoSend", to: contactName(to), text: relayQuestion(m[3]!, to, lang, m[2]!), lang };
  }
  for (const { re, lang } of NIDO_SEND_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    // 0.1.24 (auditoría de alcanzabilidad, H-5): la marca de canal al
    // FINAL («manda un mensaje a Juan por nido: …») no tiene regla
    // con marca y la captura sin marca se la tragaba: el destinatario
    // salía «Juan por nido» y el mensaje no llegaba a nadie. Se pela
    // la marca trailing de cualquier captura, en los tres idiomas.
    const to = m[1]
      .trim()
      .replace(/^(?:a|para|to)\s+/i, "")
      .replace(/(?<!\s)\s+(?:por|con|en|v[ií]a|on|via|through|by|pelo|no)\s+(?:nido|la app)$/i, "");
    if (!to || to.split(/\s+/).length > 5) return null;
    // 0.1.32: «tell me that…», «diz pra mim que…», «dime que…» hablan
    // CONMIGO: no son un mensaje a un contacto llamado «me».
    if (/^(?:me|m[ií]|mim|myself|us|n[oó]s|nosotros)$/i.test(to)) return null;
    const said = m[2]?.trim();
    return { kind: "nidoSend", to: contactName(to), text: said ? relayText(said, to, lang, jointBefore(t, m[2]!)) : null, lang };
  }
  for (const { re, lang } of NIDO_INBOX_RULES) if (re.test(t)) return { kind: "nidoInbox", lang };
  for (const { re, lang } of NIDO_CODE_RULES) if (re.test(t)) return { kind: "nidoCode", lang };
  for (const { re, lang } of NIDO_TASKS_RULES) if (re.test(t)) return { kind: "nidoTasks", lang };

  for (const { re, lang } of CAL_CREATE_RULES) {
    const m = re.exec(t);
    if (!m) continue;
    let rest = m[1]
      .trim()
      .replace(/\s+(?:(?:on|to|in)\s+(?:my|the)\s+(?:calendar|agenda|schedule)|en\s+(?:el|mi|la)\s+(?:calendario|agenda)|(?:no|na)\s+(?:meu\s+|minha\s+)?(?:calend[aá]rio|agenda))(?=\s)/i, "");
    // «friday 10am», «sexta 15h», «sexta as 10»: con la hora en el título, la cita quedaba a las 9.
    rest = plainHour(rest, now);
    // «de 3 a 5», «from 3 to 5», «das 3 às 5»: el inicio es la primera
    // hora y el fin la segunda (antes el título era «reunión de 3 a» y la
    // hora, las 9 por defecto).
    const range = CAL_TIME_RANGE_RE.exec(rest);
    let rangeHours: number | null = null;
    if (range) {
      const h1 = Number(range[1]) + Number(range[2] ?? 0) / 60;
      const h2 = Number(range[3]) + Number(range[4] ?? 0) / 60;
      if (Number(range[1]) <= 23 && Number(range[3]) <= 23 && Number(range[2] ?? 0) < 60 && Number(range[4] ?? 0) < 60) {
        rangeHours = h2 > h1 ? h2 - h1 : h2 + 12 > h1 ? h2 + 12 - h1 : null;
        const at = lang === "en" ? "at" : lang === "pt" ? "às" : "a las";
        rest = `${rest.slice(0, range.index)} ${at} ${range[1]}${range[2] ? `:${range[2]}` : ""}${rest.slice(range.index + range[0].length)}`.replace(/\s+/g, " ").trim();
      }
    }
    // «vacaciones de 3 a 5 de diciembre»: varios días. Empieza el día 3
    // (antes, el 5, con «de 3 a» en el título) y acaba el 5.
    const dayRange = CAL_DAY_RANGE_RE.exec(rest);
    let endDayText: string | null = null;
    if (!range && dayRange) {
      endDayText = `${dayRange[2]} de ${dayRange[3]}`;
      rest = `${rest.slice(0, dayRange.index)} ${dayRange[1]} de ${dayRange[3]}${rest.slice(dayRange.index + dayRange[0].length)}`.replace(/\s+/g, " ").trim();
    }
    // «el 31 de febrero a las 10», «mañana a las 25»: antes se creaba hoy a
    // las 10 o se preguntaba «¿para cuándo?» con la hora en el título.
    // Auditoría 2026-12-23: con la causa, para decirla (hoy a una hora ya
    // pasada, un día de la semana que no casa, otra zona horaria…).
    const problem = whenProblem(rest, now);
    const reading = problem ? null : readReminderWhen(rest, now);
    const invalidReason: InvalidWhen | null = problem ?? (reading?.problem ? { kind: reading.problem, ...reading.detail } : null);
    const invalidWhen = invalidReason !== null;
    const start = invalidWhen ? null : (reading?.iso ?? null);
    const nextYear = reading?.nextYear;
    // Pruebas adversarias del 2026-11-03: «agenda una cita con el
    // dentista» titulaba el evento «el dentista». El sustantivo de la cita
    // se queda («cita con el dentista», «meeting with John»); solo sale el
    // artículo inicial y el sustantivo genérico «evento/event».
    let title = (start ? stripDateWords(rest) : rest)
      .replace(/^(?:una?|um|uma|an?|the|el|la|o|a)\s+(?:evento|event)\s+(?:con|de|with|com|para|for)?\s*/i, "")
      .replace(/^(?:para|for|pro|pra|de|con|with|com)\s+/i, "")
      .replace(/^(?:una?|um|uma|an?|the|el|la|los|las|o|a)\s+(?=\S{2,})/i, "")
      // «schedule dentist for friday at 10» se titulaba «dentist for».
      .replace(/\s+(?:for|on|at|para|pro|pra)$/i, "")
      .trim();
    // «añade una cita con el doctor»: el verbo consumió «una cita»; el
    // título la recupera («cita con el doctor»).
    const consumed = /(?:crea|a[ñn]ade|agrega)\s+(?:una\s+)?(cita)\b|add\s+an?\s+(appointment)\b/i.exec(t);
    if (consumed && /^(?:con|with)\s+/i.test(rest)) {
      title = `${(consumed[1] ?? consumed[2]).toLowerCase()} ${(start ? stripDateWords(rest) : rest).trim()}`;
    }
    // 0.1.43 (paso 2, enmienda del dueño; medido por el barrido):
    // «cria um evento amanhã» se descartaba aquí — el patrón consume
    // «um evento» en el verbo y el resto es solo la fecha, así que el
    // título quedaba vacío. Si el sustantivo venía consumido en el
    // propio patrón (crea/cria/create + un/um/an + evento/cita), el
    // título es ese sustantivo genérico. La consulta disfrazada
    // («agenda de hoy») no trae ese sustantivo y se sigue descartando.
    if (title.length < 3 && /(?:crea|crear|cria|criar|crie|create)\s+(?:un|una|um|uma|an)\s+(?:evento|event|cita|appointment)\b/i.test(t)) {
      title = /\bcita\b/i.test(t) ? "Cita" : /\bappointment\b/i.test(t) ? "Appointment" : lang === "en" ? "Event" : "Evento";
    }
    // "agenda de hoy", "agenda para mañana": es una consulta, no un evento.
    if (title.length < 3 || /^(de|del|para|for|of)$/i.test(title)) return null;
    if (invalidWhen) return { kind: "calendarCreate", title, start: null, invalidWhen: true, invalidReason: invalidReason ?? undefined, lang };
    let startFixed = start;
    // «cena el sábado a las 9»: una comida de noche sin «de la mañana» es
    // de noche (antes, las 9:00).
    if (startFixed && /(?<![\p{L}])(?:cena|cenar|dinner|supper|jantar)(?![\p{L}])/iu.test(t) && !/(?:de\s+la\s+ma[ñn]ana|da\s+manh[ãa]|\bam\b|in\s+the\s+morning)/i.test(t)) {
      const d = new Date(startFixed);
      if (d.getHours() >= 1 && d.getHours() <= 11) {
        d.setHours(d.getHours() + 12);
        startFixed = d.toISOString();
      }
    }
    let end = startFixed && rangeHours ? new Date(new Date(startFixed).getTime() + rangeHours * 3_600_000).toISOString() : null;
    if (startFixed && endDayText) {
      const endDay = parseReminderDateTime(endDayText, now);
      if (endDay && new Date(endDay).getTime() > new Date(startFixed).getTime()) {
        const e = new Date(endDay);
        const s0 = new Date(startFixed);
        e.setHours(s0.getHours() + 1, s0.getMinutes(), 0, 0);
        end = e.toISOString();
      }
    }
    // ROMPER F2-6: la nota del hueco/solape de DST viaja con el evento.
    const dstNote = start && startFixed === start ? (takeDstNote(start) ?? undefined) : undefined;
    const yearNote = nextYear ? { nextYear } : {};
    if (startFixed !== start) return end ? { kind: "calendarCreate", title, start: startFixed, end, ...yearNote, lang } : { kind: "calendarCreate", title, start: startFixed, ...yearNote, lang };
    return end
      ? { kind: "calendarCreate", title, start, end, dstNote, ...yearNote, lang }
      : { kind: "calendarCreate", title, start, dstNote, ...yearNote, lang };
  }

  for (const { re, lang } of OPEN_LINK_RE) {
    const m = re.exec(t);
    if (!m) continue;
    const url = /^https?:\/\//i.test(m[1]) ? m[1] : `https://${m[1]}`;
    return { kind: "openLink", url, lang };
  }

  for (const { re, lang } of PICK_FILE_RE) {
    const m = re.exec(t);
    if (!m) continue;
    return { kind: "pickFile", analyze: /^anali[sz]|^analy|^revisa|^check/i.test(m[1]), lang };
  }
  // Al final: solo si nada más casó, el arrancador incompleto
  // (0.1.106, Defecto E), la respuesta a su pregunta, y la respuesta
  // a «¿qué te recuerdo?».
  // Lote de la casa (L-23, V-2): con fills: false (un turno sin
  // persona, la vía programada) los dos rellenos no se consultan:
  // lo pendiente del usuario no es materia de una tarea. El
  // arrancador pelado (intención nueva del propio texto) se sigue
  // reconociendo.
  const starter = starterAction(t);
  if (starter) return starter;
  if (opts?.fills === false) return null;
  const peek = opts?.peek === true;
  return starterFillAction(t, now, peek) ?? pendingFillAction(t, now, peek);
}

// ------------------------------------------------------------ respuestas

type Key =
  | "timeNow"
  | "timeOtherCity"
  | "dstGapNote"
  | "dstOverlapNote"
  | "dateToday"
  | "weekdayOf"
  | "noteSaved"
  | "noNotes"
  | "notesHeader"
  | "noteNotFound"
  | "noteWhich"
  | "numberWhich"
  | "numberAsThousands"
  | "numberAsDecimal"
  | "calNone"
  | "calHeader"
  | "calAskWhen"
  | "calCreated"
  | "nidoAskText"
  | "nidoWhichContact"
  | "noteStarterAsk"
  | "reminderStarterAsk"
  | "messageStarterAsk"
  | "opened"
  | "disabled"
  | "permsPending"
  | "permsUnreadable"
  | "permsDamaged"
  | "cancelled"
  | "failed"
  | "fileTooLongCut"
  | "noReminders"
  | "noRemindersToday"
  | "noRemindersTomorrow"
  | "noReminderAtThatTime"
  | "remindersHeader"
  | "remindersHeaderToday"
  | "remindersHeaderTomorrow"
  | "reminderNoDate"
  | "reminderSet"
  | "reminderOneTimeOnly"
  | "reminderSavedAskWhen"
  | "reminderAskWhat"
  | "factReminderYearlyNote"
  | "reminderHowTo"
  | "reminderWillNotify"
  | "reminderSaveFailed"
  | "personSaved"
  | "personSaveFailed"
  | "personSavePartial"
  | "factSaveFailed"
  | "memoryUnreadable"
  | "personDateNote"
  | "selfNameSaved"
  | "noteDeleted"
  | "reminderDeleted"
  | "notesDeletedMany"
  | "remindersDeletedMany"
  | "deletedPartial"
  | "reminderNotFound"
  | "reminderWhich"
  | "deleteWhichNote"
  | "deleteWhichReminder"
  | "noteSearchHeader"
  | "noteSearchTitlesOnly"
  | "noteSearchNone"
  | "currencyOffline"
  | "memoryForgetHelp"
  | "memoryForgetAsk"
  | "reminderInvalidWhen"
  | "memoryForgot"
  | "memoryForgetNone"
  | "memoryForgetWhich"
  | "memoryForgetMore"
  | "countdownToday"
  | "countdownOne"
  | "countdownMany"
  | "countdownDateOne"
  | "countdownDateMany"
  | "timerSet"
  | "timerOutOfRange"
  | "calInvalidWhen"
  | "whenPast"
  | "whenNeedTime"
  | "whenWeekdayMismatch"
  | "whenWeekdayMismatchNoDay"
  | "whenZone"
  | "whenVague"
  | "whenTooFar"
  | "whenNextYearNote"
  | "reminderDurationAskTime"
  | "timerLabel"
  | "factSaved"
  | "factReminderNote";

const MSG: Record<Key, Record<RouterLang, string>> = {
  // 0.1.31: «en mis contactos» hacía pensar en los contactos del teléfono;
  // la persona se guarda en la memoria de NIDO.
  personSaved: {
    es: "Listo, recordaré a {{name}}{{rel}}.",
    en: "Done, I'll remember {{name}}{{rel}}.",
    pt: "Pronto, vou lembrar de {{name}}{{rel}}.",
  },
  // Auditoría completa 2026-10-31 (F1 B-10): fallos honestos de los
  // guardados de memoria, espejo de reminderSaveFailed.
  personSaveFailed: {
    es: "No pude guardar a esa persona por un problema con la base de datos. Inténtalo de nuevo.",
    en: "I couldn't save that person because of a database problem. Please try again.",
    pt: "Não consegui salvar essa pessoa por um problema no banco de dados. Tente de novo.",
  },
  personSavePartial: {
    es: " No pude guardar a {{names}} por un problema con la base de datos; las demás personas sí quedaron guardadas, no hace falta repetirlas.",
    en: " I couldn't save {{names}} because of a database problem; the other people were saved, no need to repeat them.",
    pt: " Não consegui salvar {{names}} por um problema no banco de dados; as outras pessoas foram salvas, não precisa repeti-las.",
  },
  // Auditoría 0.1.146 (A-02): espejo de factSaveFailed para la lectura.
  memoryUnreadable: {
    es: "\n\nAviso: no pude leer tu memoria guardada en este turno, así que esta respuesta no la tiene en cuenta. Si se repite, revisa «Mi memoria» en el menú.",
    en: "\n\nNote: I couldn't read your saved memory this turn, so this answer doesn't take it into account. If it keeps happening, check “My Memory” in the menu.",
    pt: "\n\nAviso: não consegui ler sua memória salva neste turno, então esta resposta não a leva em conta. Se continuar, confira “Minha memória” no menu.",
  },
  factSaveFailed: {
    es: "No pude guardar eso en mi memoria por un problema con la base de datos. Inténtalo de nuevo.",
    en: "I couldn't save that to my memory because of a database problem. Please try again.",
    pt: "Não consegui salvar isso na minha memória por um problema no banco de dados. Tente de novo.",
  },
  personDateNote: {
    es: " También guardé la fecha como recordatorio.",
    en: " I also saved the date as a reminder.",
    pt: " Também salvei a data como lembrete.",
  },
  selfNameSaved: {
    es: "Listo, {{name}}. Lo guardé en mi memoria.",
    en: "Done, {{name}}. I saved it to my memory.",
    pt: "Pronto, {{name}}. Salvei na minha memória.",
  },
  noteDeleted: {
    es: "Listo, borré la nota «{{title}}».",
    en: "Done, I deleted the note “{{title}}”.",
    pt: "Pronto, apaguei a nota “{{title}}”.",
  },
  reminderDeleted: {
    es: "Listo, borré el recordatorio «{{text}}».",
    en: "Done, I deleted the reminder “{{text}}”.",
    pt: "Pronto, apaguei o lembrete “{{text}}”.",
  },
  notesDeletedMany: {
    es: "Listo, borré {{count}} notas.",
    en: "Done, I deleted {{count}} notes.",
    pt: "Pronto, apaguei {{count}} notas.",
  },
  remindersDeletedMany: {
    es: "Listo, borré {{count}} recordatorios.",
    en: "Done, I deleted {{count}} reminders.",
    pt: "Pronto, apaguei {{count}} lembretes.",
  },
  deletedPartial: {
    es: "Me detuve: borré {{done}} de {{total}}.",
    en: "I stopped: I deleted {{done}} of {{total}}.",
    pt: "Parei: apaguei {{done}} de {{total}}.",
  },
  reminderNotFound: {
    es: "No encontré ningún recordatorio que coincida con «{{q}}».",
    en: "I couldn't find a reminder matching “{{q}}”.",
    pt: "Não encontrei nenhum lembrete correspondente a “{{q}}”.",
  },
  reminderWhich: {
    es: "Hay varios recordatorios que coinciden. ¿Cuál?",
    en: "Several reminders match. Which one?",
    pt: "Vários lembretes correspondem. Qual?",
  },
  deleteWhichNote: {
    es: "¿Cuál nota quieres borrar?",
    en: "Which note do you want to delete?",
    pt: "Qual nota você quer apagar?",
  },
  deleteWhichReminder: {
    es: "¿Cuál recordatorio quieres borrar?",
    en: "Which reminder do you want to delete?",
    pt: "Qual lembrete você quer apagar?",
  },
  noteSearchTitlesOnly: {
    es: "\n\n(Solo busqué en los títulos: no pude leer el contenido de las notas en este momento.)",
    en: "\n\n(I only searched the titles: I couldn't read the content of your notes just now.)",
    pt: "\n\n(Só procurei nos títulos: não consegui ler o conteúdo das notas agora.)",
  },
  noteSearchHeader: {
    es: "Esto encontré en tus notas sobre «{{q}}»:",
    en: "Here's what I found in your notes about “{{q}}”:",
    pt: "Isto é o que encontrei nas suas notas sobre “{{q}}”:",
  },
  noteSearchNone: {
    es: "No encontré nada en tus notas sobre «{{q}}».",
    en: "I didn't find anything in your notes about “{{q}}”.",
    pt: "Não encontrei nada nas suas notas sobre “{{q}}”.",
  },
  countdownToday: { es: "¡Es hoy! ({{label}})", en: "It's today! ({{label}})", pt: "É hoje! ({{label}})" },
  countdownOne: {
    es: "Falta 1 día para {{label}} ({{day}}).",
    en: "1 day until {{label}} ({{day}}).",
    pt: "Falta 1 dia para {{label}} ({{day}}).",
  },
  countdownMany: {
    es: "Faltan {{n}} días para {{label}} ({{day}}).",
    en: "{{n}} days until {{label}} ({{day}}).",
    pt: "Faltam {{n}} dias para {{label}} ({{day}}).",
  },
  countdownDateOne: { es: "Falta 1 día para el {{day}}.", en: "1 day until {{day}}.", pt: "Falta 1 dia para {{day}}." },
  countdownDateMany: { es: "Faltan {{n}} días para el {{day}}.", en: "{{n}} days until {{day}}.", pt: "Faltam {{n}} dias para {{day}}." },
  memoryForgot: {
    es: "Listo, olvidé: «{{label}}».",
    en: "Done, I forgot: “{{label}}”.",
    pt: "Pronto, esqueci: “{{label}}”.",
  },
  memoryForgetAsk: {
    es: "Dime qué recuerdo concreto olvido, por ejemplo «olvida mi color favorito», y te pediré confirmación antes de borrarlo. Para ver todo o borrar varios a la vez, abre el menú → «Mi memoria».",
    en: "Tell me which specific memory to forget, for example “forget my favorite color”, and I'll ask you to confirm before deleting it. To see everything or delete several at once, open the menu → “My Memory”.",
    pt: "Diga qual lembrança específica devo esquecer, por exemplo “esquece minha cor favorita”, e vou pedir sua confirmação antes de apagar. Para ver tudo ou apagar várias de uma vez, abra o menu → “Minha Memória”.",
  },
  memoryForgetNone: {
    es: "No encontré «{{q}}» en lo que me has contado. Puedes revisarlo en el menú → «Mi memoria».",
    en: "I couldn't find “{{q}}” in what you've told me. You can check it in the menu → “My Memory”.",
    pt: "Não encontrei “{{q}}” no que você me contou. Você pode conferir no menu → “Minha Memória”.",
  },
  memoryForgetWhich: {
    es: "Hay varios recuerdos que coinciden; dime cuál con más detalle o bórralo en «Mi memoria»:",
    en: "Several memories match; tell me which one in more detail, or delete it in “My Memory”:",
    pt: "Há várias lembranças que coincidem; diga qual com mais detalhe ou apague em “Minha Memória”:",
  },
  // Residuo memoryForgetWhich (§10.16 del paquete, juzgado con causa
  // propia): el corte a 6 se anuncia, como el resumen de memoria
  // anuncia el suyo desde F-PC61.
  memoryForgetMore: {
    es: "…y {{n}} más.",
    en: "…and {{n}} more.",
    pt: "…e mais {{n}}.",
  },
  memoryForgetHelp: {
    es: "No borro recuerdos por mi cuenta. Para olvidar algo, abre el menú → «Mi memoria» y bórralo ahí: verás exactamente qué se elimina.",
    en: "I don't delete memories on my own. To forget something, open the menu → “My Memory” and delete it there: you'll see exactly what gets removed.",
    pt: "Eu não apago lembranças por conta própria. Para esquecer algo, abra o menu → “Minha Memória” e apague por lá: você verá exatamente o que será removido.",
  },
  currencyOffline: {
    es: "Sin conexión no tengo tipos de cambio, así que no te voy a inventar una cifra. Cambian todo el tiempo; cuando tengas internet, consúltalo y te ayudo con la cuenta.",
    en: "Offline I don't have exchange rates, so I won't make up a number for you. They change all the time; when you have internet, look it up and I'll help with the math.",
    pt: "Sem conexão eu não tenho taxas de câmbio, então não vou inventar um número para você. Elas mudam o tempo todo; quando tiver internet, consulte e eu ajudo com a conta.",
  },
  timerOutOfRange: {
    es: "Un temporizador puede durar de unos segundos a 24 horas, así que no lo he puesto. Para algo más lejano, pídeme un recordatorio (por ejemplo: «recuérdame el viernes a las 9 …»).",
    en: "A timer can run from a few seconds up to 24 hours, so I didn't set it. For something further away, ask me for a reminder (for example: “remind me on Friday at 9 to …”).",
    pt: "Um temporizador pode durar de alguns segundos até 24 horas, então não o coloquei. Para algo mais distante, peça um lembrete (por exemplo: “me lembre na sexta às 9 de …”).",
  },
  timerSet: {
    es: "Temporizador de {{dur}} en marcha. Suena{{when}}.",
    en: "Timer set for {{dur}}. It rings{{when}}.",
    pt: "Temporizador de {{dur}} ligado. Toca{{when}}.",
  },
  timerLabel: {
    es: " Para: {{label}}.",
    en: " For: {{label}}.",
    pt: " Para: {{label}}.",
  },
  factSaved: {
    es: "Listo, lo guardé en mi memoria: «{{text}}».",
    en: "Done, I saved it to my memory: “{{text}}”.",
    pt: "Pronto, salvei na minha memória: “{{text}}”.",
  },
  factReminderYearlyNote: {
    es: " También te creé un recordatorio que se repite cada año en esa fecha.",
    en: " I also created a reminder that repeats every year on that date.",
    pt: " Também criei um lembrete que se repete todo ano nessa data.",
  },
  factReminderNote: {
    es: " También te creé un recordatorio para esa fecha.",
    en: " I also created a reminder for that date.",
    pt: " Também criei um lembrete para essa data.",
  },
  timeNow: { es: "Son las {{time}} ({{day}}).", en: "It's {{time}} ({{day}}).", pt: "São {{time}} ({{day}})." },
  // ROMPER F2-8: la hora de otra ciudad no se inventa. Las ciudades que
  // conoce las contesta instant/zones.ts con los husos del teléfono; aquí
  // llega solo el nombre que no está en su tabla.
  timeOtherCity: {
    es: "No reconozco «{{city}}», así que no te voy a dar una hora inventada. Prueba con el país o con una ciudad grande que esté cerca: «qué hora es en Madrid».",
    en: "I don't recognize “{{city}}”, so I won't make up a time. Try the country or a big city nearby: “what time is it in Madrid”.",
    pt: "Não reconheço “{{city}}”, então não vou inventar uma hora. Tente o país ou uma cidade grande por perto: “que horas são em Lisboa”.",
  },
  // ROMPER F2-6: avisos del hueco y del solape del cambio de horario.
  dstGapNote: {
    es: " Ojo: las {{requested}} no existen ese día por el cambio de horario; quedó a las {{actual}}.",
    en: " Note: {{requested}} doesn't exist that day because of the clock change; it was set to {{actual}}.",
    pt: " Atenção: as {{requested}} não existem nesse dia pela mudança de horário; ficou às {{actual}}.",
  },
  dstOverlapNote: {
    es: " Ojo: las {{requested}} se repiten ese día por el cambio de horario; tomé la primera vez que ocurren.",
    en: " Note: {{requested}} happens twice that day because of the clock change; I took the first one.",
    pt: " Atenção: as {{requested}} se repetem nesse dia pela mudança de horário; peguei a primeira vez.",
  },
  dateToday: { es: "Hoy es {{day}} de {{year}}.", en: "Today is {{day}}, {{year}}.", pt: "Hoje é {{day}} de {{year}}." },
  weekdayOf: {
    es: "El {{date}} de {{year}} cae en {{weekday}}.",
    en: "{{date}}, {{year}} falls on a {{weekday}}.",
    pt: "O dia {{date}} de {{year}} cai {{weekday}}.",
  },
  noteSaved: { es: "Listo, guardé la nota «{{title}}».", en: "Done, I saved the note “{{title}}”.", pt: "Pronto, salvei a nota “{{title}}”." },
  noNotes: { es: "Todavía no tienes notas guardadas.", en: "You don't have any saved notes yet.", pt: "Você ainda não tem notas salvas." },
  notesHeader: {
    es: "Tus notas (dime «lee la nota …» para abrir una):",
    en: "Your notes (say “read the note …” to open one):",
    pt: "Suas notas (diga “lê a nota …” para abrir uma):",
  },
  noteNotFound: { es: "No encontré ninguna nota que se llame «{{q}}».", en: "I couldn't find a note called “{{q}}”.", pt: "Não encontrei nenhuma nota chamada “{{q}}”." },
  noteWhich: { es: "Hay varias notas que coinciden. ¿Cuál?", en: "Several notes match. Which one?", pt: "Várias notas correspondem. Qual?" },
  // Auditoría 0.1.146 (A-01): «1.000» o «12,500» admiten dos lecturas.
  numberWhich: {
    es: "Ese número se puede leer de dos maneras. ¿Cuál quieres decir?",
    en: "That number can be read two ways. Which one do you mean?",
    pt: "Esse número pode ser lido de duas formas. Qual você quer dizer?",
  },
  numberAsThousands: {
    es: "«{{raw}}» como {{n}} (separador de miles)",
    en: "“{{raw}}” as {{n}} (thousands separator)",
    pt: "«{{raw}}» como {{n}} (separador de milhar)",
  },
  numberAsDecimal: {
    es: "«{{raw}}» como {{n}} (con decimales)",
    en: "“{{raw}}” as {{n}} (decimal)",
    pt: "«{{raw}}» como {{n}} (com decimais)",
  },
  calNone: {
    es: "No tienes eventos {{range}}.",
    en: "You have no events {{range}}.",
    pt: "Você não tem eventos {{range}}.",
  },
  calHeader: { es: "Tus eventos {{range}}:", en: "Your events {{range}}:", pt: "Seus eventos {{range}}:" },
  calInvalidWhen: {
    es: "No reconozco esa hora o fecha (no existe o no la entiendo), así que no he creado el evento. Dímela de nuevo, por ejemplo: «agenda dentista el viernes a las 10».",
    en: "I don't recognize that time or date (it doesn't exist or I can't read it), so I didn't create the event. Tell me again, for example: “schedule dentist on Friday at 10”.",
    pt: "Não reconheço essa hora ou data (não existe ou não a entendo), então não criei o evento. Diga de novo, por exemplo: “agende dentista sexta às 10”.",
  },
  // Auditoría 2026-12-23 (IN-4, IN-13, I-06, I-07): cada causa por la
  // que no se crea el aviso o el evento, dicha con su nombre. {{what}}
  // es «el recordatorio» o «el evento» y {{example}}, una orden que sí se
  // entiende.
  whenPast: {
    es: "Esa fecha u hora ya pasó, así que no he creado {{what}}. Dime otra, por ejemplo: «{{example}}».",
    en: "That date or time has already passed, so I didn't create {{what}}. Give me another one, for example: “{{example}}”.",
    pt: "Essa data ou hora já passou, então não criei {{what}}. Diga outra, por exemplo: “{{example}}”.",
  },
  whenNeedTime: {
    es: "¿A qué hora de hoy? La hora que pongo si no me dices ninguna, las 9:00, ya pasó, así que no he creado {{what}}. Dímelo con la hora, por ejemplo: «{{exampleToday}}».",
    en: "What time today? The time I use when you don't give one, 9:00 AM, has already passed, so I didn't create {{what}}. Tell me with the time, for example: “{{exampleToday}}”.",
    pt: "Que horas hoje? A hora que uso quando você não diz nenhuma, 9:00, já passou, então não criei {{what}}. Diga com a hora, por exemplo: “{{exampleToday}}”.",
  },
  whenWeekdayMismatch: {
    es: "El {{day}} no es {{said}}, es {{actual}}, así que no he creado {{what}}. Dime cuál de los dos quieres: el día de la semana o el número.",
    en: "The {{day}} isn't a {{said}}, it's a {{actual}}, so I didn't create {{what}}. Tell me which one you mean: the weekday or the date.",
    pt: "O dia {{day}} não é {{said}}, é {{actual}}, então não criei {{what}}. Diga qual dos dois você quer: o dia da semana ou o número.",
  },
  whenWeekdayMismatchNoDay: {
    es: "Ese día del mes no cae en {{said}} en las próximas semanas, así que no he creado {{what}}. Dime la fecha de nuevo.",
    en: "That date doesn't fall on a {{said}} in the coming weeks, so I didn't create {{what}}. Tell me the date again.",
    pt: "Esse dia do mês não cai em {{said}} nas próximas semanas, então não criei {{what}}. Diga a data de novo.",
  },
  whenZone: {
    es: "Solo puedo usar la hora de tu teléfono, no la de otra zona horaria, así que no he creado {{what}}. Dime la hora como la marca tu teléfono (si es la misma, repítela sin la zona).",
    en: "I can only use your phone's time, not another time zone's, so I didn't create {{what}}. Tell me the time as your phone shows it (if it's the same, say it again without the zone).",
    pt: "Só consigo usar a hora do seu telefone, não a de outro fuso horário, então não criei {{what}}. Diga a hora como o seu telefone mostra (se for a mesma, repita sem o fuso).",
  },
  whenVague: {
    es: "¿Qué día exactamente? Con eso solo no sé cuándo, así que no he creado {{what}}. Dímelo con la fecha, por ejemplo: «{{exampleDate}}».",
    en: "Which day exactly? That alone doesn't tell me when, so I didn't create {{what}}. Tell me with the date, for example: “{{exampleDate}}”.",
    pt: "Que dia exatamente? Só com isso não sei quando, então não criei {{what}}. Diga com a data, por exemplo: “{{exampleDate}}”.",
  },
  whenTooFar: {
    es: "Contando desde hoy llego como mucho a un año, así que no he creado {{what}}. Para más adelante, dime la fecha, por ejemplo: «{{exampleDate}}».",
    en: "Counting from today I can go up to one year ahead, so I didn't create {{what}}. For later than that, tell me the date, for example: “{{exampleDate}}”.",
    pt: "Contando a partir de hoje chego no máximo a um ano, então não criei {{what}}. Para mais adiante, diga a data, por exemplo: “{{exampleDate}}”.",
  },
  // IN-14: «tomar el antibiótico durante 7 días» sin hora.
  reminderDurationAskTime: {
    es: "¿A qué hora? Para avisarte durante {{days}} días necesito la hora, así que no he creado el recordatorio. Dímelo así: «recuérdame tomar el antibiótico a las 8 durante {{days}} días».",
    en: "What time? To remind you for {{days}} days I need the time, so I didn't create the reminder. Say it like this: “remind me to take the antibiotic at 8 for {{days}} days”.",
    pt: "Que horas? Para te lembrar durante {{days}} dias preciso da hora, então não criei o lembrete. Diga assim: “me lembre de tomar o antibiótico às 8 durante {{days}} dias”.",
  },
  whenNextYearNote: {
    es: " Ojo: esa fecha ya pasó este año, así que queda para {{year}}.",
    en: " Note: that date has already passed this year, so it's set for {{year}}.",
    pt: " Atenção: essa data já passou este ano, então ficou para {{year}}.",
  },
  calAskWhen: {
    es: "¿Para cuándo? Dímelo así: «agenda {{title}} el viernes a las 10».",
    en: "When? Say it like: “schedule {{title}} on Friday at 10”.",
    pt: "Para quando? Diga assim: “agende {{title}} sexta às 10”.",
  },
  calCreated: { es: "Listo, agendé «{{title}}»{{when}}.", en: "Done, I scheduled “{{title}}”{{when}}.", pt: "Pronto, agendei “{{title}}”{{when}}." },
  nidoAskText: {
    es: "¿Qué le escribo a {{to}}? Dímelo así: «manda por nido a {{to}} que …».",
    en: "What should I send {{to}}? Say it like: “send a nido message to {{to}} saying …”.",
    pt: "O que escrevo para {{to}}? Diga assim: “manda uma mensagem pelo nido para {{to}} dizendo …”.",
  },
  // 3.T19 (forma A): «manda un mensaje a otro aparato» no nombra a
  // ningún contacto. NIDO solo envía a contactos emparejados, por nombre
  // exacto: se pide el nombre, sin despachar ni encolar nada.
  nidoWhichContact: {
    es: "No se ha enviado nada: NIDO solo envía a contactos emparejados. Dime a quién, por ejemplo: «manda un mensaje nido a Ana diciendo …». Si aún no tienes a esa persona, empareja primero tu código NIDO con el suyo.",
    en: "Nothing has been sent: NIDO only sends to paired contacts. Tell me who, for example: “send a nido message to Ana saying …”. If you don't have that person yet, pair your NIDO code with theirs first.",
    pt: "Nada foi enviado: o NIDO só envia para contatos emparelhados. Diga para quem, por exemplo: “manda uma mensagem pelo nido para Ana dizendo …”. Se você ainda não tem essa pessoa, emparelhe primeiro o seu código NIDO com o dela.",
  },
  // 0.1.106 (Defecto E): la pregunta de cada arrancador incompleto.
  // La de la nota es textual del dueño («¿Qué nota quieres salvar?»).
  noteStarterAsk: {
    es: "¿Qué nota quieres salvar?",
    en: "What note do you want to save?",
    pt: "Que nota você quer salvar?",
  },
  reminderStarterAsk: {
    es: "¿Qué quieres que te recuerde?",
    en: "What do you want me to remind you about?",
    pt: "O que você quer que eu te lembre?",
  },
  messageStarterAsk: {
    es: "¿A quién quieres enviarle un mensaje?",
    en: "Who do you want to send a message to?",
    pt: "Para quem você quer enviar uma mensagem?",
  },
  opened: { es: "Abriendo {{url}}…", en: "Opening {{url}}…", pt: "Abrindo {{url}}…" },
  disabled: {
    es: "La herramienta «{{tool}}» está desactivada. Puedes activarla en Ajustes, en los permisos del agente.",
    en: "The “{{tool}}” tool is turned off. You can turn it on in Settings, in the agent permissions.",
    pt: "A ferramenta “{{tool}}” está desativada. Você pode ativá-la nos Ajustes, nas permissões do agente.",
  },
  permsPending: {
    es: "La herramienta «{{tool}}» aún no está disponible: los permisos del agente se están cargando. Inténtalo de nuevo en un momento.",
    en: "The “{{tool}}” tool isn't available yet: the agent permissions are still loading. Try again in a moment.",
    pt: "A ferramenta “{{tool}}” ainda não está disponível: as permissões do agente estão carregando. Tente de novo em um momento.",
  },
  permsUnreadable: {
    es: "Por seguridad, todas las herramientas están apagadas: no pude leer los permisos del agente. Puedes reintentarlo en Ajustes, en los permisos del agente, o cerrando y abriendo la app.",
    en: "For safety, every tool is off: I couldn't read the agent permissions. You can retry in Settings, in the agent permissions, or by closing and reopening the app.",
    pt: "Por segurança, todas as ferramentas estão desligadas: não consegui ler as permissões do agente. Você pode tentar de novo nos Ajustes, nas permissões do agente, ou fechando e abrindo o app.",
  },
  permsDamaged: {
    es: "Por seguridad, todas las herramientas están apagadas: los ajustes están dañados y no pude leer los permisos del agente. Reintentar no lo arregla; la salida es empezar con todas apagadas en Ajustes, en los permisos del agente.",
    en: "For safety, every tool is off: the settings are damaged and I couldn't read the agent permissions. Retrying will not fix it; the way out is to start with every tool off in Settings, in the agent permissions.",
    pt: "Por segurança, todas as ferramentas estão desligadas: as configurações estão danificadas e não consegui ler as permissões do agente. Tentar de novo não resolve; a saída é começar com todas desligadas nos Ajustes, nas permissões do agente.",
  },
  cancelled: { es: "Entendido, no hice nada.", en: "Understood, I did nothing.", pt: "Entendido, não fiz nada." },
  failed: { es: "No pude completar la acción: {{reason}}", en: "I couldn't complete the action: {{reason}}", pt: "Não consegui concluir a ação: {{reason}}" },
  fileTooLongCut: { es: "…(recortado)", en: "…(cut)", pt: "…(cortado)" },
  noReminders: { es: "No tienes recordatorios pendientes.", en: "You have no pending reminders.", pt: "Você não tem lembretes pendentes." },
  noRemindersToday: { es: "No tienes recordatorios para hoy.", en: "You have no reminders for today.", pt: "Você não tem lembretes para hoje." },
  noReminderAtThatTime: { es: "No tienes ningún recordatorio a esa hora.", en: "You have no reminder at that time.", pt: "Você não tem nenhum lembrete nesse horário." },
  noRemindersTomorrow: { es: "No tienes recordatorios para mañana.", en: "You have no reminders for tomorrow.", pt: "Você não tem lembretes para amanhã." },
  remindersHeader: { es: "Tus recordatorios pendientes:", en: "Your pending reminders:", pt: "Seus lembretes pendentes:" },
  remindersHeaderToday: { es: "Tus recordatorios de hoy:", en: "Your reminders for today:", pt: "Seus lembretes de hoje:" },
  remindersHeaderTomorrow: { es: "Tus recordatorios de mañana:", en: "Your reminders for tomorrow:", pt: "Seus lembretes de amanhã:" },
  reminderNoDate: { es: "sin fecha", en: "no date", pt: "sem data" },
  reminderSet: { es: "Listo, te recordaré{{when}}: «{{text}}».", en: "Done, I'll remind you{{when}}: “{{text}}”.", pt: "Pronto, vou te lembrar{{when}}: “{{text}}”." },
  reminderOneTimeOnly: {
    es: " Ojo: lo guardé como un recordatorio de una sola vez; puedo repetirlos cada día, semana, mes o año, pero no cada varios días.",
    en: " Note: I saved it as a one-time reminder; I can repeat reminders every day, week, month or year, but not every few days.",
    pt: " Atenção: salvei como um lembrete único; consigo repetir lembretes todo dia, semana, mês ou ano, mas não a cada vários dias.",
  },
  reminderHowTo: {
    es: "Claro. Dime qué y cuándo en una frase, por ejemplo: «recuérdame{{when}} a las 9 llamar al médico».",
    en: "Sure. Tell me what and when in one go, for example: “remind me{{when}} at 9 to call the doctor”.",
    pt: "Claro. Diga o quê e quando numa frase só, por exemplo: “me lembra{{when}} às 9 de ligar para o médico”.",
  },
  reminderInvalidWhen: {
    es: "No reconozco esa hora o fecha (no existe o no la entiendo), así que no he creado el recordatorio. Dímela de nuevo, por ejemplo: «recuérdame mañana a las 7 llamar a Ana».",
    en: "I don't recognize that time or date (it doesn't exist or I can't read it), so I didn't create the reminder. Tell me again, for example: “remind me tomorrow at 7 to call Ana”.",
    pt: "Não reconheço essa hora ou data (não existe ou não a entendo), então não criei o lembrete. Diga de novo, por exemplo: “me lembre amanhã às 7 de ligar para a Ana”.",
  },
  reminderAskWhat: {
    es: "¿Qué quieres que te recuerde{{when}}? Respóndeme solo con eso, por ejemplo: «pagar la luz».",
    en: "What should I remind you of{{when}}? Just reply with it, for example: “pay the bill”.",
    pt: "O que você quer que eu te lembre{{when}}? Responda só com isso, por exemplo: “pagar a luz”.",
  },
  reminderSavedAskWhen: {
    es: "Listo, guardé: «{{text}}». ¿Para cuándo quieres que te avise?",
    en: "Done, I saved: “{{text}}”. When should I remind you?",
    pt: "Pronto, salvei: “{{text}}”. Para quando quer que eu te avise?",
  },
  reminderWillNotify: {
    es: " Te llegará un aviso aunque NIDO esté cerrado.",
    en: " You'll get a notification even if NIDO is closed.",
    pt: " Você vai receber um aviso mesmo com o NIDO fechado.",
  },
  reminderSaveFailed: {
    es: "No pude guardar el recordatorio por un problema con la base de datos. Inténtalo de nuevo.",
    en: "I couldn't save the reminder because of a database problem. Please try again.",
    pt: "Não consegui salvar o lembrete por um problema no banco de dados. Tente de novo.",
  },
};

/**
 * " el viernes, 17 de octubre a las 10:00" / " on Friday, October 17 at 10:00 AM" / " na sexta-feira…".
 * Hoy y mañana se dicen por su nombre: «hoy a las 17:00», «mañana, miércoles, a las 9:00».
 */
export function reminderWhen(iso: string, lang: RouterLang, now: Date = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const days = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86_400_000);
  if (days === 0) return singularOne(lang === "en" ? ` today at ${formatTime(d, lang)}` : lang === "pt" ? ` hoje às ${formatTime(d, lang)}` : ` hoy a las ${formatTime(d, lang)}`);
  if (days === 1) {
    const day = DAYS[lang][d.getDay()];
    return singularOne(lang === "en" ? ` tomorrow, ${day}, at ${formatTime(d, lang)}` : lang === "pt" ? ` amanhã, ${day}, às ${formatTime(d, lang)}` : ` mañana, ${day}, a las ${formatTime(d, lang)}`);
  }
  const at = lang === "en" ? "at" : lang === "pt" ? "às" : "a las";
  return singularOne(` ${onDay(d, lang)} ${at} ${formatTime(d, lang)}`);
}

/** 0.1.32: « cada lunes a las 9:00» / « every day at 9:00» / « toda segunda-feira às 9:00». */
export function reminderRepeatWhen(iso: string, repeat: "day" | "week" | "month" | "year", lang: RouterLang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const time = formatTime(d, lang);
  const day = DAYS[lang][d.getDay()];
  // 0.1.35: cada mes / cada año.
  if (repeat === "month") {
    const n = d.getDate();
    if (lang === "en") return singularOne(` every month on the ${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"} at ${time}`);
    if (lang === "pt") return singularOne(` todo mês no dia ${n} às ${time}`);
    return singularOne(` cada mes el día ${n} a las ${time}`);
  }
  if (repeat === "year") {
    const m = MONTHS[lang][d.getMonth()];
    if (lang === "en") return singularOne(` every year on ${m} ${d.getDate()} at ${time}`);
    if (lang === "pt") return singularOne(` todo ano em ${d.getDate()}${d.getDate() === 1 ? "º" : ""} de ${m} às ${time}`);
    return singularOne(` cada año el ${d.getDate()} de ${m} a las ${time}`);
  }
  if (lang === "en") return repeat === "day" ? ` every day at ${time}` : ` every ${day} at ${time}`;
  if (lang === "pt") {
    if (repeat === "day") return singularOne(` todos os dias às ${time}`);
    // sábado e domingo são masculinos.
    return singularOne(` ${d.getDay() === 0 || d.getDay() === 6 ? "todo" : "toda"} ${day} às ${time}`);
  }
  return repeat === "day" ? ` cada día a las ${time}` : ` cada ${day} a las ${time}`;
}

const RANGE_WORDS: Record<CalendarRange, Record<RouterLang, string>> = {
  today: { es: "hoy", en: "today", pt: "hoje" },
  tomorrow: { es: "mañana", en: "tomorrow", pt: "amanhã" },
  week: { es: "en los próximos 7 días", en: "in the next 7 days", pt: "nos próximos 7 dias" },
  day: { es: "ese día", en: "that day", pt: "nesse dia" },
};

export function routerMessage(key: Key, lang: RouterLang, vars: Record<string, string> = {}): string {
  let s = MSG[key][lang];
  for (const [k, v] of Object.entries(vars)) s = s.split(`{{${k}}}`).join(v);
  return s;
}

const WHEN_WHAT: Record<"reminder" | "event", Record<RouterLang, { what: string; example: string; exampleToday: string; exampleDate: string }>> = {
  reminder: {
    es: { what: "el recordatorio", example: "recuérdame mañana a las 9 llamar a Ana", exampleToday: "recuérdame hoy a las 6 de la tarde llamar a Ana", exampleDate: "recuérdame el 15 de marzo renovar el pasaporte" },
    en: { what: "the reminder", example: "remind me tomorrow at 9 to call Ana", exampleToday: "remind me today at 6 pm to call Ana", exampleDate: "remind me on March 15 to renew my passport" },
    pt: { what: "o lembrete", example: "me lembre amanhã às 9 de ligar para a Ana", exampleToday: "me lembre hoje às 6 da tarde de ligar para a Ana", exampleDate: "me lembre em 15 de março de renovar o passaporte" },
  },
  event: {
    es: { what: "el evento", example: "agenda dentista el viernes a las 10", exampleToday: "agenda dentista hoy a las 6 de la tarde", exampleDate: "agenda dentista el 15 de marzo a las 10" },
    en: { what: "the event", example: "schedule dentist on Friday at 10", exampleToday: "schedule dentist today at 6 pm", exampleDate: "schedule dentist on March 15 at 10" },
    pt: { what: "o evento", example: "agende dentista sexta às 10", exampleToday: "agende dentista hoje às 6 da tarde", exampleDate: "agende dentista em 15 de março às 10" },
  },
};

/**
 * Auditoría 2026-12-23: el texto que dice por qué no se creó el aviso o
 * el evento. «impossible» conserva el de siempre.
 */
export function invalidWhenMessage(reason: InvalidWhen | null | undefined, lang: RouterLang, kind: "reminder" | "event"): string {
  const w = WHEN_WHAT[kind][lang];
  const vars = { ...w };
  switch (reason?.kind) {
    case "past":
      return routerMessage("whenPast", lang, vars);
    case "needTime":
      return routerMessage("whenNeedTime", lang, vars);
    case "weekdayMismatch": {
      const said = reason.said !== undefined ? DAYS[lang][reason.said] : "";
      if (reason.actual === undefined || reason.day === undefined) return routerMessage("whenWeekdayMismatchNoDay", lang, { ...vars, said });
      const actual = DAYS[lang][reason.actual];
      const n = reason.day;
      const day = lang === "en" ? `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}` : String(n);
      return routerMessage("whenWeekdayMismatch", lang, { ...vars, said, actual, day });
    }
    case "zone":
      return routerMessage("whenZone", lang, vars);
    case "vague":
      return routerMessage("whenVague", lang, vars);
    case "tooFar":
      return routerMessage("whenTooFar", lang, vars);
    default:
      return routerMessage(kind === "event" ? "calInvalidWhen" : "reminderInvalidWhen", lang);
  }
}

// ------------------------------------------------- fechas sin Intl (crash)

const DAYS: Record<RouterLang, string[]> = {
  es: ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
  pt: ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"],
};
const MONTHS: Record<RouterLang, string[]> = {
  es: ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  pt: ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"],
};

/**
 * CRASH-2026-10-10: toLocale*String con opciones pasa
 * por Intl/JNI en Hermes-Android y un fallo ahí cierra la app. Aquí solo
 * getters de Date.
 */
export function formatDay(d: Date, lang: RouterLang): string {
  const day = DAYS[lang][d.getDay()];
  const month = MONTHS[lang][d.getMonth()];
  if (lang === "en") return `${day}, ${month} ${d.getDate()}`;
  // En portugués el día uno se dice «primeiro»: «1º de janeiro».
  return `${day}, ${d.getDate()}${lang === "pt" && d.getDate() === 1 ? "º" : ""} de ${month}`;
}

/** Cuándo ocurre algo: «on Friday, October 17» · «el viernes, 17 de octubre» · «na sexta-feira, 17 de outubro». */
export function onDay(d: Date, lang: RouterLang): string {
  const day = formatDay(d, lang);
  if (lang === "en") return `on ${day}`;
  if (lang === "es") return `el ${day}`;
  // Los días «-feira» son femeninos; «sábado» y «domingo», masculinos.
  return `${d.getDay() === 0 || d.getDay() === 6 ? "no" : "na"} ${day}`;
}

export function formatTime(d: Date, lang: RouterLang): string {
  return clockLabel(d.getHours() * 60 + d.getMinutes(), lang);
}

// ------------------------------------------------------------- ejecución

export interface NoteSummary {
  id: string;
  title: string;
}

const FORGET_STOP = new Set([
  "que", "the", "and", "por", "para", "con", "una", "uno", "los", "las", "del", "mis", "tus", "sus", "meu", "minha", "seu", "sua", "dos", "das", "com", "não", "nao", "esto", "eso", "isso", "isto", "that", "this", "your", "you", "about",
  // 2026-12-23 (tablet): «olvida cómo se llama mi perro» buscaba también
  // «como» y «llama», y no encontraba «mi perro se llama Toby». Las
  // palabras de pregunta y las de nombrar dicen cómo se pide, no qué
  // recuerdo es. Si solo queda eso («olvida mi nombre»), se pide cuál.
  "como", "cual", "cuales", "donde", "cuando", "quien", "quienes", "what", "whats", "where", "when", "who", "which", "how", "qual", "quais", "onde", "quando", "quem",
  "llama", "llaman", "llamo", "llamaba", "nombre", "name", "named", "called", "chama", "chamo", "chamava", "nome",
]);

/**
 * «olvida todo», «forget everything», «olvida lo que te dije»: no
 * nombran un recuerdo. No se busca nada (antes «todo» se buscaba como
 * palabra y salía «No encontré «todo»»); se pide cuál, o el menú
 * para borrar varios.
 */
const VAGUE_FORGET_RE = /^(?:(?:todo|todos|tudo|all|everything)(?:\s.*)?|(?:lo|o)\s+que\s+(?:te\s+)?(?:dije|conte|he\s+dicho|eu\s+(?:disse|falei|contei)|te\s+disse|falei)(?:\s.*)?|what\s+i\s+(?:told|said)(?:\s.*)?|eso|esto|isso|isto|that|this|it)$/;

/** Lo que se pide olvidar: la frase sin el verbo ni «de la memoria». */
export function forgetQueryOf(t: string): string {
  return t
    .trim()
    .replace(/(?<![.!?])[.!?]+$/, "")
    .replace(/^(?:por\s+favor[,\s]+|please[,\s]+)/i, "")
    .replace(/^(?:olv[ií]date\s+de|olvida|borra|elimina|quita|apaga|forget(?:\s+about)?|delete|erase|remove|clear|esque[cç]a|esquece|apague|apaga|exclui|exclua|deleta|remova|tira|tire)\s+/i, "")
    .replace(/^(?:de|from|da)\s+(?:la\s+|tu\s+|mi\s+|your\s+|the\s+|sua\s+)?(?:memoria|memory|mem[oó]ria)\s+/i, "")
    .replace(/(?<!\s)\s+(?:de|from|da)\s+(?:la\s+|tu\s+|mi\s+|your\s+|the\s+|sua\s+)?(?:memoria|memory|mem[oó]ria)$/i, "")
    .replace(/^(?:el|ese|este)\s+hecho\s+(?:de\s+(?:que\s+)?)?/i, "")
    // Auditoría 0.1.146 (A-04): las gemelas en inglés y portugués de
    // «el hecho de…» («the fact about…», «o fato da…»).
    .replace(/^(?:the|that|this)\s+fact\s+(?:about\s+|of\s+|that\s+)?/i, "")
    .replace(/^(?:o|esse|este)\s+fato\s+(?:de\s+|da\s+|do\s+|sobre\s+|que\s+)?/i, "")
    .replace(/^(?:que|that|about)\s+/i, "")
    .trim();
}

export interface ToolRouterDeps {
  dispatch: (name: string, args: Record<string, unknown>) => Promise<{ status: DispatchStatus; text: string }>;
  isDisabled: (tool: string) => boolean;
  /**
   * Auditoría 0.1.138 (H-10): por qué una herramienta cuenta como apagada.
   * Con los permisos sin leer todas lo están (falla cerrado), y el mensaje
   * no debe decir que el usuario la apagó. Sin él, se asume «user».
   */
  offReason?: (tool: string) => "user" | "pending" | "unreadable" | null;
  /**
   * H-3 (auditoría de Claude sobre la 0.1.141): el tipo de bloqueo
   * cuando la lista no se pudo leer: «damaged» si los ajustes están
   * dañados (reintentar no arregla nada: el mensaje ofrece la salida
   * que sí funciona) o «transient» si la lectura murió por un fallo
   * pasajero de E/S. Sin él, el mensaje es el de siempre.
   */
  unreadableKind?: () => "damaged" | "transient" | null;
  /**
   * Lote de la casa (L-23, V-2): turno sin persona (tarea
   * programada). Con él, runToolAction no anota pendiente
   * alguno (ni arrancadores, ni la oferta de lista vacía, ni
   * la elección pendiente — esta última, la tercera anotación,
   * desde L-28): la ejecución misma no cambia (una tarea que
   * trae su arrancador recibe la pregunta como resultado),
   * pero nada queda abierto para el usuario.
   */
  unattended?: boolean;
  /** Notas guardadas (id + título), para resolver "lee la nota X" por título. */
  listNotes?: () => Promise<NoteSummary[]>;
  /** Notas con cuerpo, para buscar DENTRO de las notas (P3-10). */
  listNotesFull?: () => Promise<Array<{ id: string; title: string; body: string }>>;
  /** Recordatorios pendientes, para "qué recordatorios tengo" y para
   *  resolver los borrados por texto (0.1.20: con id). */
  listReminders?: () => Promise<Array<{ id: string; text: string; dueAt: string | null; repeat?: "day" | "week" | "month" | "year" | null }>>;
  /** Recuerdos guardados (hechos y personas) con su id, para «olvida …». */
  listMemories?: () => Promise<Array<{ id: string; kind: "fact" | "person"; label: string }>>;
  now?: () => Date;
  /**
   * 0.1.25: almacén de la elección pendiente («¿cuál nota?») entre
   * turnos. La app lo crea una vez y lo pasa siempre; sin él (tareas
   * programadas, tests de un turno) la pregunta queda como hoy.
   */
  choiceStore?: ChoiceStore;
}

export interface ToolRouterOutcome {
  response: string;
  toolUses: { name: string; result: string }[];
}

function norm(s: string): string {
  // Auditoría 0.1.146 (A-05): medido en Hermes, lo caro de normalizar
  // cuerpos de notas no era la descomposición NFD sino `/\s+/g`, que
  // sustituye CADA espacio suelto por otro espacio (~134 ms en 1,5 MB
  // de notas). Ahora solo se tocan las tiras de 2 o más y los blancos
  // que no son el espacio normal: el mismo resultado, ~3 veces menos.
  // Auditoría profesional 0.1.149: el paso 8 (Hermes) seguía por
  // encima de 60 ms con 1.500 notas, y con notas en español (tildes,
  // eñes) costaba el doble que con ASCII (~155 ms). Casi todo el texto
  // es ASCII o lleva las tildes de siempre: esas se quitan con
  // indexOf y split/join, que son nativos y no pasan cada carácter por
  // el motor de regex. Si queda cualquier otro carácter fuera de ASCII,
  // el resto va por el camino completo de siempre (NFD), que da lo
  // mismo sobre texto ya plegado. normFast.equivalence compara las
  // dos rutas en las pruebas.
  let out = s.toLowerCase();
  if (NON_ASCII_RE.test(out)) {
    out = foldTier(out, MARKED_ES);
    if (NON_ASCII_RE.test(out)) {
      out = foldTier(out, MARKED_MORE);
      if (NON_ASCII_RE.test(out)) return normFromLower(out);
    }
  }
  if (out.indexOf("  ") >= 0 || ASCII_WS.some((w) => out.indexOf(w) >= 0)) {
    out = out.replace(/\s{2,}|[^\S ]/g, " ");
  }
  return out.trim();
}

const NON_ASCII_RE = /[^\u0000-\u007f]/;
/** Las letras con tilde del español, luego las de pt/fr/de/it. */
const foldPairs = (letters: string): Array<[string, string]> =>
  [...letters].map((ch) => [ch, ch.normalize("NFD").replace(/[̀-ͯ]/g, "")]);
const MARKED_ES = foldPairs("áéíóúñ");
const MARKED_MORE = foldPairs("üàèìòùâêîôûãõçäëïöýÿ");
/** Blancos de JS (`\s`) dentro de ASCII, salvo el espacio. */
const ASCII_WS = ["\t", "\n", "\u000b", "\f", "\r"];

function foldTier(text: string, pairs: Array<[string, string]>): string {
  let out = text;
  for (const [ch, folded] of pairs) {
    if (out.indexOf(ch) >= 0) out = out.split(ch).join(folded);
  }
  return out;
}

/** El camino completo sobre texto ya en minúsculas. */
function normFromLower(lower: string): string {
  return lower
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s{2,}|[^\S ]/g, " ")
    .trim();
}

/** El camino completo de norm(), exportado para la prueba de equivalencia. */
export function normFull(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s{2,}|[^\S ]/g, " ")
    .trim();
}

/** norm() exportado para la prueba de equivalencia. */
export const normForTests = norm;

// 0.1.24 (auditoría de alcanzabilidad, H-4): leer/buscar/borrar notas
// casaba LITERAL en el título: la nota «cumpleaños de Ana» respondía
// «I couldn't find a note called "birthday"» — un negativo engañoso
// para un dueño bilingüe que guarda en un idioma y pregunta en otro.
// Tabla pequeña y curada de equivalencias ES/EN/PT (formas ya
// normalizadas, palabra única): la consulta se expande a sus
// equivalentes y basta que UNA variante esté en el título/cuerpo. Es
// estrictamente aditiva — el matching literal de hoy no cambia — y no
// pretende ser un diccionario: cubre el vocabulario de notas típico.
const XWORD_GROUPS: string[][] = [
  ["cumpleanos", "birthday", "aniversario"],
  ["flores", "flowers"],
  ["receta", "recipe", "receita"],
  ["compras", "shopping", "groceries"],
  ["viaje", "trip", "viagem"],
  ["dentista", "dentist"],
  ["trabajo", "work", "trabalho"],
  ["regalo", "gift", "presente"],
  ["fiesta", "party", "festa"],
  ["escuela", "school", "escola"],
  ["coche", "car", "carro"],
  ["perro", "dog", "cachorro"],
  ["gato", "cat"],
  ["medicina", "medicine", "remedio"],
  ["leche", "milk", "leite"],
  ["pan", "bread", "pao"],
  ["casa", "house"],
  ["dinero", "money", "dinheiro"],
];

/** La consulta normalizada más sus equivalentes entre idiomas. */
function queryVariants(query: string): string[] {
  const q = norm(query);
  const out = new Set<string>([q]);
  for (const w of q.split(" ")) {
    for (const g of XWORD_GROUPS) {
      if (g.includes(w)) for (const v of g) out.add(v);
    }
  }
  return [...out];
}

// 0.1.25 (hallazgo físico del dueño, Tab A9+ 2026-10-12): cuando leer
// o borrar coincide con varias notas o recordatorios, el router
// pregunta «¿cuál?» — pero la pregunta no guardaba NINGÚN estado: la
// respuesta («cumpleaños», «la primera») arrancaba un turno nuevo,
// caía a conocimiento («El cumpleaños está en tu lista de
// actividades») y la elección se perdía. Ahora la pregunta deja una
// elección pendiente en un almacén que la app pasa entre turnos: el
// turno siguiente la consume por título, por ordinal o la cancela,
// en los tres idiomas.
export interface ChoiceCandidate {
  id: string;
  /** Lo que se muestra en la lista de la pregunta. */
  label: string;
  /** Texto para casar la respuesta del usuario (el título del ítem). */
  match: string;
  /**
   * Auditoría 0.1.146 (A-01): palabras sueltas que también eligen
   * esta candidata («mil», «decimal», «1000»), ya normalizadas.
   */
  aliases?: string[];
}
export interface PendingChoice {
  /**
   * «numberReading» (auditoría 0.1.146, A-01): la pregunta «¿qué número
   * quieres decir?» ante «1.000» o «12,500». Cada candidata lleva en
   * `match` el texto del turno con una de las dos lecturas; elegirla
   * vuelve a rutear ese texto (agentLoop.ts).
   */
  action: "noteRead" | "noteDelete" | "reminderDelete" | "numberReading";
  candidates: ChoiceCandidate[];
  lang: RouterLang;
  /** 0.1.37: cuándo se preguntó (caduca a los 3 minutos). */
  at?: number;
}
export interface ChoiceStore {
  current: PendingChoice | null;
}

function stashChoice(
  deps: ToolRouterDeps,
  action: PendingChoice["action"],
  candidates: ChoiceCandidate[],
  lang: RouterLang
): void {
  // Lote de la casa (L-28, gemela de B-5): en un turno sin
  // persona (deps.unattended) la pregunta se responde igual,
  // pero la elección NO se siembra: quedaría abierta para la
  // siguiente respuesta del usuario, que no la abrió. La
  // guarda vive aquí, en el único punto de escritura del
  // árbol, y no en las llamadas: cualquier llamada futura la
  // hereda. Antes de esta cura la única defensa era que la
  // vía programada no pasa almacén; ahora la clase queda
  // cerrada por dos sitios.
  if (deps.choiceStore && !deps.unattended) deps.choiceStore.current = { action, candidates, lang, at: Date.now() };
}

/**
 * Auditoría 0.1.146 (A-01): siembra la pregunta «¿qué número quieres
 * decir?» con las dos lecturas y devuelve su texto. Pasa por
 * stashChoice, así que un turno sin persona no deja nada sembrado.
 */
export function askNumberReading(
  deps: Pick<ToolRouterDeps, "choiceStore" | "unattended">,
  reading: { raw: string; thousandsText: string; decimalText: string; thousandsValue: string; decimalValue: string },
  lang: RouterLang
): string {
  const decimalShown = lang === "en" ? reading.decimalValue : reading.decimalValue.replace(".", ",");
  const candidates: ChoiceCandidate[] = [
    {
      id: "thousands",
      label: routerMessage("numberAsThousands", lang, { raw: reading.raw, n: reading.thousandsValue }),
      match: reading.thousandsText,
      aliases: [norm(reading.thousandsValue), ...NUMBER_THOUSANDS_WORDS],
    },
    {
      id: "decimal",
      label: routerMessage("numberAsDecimal", lang, { raw: reading.raw, n: decimalShown }),
      match: reading.decimalText,
      aliases: [norm(decimalShown), norm(reading.decimalValue), ...NUMBER_DECIMAL_WORDS],
    },
  ];
  stashChoice(deps as ToolRouterDeps, "numberReading", candidates, lang);
  return choiceQuestionText({ action: "numberReading", candidates, lang });
}

const NUMBER_THOUSANDS_WORDS = ["mil", "miles", "millar", "millares", "thousand", "thousands", "milhar", "milhares"];
const NUMBER_DECIMAL_WORDS = ["decimal", "decimales", "decimals", "decimais", "coma", "comma", "virgula", "punto", "point", "ponto"];

const CHOICE_CANCEL_WORDS = new Set([
  "cancelar", "cancela", "cancel", "ninguno", "ninguna", "none", "neither",
  "nenhum", "nenhuma", "deixa", "esquece", "olvidalo", "never",
]);
const CHOICE_ORDINALS: Record<string, number> = {
  primero: 0, primera: 0, primer: 0, first: 0, primeiro: 0, primeira: 0,
  segundo: 1, segunda: 1, second: 1,
  tercero: 2, tercera: 2, tercer: 2, third: 2, terceiro: 2, terceira: 2,
  cuarto: 3, cuarta: 3, fourth: 3, quarto: 3, quarta: 3,
};

export type ChoiceResolution = { type: "pick"; index: number } | { type: "cancel" } | null;

/**
 * Resuelve la respuesta del usuario contra las candidatas de una
 * elección pendiente: cancelación, número u ordinal («2», «la
 * primera», «the first one», «a segunda»), o el título — la igualdad
 * exacta gana sobre las coincidencias parciales, y las parciales
 * usan las mismas equivalencias entre idiomas que la búsqueda.
 */
export function resolveChoiceReply(text: string, candidates: ChoiceCandidate[]): ChoiceResolution {
  const t = norm(text);
  if (!t) return null;
  const tokens = t.split(" ");
  if (tokens.length <= 3 && tokens.some((w) => CHOICE_CANCEL_WORDS.has(w))) return { type: "cancel" };
  // 0.1.37 (auditoría): un mensaje largo solo resuelve por título exacto.
  // Antes cualquier número u ordinal dentro de una orden nueva («pon un
  // temporizador de 2 minutos», «limpiar el cuarto», «na quarta») elegía
  // una nota para borrar.
  if (tokens.length > 3) {
    const exactLong = candidates.findIndex((c) => norm(c.match) === t);
    return exactLong >= 0 ? { type: "pick", index: exactLong } : null;
  }
  // Auditoría 0.1.146 (A-01): un alias elige solo si apunta a una única
  // candidata («mil», «decimal», «1000», «1»). Va antes que los
  // ordinales: la lista del número no está numerada y «1» es el valor
  // que la persona escribe, no «la primera».
  const aliasHits = candidates
    .map((c, i) => ((c.aliases ?? []).some((a) => tokens.includes(a) || a === t) ? i : -1))
    .filter((i) => i >= 0);
  if (aliasHits.length === 1) return { type: "pick", index: aliasHits[0]! };
  for (const w of tokens) {
    if (/^\d+$/.test(w)) {
      const idx = Number(w) - 1;
      if (idx >= 0 && idx < candidates.length) return { type: "pick", index: idx };
    }
    const ord = CHOICE_ORDINALS[w];
    if (ord !== undefined && ord < candidates.length) return { type: "pick", index: ord };
  }
  const exact = candidates.findIndex((c) => norm(c.match) === t);
  if (exact >= 0) return { type: "pick", index: exact };
  // Con alias declarados, el título no se casa por partes: el título
  // es la frase entera reescrita, no un nombre que se pueda abreviar.
  if (candidates.some((c) => c.aliases)) return null;
  const variants = queryVariants(t);
  const hits = candidates.filter((c) => {
    const m = norm(c.match);
    return variants.some((v) => v.length >= 3 && m.includes(v)) || (t.length >= 4 && t.includes(m));
  });
  if (hits.length === 1) return { type: "pick", index: candidates.indexOf(hits[0]) };
  return null;
}

/**
 * ¿Este mensaje es la respuesta a la elección pendiente? «resolve»
 * la consume, «reask» es una respuesta corta que no resuelve (se
 * repite la pregunta), «none» es un mensaje nuevo: la elección
 * caduca y el turno sigue su curso normal.
 */
export function choiceTurnKind(text: string, pending: PendingChoice, now: Date = new Date()): "resolve" | "reask" | "none" {
  // 0.1.37: la elección caduca a los 3 minutos (antes no caducaba nunca).
  if (pending.at !== undefined && (now.getTime() - pending.at > OFFER_WINDOW_MS || now.getTime() < pending.at)) return "none";
  if (resolveChoiceReply(text, pending.candidates)) return "resolve";
  // Una orden nueva corta («qué hora es», «pon un temporizador») no es la
  // respuesta: no se repite la pregunta.
  if (isNewCommand(text, now)) return "none";
  return text.trim().split(/\s+/).length <= 4 ? "reask" : "none";
}

function isNewCommand(text: string, now: Date): boolean {
  const t = text.trim();
  return Boolean(
    // Lote 0.1.132 (C-1): la consulta va sin rellenos — un
    // relleno no es una orden nueva, y consultar con ellos
    // destruía lo pendiente del usuario como efecto lateral
    // (la anulación de pendingFillAction/starterFillAction)
    // cada vez que choiceTurnKind clasificaba la respuesta a
    // una elección.
    extractToolAction(t, now, { fills: false }) ||
      extractTimerAction(t) ||
      extractReminderAction(t, now) ||
      reminderMissingText(t) ||
      extractCalcAction(t),
  );
}

/** Las opciones de «¿cuál?». Si dos se llaman igual van numeradas: con «•» no habría cómo decir cuál. */
export function choiceLines(labels: readonly string[]): string {
  const twins = new Set(labels.map((l) => norm(l))).size < labels.length;
  return labels.map((l, i) => `${twins ? `${i + 1}.` : "•"} ${l}`).join("\n");
}

/** El texto de la pregunta «¿cuál?», para repetirla tal cual se hizo. */
export function choiceQuestionText(pending: PendingChoice): string {
  const key =
    pending.action === "reminderDelete" ? "reminderWhich" : pending.action === "numberReading" ? "numberWhich" : "noteWhich";
  return `${routerMessage(key, pending.lang)}\n${choiceLines(pending.candidates.map((c) => c.label))}`;
}

/**
 * Auditoría 0.1.146 (A-05): las variantes de la consulta se calculaban
 * de nuevo DENTRO del filtro, una vez por nota, y el título se
 * normalizaba dos veces por nota. Ahora lo invariante se calcula una
 * sola vez por búsqueda.
 */
export function titleMatcher(qNorm: string): (title: string) => boolean {
  const variants = queryVariants(qNorm);
  const longQuery = qNorm.length >= 4;
  return (title) => {
    const t = norm(title);
    return variants.some((v) => t.includes(v)) || (longQuery && qNorm.includes(t));
  };
}

/**
 * Auditoría 0.1.146 (A-06): la pregunta «¿cuál?» por coincidencia
 * parcial ofrecía 8 candidatas y la pregunta sin objetivo 20: con 9
 * coincidencias la novena no se podía elegir. Un solo tope para todas.
 */
export const CHOICE_LIST_CAP = 20;

/**
 * La búsqueda de notas por contenido (pura, para medirla en V8 y en
 * Hermes). Auditoría 0.1.146 (A-05): cada nota se normalizaba hasta
 * tres veces y las variantes de cada término se recalculaban por nota;
 * ahora hay un texto normalizado por nota y las variantes se calculan
 * una vez por búsqueda.
 */
export function searchNotes<T extends { title: string; body: string }>(notes: T[], query: string): T[] {
  const q = norm(query);
  // Términos sin repetir: «pan pan pan…» (4.000 caracteres) eran mil
  // comprobaciones iguales por nota.
  const terms = [...new Set(q.split(" ").filter((w) => w.length >= 3))];
  const hays = notes.map((n) => `${norm(n.title)} ${norm(n.body)}`);
  const termVariants = terms.map((w) => queryVariants(w));
  const hasTerm = (h: string, k: number) => termVariants[k].some((v) => h.includes(v));
  // 0.1.24 (H-4): un término casa también por su equivalente en
  // otro idioma («flowers» encuentra la nota de «flores»).
  const direct = notes.filter((_, i) => hays[i].includes(q) || (terms.length === 1 && hasTerm(hays[i], 0)));
  if (direct.length > 0 || terms.length <= 1) return direct;
  return notes.filter((_, i) => terms.every((_w, k) => hasTerm(hays[i], k)));
}

/**
 * 0.1.9: las salidas de varios handlers están solo en español. Para en/pt
 * se traducen las frases fijas conocidas (los datos del usuario —nombres,
 * mensajes, códigos— no se tocan). Exportada para tests.
 */
export function localizeHandlerText(text: string, lang: RouterLang): string {
  if (lang === "es") return text;
  const L = (en: string, pt: string) => (lang === "en" ? en : pt);
  return text
    .replace(/^No tienes mensajes NIDO sin leer\.$/m, L("You have no unread NIDO messages.", "Você não tem mensagens NIDO não lidas."))
    .replace(
      /Pendiente de tu aprobación: revísala con nido_review_tasks \(id ([^)]+)\)\./g,
      (_m, id) => L(`Waiting for your approval: say “pending tasks” (id ${id}).`, `Aguardando sua aprovação: diga “tarefas pendentes” (id ${id}).`),
    )
    .replace(
      /^Tu código de emparejamiento NIDO \(muéstralo como QR para que el otro teléfono lo escanee\):/m,
      L("Your NIDO pairing code (show it as a QR so the other phone can scan it):", "Seu código de emparelhamento NIDO (mostre como QR para o outro telefone escanear):"),
    )
    .replace(/Huella para verificar en persona:/g, L("Fingerprint to check in person:", "Impressão digital para conferir pessoalmente:"))
    .replace(
      /^Mensaje para «(.+?)» guardado cifrado en la cola de salida: se entregará cuando su NIDO esté al alcance(?: \(Bluetooth\))?\.$/m,
      (_m, to) => L(`Message for “${to}” saved encrypted in the outbox: it will be delivered when their NIDO is in range.`, `Mensagem para “${to}” salva criptografada na fila: será entregue quando o NIDO dessa pessoa estiver ao alcance.`),
    )
    .replace(
      /^Mensaje enviado a «(.+?)» por NIDO \(cifrado de extremo a extremo\)\.$/m,
      (_m, to) => L(`Message sent to “${to}” via NIDO (end-to-end encrypted).`, `Mensagem enviada para “${to}” pelo NIDO (criptografia de ponta a ponta).`),
    )
    .replace(/^No elegiste ningún archivo\.$/m, L("You didn't pick a file.", "Você não escolheu nenhum arquivo."))
    .replace(/^Archivo «(.+?)» \((\d+) KB\):/m, (_m, n, kb) => L(`File “${n}” (${kb} KB):`, `Arquivo “${n}” (${kb} KB):`))
    .replace(/^No hay tareas NIDO pendientes[^\n]*$/m, L("There are no NIDO tasks pending approval.", "Não há tarefas NIDO aguardando aprovação."));
}

/** Traducción mínima de las salidas en español de list_calendar_events. */
function localizeCalendarList(text: string, label: CalendarRange, lang: RouterLang, rangeText?: string): string {
  const range = rangeText ?? RANGE_WORDS[label][lang];
  if (/^No hay eventos/i.test(text)) return routerMessage("calNone", lang, { range });
  if (/^Próximos eventos:/i.test(text)) {
    return text.replace(/^Próximos eventos:/i, routerMessage("calHeader", lang, { range }));
  }
  return text;
}

/**
 * Ejecuta una ToolAction. Nunca lanza: los errores se convierten en una
 * respuesta honesta en el idioma del usuario.
 */
/**
 * Cómo empieza el texto de una herramienta que no pudo. El corte es
 * «no sigue otra letra» y no \b: tras la «é» de «No encontré», \b no ve
 * frontera, y «No encontré ningún calendario» contaba como éxito: NIDO
 * decía «Listo, agendé» sin haber guardado nada (2026-12-22).
 */
export const HANDLER_FAILED_RE =
  /^(?:error|erro|no pude|no encontr[eé]|no hay|nido no|i couldn'?t|i didn'?t find|there (?:is|are) no|nido can'?t|n[ãa]o consegui|n[ãa]o encontrei|n[ãa]o h[áa]|o nido n[ãa]o)(?!\p{L})/iu;

export async function runToolAction(action: ToolAction, deps: ToolRouterDeps): Promise<ToolRouterOutcome> {
  const { lang } = action;
  const now = deps.now?.() ?? new Date();
  const tool = toolForAction(action);
  const uses: ToolRouterOutcome["toolUses"] = [];
  const say = (response: string) => ({ response: singularOne(response), toolUses: uses });

  if (deps.isDisabled(tool)) return say(routerMessage(offKey(deps, tool), lang, { tool }));

  const run = async (name: string, args: Record<string, unknown>) => {
    const out = await deps.dispatch(name, args);
    uses.push({ name, result: out.text });
    const text = out.text.trim();
    // Los diálogos propios de algunos handlers (calendario, enlaces,
    // mensajes NIDO) devuelven su cancelación como texto, sin lanzar.
    if (out.status === "executed" && /no hice nada|did nothing|n[aã]o fiz nada/i.test(text)) {
      return { status: "cancelled" as DispatchStatus, text: out.text, ok: false };
    }
    const handlerFailed = out.status === "executed" && HANDLER_FAILED_RE.test(text);
    return { ...out, ok: out.status === "executed" && !handlerFailed };
  };
  const failure = (out: { status: DispatchStatus; text: string }) => {
    if (out.status === "cancelled") return say(routerMessage("cancelled", lang));
    if (out.status === "disabled") return say(routerMessage(offKey(deps, tool), lang, { tool }));
    return say(routerMessage("failed", lang, { reason: out.text }));
  };

  // 0.1.20 (P3-9): borrado en conjunto, ítem por ítem. Cada ítem pasa
  // por el dispatcher completo (política irreversible → confirmación
  // que NOMBRA el ítem). Al primer "no" o fallo se para: lo ya borrado
  // se reporta como parcial, nunca se sigue en silencio.
  const deleteSet = async (
    items: Array<{ id: string; label: string }>,
    toolName: "delete_note" | "delete_reminder",
    labelArg: "title" | "text",
    single: (label: string) => string,
    many: (n: number) => string
  ): Promise<ToolRouterOutcome> => {
    let done = 0;
    for (const it of items) {
      const out = await run(toolName, { id: it.id, [labelArg]: it.label });
      if (!out.ok) {
        if (done === 0) return failure(out);
        return say(routerMessage("deletedPartial", lang, { done: String(done), total: String(items.length) }));
      }
      done++;
    }
    return say(done === 1 ? single(items[0].label) : many(done));
  };

  try {
    switch (action.kind) {
      case "reminderFill": {
        pendingAsk = null;
        const out = await run("create_reminder", { text: action.text, at: action.dueAt });
        if (!out.ok) return failure(out);
        const aviso = /aunque NIDO est[eé] cerrado/.test(out.text) ? routerMessage("reminderWillNotify", lang) : "";
        return say(routerMessage("reminderSet", lang, { when: reminderWhen(action.dueAt, lang), text: action.text }) + aviso);
      }

      case "reminderOfferCreate": {
        const when =
          action.range === "tomorrow"
            ? { es: " mañana", en: " tomorrow", pt: " amanhã" }[lang]
            : action.range === "today"
              ? { es: " hoy", en: " today", pt: " hoje" }[lang]
              : { es: " mañana", en: " tomorrow", pt: " amanhã" }[lang];
        return say(routerMessage("reminderHowTo", lang, { when }));
      }

      case "countdown": {
        const target = new Date(action.target);
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const days = Math.round((target.getTime() - today.getTime()) / 86_400_000);
        uses.push({ name: "device_time", result: now.toISOString() });
        const day = formatDay(target, lang);
        if (days === 0) return say(routerMessage("countdownToday", lang, { label: action.label || day }));
        if (!action.label) {
          return say(routerMessage(days === 1 ? "countdownDateOne" : "countdownDateMany", lang, { n: String(days), day }));
        }
        return say(
          routerMessage(days === 1 ? "countdownOne" : "countdownMany", lang, { n: String(days), label: action.label, day }),
        );
      }

      case "time": {
        // Hora del sistema leída aquí (determinista); se registra como device_time.
        uses.push({ name: "device_time", result: now.toISOString() });
        return action.what === "time"
          ? say(routerMessage("timeNow", lang, { time: formatTime(now, lang), day: formatDay(now, lang) }))
          : say(routerMessage("dateToday", lang, { day: formatDay(now, lang), year: String(now.getFullYear()) }));
      }

      case "timeOtherCity": {
        // ROMPER F2-8: sin herramienta de zonas horarias ni red, la
        // respuesta honesta ES la función (como currencyInfo).
        uses.push({ name: "device_time", result: "Hora de otra ciudad: sin zona horaria offline; respuesta honesta." });
        return say(routerMessage("timeOtherCity", lang, { city: action.city }));
      }

      case "weekday": {
        const d = new Date(action.year, action.month - 1, action.day);
        const date =
          lang === "en" ? `${MONTHS.en[action.month - 1]} ${action.day}` : `${action.day} de ${MONTHS[lang][action.month - 1]}`;
        uses.push({ name: "device_time", result: `${action.year}-${action.month}-${action.day} → ${DAYS.en[d.getDay()]}` });
        const wd = DAYS[lang][d.getDay()];
        // pt: «num sábado/domingo», «numa segunda-feira…».
        const weekday = lang === "pt" ? `${d.getDay() === 0 || d.getDay() === 6 ? "num" : "numa"} ${wd}` : wd;
        return say(routerMessage("weekdayOf", lang, { date, year: String(action.year), weekday }));
      }

      case "noteSave": {
        const out = await run("save_note", { title: action.title, body: action.body });
        return out.ok ? say(routerMessage("noteSaved", lang, { title: action.title })) : failure(out);
      }

      // 0.1.106 (Defecto E): el arrancador no ejecuta nada: anota la
      // pregunta abierta y responde con ella. El relleno de la nota
      // guarda como noteSave; el del mensaje deja el flujo donde la
      // casa lo deja siempre (pedir el texto con la forma enseñada).
      // El relleno del recordatorio NO pasa por aquí: el bucle lo
      // consume por su vía de recordatorios (su cuándo se honra).
      case "noteStarter": {
        if (!deps.unattended) notePendingStarter("note", lang, now);
        return say(routerMessage("noteStarterAsk", lang));
      }

      case "reminderStarter": {
        if (!deps.unattended) notePendingStarter("reminder", lang, now);
        return say(routerMessage("reminderStarterAsk", lang));
      }

      case "messageStarter": {
        if (!deps.unattended) notePendingStarter("message", lang, now);
        return say(routerMessage("messageStarterAsk", lang));
      }

      case "noteStarterFill": {
        pendingStarter = null;
        const out = await run("save_note", { title: action.title, body: action.body });
        return out.ok ? say(routerMessage("noteSaved", lang, { title: action.title })) : failure(out);
      }

      case "messageStarterFill": {
        pendingStarter = null;
        return say(routerMessage("nidoAskText", lang, { to: action.to }));
      }

      case "noteList": {
        if (deps.listNotes) {
          const notes = await deps.listNotes();
          uses.push({ name: "list_notes", result: `${notes.length} notes` });
          if (notes.length === 0) {
            // Lote 0.1.132 (D-7): se arma la oferta gemela de
            // la de recordatorios (solo con persona, como ella).
            if (!deps.unattended) noteEmptyNoteList(lang, now);
            return say(routerMessage("noNotes", lang));
          }
          return say(`${routerMessage("notesHeader", lang)}\n${notes.slice(0, 20).map((n) => `• ${n.title}`).join("\n")}`);
        }
        const out = await run("list_notes", {});
        return out.ok || /^No hay notas/.test(out.text) ? say(out.text) : failure(out);
      }

      case "noteRead": {
        const notes = (await deps.listNotes?.()) ?? [];
        // 0.1.25: elección ya resuelta por el turno siguiente.
        if (action.directId) {
          const chosen = notes.find((n) => n.id === action.directId);
          if (!chosen) return say(routerMessage("noteNotFound", lang, { q: action.query }));
          const out = await run("read_note", { id: chosen.id });
          return out.ok ? say(out.text) : failure(out);
        }
        const q = norm(action.query);
        // 0.1.24 (H-4): la consulta se expande a sus equivalentes
        // ES/EN/PT — la nota puede estar guardada en otro idioma.
        const matchTitle = titleMatcher(q);
        const matches = notes.filter((n) => matchTitle(n.title));
        const exact = matches.filter((n) => norm(n.title) === q);
        const chosen = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : null;
        if (!chosen) {
          if (matches.length === 0) return say(routerMessage("noteNotFound", lang, { q: action.query }));
          stashChoice(deps, "noteRead", matches.slice(0, CHOICE_LIST_CAP).map((n) => ({ id: n.id, label: n.title, match: n.title })), lang);
          return say(`${routerMessage("noteWhich", lang)}\n${choiceLines(matches.slice(0, CHOICE_LIST_CAP).map((n) => n.title))}`);
        }
        const out = await run("read_note", { id: chosen.id });
        return out.ok ? say(out.text) : failure(out);
      }

      case "reminderList": {
        if (!deps.listReminders) return say(routerMessage("failed", lang, { reason: "reminders unavailable" }));
        const all = await deps.listReminders();
        let items = all;
        if (action.range) {
          // 0.1.19: con alcance ("hoy"/"mañana") se filtra por día LOCAL
          // completo (00:00–24:00): un recordatorio de hoy a las 9 sigue
          // siendo "de hoy" aunque ya sean las 12. Los sin fecha no cuentan
          // como de un día concreto y quedan fuera del filtro.
          const now = deps.now?.() ?? new Date();
          const start = new Date(now);
          start.setHours(0, 0, 0, 0);
          if (action.range === "tomorrow") start.setDate(start.getDate() + 1);
          const end = new Date(start);
          end.setDate(end.getDate() + 1);
          const f = start.getTime();
          const u = end.getTime();
          items = all.filter((r) => {
            if (!r.dueAt) return false;
            // 0.1.32: uno que se repite cuenta si alguna de sus veces cae ese día.
            if (r.repeat) return nextOccurrence(new Date(r.dueAt), r.repeat, new Date(f - 1)).getTime() < u;
            const d = new Date(r.dueAt).getTime();
            return d >= f && d < u;
          });
        }
        uses.push({ name: "list_reminders", result: `${items.length} pending` });
        if (items.length === 0) {
          // 0.1.34: «Haz uno» justo después buscaba «Uno» (el juego de
          // cartas) en la enciclopedia. Se recuerda la oferta un rato.
          if (!deps.unattended) noteEmptyReminderList(action.range ?? null, lang, now);
          return say(
            routerMessage(
              action.range === "today" ? "noRemindersToday" : action.range === "tomorrow" ? "noRemindersTomorrow" : "noReminders",
              lang,
            ),
          );
        }
        const lines = items.slice(0, 20).map((r) => {
          const when = r.dueAt
            ? (r.repeat ? reminderRepeatWhen(r.dueAt, r.repeat, lang) : reminderWhen(r.dueAt, lang)).trim()
            : routerMessage("reminderNoDate", lang);
          return `• ${r.text} (${when})`;
        });
        const header =
          action.range === "today" ? "remindersHeaderToday" : action.range === "tomorrow" ? "remindersHeaderTomorrow" : "remindersHeader";
        return say(`${routerMessage(header, lang)}\n${lines.join("\n")}`);
      }

      case "noteDelete": {
        const notes = (await deps.listNotes?.()) ?? [];
        if (action.target.type === "one") {
          // 0.1.25: elección ya resuelta por el turno siguiente.
          const directId = action.target.directId;
          if (directId) {
            const chosen = notes.find((n) => n.id === directId);
            if (!chosen) return say(routerMessage("noteNotFound", lang, { q: action.target.query }));
            return deleteSet([{ id: chosen.id, label: chosen.title }], "delete_note", "title",
              (label) => routerMessage("noteDeleted", lang, { title: label }), () => "");
          }
          const q = norm(action.target.query);
          // 0.1.24 (H-4): equivalentes entre idiomas también al borrar.
          const matchTitle = titleMatcher(q);
          const matches = notes.filter((n) => matchTitle(n.title));
          const exact = matches.filter((n) => norm(n.title) === q);
          const chosen = exact.length === 1 ? exact[0] : matches.length === 1 ? matches[0] : null;
          if (!chosen) {
            if (matches.length === 0) return say(routerMessage("noteNotFound", lang, { q: action.target.query }));
            stashChoice(deps, "noteDelete", matches.slice(0, CHOICE_LIST_CAP).map((n) => ({ id: n.id, label: n.title, match: n.title })), lang);
            return say(`${routerMessage("noteWhich", lang)}\n${choiceLines(matches.slice(0, CHOICE_LIST_CAP).map((n) => n.title))}`);
          }
          return deleteSet([{ id: chosen.id, label: chosen.title }], "delete_note", "title",
            (label) => routerMessage("noteDeleted", lang, { title: label }), () => "");
        }
        if (notes.length === 0) return say(routerMessage("noNotes", lang));
        if (action.target.type === "ask" && notes.length > 1) {
          stashChoice(deps, "noteDelete", notes.slice(0, CHOICE_LIST_CAP).map((n) => ({ id: n.id, label: n.title, match: n.title })), lang);
          return say(`${routerMessage("deleteWhichNote", lang)}\n${choiceLines(notes.slice(0, CHOICE_LIST_CAP).map((n) => n.title))}`);
        }
        return deleteSet(notes.map((n) => ({ id: n.id, label: n.title })), "delete_note", "title",
          (label) => routerMessage("noteDeleted", lang, { title: label }),
          (n) => routerMessage("notesDeletedMany", lang, { count: String(n) }));
      }

      case "reminderDelete": {
        if (!deps.listReminders) return say(routerMessage("failed", lang, { reason: "reminders unavailable" }));
        const all = await deps.listReminders();
        if (action.target.type === "one") {
          // 0.1.25: elección ya resuelta por el turno siguiente.
          const directId = action.target.directId;
          if (directId) {
            const chosen = all.find((r) => r.id === directId);
            if (!chosen) return say(routerMessage("reminderNotFound", lang, { q: action.target.query }));
            return deleteSet([{ id: chosen.id, label: chosen.text }], "delete_reminder", "text",
              (label) => routerMessage("reminderDeleted", lang, { text: label }), () => "");
          }
          const q = norm(action.target.query);
          const matches = all.filter((r) => norm(r.text).includes(q) || (q.length >= 4 && q.includes(norm(r.text))));
          const chosen = matches.length === 1 ? matches[0] : null;
          if (!chosen) {
            if (matches.length === 0) return say(routerMessage("reminderNotFound", lang, { q: action.target.query }));
            stashChoice(deps, "reminderDelete", matches.slice(0, CHOICE_LIST_CAP).map((r) => {
              const when = r.dueAt
            ? (r.repeat ? reminderRepeatWhen(r.dueAt, r.repeat, lang) : reminderWhen(r.dueAt, lang)).trim()
            : routerMessage("reminderNoDate", lang);
              return { id: r.id, label: `${r.text} (${when})`, match: r.text };
            }), lang);
            const lines = matches.slice(0, CHOICE_LIST_CAP).map((r) => {
              const when = r.dueAt
            ? (r.repeat ? reminderRepeatWhen(r.dueAt, r.repeat, lang) : reminderWhen(r.dueAt, lang)).trim()
            : routerMessage("reminderNoDate", lang);
              return `• ${r.text} (${when})`;
            });
            return say(`${routerMessage("reminderWhich", lang)}\n${lines.join("\n")}`);
          }
          return deleteSet([{ id: chosen.id, label: chosen.text }], "delete_reminder", "text",
            (label) => routerMessage("reminderDeleted", lang, { text: label }), () => "");
        }
        let items = all;
        if (action.range) {
          const start = new Date(now);
          start.setHours(0, 0, 0, 0);
          if (action.range === "tomorrow") start.setDate(start.getDate() + 1);
          const end = new Date(start);
          end.setDate(end.getDate() + 1);
          const f = start.getTime();
          const u = end.getTime();
          items = all.filter((r) => {
            if (!r.dueAt) return false;
            // 0.1.32: uno que se repite cuenta si alguna de sus veces cae ese día.
            if (r.repeat) return nextOccurrence(new Date(r.dueAt), r.repeat, new Date(f - 1)).getTime() < u;
            const d = new Date(r.dueAt).getTime();
            return d >= f && d < u;
          });
        }
        if (action.clock) {
          const at = action.clock;
          items = items.filter((r) => {
            if (!r.dueAt) return false;
            const d = new Date(r.dueAt);
            return at.includes(d.getHours() * 60 + d.getMinutes());
          });
          if (items.length === 0 && all.length > 0) return say(routerMessage("noReminderAtThatTime", lang));
        }
        if (items.length === 0)
          return say(
            routerMessage(
              action.range === "today" ? "noRemindersToday" : action.range === "tomorrow" ? "noRemindersTomorrow" : "noReminders",
              lang
            )
          );
        if (action.target.type === "ask" && items.length > 1) {
          stashChoice(deps, "reminderDelete", items.slice(0, CHOICE_LIST_CAP).map((r) => {
            const when = r.dueAt
            ? (r.repeat ? reminderRepeatWhen(r.dueAt, r.repeat, lang) : reminderWhen(r.dueAt, lang)).trim()
            : routerMessage("reminderNoDate", lang);
            return { id: r.id, label: `${r.text} (${when})`, match: r.text };
          }), lang);
          const lines = items.slice(0, CHOICE_LIST_CAP).map((r) => {
            const when = r.dueAt
            ? (r.repeat ? reminderRepeatWhen(r.dueAt, r.repeat, lang) : reminderWhen(r.dueAt, lang)).trim()
            : routerMessage("reminderNoDate", lang);
            return `• ${r.text} (${when})`;
          });
          return say(`${routerMessage("deleteWhichReminder", lang)}\n${lines.join("\n")}`);
        }
        return deleteSet(items.map((r) => ({ id: r.id, label: r.text })), "delete_reminder", "text",
          (label) => routerMessage("reminderDeleted", lang, { text: label }),
          (n) => routerMessage("remindersDeletedMany", lang, { count: String(n) }));
      }

      case "noteSearch": {
        // Sin proveedor con cuerpo, se degrada a buscar en títulos
        // (honesto: menos alcance, nunca un «no pude» seco).
        // Auditoría 0.1.146 (caza de la familia A-02): si el proveedor
        // con cuerpo existe pero falla, la búsqueda bajaba a los títulos
        // en silencio y «no encontré nada» podía ser falso. Ahora se dice.
        let bodyUnreadable = false;
        const full = deps.listNotesFull
          ? await deps.listNotesFull().catch((e: unknown) => {
              bodyUnreadable = true;
              console.warn("[toolRouter] listNotesFull falló; búsqueda solo en títulos:", e);
              return null;
            })
          : null;
        const notes = full ?? ((await deps.listNotes?.()) ?? []).map((n) => ({ id: n.id, title: n.title, body: "" }));
        const titlesOnly = bodyUnreadable ? routerMessage("noteSearchTitlesOnly", lang) : "";
        uses.push({ name: "list_notes", result: `${notes.length} notes searched` });
        if (notes.length === 0) return say(routerMessage("noNotes", lang));
        const matches = searchNotes(notes, action.query);
        if (matches.length === 0) return say(routerMessage("noteSearchNone", lang, { q: action.query }) + titlesOnly);
        const lines = matches.slice(0, 8).map((n) => {
          const body = n.body.trim();
          const excerpt = body && norm(body) !== norm(n.title) ? body.slice(0, 160) : "";
          return `• ${n.title}${excerpt ? `: ${excerpt}` : ""}`;
        });
        return say(`${routerMessage("noteSearchHeader", lang, { q: action.query })}\n${lines.join("\n")}${titlesOnly}`);
      }

      case "memoryForgetHelp":
        // Con la lista de recuerdos (el chat) sí se puede olvidar uno
        // concreto con confirmación: se pide cuál. Sin ella, la guía.
        return say(routerMessage(deps.listMemories ? "memoryForgetAsk" : "memoryForgetHelp", lang));

      case "memoryForget": {
        if (!deps.listMemories) return say(routerMessage("memoryForgetHelp", lang));
        const items = await deps.listMemories();
        const words = norm(action.query)
          .split(/[^a-z0-9ñ]+/)
          .filter((w) => w.length >= 3 && !FORGET_STOP.has(w));
        if (words.length === 0 || VAGUE_FORGET_RE.test(norm(action.query))) return say(routerMessage("memoryForgetAsk", lang));
        const matches = items.filter((it) => {
          const l = norm(it.label);
          // Como en la búsqueda de la memoria: la palabra o su equivalente
          // en las otras dos lenguas («live» encuentra «vivo en Tucson»).
          return words.every((w) => mentionsTerm(l, w));
        });
        if (matches.length === 0) return say(routerMessage("memoryForgetNone", lang, { q: action.query }));
        if (matches.length > 1) {
          const rest = matches.length - 6;
          const more = rest > 0 ? `\n${routerMessage("memoryForgetMore", lang, { n: String(rest) })}` : "";
          return say(`${routerMessage("memoryForgetWhich", lang)}\n${matches.slice(0, 6).map((m) => `• ${m.label}`).join("\n")}${more}`);
        }
        const chosen = matches[0];
        const out = await run("delete_memory", { id: chosen.id, kind: chosen.kind, content: chosen.label });
        if (!out.ok) return failure(out);
        return say(routerMessage("memoryForgot", lang, { label: chosen.label }));
      }

      case "currencyInfo": {
        // Sin dispatch: no hay herramienta de tipos de cambio (la app es
        // cero-red). La respuesta honesta ES la función (P3-15).
        uses.push({ name: "convert_units", result: "Moneda: sin tipos de cambio offline; respuesta honesta." });
        return say(routerMessage("currencyOffline", lang));
      }

      case "convert": {
        const out = await run("convert_units", { value: action.value, from: action.from, to: action.to });
        return out.ok ? say(out.text) : failure(out);
      }

      case "convertError": {
        // ROMPER F2-3: el error honesto de convertUnits, con la misma
        // redacción del handler (convertErrorMessage), sin despachar
        // la herramienta ni caer al modelo.
        uses.push({ name: "convert_units", result: "Conversión imposible: respuesta honesta determinista." });
        const err = new ConvertError("", action.code, {
          unit: action.unit,
          from: action.fromUnit,
          to: action.toUnit,
        });
        return say(convertErrorMessage(err, lang));
      }

      case "calendarList": {
        const out = await run("list_calendar_events", { from: action.from, to: action.to });
        if (out.status !== "executed") return failure(out);
        return say(localizeCalendarList(out.text, action.label, lang, action.rangeText));
      }

      case "calendarCreate": {
        if (action.invalidWhen) return say(invalidWhenMessage(action.invalidReason, lang, "event"));
        if (!action.start) return say(routerMessage("calAskWhen", lang, { title: action.title }));
        const out = await run("create_calendar_event", action.end ? { title: action.title, start: action.start, end: action.end } : { title: action.title, start: action.start });
        if (!out.ok) {
          // El diálogo propio del handler devuelve su texto de cancelación.
          if (/no hice nada|did nothing/i.test(out.text)) return say(routerMessage("cancelled", lang));
          return failure(out);
        }
        const d = new Date(action.start);
        const when =
          lang === "en"
            ? ` for ${formatDay(d, lang)} at ${formatTime(d, lang)}`
            : lang === "pt"
              ? ` para ${formatDay(d, lang)} às ${formatTime(d, lang)}`
              : ` para el ${formatDay(d, lang)} a las ${formatTime(d, lang)}`;
        // ROMPER F2-6: el hueco/solape de DST se avisa con la hora real.
        const dstNote = action.dstNote
          ? routerMessage(action.dstNote.kind === "gap" ? "dstGapNote" : "dstOverlapNote", lang, {
              requested: action.dstNote.requested,
              actual: action.dstNote.actual,
            })
          : "";
        const yearNote = action.nextYear ? routerMessage("whenNextYearNote", lang, { year: String(action.nextYear) }) : "";
        return say(routerMessage("calCreated", lang, { title: action.title, when }) + dstNote + yearNote);
      }

      case "nidoSendNoContact":
        // 3.T19 (forma A): la familia de otro aparato/dispositivo no
        // nombra contacto. Se pide a quién, desde el enrutador, sin
        // despachar herramienta alguna (ningún uso se registra:
        // atribuirle uno sería atribuirle un efecto que no tuvo).
        return say(routerMessage("nidoWhichContact", lang));

      case "skillUseUnnamed": {
        // 15-bis (3.T17, §B-368): la petición genérica no
        // nombra habilidad alguna y el turno se colgaba en
        // vez de declarar. La declaración gobernada nombra
        // las disponibles y pide el nombre, sin despachar
        // herramienta alguna. La lista es la de listSkills()
        // del registro: las built-in, su única fuente
        // síncrona; si un día estuviera vacía, la ausencia
        // se declara tal cual.
        const names = BUILT_IN_SKILLS.map((s) => s.name).join(", ");
        if (!names) {
          return say(
            lang === "en"
              ? "I don't have any skill available right now."
              : lang === "pt"
                ? "Agora não tenho nenhuma habilidade disponível."
                : "Ahora mismo no tengo ninguna habilidad disponible.",
          );
        }
        return say(
          lang === "en"
            ? `To use a skill, tell me its name. Available: ${names}.`
            : lang === "pt"
              ? `Para usar uma habilidade, me diga o nome dela. Disponíveis: ${names}.`
              : `Para usar una habilidad, dime su nombre. Disponibles: ${names}.`,
        );
      }

      case "nidoSend": {
        if (!action.text) return say(routerMessage("nidoAskText", lang, { to: action.to }));
        const out = await run("nido_send_message", { to: action.to, text: action.text });
        if (out.status !== "executed") return failure(out);
        return say(localizeHandlerText(out.text, lang));
      }

      case "nidoInbox":
      case "nidoCode":
      case "nidoTasks": {
        const out = await run(tool, {});
        return out.status === "executed" ? say(localizeHandlerText(out.text, lang)) : failure(out);
      }

      case "openLink": {
        const out = await run("open_app", { link: action.url });
        if (out.status !== "executed") return failure(out);
        if (/^Abriendo /.test(out.text)) return say(routerMessage("opened", lang, { url: action.url }));
        if (/no hice nada|did nothing/i.test(out.text)) return say(routerMessage("cancelled", lang));
        return say(out.text);
      }

      case "pickFile": {
        const out = await run("read_picked_file", {});
        if (out.status !== "executed") return failure(out);
        const text = out.text;
        const nl = text.indexOf("\n");
        const content = nl >= 0 ? text.slice(nl + 1) : "";
        // ¿Parece una tabla (CSV/TSV)? Entonces, si pidió analizar, se analiza.
        const lines = content.split(/\r?\n/).filter((l) => l.trim());
        const tabular = lines.length >= 2 && lines.slice(0, 3).every((l) => /[,;\t]/.test(l));
        if (action.analyze && tabular && !deps.isDisabled("analyze_table")) {
          const res = await run("analyze_table", { text: content.replace(/\n…\(recortado\)$/, "") });
          if (res.status === "executed") return say(`${text.slice(0, nl >= 0 ? nl : text.length)}\n\n${res.text}`);
        }
        const shown = text.length > 1500 ? `${text.slice(0, 1500)}\n${routerMessage("fileTooLongCut", lang)}` : text;
        return say(localizeHandlerText(shown, lang));
      }
    }
  } catch (e) {
    return say(routerMessage("failed", lang, { reason: e instanceof Error ? e.message : String(e) }));
  }
  return say(routerMessage("failed", lang, { reason: "?" }));
}

/** Clave del mensaje de herramienta apagada según el motivo (H-10; el caso dañado, H-3). */
function offKey(
  deps: {
    offReason?: (tool: string) => "user" | "pending" | "unreadable" | null;
    unreadableKind?: () => "damaged" | "transient" | null;
  },
  tool: string,
): "disabled" | "permsPending" | "permsUnreadable" | "permsDamaged" {
  const why = deps.offReason?.(tool);
  if (why === "pending") return "permsPending";
  if (why === "unreadable") {
    return deps.unreadableKind?.() === "damaged" ? "permsDamaged" : "permsUnreadable";
  }
  return "disabled";
}
