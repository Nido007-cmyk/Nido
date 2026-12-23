/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// VN-14 (auditoría del 23 dic): el chip «Conversación» se entera de que el
// dictado pasó a estar (o dejó de estar) disponible al volver al chat.
import { jest, describe, it, expect } from "@jest/globals";
import { renderHook, waitFor } from "@testing-library/react-native";

const mockAvailability = { available: false, calls: 0 };
jest.mock("../../voice/VoiceInput", () => ({
  voiceInputAvailability: async () => {
    mockAvailability.calls++;
    return { available: mockAvailability.available, onDevice: true };
  },
}));

import { useVoiceAvailable } from "./useVoiceAvailable";

describe("useVoiceAvailable", () => {
  it("vuelve a mirar al volver al chat: descargar Whisper en Ajustes enciende el chip sin reiniciar", async () => {
    mockAvailability.available = false;
    mockAvailability.calls = 0;
    const { result, rerender } = await renderHook(({ onScreen }: { onScreen: boolean }) => useVoiceAvailable(onScreen), {
      initialProps: { onScreen: true },
    });
    await waitFor(() => expect(result.current).toBe(false));
    // Se va a Ajustes y descarga el dictado de NIDO.
    await rerender({ onScreen: false });
    mockAvailability.available = true;
    await rerender({ onScreen: true });
    await waitFor(() => expect(result.current).toBe(true));
    expect(mockAvailability.calls).toBe(2);
    // Y al revés: si lo borra, el chip se va.
    await rerender({ onScreen: false });
    mockAvailability.available = false;
    await rerender({ onScreen: true });
    await waitFor(() => expect(result.current).toBe(false));
  });
});
