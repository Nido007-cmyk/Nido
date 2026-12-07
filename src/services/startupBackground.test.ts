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
  getActionLogSaveFailures,
  loadDisabledToolsWithDiagnostic,
  reportActionLogSaveFailure,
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
    const markUnreadable = vi.fn();
    await expect(
      loadDisabledToolsWithDiagnostic(async () => ["delete_note"], apply, markUnreadable, warn),
    ).resolves.toBe(true);
    expect(apply).toHaveBeenCalledWith(["delete_note"]);
    expect(markUnreadable).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it("H-10: si los ajustes no se leen ni al reintentar, falla cerrado y lo deja en el diagnóstico", async () => {
    const warn = vi.fn();
    const apply = vi.fn();
    const markUnreadable = vi.fn();
    const load = vi.fn(async (): Promise<string[]> => {
      throw new Error("settings corruptos");
    });
    await expect(loadDisabledToolsWithDiagnostic(load, apply, markUnreadable, warn)).resolves.toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
    expect(apply).not.toHaveBeenCalled();
    expect(markUnreadable).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(2);
    expect(warn.mock.calls[1][0]).toContain("todas quedan apagadas");
    expect(warn.mock.calls[1][1]).toContain("settings corruptos");
  });

  it("H-10: un fallo transitorio se reintenta y aplica la lista, sin fallar cerrado", async () => {
    const warn = vi.fn();
    const apply = vi.fn();
    const markUnreadable = vi.fn();
    const load = vi
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(new Error("aún no listo"))
      .mockResolvedValueOnce(["send_sms"]);
    await expect(loadDisabledToolsWithDiagnostic(load, apply, markUnreadable, warn)).resolves.toBe(true);
    expect(apply).toHaveBeenCalledWith(["send_sms"]);
    expect(markUnreadable).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

});

describe("auditoría 0.1.138 (H-06): los fallos al GUARDAR el registro ya no se tragan", () => {
  it("cada fallo cuenta y marca failed; el diagnóstico avisa una vez por sesión, sin datos del usuario", async () => {
    await startActionLogPersistenceWithRetry(async () => {});
    expect(getActionLogPersistenceState()).toBe("started");
    const warn = vi.fn();
    reportActionLogSaveFailure(new Error("database is locked"), warn);
    reportActionLogSaveFailure(new Error("database is locked"), warn);
    expect(getActionLogSaveFailures()).toBe(2);
    expect(getActionLogPersistenceState()).toBe("failed");
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![1]).toBe("database is locked");
  });

  it("el sumidero de actionLogStore informa el fallo en vez de un catch vacío", () => {
    const store = fs.readFileSync(path.resolve(__dirname, "..", "agent", "actionLogStore.ts"), "utf-8");
    expect(store).toContain("appendAction(entry).catch((e) => reportActionLogSaveFailure(e));");
    expect(store).not.toContain("appendAction(entry).catch(() => {})");
  });
});

describe("auditoría 0.1.138 (H-09): apply asíncrono", () => {
  it("si apply falla de forma asíncrona, cuenta como fallo (false) y queda en el diagnóstico", async () => {
    const warn = vi.fn();
    const markUnreadable = vi.fn();
    const ok = await loadDisabledToolsWithDiagnostic(
      async () => ["sms"],
      async () => {
        throw new Error("import falló");
      },
      markUnreadable,
      warn,
    );
    expect(ok).toBe(false);
    // Primer fallo + fallo del reintento; H-10: termina fallando cerrado.
    expect(warn).toHaveBeenCalledTimes(2);
    expect(markUnreadable).toHaveBeenCalledTimes(1);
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
    // H-09: los dos arranques capturan también el fallo de su propio import.
    expect(body).toContain('console.warn("[startup] registro de acciones:"');
    expect(body).toContain('console.warn("[startup] herramientas deshabilitadas:"');
    // H-10: el arranque pasa el cierre por fallo de lectura.
    expect(body).toContain("markToolPermissionsUnreadable();");
  });
});
