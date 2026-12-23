/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * stopwatch.ts: un cronómetro en el chat. «Inicia el cronómetro», «¿cuánto
 * lleva el cronómetro?», «para el cronómetro». Guarda solo la hora de
 * salida, así que sigue contando aunque NIDO esté en segundo plano.
 */
import { durationLabel } from "./clock";
import { LANGS, plain, strip, tr, type InstantCtx, type Lang } from "./text";

let startedAt: number | null = null;

export function resetStopwatch(): void {
  startedAt = null;
}

const START: Record<Lang, RegExp> = {
  es: /^(?:(?:inicia|empieza|pon|ponme|arranca|activa|comienza|dale(?: al)?|abre) (?:un |el )?)?cronometro$|^(?:reinicia|empieza de nuevo) (?:el )?cronometro$/,
  en: /^(?:(?:start|begin|run|open|set) (?:a |the )?)?stop ?watch$|^(?:restart|reset) (?:the )?stop ?watch$/,
  pt: /^(?:(?:inici[ae]|comec[ae]|lig(?:a|ue)|abr[ae]|colo(?:ca|que)) (?:um |o )?)?cronometro$|^(?:reinici[ae]) (?:o )?cronometro$/,
};
const STOP: Record<Lang, RegExp> = {
  es: /^(?:para|deten|detener|apaga|termina|parar|quita) (?:el )?cronometro$/,
  en: /^(?:stop|end|turn off|finish) (?:the )?stop ?watch$/,
  pt: /^(?:par(?:a|e)|deslig(?:a|ue)|termin(?:a|e)) (?:o )?cronometro$/,
};
const READ: Record<Lang, RegExp> = {
  es: /^(?:cuanto (?:tiempo )?(?:lleva|va|marca|ha pasado en)|como va|cuanto tiempo va en|que marca) (?:el )?cronometro$/,
  en: /^(?:how (?:long|much time)(?: is it| has it been)?(?: on| does)? (?:the )?stop ?watch(?: (?:say|show|running))?|whats (?:on )?the stop ?watch(?: say| at)?|check (?:the )?stop ?watch|how (?:long|much time) has (?:the )?stop ?watch (?:been (?:running|going|on)|run))$/,
  pt: /^(?:quanto (?:tempo )?(?:marca|tem|passou n)?o? ?(?:o )?cronometro|como esta o cronometro)$/,
};

export function stopwatchTurn(raw: string, ctx: Pick<InstantCtx, "now" | "uiLang">): { text: string; title: string; kind: string } | null {
  if (!raw || raw.length > 60) return null;
  const p = plain(raw);
  const now = ctx.now.getTime();
  for (const l of [ctx.uiLang, ...LANGS.filter((x) => x !== ctx.uiLang)]) {
    const s = strip(p, l);
    const title = tr(l, "Cronómetro", "Stopwatch", "Cronômetro");
    const none = tr(l, "No hay ningún cronómetro en marcha. Dime «inicia el cronómetro».", "No stopwatch is running. Say “start the stopwatch”.", "Não há cronômetro ligado. Diga «inicie o cronômetro».");
    if (START[l].test(s)) {
      startedAt = now;
      return { kind: "stopwatch", title, text: tr(l, "Cronómetro en marcha. Dime «para el cronómetro» cuando acabes, o «cuánto lleva el cronómetro».", "Stopwatch running. Say “stop the stopwatch” when you're done, or “check the stopwatch”.", "Cronômetro ligado. Diga «pare o cronômetro» quando acabar, ou «como está o cronômetro».") };
    }
    if (STOP[l].test(s)) {
      if (startedAt === null) return { kind: "stopwatch", title, text: none };
      const d = durationLabel(now - startedAt, l);
      startedAt = null;
      return { kind: "stopwatch", title, text: tr(l, `Cronómetro parado: ${d}.`, `Stopwatch stopped: ${d}.`, `Cronômetro parado: ${d}.`) };
    }
    if (READ[l].test(s)) return { kind: "stopwatch", title, text: startedAt === null ? none : tr(l, `Lleva ${durationLabel(now - startedAt, l)}.`, `${durationLabel(now - startedAt, l)} so far.`, `Está em ${durationLabel(now - startedAt, l)}.`) };
  }
  return null;
}
