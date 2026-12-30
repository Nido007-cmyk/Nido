/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Prewarm, PREWARM_MAX_WAIT_MS, PREWARM_PAUSE_MS, type PrewarmDeps } from "./prewarm";

const KEY = () => "conversación|modelo|0";
const Q = "¿Qué es un agujero negro?";

describe("prepararse mientras se escribe", () => {
  let deps: { [K in keyof PrewarmDeps]: ReturnType<typeof vi.fn> & PrewarmDeps[K] };
  beforeEach(() => {
    vi.useFakeTimers();
    deps = {
      allowed: vi.fn(() => true),
      worth: vi.fn(() => true),
      load: vi.fn(async () => true),
      read: vi.fn(async () => "done"),
    } as never;
  });
  afterEach(() => vi.useRealTimers());
  const pause = () => vi.advanceTimersByTimeAsync(PREWARM_PAUSE_MS + 10);

  it("espera a la pausa, no hace nada con dos letras y prepara una sola vez por conversación", async () => {
    const p = new Prewarm(deps);
    p.typing("Hola", KEY);
    await pause();
    expect(deps.load).not.toHaveBeenCalled();
    p.typing(Q.slice(0, 12), KEY);
    p.typing(Q.slice(0, 18), KEY);
    await pause();
    expect(deps.load).toHaveBeenCalledTimes(1);
    expect(deps.read).toHaveBeenCalledTimes(1);
    p.typing(Q, KEY);
    await pause();
    expect(deps.read).toHaveBeenCalledTimes(1);
    // Cambió la conversación, o el resumen usó el modelo: vuelve a leer.
    p.typing(Q, () => "otra");
    await pause();
    expect(deps.read).toHaveBeenCalledTimes(2);
    p.forget();
    p.typing(Q, () => "otra");
    await pause();
    expect(deps.read).toHaveBeenCalledTimes(3);
  });

  it("ni con el teléfono apurado ni para lo que no usa el modelo", async () => {
    const p = new Prewarm(deps);
    deps.allowed.mockReturnValue(false);
    p.typing(Q, KEY);
    await pause();
    deps.allowed.mockReturnValue(true);
    deps.worth.mockReturnValue(false);
    p.typing(Q, KEY);
    await pause();
    expect(deps.load).not.toHaveBeenCalled();
  });

  it("a quien escribe de corrido, sin pausas, también se le prepara", async () => {
    const p = new Prewarm(deps);
    for (let t = 0; t <= PREWARM_MAX_WAIT_MS; t += 100) {
      p.typing(Q + "x".repeat(t / 100), KEY);
      await vi.advanceTimersByTimeAsync(100);
    }
    expect(deps.read).toHaveBeenCalledTimes(1);
  });

  it("si la frase resulta ser de otro tipo, deja lo que leía y lee lo que toca, de uno en uno", async () => {
    const ends: (() => void)[] = [];
    const cuts: AbortSignal[] = [];
    deps.read.mockImplementation(((_d: string, s: AbortSignal) => {
      cuts.push(s);
      return new Promise((r) => ends.push(() => r("stopped")));
    }) as never);
    const p = new Prewarm(deps);
    p.typing("Escribe un algo", () => "pregunta");
    await pause();
    p.typing("Escribe un cuento", () => "cuento");
    await pause();
    expect(cuts[0]!.aborted).toBe(true);
    expect(deps.read).toHaveBeenCalledTimes(1);
    let free = false;
    ends[0]!();
    await vi.advanceTimersByTimeAsync(1);
    expect(deps.read).toHaveBeenCalledTimes(2);
    expect(cuts[1]!.aborted).toBe(false);
    p.drop();
    void p.free().then(() => (free = true));
    await vi.advanceTimersByTimeAsync(1);
    expect(free).toBe(false);
    ends[1]!();
    await vi.advanceTimersByTimeAsync(1);
    expect(free).toBe(true);
  });

  it("al enviar corta la lectura; quien necesita el motor espera solo al trozo en curso", async () => {
    let cut: AbortSignal | undefined;
    let end = () => {};
    deps.read.mockImplementation(((_d: string, s: AbortSignal) => {
      cut = s;
      return new Promise((r) => (end = () => r("stopped")));
    }) as never);
    const p = new Prewarm(deps);
    p.typing(Q, KEY);
    await pause();
    expect(cut!.aborted).toBe(false);
    p.drop();
    expect(cut!.aborted).toBe(true);
    let free = false;
    const waiting = p.free().then(() => (free = true));
    await Promise.resolve();
    expect(free).toBe(false);
    end();
    await waiting;
    expect(free).toBe(true);
  });

  it("no espera a una carga: el turno la aprovecha, y lo que venía detrás ya no se lee", async () => {
    let loaded = (_: boolean) => {};
    deps.load.mockImplementation((() => new Promise<boolean>((r) => (loaded = r))) as never);
    const p = new Prewarm(deps);
    p.typing(Q, KEY);
    await pause();
    p.drop();
    await p.free();
    loaded(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(deps.read).not.toHaveBeenCalled();
  });

  it("un fallo no sale de aquí y se puede volver a intentar", async () => {
    deps.load.mockRejectedValueOnce(new Error("no cabe"));
    const p = new Prewarm(deps);
    p.typing(Q, KEY);
    await pause();
    await p.free();
    p.typing(Q, KEY);
    await pause();
    expect(deps.read).toHaveBeenCalledTimes(1);
  });
});
