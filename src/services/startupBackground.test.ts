/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * startupBackground.test.ts — CM-2 (auditoría completa 2026-12-06).
 *
 * Los dos arranques en segundo plano de App.tsx ya no tragan fallos:
 * la persistencia del registro de acciones se reintenta una vez y, si
 * sigue fallando, queda marcada y registrada en el diagnóstico local;
 * la carga de herramientas deshabilitadas registra su fallo y conserva
 * el arranque con todas activas.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  getActionLogPersistenceState,
  loadDisabledToolsWithDiagnostic,
  resetActionLogPersistenceStateForTests,
  startActionLogPersistenceWithRetry,
} from "./startupBackground";

beforeEach(() => {
  resetActionLogPersistenceStateForTests();
});

describe("CM-2: persistencia del registro de acciones", () => {
  it("arranca a la primera y marca el estado como started, sin avisos", async () => {
    const warn = vi.fn();
    const load = vi.fn(async () => {});
    await expect(startActionLogPersistenceWithRetry(load, warn)).resolves.toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
    expect(getActionLogPersistenceState()).toBe("started");
  });

  it("un fallo transitorio se reintenta y arranca, dejando el primer fallo en el diagnóstico", async () => {
    const warn = vi.fn();
    const load = vi
      .fn<() => Promise<void>>()
      .mockRejectedValueOnce(new Error("db aún no lista"))
      .mockResolvedValueOnce(undefined);
    await expect(startActionLogPersistenceWithRetry(load, warn)).resolves.toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toContain("db aún no lista");
    expect(getActionLogPersistenceState()).toBe("started");
  });

  it("si el reintento también falla, no lanza: marca failed y registra los dos fallos", async () => {
    const warn = vi.fn();
    const load = vi.fn(async () => {
      throw new Error("sin base");
    });
    await expect(startActionLogPersistenceWithRetry(load, warn)).resolves.toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(getActionLogPersistenceState()).toBe("failed");
  });
});

describe("CM-2: herramientas deshabilitadas", () => {
  it("aplica los nombres leídos de los ajustes", async () => {
    const warn = vi.fn();
    const apply = vi.fn();
    await expect(
      loadDisabledToolsWithDiagnostic(async () => ["delete_note"], apply, warn),
    ).resolves.toBe(true);
    expect(apply).toHaveBeenCalledWith(["delete_note"]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("si los ajustes no se leen, registra el fallo y no aplica nada (todas activas)", async () => {
    const warn = vi.fn();
    const apply = vi.fn();
    await expect(
      loadDisabledToolsWithDiagnostic(
        async () => {
          throw new Error("settings corruptos");
        },
        apply,
        warn,
      ),
    ).resolves.toBe(false);
    expect(apply).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][1]).toContain("settings corruptos");
  });
});

describe("CM-2: cableado en App.tsx", () => {
  const appSrc = fs.readFileSync(path.resolve(__dirname, "..", "..", "App.tsx"), "utf-8");

  it("finishStartup usa los ayudantes con diagnóstico, sin catches vacíos en esos dos arranques", () => {
    expect(appSrc).toContain("startActionLogPersistenceWithRetry(");
    expect(appSrc).toContain("loadDisabledToolsWithDiagnostic(");
    const start = appSrc.indexOf("const finishStartup = async () => {");
    const end = appSrc.indexOf("runStartupRoutines();", start);
    const body = appSrc.slice(start, end);
    expect(body).not.toContain(".catch(() => {})");
  });
});
