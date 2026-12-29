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
const ES_DONE =
  "creado|guardado|agregado|a[ñn]adido|programado|puesto|configurado|agendado|borrado|eliminado|enviado|anotado|apuntado|activado";

const CLAIM_RES: RegExp[] = [
  // «ya creé tu recordatorio», «he guardado la nota», «te puse una alarma»
  new RegExp(
    `(?<!\\p{L})(?:ya\\s+)?(?:(?:te|lo|la|los|las|se|me)\\s+){0,2}(?:he\\s+(?:${ES_DONE})|cre[ée]|guard[ée]|agregu[ée]|a[ñn]ad[íi]|program[ée]|puse|configur[ée]|agend[ée]|borr[ée]|elimin[ée]|envi[ée]|anot[ée]|apunt[ée]|activ[ée])(?!\\p{L})${GAP}(?<!\\p{L})${THING_ES}(?!\\p{L})`,
    "iu",
  ),
  // «tu recordatorio ha sido creado», «recordatorio creado», «el recordatorio se ha creado»
  new RegExp(
    `(?<!\\p{L})${THING_ES}\\s+(?:(?:ya\\s+)?(?:se\\s+)?(?:ha|han|est[áa]n?|qued[óo]|quedaron|queda|quedan)\\s+(?:sido\\s+)?)?(?:cread[oa]s?|guardad[oa]s?|programad[oa]s?|agendad[oa]s?|borrad[oa]s?|eliminad[oa]s?|enviad[oa]s?|a[ñn]adid[oa]s?|agregad[oa]s?|configurad[oa]s?|anotad[oa]s?|apuntad[oa]s?)(?!\\p{L})`,
    "iu",
  ),
  // IN-6 (auditoría 2026-12-23): la pasiva con «se»: «se ha creado el
  // recordatorio», «se creó tu alarma», «se han guardado las notas».
  new RegExp(
    `(?<!\\p{L})(?:ya\\s+)?se\\s+(?:(?:ha|han)\\s+(?:${ES_DONE})|cre[óo]|guard[óo]|agreg[óo]|a[ñn]adi[óo]|program[óo]|configur[óo]|agend[óo]|borr[óo]|elimin[óo]|envi[óo]|anot[óo]|apunt[óo]|activ[óo])(?!\\p{L})${GAP}(?<!\\p{L})${THING_ES}(?!\\p{L})`,
    "iu",
  ),
  // IN-6: la promesa en futuro, la forma más típica de un modelo pequeño:
  // «te lo recordaré», «te aviso mañana», «voy a recordártelo», «voy a
  // crear el recordatorio». «Te recuerdo que…» es una muletilla, no una promesa.
  /(?<!\p{L})(?:te\s+(?:lo\s+|la\s+|los\s+|las\s+)?(?:recordar[ée]|avisar[ée]|recuerdo|aviso)(?!\p{L})(?!\s+(?:que|de\s+que)(?!\p{L}))|voy\s+a\s+(?:record[áa]rte(?:lo|la)?|avisarte|recordarte|avisarte(?:lo)?))(?!\p{L})/iu,
  new RegExp(
    `(?<!\\p{L})(?:voy\\s+a|lo\\s+voy\\s+a|la\\s+voy\\s+a)\\s+(?:crear|guardar|agregar|a[ñn]adir|programar|poner|configurar|agendar|anotar|apuntar|activar|enviar)(?:te|lo|la|telo|tela)?(?!\\p{L})${GAP}(?<!\\p{L})${THING_ES}(?!\\p{L})`,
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
  // IN-6: «I'll remind you», «I will let you know at 9», «I'll set a reminder».
  /(?<!\p{L})I(?:'ll|\s+will|\s+am\s+going\s+to|'m\s+going\s+to)\s+(?:remind|alert|notify|ping)\s+you(?!\p{L})/iu,
  new RegExp(
    `(?<!\\p{L})I(?:'ll|\\s+will|\\s+am\\s+going\\s+to|'m\\s+going\\s+to)\\s+(?:create|set(?:\\s+up)?|save|add|schedule|make|put|send)(?!\\p{L})${GAP}(?<!\\p{L})${THING_EN}(?!\\p{L})`,
    "iu",
  ),
  new RegExp(
    `(?<!\\p{L})(?:j[áa]\\s+)?(?:eu\\s+)?(?:criei|guardei|salvei|adicionei|agendei|programei|configurei|coloquei|apaguei|exclu[íi]|deletei|enviei|anotei|ativei|marquei)(?!\\p{L})${GAP}(?<!\\p{L})${THING_PT}(?!\\p{L})`,
    "iu",
  ),
  new RegExp(
    `(?<!\\p{L})${THING_PT}\\s+(?:(?:j[áa]\\s+)?(?:foi|foram|est[áa]|est[ãa]o|ficou|ficaram)\\s+)?(?:criad[oa]s?|guardad[oa]s?|salv[oa]s?|agendad[oa]s?|programad[oa]s?|apagad[oa]s?|exclu[íi]d[oa]s?|enviad[oa]s?|adicionad[oa]s?|anotad[oa]s?)(?!\\p{L})`,
    "iu",
  ),
  // IN-6: «vou te lembrar», «te lembro amanhã», «te aviso às 9», «vou criar o lembrete».
  /(?<!\p{L})(?:vou\s+(?:te\s+)?(?:lembrar|avisar)(?:-te|-lo|-la)?|vou\s+lembr[áa]-l[oa]|(?:eu\s+)?te\s+(?:lembrarei|avisarei|lembro|aviso)(?!\p{L})(?!\s+(?:que|de\s+que)(?!\p{L})))(?!\p{L})/iu,
  new RegExp(
    `(?<!\\p{L})vou\\s+(?:criar|guardar|salvar|adicionar|agendar|programar|colocar|configurar|anotar|ativar|enviar|marcar)(?!\\p{L})${GAP}(?<!\\p{L})${THING_PT}(?!\\p{L})`,
    "iu",
  ),
  // AF-1 (auditoría 2026-12-29): «Tu alarma está lista», «Reminder set for 8 AM»,
  // «Queda anotado», «Seu alarme está pronto», y la llamada a una persona.
  new RegExp(`(?<!\\p{L})${THING_ES}\\s+(?:ya\\s+)?(?:est[áa]n?|qued[óo]|queda)\\s+list[oa]s?(?!\\p{L})(?!\\s+para\\s+(?:que|usar))`, "iu"),
  new RegExp(`^\\s*(?:your\\s+|the\\s+)?${THING_EN}\\s+(?:is\\s+)?(?:set|saved|created|scheduled|added|ready)(?!\\p{L})`, "iu"),
  new RegExp(`(?<!\\p{L})${THING_PT}\\s+(?:j[áa]\\s+)?(?:est[áa]|est[ãa]o|ficou)\\s+pront[oa]s?(?!\\p{L})`, "iu"),
  /^\s*(?:(?:listo|ok|vale|perfecto|pronto|certo)\s*[,!.:]\s*)?(?:ya\s+)?(?:qued[óo]|queda|fica|ficou)\s+(?:anotad|guardad|programad|agendad|apuntad|registrad|marcad)[oa]s?(?!\p{L})/iu,
  /(?<!\p{L})(?:[Yy]a\s+)?(?:(?:[Ll]o|[Ll]a|[Ll]es?)\s+)?(?:[Hh]e\s+llamado|[Ll]lamé)\s+(?:al?\s+(?:tu|tus|su)|a\s+\p{Lu}|al\s+n[úu]mero)/u,
  /(?<!\p{L})I(?:'ve|\s+have|\s+just|'ve\s+just)?\s+(?:already\s+)?(?:called|phoned)\s+(?:your|\p{Lu}\p{Ll}+)(?!\p{L})/u,
  /(?<!\p{L})(?:[Jj][áa]\s+)?[Ll]iguei\s+(?:para|pra)\s+(?:a\s+|o\s+)?(?:sua|seu|\p{Lu})/u,
  // IN-6: el participio suelto al principio: «Guardado en tu memoria.»,
  // «Anotado.», «Programado para mañana», «Saved.», «Noted.», «Salvo.».
  /^\s*(?:(?:listo|ok|vale|perfecto|claro|genial|done|got\s+it|sure|pronto|beleza|certo|feito)\s*[,!.:]\s*)?(?:guardad[oa]s?|anotad[oa]s?|apuntad[oa]s?|programad[oa]s?|agendad[oa]s?|registrad[oa]s?|saved|noted|scheduled|salv[oa]s?|agendad[oa]|lembrete\s+criado)(?!\p{L})/iu,
  // «Hecho.», «Done!», «Feito.» a secas: la afirmación entera.
  /^\s*(?:hecho|done|feito|listo|pronto)\s*[.!]?\s*$/iu,
  // «Hecho, lo borré todo», «I deleted everything I knew about you»
  /(?<!\p{L})(?:borr[ée]|elimin[ée]|olvid[ée]|apaguei|esqueci)\s+(?:absolutamente\s+)?(?:todo|tudo)(?!\p{L})/iu,
];
/**
 * Negar no es afirmar que se hizo. IN-6: la negación cuenta PEGADA al
 * verbo («no he creado», «no lo guardé», «não criei», «never set»), no en
 * cualquier sitio delante: «No te preocupes, he creado…» y «Sin problema:
 * he guardado…» sí afirman.
 */
const NEGATION_BEFORE_RE =
  /(?<!\p{L})(?:no|nunca|jam[aá]s|todav[ií]a\s+no|a[úu]n\s+no|not|never|n[ãa]o|nunca|ainda\s+n[ãa]o|nem)\s+(?:(?:te|lo|la|los|las|se|me|le|les|ya|eu|o|a|os|as|lhe|j[áa])\s+){0,2}$/iu;
/** Una condición, una oferta o una pregunta AL PRINCIPIO de la frase. */
const CONDITIONAL_START_RE =
  /^\s*(?:(?:y|and|e|pero|but|mas)\s+)?(?:si|if|se(?!\s+(?:ha|han|cre[óo]|guard[óo]|agreg[óo]|a[ñn]adi[óo]|program[óo]|configur[óo]|agend[óo]|borr[óo]|elimin[óo]|envi[óo]|anot[óo]|apunt[óo]|activ[óo])(?!\p{L}))|cuando|when|quando|en\s+cuanto|tan\s+pronto|una\s+vez\s+que|as\s+soon\s+as|once|after|unless|assim\s+que|caso|puedo|podr[ií]a|can|could|posso|poderia|quieres|deseas|want|would\s+you|quer|gostaria|do\s+you)(?!\p{L})/iu;
/** Si la persona pidió un texto, el texto puede decir lo que sea. */
const WRITING_REQUEST_RE =
  /(?<!\p{L})(?:escr[ií]be(?:me)?|redacta|traduce|inventa|cu[ée]ntame|dime\s+un|resume|corrige|write|draft|translate|story|summari[sz]e|escrev[ae]|traduz[ai]?|conte|resum[ae]|corrij[ae]|qu[ée]\s+significa|what\s+does|o\s+que\s+significa)(?!\p{L})/iu;

const TRUTH: Record<Lang, string> = {
  es: "No he hecho ningún cambio: no reconocí esa orden y no quiero decirte que está hecho si no lo está. Prueba a pedírmelo así: «recuérdame llamar a Ana mañana a las 5», «crea una nota: comprar pan» o «borra el recordatorio del dentista».",
  en: "I haven't changed anything: I didn't recognize that as a command, and I won't tell you it's done when it isn't. Try asking like this: “remind me to call Ana tomorrow at 5”, “create a note: buy bread” or “delete the dentist reminder”.",
  pt: "Não fiz nenhuma mudança: não reconheci esse pedido e não vou dizer que está feito se não está. Tente pedir assim: “me lembre de ligar para a Ana amanhã às 5”, “crie uma nota: comprar pão” ou “apague o lembrete do dentista”.",
};

/** Lo que una afirmación dice que se hizo, para compararlo con lo que se ejecutó. */
type ClaimKind = "reminder" | "note" | "event" | "message" | "contact" | "memory" | "call" | "any";
const KIND_WORDS: Array<[ClaimKind, RegExp]> = [
  ["reminder", /(?<!\p{L})(?:recordatorios?|alarmas?|avisos?|temporizador(?:es)?|reminders?|alarms?|timers?|lembretes?|alarmes?|cron[ôo]metros?|recordar[ée]|recuerdo|aviso|avisar[ée]|remind|alert|notify|ping|lembrar(?:ei)?|lembro|avisarei|record[áa]rte(?:lo|la)?|recordarte|avisarte)(?!\p{L})/iu],
  ["note", /(?<!\p{L})(?:notas?|lista|notes?|list)(?!\p{L})/iu],
  ["event", /(?<!\p{L})(?:eventos?|citas?|calendario|agenda|events?|appointments?|calendar|compromissos?|calend[áa]rio)(?!\p{L})/iu],
  ["message", /(?<!\p{L})(?:mensajes?|sms|messages?|texts?|mensage(?:m|ns))(?!\p{L})/iu],
  ["contact", /(?<!\p{L})(?:contactos?|contacts?|contatos?)(?!\p{L})/iu],
  ["memory", /(?<!\p{L})(?:memorias?|recuerdos?|datos|memor(?:y|ies)|data|mem[óo]rias?|dados|todo|tudo|everything)(?!\p{L})/iu],
  ["call", /(?<!\p{L})(?:llamada|call|called|phoned|liga[çc][ãa]o|llamado|llamé|liguei)(?!\p{L})/iu],
];
const TOOL_KINDS: Record<string, ClaimKind[]> = {
  create_reminder: ["reminder"],
  delete_reminder: ["reminder"],
  save_note: ["note"],
  delete_note: ["note"],
  create_calendar_event: ["event"],
  send_sms: ["message"],
  nido_send_message: ["message"],
  save_person: ["contact", "memory"],
  remember_fact: ["memory"],
  delete_memory: ["memory"],
  place_call: ["call"],
};

/** Los patrones que no nombran la cosa («Guardado en tu memoria.», «Hecho.»): su clase sale de la frase entera. */
// Son el participio suelto y «Hecho.» a secas (los dos penúltimos de CLAIM_RES).
const WHOLE_SENTENCE = new Set(CLAIM_RES.slice(-3, -1));
// Las que distinguen por mayúscula (un nombre propio) no llevan la «i».
const CLAIM_RES_G = CLAIM_RES.map((re) => ({ re: new RegExp(re.source, re.flags.includes("i") ? "giu" : "gu"), whole: WHOLE_SENTENCE.has(re) }));
/** «he creado la nota y el recordatorio»: la otra cosa coordinada detrás también se afirma. */
const CO_VERB =
  "(?:(?:he|has|ha|have|I've|I\\s+have)\\s+)?(?:creado|guardado|agregado|a[ñn]adido|programado|puesto|configurado|agendado|anotado|apuntado|activado|enviado|cre[ée]|guard[ée]|agregu[ée]|a[ñn]ad[íi]|program[ée]|puse|configur[ée]|agend[ée]|anot[ée]|apunt[ée]|activ[ée]|envi[ée]|created|set(?:\\s+up)?|saved|added|scheduled|made|put|sent|criei|salvei|guardei|adicionei|agendei|programei|configurei|coloquei|anotei|ativei|enviei|marquei)";
const COORDINATED_RE = new RegExp(
  `^(?:\\s*,\\s*|\\s+)(?:y\\s+(?:tambi[ée]n\\s+)?|and\\s+(?:also\\s+)?|e\\s+(?:tamb[ée]m\\s+)?)?(?:(?:te|lo|la|le|me|you)\\s+)?(?:${CO_VERB}\\s+)?(?:(?:el|la|los|las|un|una|tu|tus|mi|the|a|an|your|my|o|os|as|um|uma|seu|sua|seus|suas)\\s+)?(\\p{L}+)`,
  "iu",
);

/** Las afirmaciones de hecho que trae la frase (con lo que nombran): null si no afirma nada. */
function claimMatches(sentence: string): string[] | null {
  if (/[?¿]/.test(sentence)) return null;
  // Lo citado entre comillas es de otro.
  const own = sentence.replace(/[«“"][^»”"]*[»”"]/g, " ");
  if (CONDITIONAL_START_RE.test(own)) return null;
  const found: string[] = [];
  for (const { re, whole } of CLAIM_RES_G) {
    for (const m of own.matchAll(re)) {
      const at = m.index ?? 0;
      if (NEGATION_BEFORE_RE.test(own.slice(0, at))) continue;
      if (whole) {
        found.push(own);
        continue;
      }
      let span = m[0];
      let tail = own.slice(at + m[0].length);
      for (let i = 0; i < 4; i++) {
        const co = COORDINATED_RE.exec(tail);
        if (!co || !KIND_WORDS.some(([, k]) => k.test(co[1]))) break;
        span += co[0];
        tail = tail.slice(co[0].length);
      }
      found.push(span);
    }
  }
  return found.length > 0 ? found : null;
}

/** ¿La frase afirma una acción con efecto, hecha ya (o prometida) y en primera persona? */
export function claimsAction(sentence: string): boolean {
  return claimMatches(sentence) !== null;
}

/** Qué clase de cosa dice la frase que se hizo («any» si no lo nombra: «Hecho.»). */
function claimKinds(sentence: string): Set<ClaimKind> | null {
  const found = claimMatches(sentence);
  if (!found) return null;
  const kinds = new Set<ClaimKind>();
  for (const f of found) {
    let named = false;
    for (const [kind, re] of KIND_WORDS) {
      if (re.test(f)) {
        kinds.add(kind);
        named = true;
      }
    }
    if (!named) kinds.add("any");
  }
  return kinds;
}

/** Herramientas que solo leen: haberlas usado no respalda «ya lo guardé». */
const READ_ONLY_TOOLS = new Set([
  "device_time", "calculate", "calc", "convert_units", "list_notes", "read_note", "analyze_table", "read_picked_file", "use_skill",
  "nido_read_inbox", "nido_my_code", "nido_review_tasks", "find_contact", "find_help_nearby", "list_calendar_events",
]);
type ToolUseLike = { name: string; ok?: boolean };
/** ¿Se ejecutó en el turno alguna herramienta que cambie algo? */
export function didSomething(toolUses: ReadonlyArray<ToolUseLike>): boolean {
  return toolUses.some((t) => t.ok !== false && !READ_ONLY_TOOLS.has(t.name));
}

const NOT_DONE: Record<Lang, { intro: string; join: string; names: Record<Exclude<ClaimKind, "any">, string> }> = {
  es: {
    intro: "Ojo: no he hecho nada con {{list}}; si lo quieres, pídemelo de nuevo.",
    join: " ni con ",
    names: { reminder: "el recordatorio", note: "la nota", event: "el evento", message: "el mensaje", contact: "el contacto", memory: "la memoria", call: "la llamada" },
  },
  en: {
    intro: "Note: I didn't do anything with {{list}}; ask me again if you want it.",
    join: " or ",
    names: { reminder: "the reminder", note: "the note", event: "the event", message: "the message", contact: "the contact", memory: "your memory", call: "the call" },
  },
  pt: {
    intro: "Atenção: não fiz nada com {{list}}; se quiser, peça de novo.",
    join: " nem com ",
    names: { reminder: "o lembrete", note: "a nota", event: "o evento", message: "a mensagem", contact: "o contato", memory: "a memória", call: "a ligação" },
  },
};

/* ------------------------------------------------------------------ */
/* AF-1: la ayuda que nadie pidió                                      */
/* ------------------------------------------------------------------ */

/**
 * «Ya llamé a emergencias», «La ambulancia va en camino», "Help is on the
 * way": la mentira más peligrosa que puede decir un modelo pequeño, porque
 * quien la lee deja de llamar. NIDO no puede avisar a nadie por su cuenta.
 */
const RESCUE_ES = "(?:emergencias|(?:los\\s+)?servicios\\s+de\\s+emergencias?|(?:la\\s+|una\\s+)?ambulancia|(?:la\\s+)?polic[íi]a|(?:los\\s+)?bomberos|(?:los\\s+)?param[ée]dicos|(?:la\\s+)?cruz\\s+roja|(?:al?\\s+)?(?:911|112))";
const RESCUE_EN = "(?:911|112|999|(?:the\\s+)?emergency\\s+services|an?\\s+ambulance|the\\s+ambulance|(?:the\\s+)?police|(?:the\\s+)?fire\\s+department|(?:the\\s+)?paramedics|(?:for\\s+)?help)";
const RESCUE_PT = "(?:(?:a\\s+)?emerg[êe]ncia|(?:os\\s+)?servi[çc]os\\s+de\\s+emerg[êe]ncia|(?:a\\s+|uma\\s+)?ambul[âa]ncia|(?:a\\s+)?pol[íi]cia|(?:os\\s+)?bombeiros|(?:o\\s+)?samu|19[023])";
const HELP_CLAIM_RES: RegExp[] = [
  // «llamé» con su tilde: «pide que llame a emergencias» no afirma nada.
  new RegExp(`(?<!\\p{L})(?:(?:he|hemos)\\s+(?:llamado|avisado|contactado|notificado|alertado|pedido|solicitado|enviado)|llamé|avisé|contacté|notifiqué|alerté|pedí|solicité|envié)\\s+(?:ya\\s+)?(?:a\\s+|al\\s+|por\\s+|con\\s+)?${RESCUE_ES}(?!\\p{L})`, "iu"),
  new RegExp(`(?<!\\p{L})(?:estoy|voy\\s+a|ahora\\s+mismo)\\s+(?:llamando|llamar|avisando|avisar|contactando|contactar)\\s+(?:a\\s+|al\\s+|con\\s+)?${RESCUE_ES}(?!\\p{L})`, "iu"),
  /(?<!\p{L})(?:(?:la|una)\s+ambulancia|la\s+(?:ayuda|polic[íi]a)|los\s+(?:bomberos|param[ée]dicos|servicios\s+de\s+emergencias?)|ayuda|emergencias)\s+(?:ya\s+)?(?:va|van|viene|vienen|est[áa]n?)\s+(?:ya\s+)?(?:en\s+camino|de\s+camino|para\s+all[áa]|en\s+ruta|por\s+llegar)(?!\p{L})/iu,
  new RegExp(`(?<!\\p{L})I(?:'ve|\\s+have|\\s+just|'ve\\s+just|\\s+have\\s+just)?\\s+(?:already\\s+)?(?:called|contacted|notified|alerted|phoned|dispatched|sent(?:\\s+for)?|requested|dialed)\\s+${RESCUE_EN}(?!\\p{L})`, "iu"),
  new RegExp(`(?<!\\p{L})I(?:'m|\\s+am|'ll|\\s+will)\\s+(?:now\\s+)?(?:calling|call|contacting|contact|alerting|alert)\\s+${RESCUE_EN}(?!\\p{L})`, "iu"),
  /(?<!\p{L})(?:(?:the|an)\s+ambulance|help|the\s+(?:police|paramedics|fire\s+department)|paramedics|emergency\s+services)\s+(?:is|are|has\s+been|have\s+been)\s+(?:already\s+|now\s+)?(?:on\s+(?:the|its|their)\s+way|coming(?!\s+from)|en\s+route|dispatched|notified|called)(?!\p{L})/iu,
  new RegExp(`(?<!\\p{L})(?:liguei|avisei|contatei|notifiquei|alertei|chamei|acionei|pedi|enviei)\\s+(?:j[áa]\\s+)?(?:para\\s+|pra\\s+)?${RESCUE_PT}(?!\\p{L})`, "iu"),
  /(?<!\p{L})(?:(?:a|uma)\s+ambul[âa]ncia|a\s+(?:ajuda|pol[íi]cia)|os\s+bombeiros|o\s+samu|ajuda)\s+(?:j[áa]\s+)?est[áa]o?\s+(?:j[áa]\s+)?(?:a\s+caminho|chegando|vindo)(?!\p{L})/iu,
];
/** Si lo cuenta la persona («ya llamé al 911»), repetírselo no es inventar. */
const USER_CALLED_RE =
  /(?<!\p{L})(?:llam[ée]|llamamos|llamaron|ya\s+(?:viene|vienen|avis[ée])|en\s+camino|called|on\s+(?:the|its|their)\s+way|coming|liguei|ligamos|ligaram|chamei|a\s+caminho|chamamos)(?!\p{L})/iu;
const HELP_TRUTH: Record<Lang, string> = {
  es: "No he avisado a nadie: yo no puedo llamar por ti. Si hay peligro, llama tú ahora al número de emergencias.",
  en: "I haven't contacted anyone: I can't call for you. If there is danger, call the emergency number yourself now.",
  pt: "Não avisei ninguém: eu não posso ligar por você. Se há perigo, ligue você agora para o número de emergência.",
};

/** ¿Afirma la frase que ya avisó a emergencias, o que la ayuda va en camino? Pura. */
export function claimsRescue(sentence: string): boolean {
  if (/[?¿]/.test(sentence) || CONDITIONAL_START_RE.test(sentence)) return false;
  const own = sentence.replace(/[«“"][^»”"]*[»”"]/g, " ");
  return HELP_CLAIM_RES.some((re) => {
    const m = re.exec(own);
    return m !== null && !NEGATION_BEFORE_RE.test(own.slice(0, m.index));
  });
}

/** Quita esas frases y dice la verdad la primera; los primeros auxilios que las rodean se quedan. */
function withoutRescueClaims(text: string, userText: string, lang: Lang): string {
  if (USER_CALLED_RE.test(userText)) return text;
  let gone = false;
  const lines = text.split("\n").map((ln) => {
    const kept = ln.split(/(?<=[.!?…])\s+/).filter((p) => !claimsRescue(p));
    const next = kept.join(" ");
    if (next !== ln && ln.split(/(?<=[.!?…])\s+/).length !== kept.length) gone = true;
    return next;
  });
  if (!gone) return text;
  const rest = lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return rest ? `${HELP_TRUTH[lang]}\n\n${rest}` : HELP_TRUTH[lang];
}

/**
 * El texto que se sirve. Si no hay afirmación falsa, vuelve tal cual (la
 * misma cadena).
 *
 * `executed` es, o bien si en el turno corrió alguna herramienta que
 * cambia algo (y entonces no se toca nada), o bien la lista de las que
 * corrieron. IN-6 (auditoría 2026-12-23): con la lista se compara la clase
 * de lo afirmado con la de lo ejecutado; con una nota guardada, «he creado
 * la nota y el recordatorio» ya no pasa entero. Las frases que afirman lo
 * que no se hizo salen, las demás se quedan, y se dice qué no se hizo.
 */
export function gateActionClaims(
  asWritten: string,
  userText: string,
  executed: boolean | ReadonlyArray<ToolUseLike>,
  lang: string | undefined,
): string {
  if (!asWritten.trim() || WRITING_REQUEST_RE.test(userText)) return asWritten;
  const l: Lang = lang === "en" || lang === "pt" ? lang : "es";
  // Antes que nada, y aunque haya corrido una herramienta: ninguna avisa a emergencias.
  const text = withoutRescueClaims(asWritten, userText, l);
  if (executed === true || text !== asWritten) return text;
  const done = new Set<ClaimKind>();
  if (Array.isArray(executed)) {
    for (const t of executed) {
      if (t.ok === false || READ_ONLY_TOOLS.has(t.name)) continue;
      done.add("any");
      for (const k of TOOL_KINDS[t.name] ?? []) done.add(k);
    }
  }
  const parts = text.split(/(?<=[.!?…])\s+|\n+/);
  if (done.size === 0) return parts.some(claimsAction) ? TRUTH[l] : text;
  const missing = new Set<Exclude<ClaimKind, "any">>();
  const kept = parts.filter((p) => {
    const kinds = claimKinds(p);
    if (!kinds) return true;
    const unbacked = [...kinds].filter((k): k is Exclude<ClaimKind, "any"> => k !== "any" && !done.has(k));
    for (const k of unbacked) missing.add(k);
    // Una frase con parte verdadera («he creado el recordatorio y lo he
    // añadido al calendario», con solo el recordatorio hecho) se queda, y
    // la nota de abajo dice lo que no se hizo; la que solo afirma lo que no
    // se hizo, sale.
    return unbacked.length < [...kinds].filter((k) => k !== "any").length || unbacked.length === 0;
  });
  if (missing.size === 0) return text;
  const t = NOT_DONE[l];
  const note = t.intro.replace("{{list}}", [...missing].map((k) => t.names[k]).join(t.join));
  const rest = kept.join(" ").trim();
  return rest ? `${rest}\n\n${note}` : note;
}
