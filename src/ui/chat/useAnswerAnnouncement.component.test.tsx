/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría 2026-12-15 (MA2): el fin de una respuesta se anuncia al lector
// de pantalla, una sola vez, y solo si hay respuesta de NIDO.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { renderHook } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { useAnswerAnnouncement } from "./useAnswerAnnouncement";
import type { Message } from "./chatScreenModel";

const msg = (role: "user" | "assistant", text: string): Message => ({ id: `${role}-${text}`, role, text }) as Message;

describe("useAnswerAnnouncement", () => {
  let spy: jest.SpiedFunction<typeof AccessibilityInfo.announceForAccessibility>;
  beforeEach(() => {
    spy = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    spy.mockClear();
  });

  it("anuncia al terminar una respuesta de NIDO", async () => {
    const ref = { current: [msg("user", "hola")] };
    const { rerender } = await renderHook(({ g }: { g: boolean }) => useAnswerAnnouncement(g, ref, "NIDO answered"), {
      initialProps: { g: false },
    });
    await rerender({ g: true });
    expect(spy).not.toHaveBeenCalled();
    ref.current = [msg("user", "hola"), msg("assistant", "Buenas")];
    await rerender({ g: false });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("NIDO answered");
    await rerender({ g: false });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("no anuncia si no hubo respuesta (p. ej. se paró antes del primer trozo)", async () => {
    const ref = { current: [msg("user", "hola")] };
    const { rerender } = await renderHook(({ g }: { g: boolean }) => useAnswerAnnouncement(g, ref, "x"), {
      initialProps: { g: true },
    });
    await rerender({ g: false });
    expect(spy).not.toHaveBeenCalled();
  });
});
