/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * actionClaims.ts — nunca prometer lo que no se hizo (X-05 de la auditoría
 * de las dos NIDO, 2026-12-21). El fichero es el MISMO en las dos apps.
 *
 * Cuando ninguna vía determinista reconoce una orden, el turno va al
 * modelo, y un modelo pequeño contesta «Listo, ya creé tu recordatorio»
 * sin haber creado nada. Esta compuerta mira el texto final: si AFIRMA en
 * primera persona una acción con efecto y en el turno no se ejecutó
 * ninguna, la frase se retira y se dice la verdad, con una forma de
 * pedirlo que NIDO sí entiende.
 */
type Lang = "es" | "en" | "pt";

const THING_ES = "(?:recordatorios?|alarmas?|avisos?|notas?|eventos?|citas?|calendario|agenda|temporizador(?:es)?|mensajes?|sms|contactos?|memorias?|recuerdos?|datos|lista|llamada)";
const THING_EN = "(?:reminders?|alarms?|notes?|events?|appointments?|calendar|agenda|timers?|messages?|texts?|contacts?|memor(?:y|ies)|data|list|call|everything)";
const THING_PT = "(?:lembretes?|alarmes?|avisos?|notas?|eventos?|compromissos?|calend[áa]rio|agenda|temporizador(?:es)?|cron[ôo]metros?|mensage(?:m|ns)|contatos?|mem[óo]rias?|dados|lista|liga[çc][ãa]o)";
const GAP = "[^.!?\\n]{0,60}?";

const CLAIM_RES: RegExp[] = [
  // «ya creé tu recordatorio», «he guardado la nota», «te puse una alarma»
  new RegExp(
    `(?<!\\p{L})(?:ya\\s+)?(?:(?:te|lo|la|los|las|se|me)\\s+){0,2}(?:he\\s+(?:creado|guardado|agregado|a[ñn]adido|programado|puesto|configurado|agendado|borrado|eliminado|enviado|anotado|apuntado|activado)|cre[ée]|guard[ée]|agregu[ée]|a[ñn]ad[íi]|program[ée]|puse|configur[ée]|agend[ée]|borr[ée]|elimin[ée]|envi[ée]|anot[ée]|apunt[ée]|activ[ée])(?!\\p{L})${GAP}(?<!\\p{L})${THING_ES}(?!\\p{L})`,
    "iu",
  ),
  // «tu recordatorio ha sido creado», «recordatorio creado»
  new RegExp(
    `(?<!\\p{L})${THING_ES}\\s+(?:(?:ya\\s+)?(?:ha|han|est[áa]n?|qued[óo]|quedaron)\\s+(?:sido\\s+)?)?(?:cread[oa]s?|guardad[oa]s?|programad[oa]s?|agendad[oa]s?|borrad[oa]s?|eliminad[oa]s?|enviad[oa]s?|a[ñn]adid[oa]s?|agregad[oa]s?|configurad[oa]s?)(?!\\p{L})`,
    "iu",
  ),
  new RegExp(
    `(?<!\\p{L})I(?:'ve|\\s+have|\\s+just|'ve\\s+just)?\\s+(?:already\\s+)?(?:created|set(?:\\s+up)?|saved|added|scheduled|deleted|removed|erased|sent|cleared|turned\\s+on|made|put)(?!\\p{L})${GAP}(?<!\\p{L})${THING_EN}(?!\\p{L})`,
    "iu",
  ),
  new RegExp(
    `(?<!\\p{L})${THING_EN}\\s+(?:(?:has|have|is|are|was|were)\\s+(?:now\\s+|been\\s+)?)(?:created|set|saved|added|scheduled|deleted|removed|erased|sent|cleared)(?!\\p{L})`,
    "iu",
  ),
  new RegExp(
    `(?<!\\p{L})(?:j[áa]\\s+)?(?:eu\\s+)?(?:criei|guardei|salvei|adicionei|agendei|programei|configurei|coloquei|apaguei|exclu[íi]|deletei|enviei|anotei|ativei|marquei)(?!\\p{L})${GAP}(?<!\\p{L})${THING_PT}(?!\\p{L})`,
    "iu",
  ),
  new RegExp(
    `(?<!\\p{L})${THING_PT}\\s+(?:(?:j[áa]\\s+)?(?:foi|foram|est[áa]|est[ãa]o)\\s+)?(?:criad[oa]s?|guardad[oa]s?|salv[oa]s?|agendad[oa]s?|programad[oa]s?|apagad[oa]s?|exclu[íi]d[oa]s?|enviad[oa]s?|adicionad[oa]s?)(?!\\p{L})`,
    "iu",
  ),
  // «Hecho, lo borré todo», «I deleted everything I knew about you»
  /(?<!\p{L})(?:borr[ée]|elimin[ée]|olvid[ée]|apaguei|esqueci)\s+(?:absolutamente\s+)?(?:todo|tudo)(?!\p{L})/iu,
];
/** Negar, ofrecer o preguntar no es afirmar que se hizo. */
const NOT_A_CLAIM_RE =
  /(?<!\p{L})(?:no|nunca|sin|not|never|n't|didn't|haven't|can't|n[ãa]o|nunca|si|if|se|cuando|when|quando|podr[ií]a|puedo|could|can|posso|quieres|want|quer)(?!\p{L})/iu;
/** Si la persona pidió un texto, el texto puede decir lo que sea. */
const WRITING_REQUEST_RE =
  /(?<!\p{L})(?:escr[ií]be(?:me)?|redacta|traduce|inventa|cu[ée]ntame|dime\s+un|resume|corrige|write|draft|translate|story|summari[sz]e|escrev[ae]|traduz[ai]?|conte|resum[ae]|corrij[ae]|qu[ée]\s+significa|what\s+does|o\s+que\s+significa)(?!\p{L})/iu;

const TRUTH: Record<Lang, string> = {
  es: "No he hecho ningún cambio: no reconocí esa orden y no quiero decirte que está hecho si no lo está. Prueba a pedírmelo así: «recuérdame llamar a Ana mañana a las 5», «crea una nota: comprar pan» o «borra el recordatorio del dentista».",
  en: "I haven't changed anything: I didn't recognize that as a command, and I won't tell you it's done when it isn't. Try asking like this: “remind me to call Ana tomorrow at 5”, “create a note: buy bread” or “delete the dentist reminder”.",
  pt: "Não fiz nenhuma mudança: não reconheci esse pedido e não vou dizer que está feito se não está. Tente pedir assim: “me lembre de ligar para a Ana amanhã às 5”, “crie uma nota: comprar pão” ou “apague o lembrete do dentista”.",
};

/** ¿La frase afirma una acción con efecto, hecha ya y en primera persona? */
export function claimsAction(sentence: string): boolean {
  if (/[?¿]/.test(sentence)) return false;
  // Lo citado entre comillas es de otro.
  const own = sentence.replace(/[«“"][^»”"]*[»”"]/g, " ");
  return CLAIM_RES.some((re) => {
    const m = re.exec(own);
    return m !== null && !NOT_A_CLAIM_RE.test(own.slice(0, m.index + m[0].length));
  });
}

/** Herramientas que solo leen: haberlas usado no respalda «ya lo guardé». */
const READ_ONLY_TOOLS = new Set([
  "device_time", "calculate", "calc", "convert_units", "list_notes", "read_note", "analyze_table", "read_picked_file", "use_skill",
  "nido_read_inbox", "nido_my_code", "nido_review_tasks", "find_contact", "find_help_nearby", "list_calendar_events",
]);
/** ¿Se ejecutó en el turno alguna herramienta que cambie algo? */
export function didSomething(toolUses: ReadonlyArray<{ name: string; ok?: boolean }>): boolean {
  return toolUses.some((t) => t.ok !== false && !READ_ONLY_TOOLS.has(t.name));
}

/**
 * El texto que se sirve. Con alguna acción ejecutada en el turno, o si no
 * hay afirmación falsa, vuelve tal cual (la misma cadena).
 */
export function gateActionClaims(text: string, userText: string, executed: boolean, lang: string | undefined): string {
  if (executed || !text.trim() || WRITING_REQUEST_RE.test(userText)) return text;
  const parts = text.split(/(?<=[.!?…])\s+|\n+/);
  if (!parts.some(claimsAction)) return text;
  const l: Lang = lang === "en" || lang === "pt" ? lang : "es";
  return TRUTH[l];
}
