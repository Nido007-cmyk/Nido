/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Auditoría profesional 2026-12-15 (MF1, MF8): la revisión de tareas del chat. */
import { describe, expect, it, vi } from "vitest";
import { runScheduledCheck, type ScheduledCheckDeps } from "./scheduledCheck";
import { at } from "../../testing/at";

function deps(over: Partial<ScheduledCheckDeps> = {}) {
  const log: string[] = [];
  let held = false;
  const d: ScheduledCheckDeps = {
    isGenerating: () => false,
    tryAcquire: () => (held ? false : (held = true)),
    release: () => {
      held = false;
      log.push("release");
    },
    hasDueTasks: async () => true,
    ensureModel: async () => {
      log.push("ensure");
      return true;
    },
    setBusy: (b) => log.push(`busy:${b}`),
    setAbortController: (c) => log.push(c ? "ctrl" : "ctrl:null"),
    clearStopping: () => log.push("clearStopping"),
    run: async () => {
      log.push("run");
    },
    ...over,
  };
  return { d, log, isHeld: () => held };
}

describe("runScheduledCheck", () => {
  it("MF1: carga el modelo cuando hay tareas vencidas y no estaba residente", async () => {
    const { d, log } = deps();
    expect(await runScheduledCheck(d)).toBe(true);
    expect(at(log, "ensure")).toBeLessThan(at(log, "run"));
  });

  it("sin tareas vencidas no carga el modelo", async () => {
    const ensure = vi.fn(async () => true);
    const { d, log } = deps({ hasDueTasks: async () => false, ensureModel: ensure });
    expect(await runScheduledCheck(d)).toBe(false);
    expect(ensure).not.toHaveBeenCalled();
    expect(log).toEqual(["release"]);
  });

  it("si el modelo no cabe, no corre y suelta el candado", async () => {
    const run = vi.fn(async () => {});
    const { d, isHeld } = deps({ ensureModel: async () => false, run });
    expect(await runScheduledCheck(d)).toBe(false);
    expect(run).not.toHaveBeenCalled();
    expect(isHeld()).toBe(false);
  });

  it("MF8: limpia la marca de parada y el controlador también si la pasada falla", async () => {
    const { d, log, isHeld } = deps({
      run: async () => {
        throw new Error("x");
      },
    });
    expect(await runScheduledCheck(d)).toBe(false);
    expect(log).toContain("clearStopping");
    expect(log).toContain("busy:false");
    expect(log).toContain("ctrl:null");
    expect(isHeld()).toBe(false);
  });

  it("MF8: la señal que recibe la pasada es la que publica para el botón de parar", async () => {
    let published: AbortController | null = null;
    let seen: AbortSignal | null = null;
    const { d } = deps({
      setAbortController: (c) => {
        if (c) published = c;
      },
      run: async (signal) => {
        seen = signal;
        published!.abort();
      },
    });
    await runScheduledCheck(d);
    expect(seen!.aborted).toBe(true);
  });

  it("no corre si el chat está generando ni si el candado está tomado", async () => {
    const run = vi.fn(async () => {});
    expect(await runScheduledCheck(deps({ isGenerating: () => true, run }).d)).toBe(false);
    expect(await runScheduledCheck(deps({ tryAcquire: () => false, run }).d)).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
