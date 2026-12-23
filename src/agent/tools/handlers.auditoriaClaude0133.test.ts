/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote 0.1.133 · auditoría de Claude a la 0.1.132,
 * hallazgo 3: create_reminder perdía el recordatorio
 * entero cuando el modelo emitía un `repeat` fuera de
 * los cuatro valores exactos. La auditoría lo probó con
 * siete valores reales de modelo pequeño («none»,
 * «null», «no», «once» — el modelo diciendo que NO se
 * repite — y «daily», «weekly», «every day» — el ritmo
 * con su nombre natural): los siete devolvían error y
 * no guardaban nada, y en la 0.1.131 se guardaban sin
 * repetición. La cura: el valor se normaliza
 * (normalizeReminderRepeat) y el recordatorio se guarda
 * siempre que se pueda guardar; la repetición que no se
 * entiende cae, y la respuesta lo dice. Contra el
 * almacén REAL (driver falso, patrón de
 * handlers.auditoria2.test.ts).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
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

vi.mock("expo-calendar", () => ({}));
vi.mock("expo-contacts", () => ({}));
vi.mock("expo-document-picker", () => ({}));
vi.mock("expo-file-system", () => ({ File: class {} }));
vi.mock("react-native", () => ({
  Linking: { openURL: vi.fn(async () => {}) },
  Platform: { OS: "android" },
}));

vi.mock("../../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import("../../security/secureDbTestHarness");
  return fakeKeyManagerModule();
});

import { setSecureDbTestDriver } from "../../security/secureDatabase";
import { makeNodeSqliteHandle } from "../../security/secureDbTestHarness";
import { getMemoryDb, clearMemoryDb, listReminders } from "../memory/memoryStore";
import { buildToolHandlers, setHandlerLangForTest } from "./handlers";
import { LOCAL_TOOLS } from "./manifest";

let tmpDirs: string[] = [];

function useFreshDb(): void {
  const dir = mkdtempSync(join(tmpdir(), "nido-aud2-memory-"));
  tmpDirs.push(dir);
  const dbPath = join(dir, "nido_memory.db");
  setSecureDbTestDriver({
    dbDir: () => `${fx.DOC}SQLite/`,
    openDb: async (path: string) => {
      if (!path.includes("nido_memory.db")) throw new Error(`DB inesperada: ${path}`);
      return makeNodeSqliteHandle(dbPath);
    },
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
  await getMemoryDb();
  setHandlerLangForTest("es");
});

afterEach(() => {
  setHandlerLangForTest(null);
  setSecureDbTestDriver(null);
  for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  tmpDirs = [];
});

const handlers = () => buildToolHandlers({ requestConfirm: async () => true });
const future = () => new Date(Date.now() + 24 * 3600_000).toISOString();

import { normalizeReminderRepeat } from "../memory/reminderRepeat";

describe("0.1.133 hallazgo 3 · los siete valores de la auditoría ya no pierden el recordatorio", () => {
  const oneOffs: Array<[string, string]> = [
    ["none", "el modelo dice que no se repite"],
    ["null", "el modelo dice que no se repite"],
    ["no", "el modelo dice que no se repite"],
    ["once", "el modelo dice que es una sola vez"],
  ];
  for (const [value, why] of oneOffs) {
    it(`repeat «${value}» (${why}): se guarda como aviso único`, async () => {
      const out = await handlers()["create_reminder"]({
        text: "llamar al dentista",
        at: future(),
        repeat: value,
      });
      expect(out).not.toMatch(/^Error/);
      const all = await listReminders(10);
      expect(all).toHaveLength(1);
      expect(all[0].repeat ?? null).toBeNull();
    });
  }

  const rhythms: Array<[string, string]> = [
    ["daily", "day"],
    ["weekly", "week"],
    ["every day", "day"],
  ];
  for (const [value, expected] of rhythms) {
    it(`repeat «${value}»: se normaliza a «${expected}» y se guarda repitiendo`, async () => {
      const out = await handlers()["create_reminder"]({
        text: "tomar la pastilla",
        at: future(),
        repeat: value,
      });
      expect(out).not.toMatch(/^Error/);
      const all = await listReminders(10);
      expect(all).toHaveLength(1);
      expect(all[0].repeat).toBe(expected);
    });
  }

  it("un repeat ininteligible se guarda sin repetición y la respuesta lo dice", async () => {
    const out = await handlers()["create_reminder"]({
      text: "regar las plantas",
      at: future(),
      repeat: "fortnightly",
    });
    expect(out).not.toMatch(/^Error/);
    expect(out).toContain("fortnightly");
    expect(out).toMatch(/sin repetición/);
    const all = await listReminders(10);
    expect(all).toHaveLength(1);
    expect(all[0].repeat ?? null).toBeNull();
  });

  it("un ritmo sin fecha ya no pierde el recordatorio: se guarda único y lo dice", async () => {
    const out = await handlers()["create_reminder"]({
      text: "tomar la pastilla",
      repeat: "daily",
    });
    expect(out).not.toMatch(/^Error/);
    expect(out).toMatch(/sin repetición/);
    const all = await listReminders(10);
    expect(all).toHaveLength(1);
    expect(all[0].repeat ?? null).toBeNull();
  });

  it("control: los cuatro valores exactos siguen guardando su ritmo", async () => {
    for (const value of ["day", "week", "month", "year"] as const) {
      await handlers()["create_reminder"]({ text: `aviso ${value}`, at: future(), repeat: value });
    }
    const all = await listReminders(10);
    expect(all.map((r) => r.repeat).sort()).toEqual(["day", "month", "week", "year"]);
  });
});

describe("0.1.133 hallazgo 3 · normalizeReminderRepeat dirime en las tres lenguas", () => {
  const cases: Array<[string, unknown]> = [
    ["day", { kind: "repeat", repeat: "day" }],
    ["DAILY", { kind: "repeat", repeat: "day" }],
    ["every day", { kind: "repeat", repeat: "day" }],
    ["cada día", { kind: "repeat", repeat: "day" }],
    ["cada dia", { kind: "repeat", repeat: "day" }],
    ["todo dia", { kind: "repeat", repeat: "day" }],
    ["cada semana", { kind: "repeat", repeat: "week" }],
    ["toda semana", { kind: "repeat", repeat: "week" }],
    ["cada mes", { kind: "repeat", repeat: "month" }],
    ["todo mês", { kind: "repeat", repeat: "month" }],
    ["cada año", { kind: "repeat", repeat: "year" }],
    ["cada ano", { kind: "repeat", repeat: "year" }],
    ["diariamente", { kind: "repeat", repeat: "day" }],
    ["semanalmente", { kind: "repeat", repeat: "week" }],
    ["mensualmente", { kind: "repeat", repeat: "month" }],
    ["mensalmente", { kind: "repeat", repeat: "month" }],
    ["anualmente", { kind: "repeat", repeat: "year" }],
    ["none", { kind: "none" }],
    ["null", { kind: "none" }],
    ["no", { kind: "none" }],
    ["once", { kind: "none" }],
    ["nunca", { kind: "none" }],
    ["nenhuma", { kind: "none" }],
    ["não", { kind: "none" }],
    ["", { kind: "none" }],
    ["hourly", { kind: "invalid" }],
    ["fortnightly", { kind: "invalid" }],
    ["cuando pueda", { kind: "invalid" }],
  ];
  for (const [raw, expected] of cases) {
    it(`«${raw}» → ${JSON.stringify(expected)}`, () => {
      expect(normalizeReminderRepeat(raw)).toEqual(expected);
    });
  }
});
