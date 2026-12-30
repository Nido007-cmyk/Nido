/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * phone.ts (respuestas al momento): lo que se le pide al teléfono. «Abre
 * WhatsApp», «despiértame a las 6», «prende la linterna», «¿cuánta batería
 * me queda?».
 *
 * Solo entra lo que la persona escribe o dicta (nunca un texto pegado o
 * compartido) y solo el mensaje entero. El modelo no llega hasta aquí:
 * estas órdenes no están en su lista de herramientas. No piden confirmar
 * porque las acaba de pedir quien tiene el teléfono en la mano y todas se
 * deshacen con un toque; las que envían, llaman o borran siguen pidiéndola.
 */
import type { MediaKey, PhoneApp, PhoneStatus, SettingsScreen } from "../../../modules/nido-phone";
import { DAYS, joinAnd } from "./calendar";
import { clockText, readClock } from "./dates";
import { LANGS, plain, show, strip, tr, unhyphenNumbers, wordsToDigits, type InstantCtx, type Lang } from "./text";

export type PhoneAction =
  | { kind: "battery" | "storage" | "device"; lang: Lang }
  | {
      kind: "openApp";
      name: string;
      /** «abre…»: si no está instalada se dice. «ve a dormir», «run a marathon»: no era una orden. */
      sure: boolean;
      lang: Lang;
    }
  | { kind: "camera"; lang: Lang; shot: boolean }
  | { kind: "settings"; which: SettingsScreen; lang: Lang; toggle: boolean }
  | { kind: "torch"; on: boolean; lang: Lang }
  | { kind: "volume"; order: "up" | "down" | "max" | "mute" | number; lang: Lang }
  | { kind: "media"; key: MediaKey; lang: Lang }
  | { kind: "alarm"; hour: number; minute: number; days: number[]; label: string; lang: Lang }
  | { kind: "showAlarms"; lang: Lang };

/** El permiso de NIDO que gobierna cada orden (Ajustes › Permisos y actividad del agente). */
export const PHONE_TOOL = "phone_controls";

const OPEN: Record<Lang, RegExp> = {
  es: /^(?:abre(?:me)?|abrir|inicia|lanza|ejecuta|entra (?:a|en)|ve a|quiero abrir|ponme|abre la (?:app|aplicacion) de|abre la (?:app|aplicacion)) (?:(?:la |el )?(?:app|aplicacion)(?: de)? )?(?:el |la |los |las |mi |mis )?(.+?)(?: por favor)?$/,
  en: /^(?:open(?: up)?|launch|start|run|go to) (?:the |my )?(.+?)(?: app| application)?$/,
  pt: /^(?:abr[ae]|abrir|inici[ae]|quero abrir|entr[ae] n[oa]|vai para) (?:(?:o |a )?(?:app|aplicativo|aplicacao)(?: d[oae])? )?(?:o |a |os |as |meu |minha )?(.+?)$/,
};

/** Lo que se abre y no es una aplicación: ficheros, enlaces, puertas, una cuenta en el banco. */
const NOT_AN_APP =
  /^(?:a |al |a las |las |con |sin |en |to |at |with |without |timer|un |una |um |uma |an? )|\.(?:pdf|docx?|xlsx?|pptx?|txt|csv|jpe?g|png|mp3|mp4|zip|md|json)$|(?:^|\s)(?:enlace|link|pagina|sitio|archivo|fichero|documento|carpeta|puertas?|ventanas?|cuenta|guia|nota|boca|ojos?|file|page|website|folder|doors?|windows?|account|guide|note|mouth|eyes?|arquivo|pasta|portas?|janelas?|conta|boca|olhos?)(?:\s|$)/;

const SETTING_WORDS: Array<{ which: SettingsScreen; es: string; en: string; pt: string }> = [
  { which: "wifi", es: "(?:wifi|wi-fi|wi fi|internet|la red|red)", en: "(?:wifi|wi-fi|wi fi|internet|network)", pt: "(?:wifi|wi-fi|wi fi|internet|rede)" },
  { which: "bluetooth", es: "(?:bluetooth|blutu|bluetu)", en: "bluetooth", pt: "bluetooth" },
  { which: "airplane", es: "(?:modo avion|avion)", en: "(?:airplane mode|flight mode|aeroplane mode)", pt: "(?:modo aviao|aviao)" },
  { which: "location", es: "(?:ubicacion|gps|localizacion)", en: "(?:location|gps|location services)", pt: "(?:localizacao|gps)" },
  { which: "hotspot", es: "(?:punto de acceso|hotspot|zona wifi|zona portatil|compartir internet)", en: "(?:hotspot|tethering|mobile hotspot)", pt: "(?:ponto de acesso|hotspot|roteador wifi)" },
  { which: "data", es: "(?:datos moviles|datos|los datos)", en: "(?:mobile data|cellular data|data)", pt: "(?:dados moveis|dados)" },
  { which: "dnd", es: "(?:no molestar|modo no molestar|no molesten|silencio total)", en: "(?:do not disturb|dnd)", pt: "(?:nao perturbe|modo nao perturbe)" },
  { which: "battery", es: "(?:ahorro de bateria|ahorro de energia|modo ahorro)", en: "(?:battery saver|power saving(?: mode)?|low power mode)", pt: "(?:economia de bateria|economia de energia)" },
  { which: "nfc", es: "nfc", en: "nfc", pt: "nfc" },
  { which: "display", es: "(?:brillo|modo oscuro del telefono|pantalla|rotacion(?: automatica)?|giro automatico)", en: "(?:brightness|screen|auto ?rotate|screen rotation)", pt: "(?:brilho|tela|rotacao(?: automatica)?)" },
  { which: "sound", es: "(?:sonido|vibracion|tono de llamada)", en: "(?:sound|vibration|ringtone)", pt: "(?:som|vibracao|toque)" },
  { which: "storage", es: "almacenamiento", en: "storage", pt: "armazenamento" },
  { which: "accessibility", es: "accesibilidad", en: "accessibility", pt: "acessibilidade" },
  { which: "language", es: "(?:idioma del telefono|teclado)", en: "(?:phone language|keyboard)", pt: "(?:idioma do telefone|teclado)" },
  { which: "security", es: "(?:huella|pin del telefono|bloqueo de pantalla|seguridad del telefono)", en: "(?:fingerprint|screen lock|phone security)", pt: "(?:digital|bloqueio de tela|seguranca do telefone)" },
  { which: "date", es: "(?:fecha y hora)", en: "(?:date and time)", pt: "(?:data e hora)" },
];
const TOGGLE: Record<Lang, string> = {
  es: "(?:prende|enciende|activa|pon|apaga|desactiva|quita|conecta|desconecta|sube|baja|cambia|ajusta)(?:me)?",
  en: "(?:turn (?:on|off)|enable|disable|switch (?:on|off)|connect(?: to)?|disconnect(?: from)?|raise|lower|increase|decrease|change|adjust|dim)",
  pt: "(?:lig(?:a|ue)|deslig(?:a|ue)|ativ(?:a|e)|desativ(?:a|e)|conect(?:a|e)|desconect(?:a|e)|aument(?:a|e)|diminu(?:i|a)|mud(?:a|e)|ajust(?:a|e))",
};
const SETTINGS_OF: Record<Lang, string> = {
  es: "(?:abre|abreme|ve a|entra a|muestrame|llevame a)? ?(?:los |las |la )?(?:ajustes|configuracion|preferencias)(?: (?:del?|de la|de los) )?",
  en: "(?:open|go to|show me|take me to)? ?(?:the |my )?(?:settings (?:for|of) )?",
  pt: "(?:abr[ae]|vai para|mostr[ae]|entr[ae] n[ao]s?)? ?(?:os |as |a )?(?:ajustes|configuracoes|configuracao)(?: (?:do|da|de) )?",
};

/** «los lunes, miércoles y viernes», «todos los días», «entre semana». Vacío si no dice días; null si no se entiende. */
export function readDays(raw: string, l: Lang): number[] | null {
  const t = raw.trim();
  if (!t) return [];
  const every = { es: /^(?:todos los dias|cada dia|diario|diariamente|a diario)$/, en: /^(?:every ?day|daily|each day)$/, pt: /^(?:todos os dias|todo dia|diariamente|cada dia)$/ }[l];
  if (every.test(t)) return [0, 1, 2, 3, 4, 5, 6];
  const week = { es: /^(?:entre semana|de lunes a viernes|dias laborables|dias de semana|dias habiles|entresemana)$/, en: /^(?:(?:on |every )?weekdays?|monday (?:to|through) friday)$/, pt: /^(?:de segunda a sexta(?:-feira| feira)?|dias uteis|dias de semana|durante a semana)$/ }[l];
  if (week.test(t)) return [1, 2, 3, 4, 5];
  const end = { es: /^(?:(?:los |el )?fin(?:es)? de semana)$/, en: /^(?:(?:on |the |every )?weekends?)$/, pt: /^(?:(?:nos |no |os )?fi(?:m|ns) de semana)$/ }[l];
  if (end.test(t)) return [0, 6];
  const names: Record<Lang, string[]> = {
    es: ["domingos?", "lunes", "martes", "miercoles", "jueves", "viernes", "sabados?"],
    en: ["sundays?", "mondays?", "tuesdays?", "wednesdays?", "thursdays?", "fridays?", "saturdays?"],
    pt: ["domingos?", "segundas?(?:-feiras?| feiras?)?", "tercas?(?:-feiras?| feiras?)?", "quartas?(?:-feiras?| feiras?)?", "quintas?(?:-feiras?| feiras?)?", "sextas?(?:-feiras?| feiras?)?", "sabados?"],
  };
  const lead = { es: /^(?:los |las |cada |todos los )/, en: /^(?:on |every |each )/, pt: /^(?:aos |as |nas |nos |toda |todo |cada )/ }[l];
  // Un día suelto sin «los» ni «cada» («el lunes») es una fecha, no una repetición.
  if (!lead.test(t)) return null;
  const out: number[] = [];
  for (const w of t.replace(lead, "").split(/,\s*(?:y |and |e )?|\s+(?:y|and|e)\s+/)) {
    const clean = w.replace(/^(?:los|las|on|aos|as|nas|nos) /, "").trim();
    const i = names[l].findIndex((n) => new RegExp(`^${n}$`).test(clean));
    if (i < 0) return null;
    if (!out.includes(i)) out.push(i);
  }
  return out;
}

const ALARM: Record<Lang, { set: RegExp; wake: RegExp; daysFirst: RegExp }> = {
  es: {
    set: /^(?:(?:ponme|pon|poner|programa|programame|crea|creame|activa|quiero|necesito|agrega|pone|haz) )?(?:una |la |otra )?alarma(?: para)?(?: (?:a )?(las? .+?|mediodia|medianoche|\d.*?))(?: ((?:todos los|cada|los|las|entre|de lunes|diario|dias|a diario|diariamente|fines|el fin|entresemana).*))?$/,
    wake: /^(?:despiertame|levantame|me despiertas|me puedes despertar|quiero que me despiertes|necesito despertar(?:me)?|avisame para levantarme)(?: (?:a )?(las? .+?|mediodia|\d.*?))(?: ((?:todos los|cada|los|entre|de lunes|diario|a diario|fines|entresemana).*))?$/,
    daysFirst: /^(?:(?:ponme|pon|programa|crea|activa|quiero) )?(?:una |la )?(?:alarma|despiertame)(?: para)? ((?:todos los dias|cada dia|entre semana|de lunes a viernes|los? [a-z, ]+?|fines de semana|los fines de semana|diario)) (?:a )?(las? .+)$/,
  },
  en: {
    set: /^(?:(?:set|create|make|add|put|i need|i want)(?: me)? )?(?:an? |the |another )?alarm(?: clock)? (?:for |at )(.+?)(?: ((?:every|on|weekdays?|weekends?|daily|each|monday (?:to|through)).*))?$/,
    wake: /^(?:wake me(?: up)?|can you wake me(?: up)?|get me up) (?:at |by )?(.+?)(?: ((?:every|on|weekdays?|weekends?|daily|each|monday (?:to|through)).*))?$/,
    daysFirst: /^(?:(?:set|create|make|add) )?(?:an? )?(?:(every ?day|daily|weekdays?|weekends?|every [a-z, ]+?|on [a-z, ]+?) )?alarm (?:for |at )(.+)$/,
  },
  pt: {
    set: /^(?:(?:coloca|coloque|bota|bote|poe|ponha|programe|programa|crie|cria|ative|ativa|quero|preciso de) )?(?:um |uma |o )?(?:alarme|despertador)(?: para)?(?: (?:as )?(.+?))(?: ((?:todos os|todo|cada|aos|as [a-z]+s|nas|de segunda|dias|diariamente|fins|nos fins|toda).*))?$/,
    wake: /^(?:me acord(?:a|e)|acord(?:a|e)-me|quero acordar|preciso acordar)(?: (?:as )?(.+?))(?: ((?:todos os|todo|cada|aos|nas|de segunda|dias|diariamente|fins|nos fins|toda).*))?$/,
    daysFirst: /^(?:(?:coloca|coloque|programe|crie|ative) )?(?:um )?alarme(?: para)? ((?:todos os dias|todo dia|de segunda a sexta|dias uteis|fins de semana)) (?:as )(.+)$/,
  },
};

/** La próxima vez que el reloj marca esa hora: hoy si no ha pasado, o mañana. */
function nextRing(now: Date, hour: number, minute: number): "today" | "tomorrow" {
  return hour * 60 + minute > now.getHours() * 60 + now.getMinutes() ? "today" : "tomorrow";
}

function readAlarm(t: string, now: Date, l: Lang): Extract<PhoneAction, { kind: "alarm" }> | null {
  const rules = ALARM[l];
  // «Alarma para mañana a las 7»: el día va detrás de la hora, como lo leen las reglas.
  t = t.replace({ es: /^(.*?\b(?:alarma|despiertame|levantame)) (?:para )?(?:el dia de )?(manana) (?:a )?(las? .+)$/, en: /^(.*?\b(?:alarm|wake me(?: up)?)) (?:for )?(tomorrow)(?: morning)? (?:at )?(\d.*)$/, pt: /^(.*?\b(?:alarme|despertador|me acord[ae])) (?:para )?(amanha) ((?:as )?\d.*)$/ }[l], l === "en" ? "$1 for $3 $2" : l === "es" ? "$1 a $3 $2" : "$1 para $3 $2");
  let time: string | undefined;
  let days = "";
  let m = rules.daysFirst.exec(t);
  if (m && m[1]) {
    days = m[1];
    time = m[2];
  } else if ((m = rules.set.exec(t) ?? rules.wake.exec(t))) {
    time = m[1];
    days = m[2] ?? "";
  }
  if (!time) return null;
  // «mañana a las 7», «a las 7 de mañana»: solo vale si la próxima vez que sean las 7 es mañana.
  const tomorrow = { es: /(?:^| )(?:manana|de manana|para manana)$/, en: /(?:^| )(?:tomorrow(?: morning)?)$/, pt: /(?:^| )(?:amanha|de amanha)$/ }[l];
  let wantsTomorrow = false;
  let body = time.trim();
  if (tomorrow.test(body) && !/(?:de|por) la manana$/.test(body)) {
    wantsTomorrow = true;
    body = body.replace(tomorrow, "").trim();
  }
  // Sin «de la tarde» ni «pm», una alarma es de la mañana. La respuesta dice la hora entera.
  const said = /(?:am|pm|manana|tarde|noche|madrugada|manha|noite|morning|afternoon|evening|night|noon)/.test(body);
  const min = readClock(body.replace(/^(?:a |at |as )/, ""), said ? now : new Date(2026, 0, 1, 0, 0));
  if (min === null) return null;
  const hour = Math.floor(min / 60) % 24;
  const minute = min % 60;
  const d = readDays(days, l);
  if (d === null) return null;
  if (!d.length && wantsTomorrow && nextRing(now, hour, minute) !== "tomorrow") return null; // El reloj sonaría hoy: lo lleva el recordatorio con fecha.
  return { kind: "alarm", hour, minute, days: d, label: "", lang: l };
}

function readIn(p: string, now: Date, l: Lang): PhoneAction | null {
  const s = strip(l === "en" ? unhyphenNumbers(p) : p, l);
  if (!s) return null;
  const t = wordsToDigits(s, l);

  // ── cómo está el teléfono ──
  const battery = {
    es: /^(?:cuant[ao] (?:bateria|carga|pila)(?: (?:tengo|me queda|le queda|queda|tiene(?: el (?:telefono|celular))?|hay))?|(?:nivel|porcentaje|estado) de (?:la )?bateria|(?:como (?:esta|va) (?:la )?)?(?:bateria|pila)(?: del (?:telefono|celular))?|que porcentaje de (?:bateria|pila) (?:tengo|queda|me queda)|(?:esta|se esta) cargando(?: el (?:telefono|celular))?)$/,
    en: /^(?:(?:how much|whats my|what is my|hows my|check(?: my)?|my)? ?(?:battery|charge)(?: (?:level|percentage|life|status|do i have(?: left)?|is left|left))*|(?:is my phone|am i) charging)$/,
    pt: /^(?:quant[ao] (?:de )?(?:bateria|carga)(?: (?:tenho|me resta|resta|falta|tem))?|(?:nivel|porcentagem|estado) d[ae] bateria|(?:como (?:esta|ta) a )?bateria(?: do (?:telefone|celular))?|(?:o telefone |o celular )?(?:esta|ta) carregando)$/,
  }[l];
  if (battery.test(t)) return { kind: "battery", lang: l };
  const storage = {
    es: /^(?:cuant[ao] (?:espacio|almacenamiento|memoria)(?: libre| disponible)?(?: (?:tengo|me queda|queda|hay|tiene|le queda))?(?: (?:libre|disponible))?(?: (?:en )?(?:el |mi )?(?:telefono|celular|tablet))?|espacio libre|(?:tengo|hay) espacio(?: libre)?)$/,
    en: /^(?:how much (?:storage|space|free space|storage space|room)(?: (?:do i have(?: left)?|is left|left|is free|free|is available))?(?: on my phone)?|(?:free|available) (?:space|storage)|(?:whats my |check my )?storage(?: space)?)$/,
    pt: /^(?:quanto (?:espaco|armazenamento)(?: livre| disponivel)?(?: (?:tenho|resta|sobra|tem))?(?: (?:livre|disponivel))?(?: n[oa] (?:telefone|celular))?|espaco livre)$/,
  }[l];
  if (storage.test(t)) return { kind: "storage", lang: l };
  const device = {
    es: /^(?:que (?:version|modelo) (?:de android |de telefono |de celular )?(?:tengo|es|tiene)(?: (?:mi|este|el) (?:telefono|celular|tablet))?|que (?:telefono|celular|tablet|android) (?:tengo|es este|uso)|que (?:version|modelo) (?:de android |de telefono |de celular |de tablet )?es est[ea](?: (?:telefono|celular|tablet))?|(?:cual es (?:mi |la )?)?version de android|(?:cual es (?:el )?)?(?:modelo|marca) (?:de(?:l| mi) )?(?:telefono|celular))$/,
    en: /^(?:what (?:android(?: version)?|version of android|phone|phone model|tablet) (?:do i have|am i (?:using|running|on)|is this)|android version|whats my (?:phone|phone model|android version))$/,
    pt: /^(?:que (?:versao|modelo) (?:do android |de telefone |de celular )?(?:tenho|e|uso)(?: (?:meu|este|o) (?:telefone|celular))?|que (?:telefone|celular|android) (?:tenho|e este|uso)|(?:qual (?:e )?(?:a )?)?(?:minha )?versao do android|(?:qual (?:e )?(?:o )?)?modelo (?:do|deste|desse|do meu) (?:telefone|celular))$/,
  }[l];
  if (device.test(t)) return { kind: "device", lang: l };

  // ── linterna ──
  const torchOn = { es: /^(?:prende|enciende|activa|pon|prendeme|enciendeme|encender|prender) (?:la )?(?:linterna|lampara|luz(?: del (?:telefono|celular))?|flash)$|^(?:la )?linterna$/, en: /^(?:turn on|switch on|enable|open)(?: the| my)? (?:flashlight|torch|light|flash)$|^(?:turn|switch) (?:the |my )?(?:flashlight|torch|light) on$|^(?:flashlight|torch)(?: on)?$/, pt: /^(?:lig(?:a|ue)|acend(?:e|a)|ativ(?:a|e)) (?:a )?(?:lanterna|luz(?: do (?:telefone|celular))?|flash)$|^(?:a )?lanterna$/ }[l];
  const torchOff = { es: /^(?:apaga|quita|desactiva|apagame|apagar) (?:la )?(?:linterna|lampara|luz(?: del (?:telefono|celular))?|flash)$/, en: /^(?:turn off|switch off|disable)(?: the| my)? (?:flashlight|torch|light|flash)$|^(?:turn|switch) (?:the |my )?(?:flashlight|torch|light) off$|^(?:flashlight|torch) off$/, pt: /^(?:deslig(?:a|ue)|apag(?:a|ue)|desativ(?:a|e)) (?:a )?(?:lanterna|luz(?: do (?:telefone|celular))?|flash)$/ }[l];
  if (torchOn.test(t)) return { kind: "torch", on: true, lang: l };
  if (torchOff.test(t)) return { kind: "torch", on: false, lang: l };

  // ── volumen y música ──
  const V = { es: "(?:el )?volumen(?: del (?:telefono|celular)| de la musica)?", en: "(?:the )?volume", pt: "(?:o )?volume(?: do (?:telefone|celular)| da musica)?" }[l];
  let m = new RegExp({ es: `^(?:sube|baja|pon|ajusta|cambia)(?:me)?(?:le)?(?: a)? ${V} (?:al?|en) (\\d{1,3}) ?(?:%|por ciento)?$|^volumen (?:al?|en) (\\d{1,3}) ?(?:%|por ciento)?$`, en: `^(?:set|turn|put|raise|lower|change)(?: up| down)? ${V}(?: up| down)? (?:to|at) (\\d{1,3}) ?(?:%|percent)?$|^volume (?:to |at )?(\\d{1,3}) ?(?:%|percent)?$`, pt: `^(?:aument(?:a|e)|baix(?:a|e)|colo(?:ca|que)|ajust(?:a|e)) ${V} (?:para|em|a) (\\d{1,3}) ?(?:%|por cento)?$|^volume (?:em |a |para )?(\\d{1,3}) ?(?:%|por cento)?$` }[l]).exec(t);
  if (m) return { kind: "volume", order: Math.min(100, Number(m[1] ?? m[2])), lang: l };
  const vol: Array<[RegExp, "up" | "down" | "max" | "mute" | "unmute"]> = {
    es: [[/^(?:sube|subele|aumenta)(?:me)?(?: al?| el| la)*(?: volumen| sonido| musica)?(?: un poco| mas)?$/, "up"], [/^(?:baja|bajale|disminuye|reduce)(?:me)?(?: al?| el| la)*(?: volumen| sonido| musica)(?: un poco| mas)?$|^bajale$/, "down"], [/^(?:pon|sube)(?: el)? volumen (?:al maximo|a tope|a todo)$|^volumen (?:al )?maximo$/, "max"], [/^(?:silencia(?: el (?:telefono|celular|volumen|sonido))?|quita(?:le)? (?:el )?(?:volumen|sonido)|sin sonido|pon(?:lo)? en silencio|(?:pon (?:el |mi )?)?(?:telefono|celular) en (?:modo )?silencio|(?:pon |activa )?(?:el )?modo silencio(?:so)?)$/, "mute"], [/^(?:quita|desactiva)(?:le)? (?:el )?(?:modo )?silencio(?:so)?$|^(?:pon|activa|devuelve)(?:le)? (?:el )?sonido$/, "unmute"]],
    en: [[/^(?:turn (?:it |the volume |the sound |the music )?up|volume up|louder|raise the volume|increase the volume|turn up the (?:volume|sound|music))(?: a (?:bit|little))?$/, "up"], [/^(?:turn (?:it |the volume |the sound |the music )?down|volume down|quieter|lower the volume|decrease the volume|turn down the (?:volume|sound|music))(?: a (?:bit|little))?$/, "down"], [/^(?:max(?:imum)? volume|(?:turn|set) the volume (?:to (?:the )?max(?:imum)?|all the way up))$/, "max"], [/^(?:mute(?: (?:the )?(?:phone|sound|volume|it))?|silence(?: (?:my |the )?phone)?|no sound|(?:put |turn )?(?:my |the )?phone (?:on|to) silent|(?:turn on )?silent mode(?: on)?)$/, "mute"], [/^(?:unmute(?: (?:the )?(?:phone|sound|volume|it))?|turn (?:the )?sound (?:back )?on|(?:turn off )?silent mode off|turn off silent mode)$/, "unmute"]],
    pt: [[/^(?:aument(?:a|e)(?: o)?(?: volume| som)|mais alto|sob(?:e|a) o (?:volume|som))(?: um pouco| mais)?$/, "up"], [/^(?:(?:abaix(?:a|e)|baix(?:a|e)|diminu(?:i|a))(?: o)?(?: volume| som)|mais baixo)(?: um pouco| mais)?$/, "down"], [/^(?:volume (?:no )?maximo|(?:colo(?:ca|que)|aument(?:a|e)) o volume no maximo)$/, "max"], [/^(?:silenci(?:a|e)(?: o (?:telefone|celular|som|volume))?|sem som|tir(?:a|e) o som|mudo|(?:colo(?:ca|que)|po(?:e|nha)|deix(?:a|e)) (?:(?:o |meu )?(?:telefone|celular) )?no (?:modo )?(?:mudo|silencioso)|modo silencioso)$/, "mute"], [/^(?:tir(?:a|e) (?:(?:o |meu )?(?:telefone|celular) )?do (?:modo )?(?:mudo|silencioso)|(?:ativ(?:a|e)|lig(?:a|ue)) o som)$/, "unmute"]],
  }[l] as Array<[RegExp, "up" | "down" | "max" | "mute" | "unmute"]>;
  // «Quita el silencio» no dice cuánto: a la mitad, y la respuesta lo dice.
  for (const [re, order] of vol) if (re.test(t)) return { kind: "volume", order: order === "unmute" ? 50 : order, lang: l };
  const media: Array<[RegExp, MediaKey]> = {
    es: [[/^(?:pon|ponme|reproduce|toca|quiero(?: escuchar| oir)?|continua(?: con)?|reanuda|sigue con|play)(?: la| mi| algo de)? ?(?:musica|cancion|reproduccion)$|^play$/, "play"], [/^(?:pausa|pausar|deten|detener|para|quita|apaga)(?: la| el)? (?:musica|cancion|reproduccion|audio)$|^pausa$/, "pause"], [/^(?:(?:pon |pasa (?:a )?)?(?:la )?siguiente (?:cancion|pista)|cambia (?:la |de )?cancion|salta (?:la |esta )?cancion|otra cancion|siguiente)$/, "next"], [/^(?:(?:pon |vuelve a )?(?:la )?cancion anterior|(?:la )?anterior (?:cancion|pista)|regresa (?:la )?cancion)$/, "previous"]],
    en: [[/^(?:play|resume|continue|start)(?: (?:some|the|my))? ?music$|^(?:play|resume)$/, "play"], [/^(?:pause|stop|turn off)(?: the| my)? ?(?:music|song|audio|playback)$|^pause$/, "pause"], [/^(?:(?:play |skip to )?(?:the )?next (?:song|track)|skip(?: (?:this )?song)?|change the song|another song)$/, "next"], [/^(?:(?:play |go back to )?(?:the )?previous (?:song|track)|last song)$/, "previous"]],
    pt: [[/^(?:to(?:ca|car|que)|colo(?:ca|que)|reproduz(?:a|ir)?|continu(?:a|e)|retom(?:a|e)|quero ouvir)(?: a| uma| minha)? ?musica$|^play$/, "play"], [/^(?:paus(?:a|e)|par(?:a|e)|deslig(?:a|ue))(?: a)? ?(?:musica|cancao|audio)$|^pausa$/, "pause"], [/^(?:(?:toque |toca |coloque )?(?:a )?proxima (?:musica|faixa)|pul(?:a|e) (?:a |essa )?musica|outra musica|proxima)$/, "next"], [/^(?:(?:toque |toca )?(?:a )?musica anterior|(?:a )?faixa anterior)$/, "previous"]],
  }[l] as Array<[RegExp, MediaKey]>;
  for (const [re, key] of media) if (re.test(t)) return { kind: "media", key, lang: l };

  // ── alarma ──
  const list = {
    es: /^(?:(?:cuales son|que|muestrame|dime|ver|abre|lista de)? ?(?:mis |las )?alarmas(?: (?:tengo|hay|puestas|activas))*|(?:cancela|quita|borra|apaga|elimina|desactiva|cambia|modifica|edita)(?: (?:la|las|mi|mis|una|todas las|todas mis))? alarmas?(?: .+)?)$/,
    en: /^(?:(?:what|show(?: me)?|list|open|see)? ?(?:my |the |are my )?alarms(?: do i have(?: set)?)?|(?:cancel|remove|delete|turn off|disable|change|edit)(?: (?:the|my|an|all|all my|all the))? alarms?(?: .+)?)$/,
    pt: /^(?:(?:quais sao|que|mostr[ae]|abr[ae]|ver)? ?(?:os |meus )?(?:meus )?alarmes(?: (?:tenho|ativos))*|(?:cancel[ae]|tir[ae]|apag(?:a|ue)|desativ[ae]|mud[ae]|edit[ae])(?: (?:o|os|meu|meus|um|todos os))? (?:alarmes?|despertador)(?: .+)?)$/,
  }[l];
  if (list.test(t)) return { kind: "showAlarms", lang: l };
  const alarm = readAlarm(t, now, l);
  if (alarm) return alarm;

  // ── ajustes ──
  if ({ es: /^(?:abre(?:me)?|ve a|entra (?:a|en)|muestrame|llevame a) (?:los |la )?(?:ajustes|configuracion)(?: del (?:telefono|celular|sistema|android))$|^ajustes del (?:telefono|celular)$/, en: /^(?:open|go to|show me)(?: the| my)? (?:phone |system |android )settings$/, pt: /^(?:abr[ae]|vai para|entr[ae] nas?)(?: os| as| a)? (?:ajustes|configuracoes)(?: do (?:telefone|celular|sistema|android))$/ }[l].test(t)) return { kind: "settings", which: "main", lang: l, toggle: false };
  for (const w of SETTING_WORDS) {
    if (new RegExp(`^${TOGGLE[l]}(?: (?:el|la|los|las|al|the|my|o|a|os|as|mi|meu|ao))? ${w[l]}(?: del (?:telefono|celular)| do (?:telefone|celular)| on| off| de la pantalla| da tela| up| down)?$`).test(t)) return { kind: "settings", which: w.which, lang: l, toggle: true };
    if (l === "en" ? new RegExp(`^(?:open |go to |show me )?(?:the |my )?${w[l]} settings$`).test(t) : new RegExp(`^${SETTINGS_OF[l]}(?:el |la |los |o |a )?${w[l]}$`).test(t) && /ajust|config|prefer/.test(t)) return { kind: "settings", which: w.which, lang: l, toggle: false };
  }

  // ── cámara y aplicaciones ──
  const cam = {
    es: /^(?:(?:abre|abreme|prende|inicia|pon) (?:la )?camara|(?:toma(?:me)?|tomar|saca(?:me)?|haz(?:me)?|sacar) (?:una )?(?:foto|fotografia|selfie|selfi))$/,
    en: /^(?:(?:open|start|launch)(?: the| my)? camera|(?:take|snap)(?: me)? a (?:photo|picture|pic|selfie))$/,
    pt: /^(?:(?:abr[ae]|lig(?:a|ue)) (?:a )?camera|(?:tir(?:a|e|ar)|bat(?:e|a|er)) (?:uma )?(?:foto|selfie))$/,
  }[l];
  if (cam.test(t)) return { kind: "camera", lang: l, shot: /foto|photo|picture|pic|selfi/.test(t) };
  m = OPEN[l].exec(s);
  if (m) {
    const name = m[1].trim();
    if (name.length >= 2 && name.length <= 40 && !/https?:|www|\.(?:com|org|net|es|mx)\b/.test(name) && name.split(" ").length <= 4 && !NOT_AN_APP.test(name))
      return { kind: "openApp", name, sure: /^(?:abre|abra|open|launch|lanza)(?:me)? /.test(s), lang: l };
  }
  return null;
}

/** La orden para el teléfono que hay en el mensaje, o null. */
export function extractPhoneAction(raw: string, ctx: Pick<InstantCtx, "now" | "uiLang">): PhoneAction | null {
  const text = (raw ?? "").trim();
  if (!text || text.length > 120 || text.includes("\n")) return null;
  const p = plain(text);
  for (const l of [ctx.uiLang, ...LANGS.filter((x) => x !== ctx.uiLang)]) {
    const a = readIn(p, ctx.now, l);
    if (a) return a;
  }
  return null;
}

// ───────────────────────── ejecutar ─────────────────────────

export interface PhoneDeps {
  status: () => PhoneStatus | null;
  apps: () => Promise<PhoneApp[]>;
  openApp: (id: string) => Promise<boolean>;
  openCamera: () => Promise<boolean>;
  openSettings: (which: SettingsScreen) => Promise<boolean>;
  setAlarm: (hour: number, minute: number, days: number[], label: string) => Promise<boolean>;
  showAlarms: () => Promise<boolean>;
  torch: (on: boolean) => Promise<boolean>;
  volume: (order: "up" | "down" | "max" | "mute" | number) => Promise<number>;
  media: (key: MediaKey) => Promise<boolean>;
}

/** Nombres con que se pide una aplicación que se llama de otra forma en el menú. */
const APP_ALIASES: Record<string, string[]> = {
  whatsapp: ["whatsapp", "whatsapp business"], wasap: ["whatsapp"], whats: ["whatsapp"], guasap: ["whatsapp"], wpp: ["whatsapp"], zap: ["whatsapp"],
  calculadora: ["calculadora", "calculator"], calculator: ["calculator", "calculadora"],
  reloj: ["reloj", "clock"], clock: ["clock", "reloj"], relogio: ["relogio", "clock"],
  calendario: ["calendario", "calendar", "google calendar"], calendar: ["calendar", "calendario"],
  contactos: ["contactos", "contacts"], contacts: ["contacts", "contactos"], contatos: ["contatos", "contacts"],
  mensajes: ["mensajes", "messages"], messages: ["messages", "mensajes"], mensagens: ["mensagens", "messages"],
  telefono: ["telefono", "phone", "llamadas"], phone: ["phone", "telefono"], telefone: ["telefone", "phone"],
  galeria: ["galeria", "gallery", "fotos", "photos"], gallery: ["gallery", "photos"], fotos: ["fotos", "photos", "galeria", "gallery"], photos: ["photos", "fotos", "gallery"],
  navegador: ["chrome", "internet", "samsung internet", "firefox", "browser"], browser: ["chrome", "internet", "firefox", "browser"], internet: ["internet", "samsung internet", "chrome"],
  correo: ["gmail", "correo", "outlook", "email"], email: ["gmail", "email", "outlook"], mail: ["gmail", "email", "outlook"], "correo electronico": ["gmail", "correo", "outlook"],
  maps: ["maps", "google maps"], "google maps": ["maps", "google maps"], mapas: ["maps", "mapas"],
  archivos: ["archivos", "files", "mis archivos", "my files"], files: ["files", "my files"], arquivos: ["arquivos", "files"],
  grabadora: ["grabadora", "grabadora de voz", "recorder", "voice recorder"], musica: ["youtube music", "musica", "spotify"], music: ["youtube music", "music", "spotify"],
  tienda: ["play store", "google play store"], "play store": ["play store", "google play store"], playstore: ["play store", "google play store"],
  facebook: ["facebook"], face: ["facebook"], fb: ["facebook"], insta: ["instagram"], instagram: ["instagram"], tiktok: ["tiktok"], "tik tok": ["tiktok"], yt: ["youtube"],
  twitter: ["x", "twitter"], x: ["x"], ajustes: ["ajustes", "settings", "configuracion"], settings: ["settings", "ajustes"], configuracion: ["configuracion", "ajustes", "settings"], configuracoes: ["configuracoes", "settings"],
};

/** La aplicación instalada que mejor responde a un nombre: igual, por alias, que empieza así o que contiene la palabra. */
export function pickApp(name: string, apps: readonly PhoneApp[]): PhoneApp | null {
  const n = plain(name).replace(/[^a-z0-9 ]/g, "").trim();
  if (!n) return null;
  const list = apps.map((a) => ({ a, l: plain(a.label).replace(/[^a-z0-9 ]/g, "").trim() }));
  for (const want of [n, ...(APP_ALIASES[n] ?? [])]) {
    const same = list.find((x) => x.l === want);
    if (same) return same.a;
  }
  const squash = n.replace(/ /g, "");
  const joined = list.find((x) => x.l.replace(/ /g, "") === squash);
  if (joined) return joined.a;
  if (n.length < 3) return null;
  const starts = list.filter((x) => x.l.startsWith(n)).sort((x, y) => x.l.length - y.l.length)[0];
  if (starts) return starts.a;
  const has = list.filter((x) => x.l.split(" ").includes(n)).sort((x, y) => x.l.length - y.l.length)[0];
  return has?.a ?? null;
}

const gb = (x: number) => x / 1e9;

export interface PhoneOutcome {
  text: string;
  ok: boolean;
}

/** Hace lo pedido y cuenta lo que pasó de verdad. null: que siga por otro camino. */
export async function runPhoneAction(a: PhoneAction, deps: PhoneDeps, now: Date): Promise<PhoneOutcome | null> {
  const l = a.lang;
  const say = (text: string, ok = true): PhoneOutcome => ({ text, ok });
  switch (a.kind) {
    case "battery": {
      const s = deps.status();
      if (!s || s.battery < 0 || s.battery > 100) return say(tr(l, "No pude leer la batería de este teléfono.", "I couldn't read this phone's battery.", "Não consegui ler a bateria deste telefone."), false);
      const mins = s.charging && s.chargeMs > 0 ? Math.round(s.chargeMs / 60000) : 0;
      const eta = mins > 0 ? tr(l, ` y estará llena en unos ${mins < 90 ? `${mins} minutos` : `${show(mins / 60, false, 1)} horas`}`, ` and will be full in about ${mins < 90 ? `${mins} minutes` : `${show(mins / 60, false, 1)} hours`}`, ` e estará cheia em uns ${mins < 90 ? `${mins} minutos` : `${show(mins / 60, false, 1)} horas`}`) : "";
      const tip = !s.charging && s.battery <= 20 ? tr(l, " Te queda poca: baja el brillo o activa el ahorro de batería.", " It's low: dim the screen or turn on battery saver.", " Está baixa: diminua o brilho ou ligue a economia de bateria.") : "";
      return say(tr(l, `La batería está al ${s.battery} %${s.charging ? `, se está cargando${eta}` : ""}.${tip}`, `The battery is at ${s.battery}%${s.charging ? `, charging${eta}` : ""}.${tip}`, `A bateria está em ${s.battery}%${s.charging ? `, carregando${eta}` : ""}.${tip}`));
    }
    case "storage": {
      const s = deps.status();
      if (!s || !(s.total > 0)) return say(tr(l, "No pude leer el espacio de este teléfono.", "I couldn't read this phone's storage.", "Não consegui ler o espaço deste telefone."), false);
      const f = show(gb(s.free), false, gb(s.free) < 10 ? 1 : 0);
      return say(tr(l, `Te quedan ${f} GB libres de ${show(gb(s.total), false, 0)}.${gb(s.free) < 3 ? " Es poco: los modelos de NIDO que no uses se borran en Ajustes › Modelos de IA." : ""}`, `You have ${f} GB free of ${show(gb(s.total), false, 0)}.${gb(s.free) < 3 ? " That's tight: NIDO models you don't use can be deleted in Settings › AI models." : ""}`, `Você tem ${f} GB livres de ${show(gb(s.total), false, 0)}.${gb(s.free) < 3 ? " É pouco: os modelos do NIDO que você não usa podem ser apagados em Ajustes › Modelos de IA." : ""}`));
    }
    case "device": {
      const s = deps.status();
      if (!s) return null;
      const brand = s.brand ? s.brand.charAt(0).toUpperCase() + s.brand.slice(1) : "";
      const name = s.model.toLowerCase().startsWith(s.brand.toLowerCase()) ? s.model : `${brand} ${s.model}`.trim();
      return say(tr(l, `Tienes un ${name} con Android ${s.android}.`, `You have a ${name} running Android ${s.android}.`, `Você tem um ${name} com Android ${s.android}.`));
    }
    case "torch": {
      const ok = await deps.torch(a.on);
      if (!ok) return say(tr(l, "No pude: este teléfono no tiene linterna o la cámara está en uso.", "I couldn't: this phone has no flashlight, or the camera is in use.", "Não consegui: este telefone não tem lanterna, ou a câmera está em uso."), false);
      return say(a.on ? tr(l, "Linterna encendida. Para apagarla, dime «apaga la linterna».", "Flashlight on. To turn it off, say “turn off the flashlight”.", "Lanterna ligada. Para desligar, diga «desligue a lanterna».") : tr(l, "Linterna apagada.", "Flashlight off.", "Lanterna desligada."));
    }
    case "volume": {
      const v = await deps.volume(a.order);
      if (v < 0) return say(tr(l, "No pude cambiar el volumen.", "I couldn't change the volume.", "Não consegui mudar o volume."), false);
      return say(v === 0 ? tr(l, "Volumen en silencio.", "Volume muted.", "Volume no mudo.") : tr(l, `Volumen al ${v} %.`, `Volume at ${v}%.`, `Volume em ${v}%.`));
    }
    case "media": {
      const playing = await deps.media(a.key);
      if (a.key === "pause" || a.key === "stop") return say(playing ? tr(l, "Lo intenté, pero algo sigue sonando.", "I tried, but something is still playing.", "Tentei, mas alguma coisa continua tocando.") : tr(l, "Música en pausa.", "Music paused.", "Música pausada."), !playing);
      if (playing) return say(a.key === "next" ? tr(l, "Siguiente canción.", "Next song.", "Próxima música.") : a.key === "previous" ? tr(l, "Canción anterior.", "Previous song.", "Música anterior.") : tr(l, "Sonando.", "Playing.", "Tocando."));
      return say(tr(l, "No hay música en pausa que reanudar. Dime «abre Spotify», o la app que uses, y luego «pon música».", "There's no paused music to resume. Say “open Spotify”, or the app you use, and then “play music”.", "Não há música pausada para retomar. Diga «abre o Spotify», ou o app que você usa, e depois «toque música»."), false);
    }
    case "camera": {
      const ok = await deps.openCamera();
      return ok ? say(a.shot ? tr(l, "Abrí la cámara. El botón lo tocas tú.", "Camera open. You press the button.", "Abri a câmera. O botão é com você.") : tr(l, "Abrí la cámara.", "Camera open.", "Abri a câmera.")) : say(tr(l, "No encontré la cámara de este teléfono.", "I couldn't find this phone's camera.", "Não encontrei a câmera deste telefone."), false);
    }
    case "settings": {
      const ok = await deps.openSettings(a.which);
      if (!ok) return say(tr(l, "No pude abrir esa pantalla de Ajustes en este teléfono.", "I couldn't open that settings screen on this phone.", "Não consegui abrir essa tela de ajustes neste telefone."), false);
      return say(a.toggle ? tr(l, "Android no deja que una app cambie eso por ti. Te abrí la pantalla: es un toque.", "Android doesn't let apps change that for you. I opened the screen: it's one tap.", "O Android não deixa um app mudar isso por você. Abri a tela: é um toque.") : tr(l, "Te abrí esa pantalla de Ajustes.", "I opened that settings screen.", "Abri essa tela de ajustes."));
    }
    case "showAlarms": {
      const ok = await deps.showAlarms();
      return ok ? say(tr(l, "Te abrí las alarmas en el reloj del teléfono: ahí se quitan y se cambian.", "I opened the alarms in your phone's clock: that's where you change or remove them.", "Abri os alarmes no relógio do telefone: é lá que se mudam ou apagam.")) : say(tr(l, "No pude abrir el reloj del teléfono.", "I couldn't open the phone's clock.", "Não consegui abrir o relógio do telefone."), false);
    }
    case "alarm": {
      const ok = await deps.setAlarm(a.hour, a.minute, a.days, a.label);
      if (!ok) return null; // Sin reloj que la cree, la lleva el recordatorio de NIDO.
      const at = clockText(a.hour * 60 + a.minute, l);
      const la = a.hour === 1 || (a.hour === 13 && !/^13/.test(at)) ? tr(l, "la", "", "a") : tr(l, "las", "", "as");
      const when = a.days.length === 7
        ? tr(l, "todos los días", "every day", "todos os dias")
        : a.days.length === 5 && [1, 2, 3, 4, 5].every((d) => a.days.includes(d))
          ? tr(l, "de lunes a viernes", "Monday to Friday", "de segunda a sexta")
          : a.days.length
            ? tr(l, `los ${joinAnd([...a.days].sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map((d) => DAYS.es[d] + (d === 0 || d === 6 ? "s" : "")), l)}`, `every ${joinAnd([...a.days].sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map((d) => DAYS.en[d]), l)}`, joinAnd([...a.days].sort((x, y) => ((x + 6) % 7) - ((y + 6) % 7)).map((d) => `${d === 0 || d === 6 ? "todo" : "toda"} ${DAYS.pt[d]}`), l))
            : nextRing(now, a.hour, a.minute) === "today"
              ? tr(l, "hoy", "today", "hoje")
              : tr(l, "mañana", "tomorrow", "amanhã");
      return say(tr(l, `Alarma puesta en el reloj de tu teléfono: ${when} a ${la} ${at}. Suena hasta que la apagues.`, `Alarm set in your phone's clock: ${when} at ${at}. It rings until you turn it off.`, `Alarme no relógio do seu telefone: ${when} às ${at}. Toca até você desligar.`));
    }
    case "openApp": {
      const app = pickApp(a.name, await deps.apps());
      if (!app) return null; // No está instalada o no es una aplicación: quien llama decide.
      const ok = await deps.openApp(app.id);
      return ok ? say(tr(l, `Abrí ${app.label}.`, `Opened ${app.label}.`, `Abri ${app.label}.`)) : say(tr(l, `No pude abrir ${app.label}.`, `I couldn't open ${app.label}.`, `Não consegui abrir ${app.label}.`), false);
    }
  }
}

/** Cuando se pide abrir algo que no está instalado. */
export function appNotFound(name: string, l: Lang): string {
  const n = name.charAt(0).toUpperCase() + name.slice(1);
  return tr(l, `No encontré «${n}» entre las aplicaciones de tu teléfono. Prueba con el nombre que sale debajo de su icono.`, `I couldn't find “${n}” among your phone's apps. Try the name shown under its icon.`, `Não encontrei «${n}» entre os aplicativos do telefone. Tente o nome que aparece embaixo do ícone.`);
}
