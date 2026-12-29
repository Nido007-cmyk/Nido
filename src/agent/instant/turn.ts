/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * turn.ts: un turno del chat resuelto al momento, sin modelo.
 *
 * Junta las tres cosas que NIDO hace solo: contestar lo que se calcula
 * (index.ts), mandar en el teléfono (phone.ts) y llevar las listas
 * (lists.ts). Quien llama ya comprobó que el mensaje lo escribió o dictó la
 * persona y que no es una emergencia.
 */
import { phoneFormat } from "../../../modules/nido-phone";
import { actionLog } from "../actionLog";
import { normalizeForRouting } from "../loop/routingText";
import { choiceTurnKind, extractToolAction, type PendingChoice } from "../loop/toolRouter";
import { isToolDisabled } from "../tools/toolPermissions";
import { singularOne } from "./clock";
import { define } from "./define";
import { instantAnswer } from "./index";
import { extractListAction, runListAction } from "./lists";
import { appNotFound, extractPhoneAction, PHONE_TOOL, runPhoneAction, type PhoneDeps } from "./phone";
import { stopwatchTurn } from "./stopwatch";
import { mapTurn, type MapDeps } from "./mapTurn";
import { readReminderEdit, runReminderEdit, type EditableReminder } from "./reminderEdit";
import type { ReminderRepeat } from "../memory/reminderRepeat";
import { tr, type InstantCtx, type Lang } from "./text";
import type { Place } from "../../maps/places";

export interface DirectTurn {
  text: string;
  /** El punto del botón «Ver en el mapa»; con `openMap`, el mapa se abre solo. */
  map?: { at: Place | null };
  openMap?: boolean;
  /** Para el título de la conversación nueva. */
  title: string;
  kind: string;
}

/** Azar del generador seguro del teléfono; sin él, el de JavaScript (nunca para contraseñas). */
function secureRandom(): (() => number) | undefined {
  const g = globalThis as unknown as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } };
  if (typeof g.crypto?.getRandomValues !== "function") return undefined;
  return () => {
    const a = new Uint32Array(1);
    g.crypto!.getRandomValues!(a);
    return a[0] / 4294967296;
  };
}

/** Un lote de bytes del generador de Expo, servido de uno en uno. */
async function expoRandom(): Promise<(() => number) | undefined> {
  try {
    const Crypto = (await import("expo-crypto")) as unknown as { getRandomBytesAsync(n: number): Promise<Uint8Array> };
    const pool = await Crypto.getRandomBytesAsync(1024);
    let i = 0;
    return () => {
      const k = (i++ % 256) * 4;
      return ((pool[k] | (pool[k + 1] << 8) | (pool[k + 2] << 16) | (pool[k + 3] << 24)) >>> 0) / 4294967296;
    };
  } catch {
    return undefined;
  }
}

async function context(uiLang: Lang): Promise<InstantCtx> {
  const f = phoneFormat();
  const { zoneOffset } = await import("../../../modules/nido-phone");
  return {
    now: new Date(),
    uiLang,
    region: f?.region || null,
    zone: f?.zone || null,
    offset: f ? zoneOffset : undefined,
    random: secureRandom() ?? (await expoRandom()),
  };
}

const offText = (l: Lang): string =>
  tr(
    l,
    "Tienes apagado el control del teléfono. Se enciende en Ajustes › Permisos y actividad del agente.",
    "You've turned off letting NIDO control the phone. Turn it on in Settings › Agent permissions and activity.",
    "Você desligou o controle do telefone. Ligue em Ajustes › Permissões e atividade do agente.",
  );

async function phoneTurn(query: string, ctx: InstantCtx): Promise<DirectTurn | null> {
  const a = extractPhoneAction(query, ctx);
  if (!a) return null;
  const title = tr(a.lang, "Teléfono", "Phone", "Telefone");
  if (isToolDisabled(PHONE_TOOL)) {
    // Preguntar por la batería no cambia nada: solo lo que actúa respeta el interruptor.
    if (a.kind !== "battery" && a.kind !== "storage" && a.kind !== "device") {
      if (a.kind === "openApp" && !a.sure) return null;
      actionLog.record(PHONE_TOOL, "disabled");
      return { text: offText(a.lang), title, kind: `phone:${a.kind}` };
    }
  }
  const P = await import("../../../modules/nido-phone");
  const { openAndExpectReturn } = await import("../../utils/systemDialogs");
  // Pantallas a las que se va para volver enseguida: NIDO no echa la llave.
  const roundTrip = async (open: () => Promise<boolean>): Promise<boolean> => {
    let ok = false;
    await openAndExpectReturn(async () => {
      ok = await open();
      if (!ok) throw new Error("not opened");
    }).catch(() => undefined); // silencio-justificado: «no se pudo abrir» viaja en ok y la respuesta lo dice
    return ok;
  };
  const deps: PhoneDeps = {
    status: P.phoneStatus,
    apps: P.installedApps,
    openApp: P.openInstalledApp,
    openCamera: (...a) => roundTrip(() => P.openCamera(...a)),
    openSettings: (...a) => roundTrip(() => P.openSettings(...a)),
    setAlarm: P.setClockAlarm,
    showAlarms: () => roundTrip(() => P.showClockAlarms()),
    torch: P.setTorch,
    volume: P.setVolume,
    media: P.mediaKey,
  };
  const out = await runPhoneAction(a, deps, ctx.now);
  const reads = a.kind === "battery" || a.kind === "storage" || a.kind === "device";
  if (out) {
    if (!reads) actionLog.record(PHONE_TOOL, out.ok ? "executed" : "failed");
    return { text: singularOne(out.text), title, kind: `phone:${a.kind}` };
  }
  if (a.kind === "openApp" && a.sure) return { text: appNotFound(a.name, a.lang), title, kind: "phone:openApp" };
  return null; // La alarma sin reloj la lleva el recordatorio; el resto, el camino de siempre.
}

async function listTurn(query: string, uiLang: Lang): Promise<DirectTurn | null> {
  const a = extractListAction(query, uiLang);
  if (!a) return null;
  const writes = a.kind !== "show" && a.kind !== "all";
  const tool = writes ? "save_note" : "list_notes";
  if (isToolDisabled(tool)) return null; // El agente explica por qué está apagada la herramienta.
  const M = await import("../memory/memoryStore");
  const text = await runListAction(a, {
    notes: () => M.listNotes(500),
    create: async (title, body) => {
      const note = await M.saveNote({ title, body });
      actionLog.record("save_note", "executed", false, { kind: "note", id: note.id });
    },
    update: async (id, body) => {
      await M.updateNoteBody(id, body);
      actionLog.record("save_note", "executed");
    },
  });
  return text === null ? null : { text, title: tr(a.lang, "Listas", "Lists", "Listas"), kind: `list:${a.kind}` };
}

async function mapDeps(): Promise<MapDeps> {
  const [{ oneFix }, { oneHeading }, { openMapPack }, { ModelManager }, { catalogName }, { askPermissions }, { default: i18n }, { PermissionsAndroid }] = await Promise.all([
    import("../../maps/oneFix"),
    import("../../maps/oneHeading"),
    import("../../maps/mbtiles"),
    import("../../models/ModelManager"),
    import("../../models/catalogName"),
    import("../../utils/systemDialogs"),
    import("../../i18n"),
    import("react-native"),
  ]);
  const models = new ModelManager();
  const { ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION } = PermissionsAndroid.PERMISSIONS;
  return {
    async locate() {
      const r = await oneFix(async () => {
        await askPermissions([ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION]);
      });
      return r.ok ? { ok: true, lat: r.fix.latitude, lon: r.fix.longitude, accuracyM: r.fix.accuracyM } : r;
    },
    async installed(asset) {
      const st = await models.statusOf(asset).catch(() => null); // silencio-justificado: un mapa que no se puede comprobar cuenta como no instalado
      return !!st && (st.present || st.outdated === true);
    },
    async openPack(asset) {
      const r = await openMapPack(asset);
      if (!r.ok) console.warn(`[maps] el chat no pudo abrir ${asset.id}: ${r.reason}`);
      return r.ok ? r.pack : null;
    },
    label: (poi, l) => i18n.getFixedT(l)(`mapScreen.poi.${poi}`),
    mapName: (asset, l) => catalogName(i18n.getFixedT(l), asset),
    heading: () => oneHeading(),
  };
}

/**
 * ¿Este mensaje contesta algo que NIDO acaba de preguntar («¿qué te
 * recuerdo?», «¿cuál nota?»)? Entonces es del agente, no de aquí.
 */
export function answersOpenQuestion(query: string, choice: PendingChoice | null): boolean {
  if (choice && choiceTurnKind(query, choice) === "resolve") return true;
  const a = extractToolAction(normalizeForRouting(query), new Date(), { peek: true });
  return a !== null && a.kind.endsWith("Fill");
}

async function reminderTurn(query: string, ctx: InstantCtx): Promise<DirectTurn | null> {
  const e = readReminderEdit(query, ctx.uiLang);
  if (!e || isToolDisabled("create_reminder")) return null; // Con la herramienta apagada, el agente explica por qué.
  const M = await import("../memory/memoryStore");
  const N = await import("../../notify/notifications");
  const shape = (r: { id: string; text: string; due_at: string | null; repeat?: ReminderRepeat | null }): EditableReminder => ({ id: r.id, text: r.text, dueAt: r.due_at, repeat: r.repeat ?? null });
  const text = await runReminderEdit(
    e,
    {
      pending: async () => (await M.listReminders(500)).map(shape),
      lastRung: async () => {
        const r = await M.lastRungReminder(ctx.now);
        return r ? shape(r) : null;
      },
      async move(r, dueAt) {
        await M.moveReminder(r.id, dueAt);
        await N.cancelReminderNotification(r.id);
        await N.scheduleReminderNotification(r.id, r.text, new Date(dueAt), r.repeat ?? null);
        actionLog.record("create_reminder", "executed");
      },
      async again(text, dueAt) {
        const saved = await M.saveReminder({ text, dueAt });
        await N.scheduleReminderNotification(saved.id, text, new Date(dueAt), null);
        actionLog.record("create_reminder", "executed", false, { kind: "reminder", id: saved.id });
      },
      async complete(r) {
        await M.completeReminder(r.id, ctx.now);
        if (!r.repeat) await N.cancelReminderNotification(r.id);
        actionLog.record("create_reminder", "executed");
        return r.repeat ? ((await M.listReminders(500)).find((x) => x.id === r.id)?.due_at ?? null) : null;
      },
    },
    ctx.now,
  );
  return text === null ? null : { text: singularOne(text), title: tr(e.lang, "Recordatorios", "Reminders", "Lembretes"), kind: `reminder:${e.kind}` };
}

/** La respuesta exacta a este mensaje, o null para que siga su camino. */
export async function directTurn(query: string, uiLang: Lang): Promise<DirectTurn | null> {
  const ctx = await context(uiLang);
  const watch = stopwatchTurn(query, ctx);
  if (watch) return watch;
  const hit = instantAnswer(query, ctx);
  if (hit) return { text: hit.text, title: titleFor(hit.kind, hit.lang), kind: hit.kind };
  const phone = await phoneTurn(query, ctx);
  if (phone) return phone;
  const map = await mapTurn(query, ctx, mapDeps);
  if (map) return { text: map.text, title: tr(map.lang, "Mapa", "Map", "Mapa"), kind: "map", map: map.map, openMap: map.open };
  return (await listTurn(query, uiLang)) ?? (await reminderTurn(query, ctx)) ?? defineTurn(query, uiLang);
}

/** «¿Quién fue…?»: el tema tal como lo cuenta la enciclopedia de la app. */
async function defineTurn(query: string, uiLang: Lang): Promise<DirectTurn | null> {
  const { defineDeps } = await import("../../rag/essentialsLookup");
  const hit = await define(query, uiLang, defineDeps);
  return hit && { text: hit.text, title: hit.title, kind: "define" };
}

function titleFor(kind: string, l: Lang): string {
  if (/^(?:units)/.test(kind)) return tr(l, "Conversión", "Conversion", "Conversão");
  if (/^(?:tip|discount|plusTax|whatPercent|percentChange|average|ruleOfThree|factorial|round|wage|calcWords|bmi|loan|interest|area|table|roman|spell|primes|gcd)/.test(kind)) return tr(l, "Cuentas", "Math", "Contas");
  if (/^(?:joke|fact|riddle|twister|poem|story|dice|coin|randomNumber|choose|about)/.test(kind)) return tr(l, "Un rato", "Just for fun", "Um momento");
  if (/^(?:sun|moon|clockChange|time)/.test(kind)) return tr(l, "Hora y cielo", "Time and sky", "Hora e céu");
  if (kind === "message") return tr(l, "Mensaje", "Message", "Mensagem");
  if (kind === "told" || kind === "rewrite") return tr(l, "Pregunta rápida", "Quick question", "Pergunta rápida");
  if (/^(?:capital|element|known|live|phrase|password)/.test(kind)) return tr(l, "Pregunta rápida", "Quick question", "Pergunta rápida");
  return tr(l, "Fechas", "Dates", "Datas");
}
