/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2,
 * sospecha S-E1 resuelta en el barrido pre-versión:
 *
 * La vía del modelo para crear recordatorios perdía la
 * repetición: el esquema de create_reminder solo declaraba
 * text y at, y el handler guardaba con saveReminder({ text,
 * dueAt }) sin repeat ni programarlo como repetido. Si una
 * frase de repetición escapaba al enrutador determinista y la
 * resolvía el modelo, «cada día» nacía como aviso único y
 * nadie lo sabía. Contra el almacén REAL (driver falso,
 * patrón de handlers.t11.test.ts).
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

describe("0.1.132 S-E1 · create_reminder por la vía del modelo conserva la repetición", () => {
  it("el esquema declara el parámetro repeat (si no, el modelo no puede ni pedirlo)", () => {
    const tool = LOCAL_TOOLS.find((t) => t.name === "create_reminder");
    expect(tool?.parameters.repeat).toBeDefined();
    expect(tool?.parameters.repeat?.required).toBeFalsy();
  });

  it("repeat week: se guarda como repetido y la confirmación lo dice", async () => {
    const out = await handlers()["create_reminder"]({
      text: "regar las plantas",
      at: future(),
      repeat: "week",
    });
    const all = await listReminders(10);
    expect(all).toHaveLength(1);
    expect(all[0].repeat).toBe("week");
    expect(out).toMatch(/cada semana|every week|toda semana/i);
  });

  it("repeat day: se guarda como diario", async () => {
    await handlers()["create_reminder"]({ text: "tomar la pastilla", at: future(), repeat: "day" });
    const all = await listReminders(10);
    expect(all[0].repeat).toBe("day");
  });

  it("un repeat imposible ya no pierde el recordatorio (0.1.133, hallazgo 3): se guarda sin repetición y la respuesta lo dice", async () => {
    // La auditoría de Claude a la 0.1.132 dirimió contra la
    // forma anterior de este test (error y no guardar nada):
    // con esa forma, los valores que los modelos pequeños
    // emiten de verdad («none», «daily», «every day»…)
    // perdían el recordatorio entero. La disciplina nueva:
    // el recordatorio se guarda siempre que se pueda; la
    // repetición que no se entiende cae y se dice.
    const out = await handlers()["create_reminder"]({
      text: "regar las plantas",
      at: future(),
      repeat: "hourly",
    });
    expect(out).not.toMatch(/^Error/);
    expect(out).toMatch(/sin repetición|without repetition|sem repetição/i);
    const all = await listReminders(10);
    expect(all).toHaveLength(1);
    expect(all[0].repeat ?? null).toBeNull();
  });

  it("control: sin repeat se guarda único, como siempre", async () => {
    await handlers()["create_reminder"]({ text: "llamar a mamá", at: future() });
    const all = await listReminders(10);
    expect(all).toHaveLength(1);
    expect(all[0].repeat ?? null).toBeNull();
  });
});

describe("auditoría 2026-12-15 (MF12): deshacer un recordatorio repetido no borra el original", () => {
  it("la segunda petición idéntica no deja «deshacer» apuntando al original", async () => {
    const { actionLog } = await import("../actionLog");
    const at = future();
    await handlers()["create_reminder"]({ text: "llamar al banco", at });
    actionLog.record("create_reminder", "executed");
    const first = actionLog.list()[0];
    expect(first?.undo).toBeDefined();
    await handlers()["create_reminder"]({ text: "llamar al banco", at });
    actionLog.record("create_reminder", "executed");
    const second = actionLog.list()[0];
    expect(second?.undo).toBeUndefined();
    expect(await listReminders(10)).toHaveLength(1);
  });
});
