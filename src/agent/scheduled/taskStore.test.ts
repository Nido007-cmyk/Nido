/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * taskStore.test.ts — H-M1: la persistencia de tareas programadas
 * ejecutada de verdad.
 *
 * Hasta aquí el store solo existía como mock en las suites que lo
 * consumen (scheduledComposition, startupMigration): su SQL no lo
 * corría nadie. Esta batería importa el store REAL contra el
 * DatabaseManager REAL, abierto sobre un fichero SQLite real
 * (node:sqlite) con el driver de pruebas de la casa: el DDL, las
 * migraciones y cada consulta corren de verdad. getDueTasks recibe
 * el reloj como argumento: los casos pasan un `now` fijo, sin
 * temporizadores falsos.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

(globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;

vi.mock("../../privacy/keyManager", async () => {
  const { fakeKeyManagerModule } = await import(
    "../../security/secureDbTestHarness"
  );
  return fakeKeyManagerModule();
});

import { setSecureDbTestDriver } from "../../security/secureDatabase";
import {
  makeFakeFsDriver,
  makeNodeSqliteHandle,
} from "../../security/secureDbTestHarness";
import { closeDatabase, getDatabase } from "../../security/databaseManager";
import {
  saveTask,
  getTask,
  listTasks,
  getDueTasks,
  deleteTask,
  recordTaskRun,
  getTaskRuns,
  updateTaskAfterRun,
} from "./taskStore";
import type { ScheduledTask, TaskRunResult } from "./scheduledTasks";

const NOW = 1_700_000_000_000;

let dir: string;
let dbFile: string;

beforeEach(async () => {
  await closeDatabase().catch(() => {});
  dir = mkdtempSync(join(tmpdir(), "nido-hm1-taskstore-"));
  dbFile = join(dir, "nido_memory.db");
  const files = new Map<string, string>();
  setSecureDbTestDriver(
    makeFakeFsDriver({
      files,
      // foreignKeysOff: paridad con el teléfono, que nunca activa las
      // FK. Sin esto, node:sqlite haría el borrado en cascada de
      // scheduled_task_runs por la FK y el caso 8 no podría fijar que
      // es el DELETE explícito de deleteTask el que cobra las dos
      // tablas (la mordida M5 quedaría tapada por el arnés).
      makeHandle: () =>
        makeNodeSqliteHandle(dbFile, { transactional: true, foreignKeysOff: true }),
      onOpen: (path, fs) => {
        if (path.endsWith(".db")) fs.set(`${path}.sqlcipher`, "marker");
      },
    }),
  );
});

afterEach(async () => {
  await closeDatabase().catch(() => {});
  setSecureDbTestDriver(null);
  rmSync(dir, { recursive: true, force: true });
});

function task(over: Partial<ScheduledTask> = {}): ScheduledTask {
  return {
    id: "t1",
    name: "Resumen matutino",
    schedule: "0 7 * * *",
    instruction: "Resume las notas de ayer",
    enabled: true,
    createdAt: NOW - 86_400_000,
    lastRunAt: null,
    nextRunAt: NOW + 3_600_000,
    allowedTools: ["read_notes", "write_notes"],
    notifyOnComplete: false,
    ...over,
  };
}

function run(over: Partial<TaskRunResult> = {}): TaskRunResult {
  return {
    taskId: "t1",
    startedAt: NOW - 60_000,
    completedAt: NOW - 59_000,
    success: true,
    summary: "Hecho",
    toolsUsed: ["read_notes"],
    policyDecisions: 0,
    ...over,
  };
}

describe("taskStore · persistencia real", () => {
  it("1 · roundtrip entero: lo guardado vuelve campo a campo", async () => {
    const t = task();
    await saveTask(t);
    const got = await getTask(t.id);
    expect(got).toEqual(t);
    expect(Array.isArray(got?.allowedTools)).toBe(true);
    expect(typeof got?.enabled).toBe("boolean");
    expect(typeof got?.notifyOnComplete).toBe("boolean");
  });

  it("2 · upsert: el mismo id se reemplaza, no se duplica", async () => {
    await saveTask(task());
    await saveTask(
      task({ instruction: "Otra instrucción", nextRunAt: NOW + 7_200_000 }),
    );
    const got = await getTask("t1");
    expect(got?.instruction).toBe("Otra instrucción");
    expect(got?.nextRunAt).toBe(NOW + 7_200_000);
    expect(await listTasks()).toHaveLength(1);
  });

  it("3 · la puerta de getDueTasks: solo la vencida y habilitada", async () => {
    await saveTask(task({ id: "vencida", nextRunAt: NOW - 1 }));
    await saveTask(task({ id: "apagada", enabled: false, nextRunAt: NOW - 1 }));
    await saveTask(task({ id: "futura", nextRunAt: NOW + 60_000 }));
    await saveTask(task({ id: "sin-fecha", nextRunAt: null }));
    const due = await getDueTasks(NOW);
    expect(due.map((t) => t.id)).toEqual(["vencida"]);
  });

  it("4 · borde inclusivo: nextRunAt === now SÍ vence", async () => {
    await saveTask(task({ nextRunAt: NOW }));
    const due = await getDueTasks(NOW);
    expect(due.map((t) => t.id)).toEqual(["t1"]);
  });

  it("5 · orden ascendente por nextRunAt; en listTasks la nula va al final", async () => {
    await saveTask(task({ id: "tarde", nextRunAt: NOW - 1_000 }));
    await saveTask(task({ id: "pronto", nextRunAt: NOW - 5_000 }));
    await saveTask(task({ id: "sin-fecha", nextRunAt: null }));
    expect((await getDueTasks(NOW)).map((t) => t.id)).toEqual([
      "pronto",
      "tarde",
    ]);
    expect((await listTasks()).map((t) => t.id)).toEqual([
      "pronto",
      "tarde",
      "sin-fecha",
    ]);
  });

  it("6 · updateTaskAfterRun mueve lastRunAt y nextRunAt a su columna", async () => {
    await saveTask(task({ nextRunAt: NOW - 1 }));
    await updateTaskAfterRun("t1", NOW, NOW + 86_400_000);
    let got = await getTask("t1");
    expect(got?.lastRunAt).toBe(NOW);
    expect(got?.nextRunAt).toBe(NOW + 86_400_000);
    await updateTaskAfterRun("t1", NOW + 86_400_000, null);
    got = await getTask("t1");
    expect(got?.lastRunAt).toBe(NOW + 86_400_000);
    expect(got?.nextRunAt).toBeNull();
    expect(await getDueTasks(Number.MAX_SAFE_INTEGER)).toEqual([]);
  });

  it("7 · historial: la más reciente primero, tipos fieles, límite aplicado", async () => {
    await saveTask(task());
    await recordTaskRun(run({ startedAt: NOW - 120_000, summary: "Primera" }));
    await recordTaskRun(
      run({
        startedAt: NOW - 60_000,
        summary: "Segunda",
        success: false,
        error: "sin red",
        toolsUsed: ["read_notes", "write_notes"],
      }),
    );
    const runs = await getTaskRuns("t1");
    expect(runs).toHaveLength(2);
    expect(runs[0].summary).toBe("Segunda");
    expect(runs[0].success).toBe(false);
    expect(runs[0].error).toBe("sin red");
    expect(runs[0].toolsUsed).toEqual(["read_notes", "write_notes"]);
    expect(runs[1].summary).toBe("Primera");
    expect(runs[1].success).toBe(true);
    expect(runs[1].error).toBeUndefined();
    const soloUltima = await getTaskRuns("t1", 1);
    expect(soloUltima).toHaveLength(1);
    expect(soloUltima[0].summary).toBe("Segunda");
  });

  it("8 · deleteTask cobra las dos tablas: tarea e historial", async () => {
    await saveTask(task());
    await recordTaskRun(run());
    await recordTaskRun(run({ startedAt: NOW - 30_000 }));
    await deleteTask("t1");
    expect(await getTask("t1")).toBeNull();
    expect(await getTaskRuns("t1")).toEqual([]);
  });

  it("9 · allowed_tools corrupto en la fila: no lanza y cae a []", async () => {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO scheduled_tasks
        (id, name, schedule, instruction, enabled, created_at, last_run_at,
         next_run_at, allowed_tools, notify_on_complete)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        "corrupta",
        "X",
        "0 7 * * *",
        "Y",
        1,
        NOW - 1_000,
        null,
        NOW + 1_000,
        "{invalid json",
        0,
      ],
    );
    const got = await getTask("corrupta");
    expect(got?.allowedTools).toEqual([]);
    const lista = await listTasks();
    expect(lista.find((t) => t.id === "corrupta")?.allowedTools).toEqual([]);
  });

  it("10 · tools_used corrupto en la corrida: no lanza y cae a []", async () => {
    await saveTask(task());
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO scheduled_task_runs
        (task_id, started_at, completed_at, success, summary, tools_used,
         policy_decisions, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ["t1", NOW - 10_000, NOW - 9_000, 1, "Cruda", "{invalid json", 0, null],
    );
    const runs = await getTaskRuns("t1");
    expect(runs).toHaveLength(1);
    expect(runs[0].toolsUsed).toEqual([]);
  });
});
