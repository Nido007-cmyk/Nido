/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * learnedSkillStore.test.ts — H-M4: la persistencia de skills
 * aprendidas ejecutada de verdad.
 *
 * El store no tenía ni una sola prueba: ni el roundtrip, ni la
 * insensibilidad a mayúsculas, ni la cláusula del upsert que
 * conserva learned_at y learned_from (la historia de una skill
 * no se reescribe al refrescarla). La batería corre el store
 * real contra el DatabaseManager real sobre SQLite real, con
 * el mismo arnés de la batería de taskStore (los dos stores
 * comparten base y manager).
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
  saveLearnedSkill,
  getLearnedSkill,
  listLearnedSkills,
  deleteLearnedSkill,
  recordSkillUse,
} from "./learnedSkillStore";
import type { LearnedSkill } from "./learned";

let dir: string;
let dbFile: string;

beforeEach(async () => {
  await closeDatabase().catch(() => {});
  dir = mkdtempSync(join(tmpdir(), "nido-hm4-skills-"));
  dbFile = join(dir, "nido_memory.db");
  const files = new Map<string, string>();
  setSecureDbTestDriver(
    makeFakeFsDriver({
      files,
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

function skill(over: Partial<LearnedSkill> = {}): LearnedSkill {
  return {
    name: "Resumen",
    description: "Resume textos largos",
    instructions: "Lee y condensa en tres frases",
    learnedAt: 1_700_000_000_000,
    useCount: 0,
    totalUses: 0,
    learnedFrom: "chat",
    refinements: ["a", "b"],
    ...over,
  };
}

describe("learnedSkillStore · persistencia real", () => {
  it("1 · roundtrip entero en los ocho campos", async () => {
    const s = skill({ useCount: 2, totalUses: 3 });
    await saveLearnedSkill(s);
    expect(await getLearnedSkill(s.name)).toEqual(s);
  });

  it("2 · insensible a mayúsculas; la inexistente es null", async () => {
    await saveLearnedSkill(skill());
    expect((await getLearnedSkill("resumen"))?.name).toBe("Resumen");
    expect((await getLearnedSkill("RESUMEN"))?.name).toBe("Resumen");
    expect(await getLearnedSkill("inexistente")).toBeNull();
  });

  it("3 · el upsert NO pisa learned_at ni learned_from; el resto sí se refresca", async () => {
    await saveLearnedSkill(skill());
    await saveLearnedSkill(
      skill({
        description: "Descripción nueva",
        learnedAt: 1_800_000_000_000,
        learnedFrom: "otra cosa",
        useCount: 7,
        totalUses: 9,
      }),
    );
    const got = await getLearnedSkill("Resumen");
    expect(got?.learnedAt).toBe(1_700_000_000_000);
    expect(got?.learnedFrom).toBe("chat");
    expect(got?.description).toBe("Descripción nueva");
    expect(got?.useCount).toBe(7);
    expect(got?.totalUses).toBe(9);
  });

  it("4 · orden: use_count DESC y, a igual uso, learned_at DESC", async () => {
    await saveLearnedSkill(skill({ name: "poco", useCount: 2, learnedAt: 300 }));
    await saveLearnedSkill(skill({ name: "mucho", useCount: 5, learnedAt: 100 }));
    await saveLearnedSkill(skill({ name: "empate-viejo", useCount: 5, learnedAt: 50 }));
    const names = (await listLearnedSkills()).map((s) => s.name);
    expect(names).toEqual(["mucho", "empate-viejo", "poco"]);
  });

  it("5 · recordSkillUse: el éxito suma a los dos contadores; el fallo, solo al total", async () => {
    await saveLearnedSkill(skill({ useCount: 3, totalUses: 4 }));
    await recordSkillUse("Resumen", true);
    let got = await getLearnedSkill("Resumen");
    expect(got?.useCount).toBe(4);
    expect(got?.totalUses).toBe(5);
    await recordSkillUse("resumen", false);
    got = await getLearnedSkill("Resumen");
    expect(got?.useCount).toBe(4);
    expect(got?.totalUses).toBe(6);
    await recordSkillUse("inexistente", true);
    expect(await getLearnedSkill("inexistente")).toBeNull();
  });

  it("6 · deleteLearnedSkill con otra capitalización borra", async () => {
    await saveLearnedSkill(skill());
    await deleteLearnedSkill("RESUMEN");
    expect(await getLearnedSkill("Resumen")).toBeNull();
  });

  it("7 · refinements corrupto en la fila: no lanza y cae a []", async () => {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO learned_skills
        (name, description, instructions, learned_at, use_count, total_uses,
         learned_from, refinements)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ["Corrupta", "d", "i", 1_700_000_000_000, 0, 0, "chat", "{invalid json"],
    );
    expect((await getLearnedSkill("Corrupta"))?.refinements).toEqual([]);
    const lista = await listLearnedSkills();
    expect(lista.find((s) => s.name === "Corrupta")?.refinements).toEqual([]);
  });
});
