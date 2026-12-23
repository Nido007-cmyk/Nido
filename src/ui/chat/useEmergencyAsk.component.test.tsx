/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Lo que se pregunta en la pestaña Emergencia sale ya: ni se queda escrito en la
// caja ni se pierde si NIDO estaba ocupado o arrancando.
import { jest, describe, it, expect } from "@jest/globals";
import { act, renderHook } from "@testing-library/react-native";
import { useEmergencyAsk } from "./useEmergencyAsk";

const setup = async (first: { ready: boolean; generating: boolean }) => {
  const send = jest.fn<(question: string, guideKey?: string) => void>();
  const stop = jest.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const hook = await renderHook((p: { ready: boolean; generating: boolean }) => useEmergencyAsk({ ...p, stop, send }), { initialProps: first });
  return { ...hook, send, stop };
};

describe("useEmergencyAsk", () => {
  it("con NIDO libre, sale en el acto y una sola vez", async () => {
    const { result, rerender, send } = await setup({ ready: true, generating: false });
    await act(async () => result.current("¿Qué hago si alguien se atraganta?", "esencial-atragantamiento"));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith("¿Qué hago si alguien se atraganta?", "esencial-atragantamiento");
    await rerender({ ready: true, generating: true });
    await rerender({ ready: true, generating: false });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("si NIDO estaba contestando otra cosa, la corta y sale cuando se asienta", async () => {
    const { result, rerender, send, stop } = await setup({ ready: true, generating: true });
    await act(async () => result.current("se está ahogando"));
    expect(stop).toHaveBeenCalledTimes(1);
    expect(send).not.toHaveBeenCalled();
    await rerender({ ready: true, generating: false });
    expect(send).toHaveBeenCalledWith("se está ahogando", undefined);
  });

  it("si los motores aún arrancan, espera y no se pierde", async () => {
    const { result, rerender, send } = await setup({ ready: false, generating: false });
    await act(async () => result.current("no respira"));
    expect(send).not.toHaveBeenCalled();
    await rerender({ ready: true, generating: false });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("si toca dos, sale la última", async () => {
    const { result, rerender, send } = await setup({ ready: true, generating: true });
    await act(async () => result.current("quemadura", "esencial-quemaduras"));
    await act(async () => result.current("no respira", "esencial-rcp-adultos"));
    await rerender({ ready: true, generating: false });
    expect(send.mock.calls).toEqual([["no respira", "esencial-rcp-adultos"]]);
  });

  it("que falle el corte no impide preguntar", async () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    const { result, rerender, send, stop } = await setup({ ready: true, generating: true });
    stop.mockRejectedValueOnce(new Error("motor"));
    await act(async () => result.current("no respira"));
    await rerender({ ready: true, generating: false });
    expect(send).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});
