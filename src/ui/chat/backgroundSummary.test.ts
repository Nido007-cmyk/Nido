/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// En la tablet emulada, desde la séptima pregunta de un chat la guía pedida en
// Emergencia se quedaba escrita en la caja más de un minuto: el envío esperaba a que
// NIDO terminara de resumir la conversación (2026-12-23).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BackgroundSummary, QUIET_MS } from "./backgroundSummary";

/** Un modelo que solo suelta al acabar lo que tiene a medias, y al que parar antes de empezar no le hace nada. */
class FakeModel {
  working = false;
  stops = 0;
  private asked = false;
  constructor(private readonly batchMs: number, private readonly startMs = 0) {}
  stop = async () => {
    this.stops++;
    if (this.working) this.asked = true;
  };
  async generate(batches: number): Promise<void> {
    await new Promise((r) => setTimeout(r, this.startMs));
    this.working = true;
    this.asked = false;
    for (let i = 0; i < batches && !this.asked; i++) await new Promise((r) => setTimeout(r, this.batchMs));
    this.working = false;
  }
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
/** Cuánto tarda una promesa, en el reloj de mentira. */
const time = async (p: Promise<unknown>, step = 50) => {
  let over = false;
  void p.then(() => (over = true));
  let ms = 0;
  while (!over && ms < 600_000) {
    await pass(step);
    ms += step;
  }
  return ms;
};

describe("BackgroundSummary", () => {
  it("no empieza hasta que pasa un rato sin preguntas", async () => {
    const model = new FakeModel(1000);
    const summary = new BackgroundSummary(model.stop);
    summary.start(() => model.generate(3));
    await pass(QUIET_MS - 100);
    expect(model.working).toBe(false);
    await pass(200);
    expect(model.working).toBe(true);
  });

  it("preguntando antes, ni empieza ni se espera nada", async () => {
    const model = new FakeModel(1000);
    const summary = new BackgroundSummary(model.stop);
    const work = vi.fn(() => model.generate(3));
    summary.start(work);
    await pass(5000);
    summary.drop();
    expect(await time(summary.free(), 1)).toBeLessThanOrEqual(1);
    await pass(QUIET_MS * 3);
    expect(work).not.toHaveBeenCalled();
  });

  it("con la app fuera de la vista o el modelo descargado, tampoco", async () => {
    const model = new FakeModel(1000);
    let can = false;
    const summary = new BackgroundSummary(model.stop, () => can);
    const work = vi.fn(() => model.generate(3));
    summary.start(work);
    await pass(QUIET_MS + 1000);
    expect(work).not.toHaveBeenCalled();
    can = true;
    summary.start(work);
    await pass(QUIET_MS + 1000);
    expect(work).toHaveBeenCalledTimes(1);
  });

  it("quien va a usar el modelo espera a que suelte lo que tiene a medias, no al resumen entero", async () => {
    for (const startMs of [0, 700]) {
      const model = new FakeModel(4000, startMs);
      const summary = new BackgroundSummary(model.stop);
      let steps = 0;
      summary.start(async (alive) => {
        for (let i = 0; i < 5 && alive(); i++) {
          await model.generate(20);
          if (alive()) steps++;
        }
      });
      await pass(QUIET_MS + 300);
      expect(await time(summary.free())).toBeLessThan(startMs + 4400);
      expect(model.working).toBe(false);
      expect(steps).toBe(0);
    }
  });

  it("el siguiente espera al que se cortó: nunca hay dos con el modelo", async () => {
    const model = new FakeModel(20_000);
    const summary = new BackgroundSummary(model.stop);
    let most = 0;
    let now = 0;
    const work = async () => {
      most = Math.max(most, ++now);
      await model.generate(3);
      now--;
    };
    summary.start(work);
    await pass(QUIET_MS + 100);
    summary.drop();
    summary.start(work);
    await pass(QUIET_MS * 10);
    expect(most).toBe(1);
    expect(now).toBe(0);
  });

  it("si falla, se avisa y el chat sigue", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const summary = new BackgroundSummary(async () => {
      throw new Error("motor");
    });
    summary.start(async () => {
      throw new Error("sin memoria");
    });
    await pass(QUIET_MS + 100);
    expect(await time(summary.free(), 1)).toBeLessThanOrEqual(1);
    expect(warn).toHaveBeenCalledWith("[chat] resumen en segundo plano:", "sin memoria");
    warn.mockRestore();
  });

  it("cada mensaje se resume una vez, y de otra conversación no se da nada por hecho", () => {
    const summary = new BackgroundSummary(async () => {});
    const talk = ["a", "b", "c", "d"].map((id) => ({ id }));
    expect(summary.pending("uno", talk.slice(0, 2))).toHaveLength(2);
    summary.keep("uno", "b");
    expect(summary.pending("uno", talk).map((m) => m.id)).toEqual(["c", "d"]);
    summary.keep("uno", "d");
    expect(summary.pending("uno", talk)).toEqual([]);
    expect(summary.pending("dos", talk)).toHaveLength(4);
    // Si ese mensaje ya no está a la vista, se empieza por lo que hay.
    summary.keep("uno", "borrado");
    expect(summary.pending("uno", talk)).toHaveLength(4);
  });
});

describe("el envío (chatSend.ts)", () => {
  const src = readFileSync(join(__dirname, "chatSend.ts"), "utf8");
  const body = src.slice(src.indexOf("export async function runChatSend("));

  it("corta el resumen sin esperarlo, y la pregunta se ve antes de esperar a nada nativo", () => {
    const shown = body.indexOf("setMessages((prev) => [...prev, userMsg,");
    expect(body.indexOf("background.drop();")).toBeLessThan(shown);
    expect(body.indexOf("background.drop();")).toBeGreaterThan(0);
    const inTurn = body.slice(body.indexOf("background.drop();"), shown);
    expect(inTurn).not.toContain("background.free()");
  });

  it("la guía de un botón de Emergencia no espera; todo lo que usa el modelo o el buscador, sí", () => {
    const forced = body.indexOf("await answerFromGuideKey(");
    expect(body.indexOf("if (!forcedGuide) await background.free();")).toBeGreaterThan(forced);
    expect(body.indexOf("if (!forcedGuide) await background.free();")).toBeLessThan(body.indexOf("await answerFromGuide(query"));
    expect(body).toMatch(/const requireChatModel = async \(\): Promise<void> => \{\s*await background.free\(\);/);
    const photo = body.indexOf("await askAboutPhoto(");
    expect(body.lastIndexOf("await background.free();", photo)).toBeGreaterThan(body.indexOf('import("../../vision/photoQuestion")', photo - 400));
    // El modelo solo se llama desde aquí, y siempre después de pedirlo.
    for (const call of ["await runDeepResearch(", "await runAdaptiveChat(", "await llamaEngine.generate(genInput)"]) {
      const at = body.indexOf(call);
      expect(at, call).toBeGreaterThan(0);
      expect(body.lastIndexOf("await requireChatModel();", at), call).toBeGreaterThan(0);
    }
  });
});
