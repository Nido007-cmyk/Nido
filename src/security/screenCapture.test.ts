// 0.1.79: «Permitir capturas de pantalla» — apagado por defecto, y los secretos siempre protegidos.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createScreenCaptureController, initScreenCapture, screenCapture, windowShouldBeSecure } from "./screenCapture";

const h = vi.hoisted(() => ({ allowed: true, calls: [] as boolean[], answers: [] as Array<boolean | null> }));
vi.mock("nido-secure-dialog", () => ({
  setWindowSecure: async (secure: boolean) => {
    h.calls.push(secure);
    return h.answers.length > 0 ? h.answers.shift() : secure;
  },
}));
vi.mock("../models/settings", () => ({ getScreenCaptureAllowed: async () => h.allowed }));

function fakeBackend(result: "ok" | "unavailable" = "ok") {
  const calls: boolean[] = [];
  return {
    calls,
    backend: async (secure: boolean) => {
      calls.push(secure);
      return result === "ok" ? secure : null;
    },
  };
}

describe("capturas de pantalla", () => {
  it("regla: protegida salvo que esté permitido y no haya secretos a la vista", () => {
    expect(windowShouldBeSecure(false, 0)).toBe(true);
    expect(windowShouldBeSecure(true, 0)).toBe(false);
    expect(windowShouldBeSecure(true, 1)).toBe(true);
  });

  it("por defecto no toca nada: la ventana nace protegida", async () => {
    const f = fakeBackend();
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(false);
    expect(f.calls).toEqual([]);
    expect(c.applied()).toBe(true);
  });

  it("permitido: se quita; una pantalla con secretos la protege mientras está a la vista", async () => {
    const f = fakeBackend();
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(true);
    expect(c.applied()).toBe(false);
    const release = c.hold();
    await c.settled();
    expect(c.applied()).toBe(true);
    release();
    release(); // soltar dos veces no descuenta dos
    await c.settled();
    expect(c.applied()).toBe(false);
    expect(f.calls).toEqual([false, true, false]);
  });

  it("dos pantallas con secretos: hasta soltar la última sigue protegida", async () => {
    const f = fakeBackend();
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(true);
    const a = c.hold();
    const b = c.hold();
    a();
    await c.settled();
    expect(c.applied()).toBe(true);
    b();
    await c.settled();
    expect(c.applied()).toBe(false);
  });

  it("apagar otra vez (o borrar todo) vuelve a protegerla", async () => {
    const f = fakeBackend();
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(true);
    await c.setAllowed(false);
    expect(c.applied()).toBe(true);
  });

  it("sin módulo nativo: se da por protegida y se reintenta después", async () => {
    const f = fakeBackend("unavailable");
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(true);
    expect(c.applied()).toBe(true);
    await c.setAllowed(true);
    expect(f.calls).toEqual([false, false]);
  });

  it("la ventana es otra (letra más grande, otro idioma): se vuelve a pedir lo que toca", async () => {
    const f = fakeBackend();
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(true);
    await c.setAllowed(true); // sin recheck no se pide dos veces
    expect(f.calls).toEqual([false]);
    await c.recheck();
    expect(f.calls).toEqual([false, false]);
    expect(c.applied()).toBe(false);
  });

  it("la ventana es otra con un secreto a la vista: se protege, nunca se abre", async () => {
    const f = fakeBackend();
    const c = createScreenCaptureController(f.backend);
    await c.setAllowed(true);
    const again = c.recheck();
    const release = c.hold(); // llega mientras se está pidiendo
    await again;
    await c.settled();
    expect(f.calls.at(-1)).toBe(true);
    expect(c.applied()).toBe(true);
    f.calls.length = 0;
    await c.recheck();
    expect(f.calls).toEqual([true]);
    release();
  });

  it("si no se pudo proteger, no se da por hecho: se vuelve a pedir", async () => {
    let works = false;
    const calls: boolean[] = [];
    const c = createScreenCaptureController(async (secure) => {
      calls.push(secure);
      return works ? secure : null;
    });
    c.hold();
    await c.recheck();
    works = true;
    await c.setAllowed(true);
    expect(calls).toEqual([true, true]);
  });
});

describe("al montarse la app", () => {
  afterEach(() => {
    vi.useRealTimers();
    h.calls.length = 0;
    h.answers.length = 0;
  });

  it("permitidas: lo pide al abrir y otra vez si Android crea la pantalla de nuevo", async () => {
    h.allowed = true;
    await initScreenCapture();
    expect(h.calls.at(-1)).toBe(false);
    h.calls.length = 0;
    await initScreenCapture();
    expect(h.calls).toEqual([false]);
  });

  it("si la pantalla nueva aún no estaba lista, lo intenta una vez más", async () => {
    vi.useFakeTimers();
    h.allowed = true;
    h.answers.push(null, false);
    const done = initScreenCapture();
    await vi.advanceTimersByTimeAsync(2000);
    await done;
    expect(h.calls).toEqual([false, false]);
    expect(screenCapture().applied()).toBe(false);
  });

  it("sin permiso: la ventana queda protegida", async () => {
    h.allowed = false;
    await initScreenCapture();
    expect(h.calls.at(-1)).toBe(true);
    expect(screenCapture().applied()).toBe(true);
  });
});
