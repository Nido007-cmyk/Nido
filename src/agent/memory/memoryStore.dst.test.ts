/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MF7): un recordatorio diario de las 2:30 no se queda
 * en las 3:30 después de la noche del cambio de hora. Corre en Europe/Madrid
 * (29-3-2026: las 2:00 pasan a 3:00), con la ruta real de base de datos.
 */

import { describe, it, expect, vi, beforeEach, afterEach, beforeAll, afterAll } from "vitest";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

const fx = vi.hoisted(() => ({ DOC: "file:///docs/" }));

vi.mock("expo-sqlite", () => ({
  deleteDatabaseAsync: async () => {},
}));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async () => ({ exists: false }),
  moveAsync: async () => {
    throw new Error("move no usado en estos tests");
  },
  deleteAsync: async () => {},
}));

vi.mock("../../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import("../../security/secureDbTestHarness");
  return fakeKeyManagerModule();
});

// Código REAL bajo prueba.
import { setSecureDbTestDriver } from "../../security/secureDatabase";
import { makeNodeSqliteHandle } from "../../security/secureDbTestHarness";
import {
  getMemoryDb,
  clearMemoryDb,
  saveReminder,
  listReminders,
  completeReminder,
  deleteReminder,
  moveReminder,
  backfillReminderDay,
} from "./memoryStore";

let tmpDirs: string[] = [];


/** Base fresca por test: el migrate real crea el schema. */
function useFreshDb(): void {
  const dir = mkdtempSync(join(tmpdir(), "nido-dst-memory-"));
  tmpDirs.push(dir);
  const dbPath = join(dir, "nido_memory.db");
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async (path: string) => {
      if (!path.includes("nido_memory.db")) throw new Error(`DB inesperada: ${path}`);
      return makeNodeSqliteHandle(dbPath);
    },
    // Existencia real en disco: una base fresca (inexistente) salta el
    // migratePlaintextToEncrypted (MIGRATION_NOT_REQUIRED) y se crea
    // directamente cifrada por openEncryptedDatabase.
    exists: async (path: string) =>
      path.includes("nido_memory.db") ? existsSync(dbPath) : false,
    remove: async () => {},
    rename: async () => {
      throw new Error("rename no usado en estos tests");
    },
    writeFile: async () => {
      throw new Error("writeFile no usado en estos tests");
    },
  });
}

beforeEach(async () => {
  tmpDirs = [];
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async () => {
      throw new Error("openDb no usado en beforeEach");
    },
    exists: async () => false,
    remove: async () => {},
    rename: async () => {},
    writeFile: async () => {},
  });
  await clearMemoryDb();
  useFreshDb();
  await clearMemoryDb();
  // Fuerza el migrate real sobre la base fresca.
  await getMemoryDb();
});

afterEach(() => {
  setSecureDbTestDriver(null);
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});

let prevTz: string | undefined;
beforeAll(() => {
  prevTz = process.env.TZ;
  process.env.TZ = "Europe/Madrid";
});
afterAll(() => {
  if (prevTz === undefined) delete process.env.TZ;
  else process.env.TZ = prevTz;
});

async function dueOf(id: string): Promise<Date> {
  const r = (await listReminders(50)).find((x) => x.id === id);
  return new Date(r!.due_at!);
}

describe("recordatorio diario de las 2:30 y el cambio de hora", () => {
  it("la noche del cambio suena a las 3:30, y la siguiente vuelve a las 2:30", async () => {
    const r = await saveReminder({ text: "pastilla", dueAt: new Date(2026, 2, 28, 2, 30).toISOString(), repeat: "day" });
    // Se completa la del sábado 28: la del domingo 29 no existe a las 2:30.
    await completeReminder(r.id, new Date(2026, 2, 28, 2, 31));
    const sunday = await dueOf(r.id);
    expect([sunday.getDate(), sunday.getHours(), sunday.getMinutes()]).toEqual([29, 3, 30]);
    // Se completa la del domingo: el lunes vuelve a las 2:30.
    await completeReminder(r.id, new Date(2026, 2, 29, 3, 31));
    const monday = await dueOf(r.id);
    expect([monday.getDate(), monday.getHours(), monday.getMinutes()]).toEqual([30, 2, 30]);
  });

  it("S8: listReminders trae la hora pedida (minute_of_day) del recordatorio", async () => {
    const r = await saveReminder({ text: "riego", dueAt: new Date(2026, 3, 1, 8, 0).toISOString(), repeat: "week" });
    const listed = (await listReminders(50)).find((x) => x.id === r.id);
    expect(listed?.minute_of_day).toBe(480);
    const once = await saveReminder({ text: "una vez", dueAt: new Date(2026, 3, 2, 9, 30).toISOString() });
    const listedOnce = (await listReminders(50)).find((x) => x.id === once.id);
    expect(listedOnce?.minute_of_day ?? null).toBeNull();
  });

  it("borrar el recordatorio borra también su hora guardada", async () => {
    const r = await saveReminder({ text: "riego", dueAt: new Date(2026, 3, 1, 8, 0).toISOString(), repeat: "week" });
    await deleteReminder(r.id);
    const db = await getMemoryDb();
    const rows = await db.getAllAsync("SELECT * FROM agent_reminder_clock WHERE reminder_id = ?;", [r.id]);
    expect(rows).toEqual([]);
  });
});

/**
 * SN-5 (auditoría 2026-12-23): el día pedido se guarda con el recordatorio
 * y completar uno semanal tras un cambio de zona avanza al día pedido,
 * no al que el instante tenga en la zona nueva.
 */
describe("SN-5: el día pedido sobrevive a un cambio de zona", () => {
  const inTz = async <T,>(tz: string, fn: () => Promise<T>): Promise<T> => {
    const prev = process.env.TZ;
    process.env.TZ = tz;
    try {
      return await fn();
    } finally {
      process.env.TZ = prev;
    }
  };

  it("guardar un semanal anota día de la semana, día del mes y mes; listReminders los trae", async () => {
    const r = await saveReminder({ text: "riego", dueAt: new Date(2026, 11, 21, 0, 30).toISOString(), repeat: "week" });
    const listed = (await listReminders(50)).find((x) => x.id === r.id)!;
    expect([listed.req_weekday, listed.req_month_day, listed.req_month]).toEqual([1, 21, 11]);
  });

  it("«cada lunes 00:30» de Madrid, completado en Nueva York, sigue en lunes 00:30", async () => {
    const r = await saveReminder({ text: "basura", dueAt: new Date(2026, 11, 21, 0, 30).toISOString(), repeat: "week" });
    await inTz("America/New_York", async () => {
      // En Nueva York el instante guardado es el domingo 20 a las 18:30.
      await completeReminder(r.id, new Date(2026, 11, 21, 1, 0));
      const next = await dueOf(r.id);
      expect([next.getDay(), next.getDate(), next.getHours(), next.getMinutes()]).toEqual([1, 28, 0, 30]);
    });
  });

  it("mover un semanal rehace su día pedido; borrarlo lo quita", async () => {
    const r = await saveReminder({ text: "clase", dueAt: new Date(2026, 11, 21, 9, 0).toISOString(), repeat: "week" });
    await moveReminder(r.id, new Date(2026, 11, 24, 9, 0).toISOString()); // jueves
    const listed = (await listReminders(50)).find((x) => x.id === r.id)!;
    expect(listed.req_weekday).toBe(4);
    await deleteReminder(r.id);
    const db = await getMemoryDb();
    expect(await db.getAllAsync("SELECT * FROM agent_reminder_day WHERE reminder_id = ?;", [r.id])).toEqual([]);
  });

  it("backfillReminderDay rellena uno sin día y no pisa uno que ya lo tiene", async () => {
    const r = await saveReminder({ text: "pago", dueAt: new Date(2026, 11, 1, 8, 0).toISOString(), repeat: "month" });
    const db = await getMemoryDb();
    await db.runAsync("DELETE FROM agent_reminder_day WHERE reminder_id = ?;", [r.id]);
    await backfillReminderDay(r.id, new Date(2026, 11, 1, 8, 0));
    let listed = (await listReminders(50)).find((x) => x.id === r.id)!;
    expect(listed.req_month_day).toBe(1);
    await backfillReminderDay(r.id, new Date(2026, 11, 5, 8, 0));
    listed = (await listReminders(50)).find((x) => x.id === r.id)!;
    expect(listed.req_month_day).toBe(1);
  });
});
