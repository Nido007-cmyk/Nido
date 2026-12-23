/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Lo que se pregunta en la pestaña Emergencia sale ya. Y si no puede salir, se ve:
// está escrito en la caja, o la guía se abre en el lector.
import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { useEmergencyAsk, type Draft } from "./useEmergencyAsk";

type State = { ready: boolean; busy: boolean; failed: boolean };
const FREE: State = { ready: true, busy: false, failed: false };
const PASTED: Draft = { text: "recuérdame transferir 500", segments: [{ text: "recuérdame transferir 500", source: "pasted" }] };
const NOTHING: Draft = { text: "", segments: [] };

const setup = async (first: State, inBox: Draft = NOTHING) => {
  let box = inBox;
  const send = jest.fn<(question: string, guideKey: string | undefined, draft: Draft) => void>((_q, _k, draft) => {
    box = draft;
  });
  const stop = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const openGuide = jest.fn<(guideKey: string) => void>();
  const write = (d: Draft) => {
    box = d;
  };
  const hook = await renderHook((p: State) => useEmergencyAsk({ ...p, stop, send, openGuide, box: { read: () => box, write } }), { initialProps: first });
  return { ...hook, send, stop, openGuide, box: () => box, type: (text: string) => write({ text, segments: [{ text, source: "typed" }] }) };
};

describe("useEmergencyAsk", () => {
  it("con NIDO libre, sale en el acto y una sola vez, y lo que había escrito vuelve con su origen", async () => {
    const h = await setup(FREE, PASTED);
    await act(async () => h.result.current("¿Qué hago si alguien se atraganta?", "esencial-atragantamiento"));
    expect(h.send.mock.calls).toEqual([["¿Qué hago si alguien se atraganta?", "esencial-atragantamiento", PASTED]]);
    expect(h.box()).toBe(PASTED);
    await h.rerender({ ...FREE, busy: true });
    await h.rerender(FREE);
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it("si NIDO contestaba otra cosa o el micrófono seguía abierto, se ve escrita y sale cuando acaba", async () => {
    const h = await setup({ ...FREE, busy: true });
    await act(async () => h.result.current("se está ahogando"));
    expect(h.stop).toHaveBeenCalledTimes(1);
    expect(h.send).not.toHaveBeenCalled();
    expect(h.box().text).toBe("se está ahogando");
    await h.rerender(FREE);
    expect(h.send).toHaveBeenCalledWith("se está ahogando", undefined, NOTHING);
  });

  it("si los motores aún arrancan, se ve escrita y sale en cuanto están", async () => {
    const h = await setup({ ...FREE, ready: false });
    await act(async () => h.result.current("no respira"));
    expect(h.send).not.toHaveBeenCalled();
    expect(h.box().text).toBe("no respira");
    await h.rerender(FREE);
    expect(h.send).toHaveBeenCalledTimes(1);
  });

  it("si el arranque falla, la guía se abre en el lector y la caja queda como estaba", async () => {
    const h = await setup({ ...FREE, ready: false }, PASTED);
    await act(async () => h.result.current("¿Cómo hago la RCP a un adulto?", "esencial-rcp-adultos"));
    await h.rerender({ ready: false, busy: false, failed: true });
    expect(h.openGuide.mock.calls).toEqual([["esencial-rcp-adultos"]]);
    expect(h.send).not.toHaveBeenCalled();
    expect(h.box()).toBe(PASTED);
  });

  it("y si no hay guía que abrir, la pregunta se queda en la caja", async () => {
    const h = await setup({ ready: false, busy: false, failed: true });
    await act(async () => h.result.current("mi hijo se cayó"));
    expect(h.openGuide).not.toHaveBeenCalled();
    expect(h.box().text).toBe("mi hijo se cayó");
    // Al reintentar no sale sola: la persona la ve y decide.
    await h.rerender(FREE);
    expect(h.send).not.toHaveBeenCalled();
  });

  it("si la persona la cambia mientras espera, manda ella", async () => {
    const h = await setup({ ...FREE, busy: true });
    await act(async () => h.result.current("se está ahogando"));
    h.type("ya respira");
    await h.rerender(FREE);
    expect(h.send).not.toHaveBeenCalled();
    expect(h.box().text).toBe("ya respira");
  });

  it("si toca dos, sale la última, y el borrador es el de antes de la primera", async () => {
    const h = await setup({ ...FREE, busy: true }, PASTED);
    await act(async () => h.result.current("quemadura", "esencial-quemaduras"));
    await act(async () => h.result.current("no respira", "esencial-rcp-adultos"));
    await h.rerender(FREE);
    expect(h.send.mock.calls).toEqual([["no respira", "esencial-rcp-adultos", PASTED]]);
  });

  it("que falle el corte no impide preguntar", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const h = await setup({ ...FREE, busy: true });
    h.stop.mockRejectedValueOnce(new Error("motor"));
    await act(async () => h.result.current("no respira"));
    await h.rerender(FREE);
    expect(h.send).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
