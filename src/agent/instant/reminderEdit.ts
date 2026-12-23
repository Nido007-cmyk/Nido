/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * reminderEdit.ts: cambiar un recordatorio que ya existe, hablando.
 * «Pospón el recordatorio diez minutos», «cambia el de pagar la luz a mañana
 * a las 9», «marca llamar al banco como hecho». Hasta la 0.1.157 había que
 * borrarlo y crearlo otra vez.
 */
import type { ReminderRepeat } from "../memory/reminderRepeat";
import { extractReminderAction, reminderInvalidReason, stripDateWords, stripNamedTimeZone, type InvalidWhen } from "../loop/actionRouter";
import { reminderWhen } from "../loop/toolRouter";
import { LANGS, plain, strip, tr, wordsToDigits, type Lang } from "./text";

export interface EditableReminder {
  id: string;
  text: string;
  dueAt: string | null;
  repeat?: ReminderRepeat | null;
}

export type ReminderEdit =
  /**
   * Otra vez dentro de un rato; sin nombre es el último que sonó o el próximo.
   * `sure`: lo pidió con un verbo de posponer («pospón», «snooze», «adie»).
   * Sin él («recuérdame otra vez…») el nombre tiene que ser el de uno que
   * existe, entero; si no, la frase es un recordatorio nuevo (IN-5).
   */
  | { kind: "snooze"; name: string; when: string; sure: boolean; lang: Lang }
  | { kind: "move"; rest: string; /** Dijo «recordatorio»: si no existe, se dice. */ sure: boolean; lang: Lang }
  | { kind: "done"; name: string; sure: boolean; lang: Lang };

/** «recordatorio», «aviso»… con lo que suele ir delante y detrás. */
const NOUN: Record<Lang, string> = {
  es: "(?:(?:el|mi|ese|este|la|esa|esta|al|del) )?(?:ultimo |proximo )?(?:recordatorio|aviso|alerta)s?",
  en: "(?:(?:the|my|that|this) )?(?:last |next )?(?:reminder|alert)s?",
  pt: "(?:(?:o|meu|esse|este|a) )?(?:ultimo |proximo )?(?:lembrete|aviso|alerta)s?",
};
const SNOOZE: Record<Lang, RegExp> = {
  es: new RegExp(`^(?:pospon(?:er|lo|la|me|melo)?|aplaza(?:r|lo|me)?|retrasa(?:r|lo)?)(?: ${NOUN.es})?(?: (?:de |para |del? )?(.*))?$`),
  en: new RegExp(`^(?:snooze|postpone|delay|push back)(?: it)?(?: ${NOUN.en})?(?: (?:to |for |about )?(.*))?$`),
  pt: new RegExp(`^(?:adi(?:a|e|ar)|adie-o|posterg(?:a|ue|ar))(?: ${NOUN.pt})?(?: (?:de |para |do |da )?(.*))?$`),
};
/**
 * «Recuérdamelo más tarde», «remind me again», «me lembre de novo»: otra vez
 * el que sonó. Grupos: 1 el verbo, 2 «lo/it» (habla de uno que ya existe),
 * 3 el adverbio, 4 lo que sigue.
 *
 * IN-5 (auditoría 2026-12-23): «recuérdame más tarde llamar a mamá»,
 * «recuérdame después de comer tomar la pastilla», «remind me later to call
 * mom», «me lembra depois de amanhã às 10 de pagar» son recordatorios
 * NUEVOS: se leían como posponer, contestaban «No tengo ningún recordatorio
 * de…» y no se creaba nada, o movían uno parecido que ya existía.
 */
const SOFT_SNOOZE: Record<Lang, RegExp> = {
  es: /^(recuerda(?:me)?|avisame|vuelve a (?:avisarme|recordarme)|vuelveme a (?:avisar|recordar))(lo|melo)? ?(otra vez|de nuevo|mas tarde|luego|en un rato|despues)(?: (.*))?$/,
  en: /^(remind me|tell me|alert me)( about (?:it|this|that))? (again|later)(?: (.*))?$/,
  pt: /^(me lembr[ae]|me avis[ae]|lembr[ae](?:-me)?|avis[ae](?:-me)?)( disso)? (de novo|novamente|outra vez|mais tarde|depois)(?: (.*))?$/,
};
/** Los adverbios de «más tarde» (no de «otra vez»): con una tarea detrás, piden un recordatorio nuevo. */
const LATER_ADVERB = /^(?:mas tarde|luego|en un rato|despues|later|mais tarde|depois)$/;
const MOVE: Record<Lang, RegExp> = {
  es: /^(?:cambia(?:me)?|cambiar|mueve(?:me)?|mover|pasa(?:me)?|reprograma|modifica|edita|corrige|adelanta|ajusta) (?:(?:la hora|el horario|la fecha|el dia) (?:de |del |a ))?(.+)$/,
  en: /^(?:change|move|reschedule|shift|edit|update|set|bring forward) (?:the (?:time|date|day) (?:of|for) )?(.+)$/,
  pt: /^(?:mud[ae]|mudar|mov[ae]|passe|pass[ae]|alter[ae]|reagend[ae]|remarqu?[ae]|edit[ae]|ajust[ae]) (?:(?:a hora|o horario|a data|o dia) (?:de |do |da ))?(.+)$/,
};
const DONE: Record<Lang, RegExp[]> = {
  es: [
    /^(?:marca|marcame|pon|da por) (.+?) (?:como )?(?:hech[oa]|list[oa]|terminad[oa]|completad[oa]|cumplid[oa])$/,
    /^(?:completa|termina|cierra|finaliza) ((?:el |mi )?(?:recordatorio|aviso) .+)$/,
    /^ya (?:hice|termine|complete|cumpli)(?: con)? (.+)$/,
  ],
  en: [/^mark (.+?) (?:as )?(?:done|complete|completed|finished)$/, /^(?:complete|finish|close) ((?:the |my )?reminder .+)$/, /^i(?:ve| have)? (?:already )?(?:did|done|finished|completed) (.+)$/],
  pt: [/^marqu?[ae] (.+?) (?:como )?(?:feit[oa]|pront[oa]|concluid[oa]|terminad[oa])$/, /^(?:conclua|complete|termine|feche) ((?:o |meu )?lembrete .+)$/, /^(?:eu )?ja (?:fiz|terminei|conclui) (.+)$/],
};
/**
 * En inglés el nombre va delante: «the water reminder» → «reminder water»,
 * que es lo que el resto del fichero sabe leer. Sin esto, «move the water
 * reminder to 11», la forma más natural, se iba al modelo.
 */
const NAME_FIRST = /^((?:snooze|postpone|delay|push back|change|move|reschedule|shift|edit|update|set|bring forward|mark|complete|finish|close) )(?:the |my |that )?(?!(?:the|my|that|this|a|an|last|next|reminder|alert|time|date|day) )((?:(?!to |for |by |at )\S+ ){1,4}?)(reminder|alert)(?= |$)/;

/** «el recordatorio de pagar la luz» → «pagar la luz». */
const HEAD: Record<Lang, RegExp> = {
  es: new RegExp(`^${NOUN.es}(?: (?:de que|que dice|de|para|del|sobre))? ?`),
  en: new RegExp(`^${NOUN.en}(?: (?:to|for|about|of|that says))? ?`),
  pt: new RegExp(`^${NOUN.pt}(?: (?:de|para|do|da|que diz|sobre))? ?`),
};
const EDGE = /^(?:(?:de|del|para|el|la|los|las|lo de|mi|to|for|the|my|do|da|o|a) )+|(?: (?:a|al|para|hasta|en|to|for|until|till|ate|por|unos|unas))+$/g;

export function readReminderEdit(raw: string, uiLang: Lang): ReminderEdit | null {
  if (!raw || raw.length > 160 || /[\n;]/.test(raw)) return null;
  const p = plain(raw);
  for (const l of [uiLang, ...LANGS.filter((x) => x !== uiLang)]) {
    const s = l === "en" ? strip(p, l).replace(NAME_FIRST, (_m, verb: string, name: string, noun: string) => `${verb}the ${noun} about ${name.trim()}`) : strip(p, l);
    const hard = SNOOZE[l].exec(s);
    if (hard) {
      const cut = splitWhen((hard[1] ?? "").trim(), l, new Date(2026, 0, 5, 10, 0));
      return { kind: "snooze", name: cut.name, when: cut.when, sure: true, lang: l };
    }
    const soft = SOFT_SNOOZE[l].exec(s);
    if (soft) {
      const [, verb, it, adverb, tail] = soft;
      const rest = (tail ?? "").trim();
      // «recuérdame» a secas: «recuerda» solo vale con «lo» («recuérdalo luego»).
      if (verb === "recuerda" && !it) return null;
      // «después de comer», «depois de amanhã»: no es «más tarde», es cuándo.
      if (/^(?:despues|depois)$/.test(adverb) && /^(?:de|del|da|do)\b/.test(rest)) return null;
      const cut = splitWhen(rest, l, new Date(2026, 0, 5, 10, 0));
      // «Más tarde» con una tarea detrás es un recordatorio nuevo; con «lo»
      // o solo con un rato («recuérdamelo más tarde», «remind me later in
      // 10 minutes») es el que sonó.
      if (LATER_ADVERB.test(adverb) && cut.name && !it) return null;
      return { kind: "snooze", name: cut.name, when: cut.when, sure: false, lang: l };
    }
    for (const re of DONE[l]) {
      const m = re.exec(s);
      if (!m) continue;
      const sure = HEAD[l].test(m[1]);
      return { kind: "done", name: m[1].replace(HEAD[l], "").replace(EDGE, "").trim(), sure, lang: l };
    }
    const m = MOVE[l].exec(s);
    if (m) {
      const sure = HEAD[l].test(m[1]);
      return { kind: "move", rest: m[1].replace(HEAD[l], "").trim(), sure, lang: l };
    }
  }
  return null;
}

const CLOCK = /(?:^|\s)(?:a la?s?|at|as|by) \d|\d{1,2}(?::\d\d| ?(?:am|pm|h|hs|hrs)\b)|mediodia|medianoche|noon|midnight|meio dia|meia noite|de la (?:tarde|noche|manana)|por la (?:tarde|noche|manana)|da (?:tarde|noite|manha)|in the (?:morning|afternoon|evening)|tonight|esta noche|hoje a noite/;
const SPAN = /^(?:(?:en|dentro de|in|for|por|unos|unas|daqui a|em) )*(\d+|un|una|uno|a|an|um|uma|media|half an|half a|meia) ?(minutos?|mins?|min|horas?|hours?|hrs?|h|minutes?|dias?|days?|semanas?|weeks?)(?: (?:mas|more|mais))?$/;
const LATER = /^(?:(?:para |until |ate )?(?:mas tarde|luego|un rato|en un rato|despues|later|a bit|a while|mais tarde|depois|um pouco))?$/;

/**
 * Un momento dicho que no vale (auditoría 2026-12-23): «a hoy a las 9 de
 * la mañana» a las 10, «al martes 28» cuando el 28 es lunes. Antes no se
 * reconocía como momento y la respuesta era «No tengo ningún recordatorio
 * de «pagar la luz a hoy»».
 */
export type WhenRead = { at: Date; clock: boolean; problem?: undefined } | { problem: InvalidWhen; at?: undefined; clock?: undefined };

/** Cuándo, y si dijo la hora. null si el texto no es un momento. */
export function readWhen(when: string, l: Lang, now: Date): WhenRead | null {
  const w = wordsToDigits(when.replace(/^(?:hasta|para|until|till|to|ate|por|for|unos|unas) /, "").trim(), l);
  const span = SPAN.exec(w) ?? SPAN.exec(when.trim());
  if (span) {
    const n = /^\d+$/.test(span[1]) ? Number(span[1]) : /^(?:media|half an|half a|meia)$/.test(span[1]) ? 0.5 : 1;
    const unit = span[2];
    const min = /^(?:h|hora|hour|hr)/.test(unit) ? 60 : /^(?:d)/.test(unit) ? 1440 : /^(?:s|w)/.test(unit) ? 10_080 : 1;
    const ms = n * min * 60_000;
    return n > 0 && ms <= 366 * 86_400_000 ? { at: new Date(now.getTime() + ms), clock: true } : null;
  }
  if (!w || /^\d+$/.test(w)) return null;
  const spoken = l === "pt" ? w.replace(/(^| )as (?=\d)/, "$1às ").replace("amanha", "amanhã") : w;
  const lead = tr(l, "recuérdame", "remind me", "me lembre");
  const what = tr(l, "esto", "to do this", "de fazer isto");
  for (const text of [`${lead} ${spoken} ${what}`, `${lead} ${what} ${spoken}`, `${lead} ${tr(l, "a", "at", "a")} ${spoken} ${what}`]) {
    const r = extractReminderAction(text, now);
    if (!r) {
      // Lo dicho es entero un momento (no queda nada al quitar la fecha y la hora), pero no vale.
      const why = reminderInvalidReason(text, now);
      if (why && !plain(stripDateWords(stripNamedTimeZone(spoken))).replace(/(?:^|\s)(?:a|al|el|la|on|to|at|em|no|na|para)(?=\s|$)/g, " ").replace(/[^\p{L}\p{N}]+/gu, "")) return { problem: why };
      continue;
    }
    if (!r.dueAt || r.repeat) continue;
    // Lo que sobra del texto tiene que ser solo «esto»: si no, no era un momento.
    if (!/^(?:esto|(?:to )?(?:do )?this|(?:de )?(?:fazer )?isto)$/.test(plain(r.text))) continue;
    return { at: new Date(r.dueAt), clock: CLOCK.test(` ${w}`) || /^(?:at|a|as) /.test(w) };
  }
  return null;
}

/** «pagar la luz a mañana a las 9» → nombre «pagar la luz», cuándo «mañana a las 9»: el momento más largo que se entienda. */
export function splitWhen(rest: string, l: Lang, now: Date): { name: string; when: string } {
  const words = rest.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const when = words.slice(i).join(" ");
    if (readWhen(when, l, now)) return { name: words.slice(0, i).join(" ").replace(EDGE, "").replace(EDGE, "").trim(), when };
  }
  return LATER.test(rest) ? { name: "", when: "" } : { name: rest.replace(EDGE, "").trim(), when: "" };
}

export interface ReminderStore {
  /** Los pendientes, el más próximo primero. */
  pending(): Promise<EditableReminder[]>;
  /** El último que sonó hace poco, si lo hay. */
  lastRung(): Promise<EditableReminder | null>;
  /** Nueva hora para uno que existe (y su aviso). */
  move(r: EditableReminder, dueAt: string): Promise<void>;
  /** Uno de una vez con el mismo texto (el que se repite sigue en su hora). */
  again(text: string, dueAt: string): Promise<void>;
  /** Hecho: se cierra, o pasa a su próxima vez si se repite. Devuelve esa próxima vez. */
  complete(r: EditableReminder): Promise<string | null>;
}

const SNOOZE_MINUTES = 10;
const keyOf = (s: string): string => plain(s).replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function matching(all: readonly EditableReminder[], name: string): EditableReminder[] {
  const q = keyOf(name);
  if (!q) return [];
  const exact = all.filter((r) => keyOf(r.text) === q);
  if (exact.length > 0) return soonestOfTwins(exact);
  const words = q.split(" ").filter((w) => w.length > 2);
  return soonestOfTwins(
    all.filter((r) => {
      const t = keyOf(r.text);
      return t.includes(q) || (words.length > 0 && words.every((w) => t.split(" ").some((x) => x.startsWith(w.slice(0, Math.max(4, w.length - 1))))));
    }),
  );
}

/**
 * Dos recordatorios con el mismo texto no se distinguen por el nombre: pedir
 * «el nombre entero» era un callejón (tablet emulada, 2026-12-22). Se toma el
 * que suena antes, y la respuesta dice cuál queda (`twinLeft`).
 */
function soonestOfTwins(found: EditableReminder[]): EditableReminder[] {
  if (found.length < 2 || found.some((r) => keyOf(r.text) !== keyOf(found[0].text))) return found;
  return [...found].sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9")).slice(0, 1);
}

function twinLeft(all: readonly EditableReminder[], r: EditableReminder, l: Lang, now: Date): string {
  const other = all.find((x) => x.id !== r.id && x.dueAt && keyOf(x.text) === keyOf(r.text));
  return other?.dueAt ? tr(l, ` Tienes otro igual${reminderWhen(other.dueAt, l, now)}.`, ` You have another one like it${reminderWhen(other.dueAt, l, now)}.`, ` Você tem outro igual${reminderWhen(other.dueAt, l, now)}.`) : "";
}

/** Varios encajan: se enseñan y se da la orden ya escrita con el nombre entero del primero. */
const which = (list: EditableReminder[], l: Lang, now: Date, say: (name: string) => string): string =>
  `${tr(l, "Hay varios que se parecen:", "Several look alike:", "Há vários parecidos:")}\n${list
    .slice(0, 6)
    .map((r) => `• ${r.text}${r.dueAt ? ` (${reminderWhen(r.dueAt, l, now).trim()})` : ""}`)
    .join("\n")}\n\n${tr(l, `Repítelo con el nombre entero, por ejemplo: «${say(list[0].text)}».`, `Say it again with the full name, for example: “${say(list[0].text)}”.`, `Repita com o nome inteiro, por exemplo: «${say(list[0].text)}».`)}`;
const none = (name: string, l: Lang): string =>
  tr(l, `No tengo ningún recordatorio de «${name}». Dime «qué recordatorios tengo» para verlos.`, `I have no reminder about “${name}”. Say “what are my reminders” to see them.`, `Não tenho nenhum lembrete de «${name}». Diga «quais são meus lembretes» para vê-los.`);

/** Hace el cambio y dice cómo quedó. null: el mensaje no era para un recordatorio. */
export async function runReminderEdit(e: ReminderEdit, store: ReminderStore, now: Date): Promise<string | null> {
  const l = e.lang;
  const all = await store.pending();
  if (e.kind === "snooze") {
    // IN-5: sin verbo de posponer, solo uno que se llame exactamente así;
    // si no hay ninguno, la frase sigue al creador de recordatorios (null).
    const find = (list: readonly EditableReminder[]) => (e.sure ? matching(list, e.name) : list.filter((r) => keyOf(r.text) === keyOf(e.name)).slice(0, 1));
    const found = e.name ? find(all) : [];
    if (e.name && found.length === 0) {
      const last = await store.lastRung();
      if (!last || find([last]).length === 0) return e.sure ? none(e.name, l) : null;
      found.push(last);
    }
    if (found.length > 1) return which(found, l, now, (n) => tr(l, `pospón ${n}${e.when ? ` ${e.when}` : ""}`, `snooze ${n}${e.when ? ` ${e.when}` : ""}`, `adie ${n}${e.when ? ` ${e.when}` : ""}`));
    const r = found[0] ?? (await store.lastRung()) ?? all.find((x) => x.dueAt) ?? null;
    if (!r) return tr(l, "No tienes recordatorios que posponer.", "You have no reminders to snooze.", "Você não tem lembretes para adiar.");
    const w = e.when ? readWhen(e.when, l, now) : { at: new Date(now.getTime() + SNOOZE_MINUTES * 60_000), clock: true };
    if (!w) return null;
    if (w.problem) return badWhen(w.problem, l);
    const at = keepClock(w, r);
    if (at.getTime() <= now.getTime()) return tr(l, "Esa hora ya pasó. Dime otra.", "That time has passed. Give me another one.", "Essa hora já passou. Diga outra.");
    const iso = at.toISOString();
    if (r.repeat) await store.again(r.text, iso);
    else await store.move(r, iso);
    const near = at.getTime() - now.getTime() < 60 * 60_000 ? tr(l, ` en ${mins(at, now, l)}`, ` in ${mins(at, now, l)}`, ` em ${mins(at, now, l)}`) : reminderWhen(iso, l, now);
    return tr(l, `Vuelvo a avisarte${near}: «${r.text}».`, `I'll remind you again${near}: “${r.text}”.`, `Aviso de novo${near}: «${r.text}».`) + twinLeft(all, r, l, now);
  }
  if (e.kind === "done") {
    const found = matching(all, e.name);
    if (found.length === 0) return e.sure ? none(e.name, l) : null;
    if (found.length > 1) return which(found, l, now, (n) => tr(l, `marca ${n} como hecho`, `mark ${n} as done`, `marque ${n} como feito`));
    const next = await store.complete(found[0]);
    const left = twinLeft(all, found[0], l, now);
    return (next
      ? tr(l, `Hecho por hoy: «${found[0].text}». La próxima vez es${reminderWhen(next, l, now)}.`, `Done for now: “${found[0].text}”. Next time is${reminderWhen(next, l, now)}.`, `Feito por agora: «${found[0].text}». A próxima vez é${reminderWhen(next, l, now)}.`)
      : tr(l, `Hecho: «${found[0].text}». Lo quité de tus pendientes.`, `Done: “${found[0].text}”. I removed it from your list.`, `Feito: «${found[0].text}». Tirei da sua lista.`)) + left;
  }
  const { name, when } = splitWhen(e.rest, l, now);
  const moved = (n: string) => tr(l, `cambia el recordatorio de ${n} a ${(when || "mañana a las 9").replace(/^a /, "")}`, `move the reminder to ${n} to ${(when || "tomorrow at 9").replace(/^to /, "")}`, `mude o lembrete de ${n} para ${(when || "amanhã às 9").replace(/^para /, "")}`);
  const found = matching(all, name);
  if (found.length === 0) {
    // «cambia el recordatorio a las 6» con uno solo: es ese.
    if (e.sure && !name && all.length === 1) found.push(all[0]);
    else if (e.sure && !name) return all.length === 0 ? tr(l, "No tienes recordatorios que cambiar.", "You have no reminders to change.", "Você não tem lembretes para mudar.") : which(all, l, now, moved);
    else return e.sure ? none(name, l) : null;
  }
  if (found.length > 1) return which(found, l, now, moved);
  const r = found[0];
  const w = when ? readWhen(when, l, now) : null;
  if (w?.problem) return badWhen(w.problem, l);
  if (!w) return e.sure ? tr(l, `¿Para cuándo lo paso? Dímelo así: «cambia el recordatorio de ${r.text} a mañana a las 9».`, `When should I move it to? Say it like this: “move the reminder to ${r.text} to tomorrow at 9”.`, `Para quando eu passo? Diga assim: «mude o lembrete de ${r.text} para amanhã às 9».`) : null;
  const at = keepClock(w, r);
  if (at.getTime() <= now.getTime()) return tr(l, "Esa hora ya pasó. Dime otra.", "That time has passed. Give me another one.", "Essa hora já passou. Diga outra.");
  const iso = at.toISOString();
  await store.move(r, iso);
  return tr(l, `Listo: «${r.text}» ahora suena${reminderWhen(iso, l, now)}.`, `Done: “${r.text}” now rings${reminderWhen(iso, l, now)}.`, `Pronto: «${r.text}» agora toca${reminderWhen(iso, l, now)}.`) + twinLeft(all, r, l, now);
}

/** Por qué la nueva hora no vale, sin tocar el recordatorio. */
function badWhen(p: InvalidWhen, l: Lang): string {
  switch (p.kind) {
    case "past":
    case "needTime":
      return tr(l, "Esa hora ya pasó. Dime otra.", "That time has passed. Give me another one.", "Essa hora já passou. Diga outra.");
    case "weekdayMismatch":
      return tr(l, "Ese día del mes no cae en ese día de la semana, así que no lo he cambiado. Dime la fecha de nuevo.", "That date doesn't fall on that weekday, so I didn't change it. Tell me the date again.", "Esse dia do mês não cai nesse dia da semana, então não mudei. Diga a data de novo.");
    case "zone":
      return tr(l, "Solo puedo usar la hora de tu teléfono, así que no lo he cambiado. Dime la hora como la marca tu teléfono.", "I can only use your phone's time, so I didn't change it. Tell me the time as your phone shows it.", "Só consigo usar a hora do seu telefone, então não mudei. Diga a hora como o seu telefone mostra.");
    default:
      return tr(l, "No entiendo esa fecha u hora, así que no lo he cambiado. Dímela de nuevo, por ejemplo: «mañana a las 9».", "I can't read that date or time, so I didn't change it. Tell me again, for example: “tomorrow at 9”.", "Não entendo essa data ou hora, então não mudei. Diga de novo, por exemplo: «amanhã às 9».");
  }
}

/** «a mañana», sin hora: la misma hora que tenía. */
function keepClock(w: { at: Date; clock: boolean }, r: EditableReminder): Date {
  if (w.clock || !r.dueAt) return w.at;
  const had = new Date(r.dueAt);
  return new Date(w.at.getFullYear(), w.at.getMonth(), w.at.getDate(), had.getHours(), had.getMinutes());
}

function mins(at: Date, now: Date, l: Lang): string {
  const n = Math.max(1, Math.round((at.getTime() - now.getTime()) / 60_000));
  return tr(l, `${n} minuto${n === 1 ? "" : "s"}`, `${n} minute${n === 1 ? "" : "s"}`, `${n} minuto${n === 1 ? "" : "s"}`);
}
