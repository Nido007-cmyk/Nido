/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Órdenes dichas en español, inglés y portugués, y lo que NIDO entiende y
 * hace con cada una (__fixtures__/orders.json, leídas una por una el
 * 2026-12-22): el teléfono, las listas, el mapa, los recordatorios que se
 * repiten o se cambian, y los recuerdos dichos en segunda persona.
 */
process.env.TZ = "America/Phoenix";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import { setPhoneFormat } from "../../utils/phoneFormat";
import { extractReminderAction, extractTimerAction } from "../loop/actionRouter";
import { expandReminders } from "../loop/reminderMulti";
import { toSecondPerson } from "../loop/secondPerson";
import { extractListAction, runListAction } from "./lists";
import { readMapQuestion } from "./mapQuestion";
import { appNotFound, extractPhoneAction, pickApp, runPhoneAction, type PhoneDeps } from "./phone";
import { readReminderEdit, runReminderEdit, type EditableReminder } from "./reminderEdit";
import { resetStopwatch, stopwatchTurn } from "./stopwatch";
import type { Lang } from "./text";

const F = JSON.parse(readFileSync(join(__dirname, "__fixtures__", "orders.json"), "utf8")) as {
  phone: Array<[Lang, string, unknown]>;
  lists: Array<[Lang, string, string | null]>;
  map: Array<[Lang, string, unknown]>;
  second: Array<[Lang, string, string | null]>;
  repeats: Array<[string, Array<[string, string, string | null]> | null]>;
  forms: Array<[string, [string, string | null] | null]>;
  timers: Array<[string, number | null]>;
  edits: Array<[Lang, string, string[], string | null]>;
};
const NOW = new Date("2026-12-22T13:10:00Z"); // martes, 6:10 de la mañana en Phoenix

beforeEach(() => setPhoneFormat({ region: "MX", clock24: false }));

describe("el teléfono", () => {
  it.each(F.phone)("%s · %s", (l, said, action) => {
    expect(extractPhoneAction(said, { now: NOW, uiLang: l })).toEqual(action);
  });

  const deps = (over: Partial<PhoneDeps> = {}): PhoneDeps => ({
    status: () => ({ battery: 15, charging: false, chargeMs: 0, free: 2.4e9, total: 64e9, brand: "samsung", model: "SM-X210", android: "15" }) as never,
    apps: async () => [{ id: "a/.A", label: "YouTube" }, { id: "b/.B", label: "Calculadora" }, { id: "c/.C", label: "Google Maps" }] as never,
    openApp: async () => true, openCamera: async () => true, openSettings: async () => true, setAlarm: async () => true, showAlarms: async () => true,
    torch: async () => true, volume: async () => 50, media: async () => true, ...over,
  });
  const run = async (said: string, over: Partial<PhoneDeps> = {}) => runPhoneAction(extractPhoneAction(said, { now: NOW, uiLang: "es" })!, deps(over), NOW);

  it("dice lo que pasó de verdad", async () => {
    expect((await run("cuánta batería tengo"))!.text).toContain("15 %");
    expect((await run("cuánto espacio libre tengo"))!.text).toContain("2.4 GB libres de 64");
    expect((await run("abre youtube"))!.text).toBe("Abrí YouTube.");
    expect((await run("pon una alarma de lunes a viernes a las 6"))?.text ?? (await run("despiértame a las 6 de lunes a viernes"))!.text).toContain("de lunes a viernes");
  });
  it("si no pudo, no presume", async () => {
    expect(await run("prende la linterna", { torch: async () => false })).toMatchObject({ ok: false });
    expect(await run("sube el volumen", { volume: async () => -1 })).toMatchObject({ ok: false });
    expect(await run("abre la cámara", { openCamera: async () => false })).toMatchObject({ ok: false });
    expect(await run("abre youtube", { openApp: async () => false })).toMatchObject({ ok: false });
  });
  it("sin reloj que ponga la alarma, la lleva el recordatorio", async () => {
    expect(await run("despiértame a las 7", { setAlarm: async () => false })).toBeNull();
  });
  it("una aplicación que no está se dice; una frase que no era de abrir, sigue", async () => {
    expect(await run("abre tiktok")).toBeNull();
    expect(appNotFound("tiktok", "es")).toContain("Tiktok");
    expect(extractPhoneAction("ve a dormir", { now: NOW, uiLang: "es" })).toMatchObject({ sure: false });
    expect(extractPhoneAction("abre tiktok", { now: NOW, uiLang: "es" })).toMatchObject({ sure: true });
  });
  it("encuentra la aplicación por como la llama la gente", () => {
    const apps = [{ id: "1", label: "WhatsApp" }, { id: "2", label: "Calculator" }, { id: "3", label: "Maps" }, { id: "4", label: "YouTube Music" }] as never;
    expect(pickApp("wasap", apps)?.id).toBe("1");
    expect(pickApp("calculadora", apps)?.id).toBe("2");
    expect(pickApp("google maps", apps)?.id).toBe("3");
    expect(pickApp("netflix", apps)).toBeNull();
  });
});

describe("las listas, una detrás de otra", () => {
  it("se crean, crecen, se tachan y no roban frases", async () => {
    const notes: Array<{ id: string; title: string; body: string }> = [];
    const store = {
      notes: async () => notes as never,
      create: async (title: string, body: string) => void notes.push({ id: String(notes.length + 1), title, body }),
      update: async (id: string, body: string) => void (notes.find((x) => x.id === id)!.body = body),
    };
    for (const [l, said, text] of F.lists) {
      const a = extractListAction(said, l);
      expect(a ? await runListAction(a, store) : null, said).toBe(text);
    }
  });
});

describe("el mapa", () => {
  it.each(F.map)("%s · %s", (l, said, q) => {
    expect(readMapQuestion(said, l)).toEqual(q);
  });
});

describe("recordatorios", () => {
  it.each(F.repeats)("se repite: %s", (said, want) => {
    const r = expandReminders(said, NOW);
    expect(r && r.map((a) => [a.text, new Date(a.dueAt!).toISOString(), a.repeat ?? null])).toEqual(want);
  });
  it.each(F.forms)("%s", (said, want) => {
    const r = extractReminderAction(said, NOW);
    expect(r && [r.text, r.dueAt]).toEqual(want);
  });
  it.each(F.timers)("temporizador: %s", (said, ms) => {
    expect(extractTimerAction(said)?.durationMs ?? null).toBe(ms);
  });

  const evening = new Date("2026-12-23T01:10:00Z"); // las 6:10 de la tarde
  const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).toISOString();
  const pending = (): EditableReminder[] => [
    { id: "1", text: "pagar la luz", dueAt: at(23, 9) },
    { id: "2", text: "tomar la pastilla", dueAt: at(23, 8), repeat: "day" },
    { id: "3", text: "llamar al dentista", dueAt: at(24, 16, 30) },
    { id: "4", text: "llamar al banco", dueAt: at(24, 10) },
  ];
  it.each(F.edits)("%s · %s", async (l, said, done, text) => {
    const e = readReminderEdit(said, l);
    const log: string[] = [];
    const out = e
      ? await runReminderEdit(
          e,
          {
            pending: async () => pending(),
            lastRung: async () => ({ id: "9", text: "sacar la basura", dueAt: at(22, 18) }),
            move: async (r, d) => void log.push(`move ${r.id} ${d}`),
            again: async (t, d) => void log.push(`again «${t}» ${d}`),
            complete: async (r) => {
              log.push(`done ${r.id}`);
              return r.repeat ? at(24, 8) : null;
            },
          },
          evening,
        )
      : null;
    expect(log).toEqual(done);
    expect(out).toBe(text);
  });
});

describe("los recuerdos, dichos a quien los contó", () => {
  it.each(F.second)("%s · %s", (l, fact, said) => {
    expect(toSecondPerson(fact, l)).toBe(said);
  });
});

describe("cronómetro", () => {
  it("cuenta desde que se le dice hasta que se le para", () => {
    resetStopwatch();
    const t = (s: number) => ({ now: new Date(NOW.getTime() + s * 1000), uiLang: "es" as const });
    expect(stopwatchTurn("cuánto lleva el cronómetro", t(0))!.text).toContain("No hay ningún cronómetro");
    expect(stopwatchTurn("inicia el cronómetro", t(0))!.text).toContain("en marcha");
    expect(stopwatchTurn("cuánto lleva el cronómetro", t(65))!.text).toBe("Lleva 1 minuto y 5 segundos.");
    expect(stopwatchTurn("para el cronómetro", t(3725))!.text).toBe("Cronómetro parado: 1 hora, 2 minutos y 5 segundos.");
    expect(stopwatchTurn("cronómetro de cocina barato", t(0))).toBeNull();
  });
});
