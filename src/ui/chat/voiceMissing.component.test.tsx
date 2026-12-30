/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

const mockAvailability = jest.fn<() => Promise<{ available: boolean; reason?: string }>>();
const mockAlert = jest.fn<(title: string, message: string, buttons: Array<{ onPress?: () => void }>) => void>();
jest.mock("../kit/alert", () => ({ Alert: { alert: mockAlert } }));
jest.mock("../../voice/VoiceInput", () => ({ voiceInputAvailability: () => mockAvailability() }));
const { canTalkOrSayWhy } = require("./voiceMissing");

describe("«Hablar» en un teléfono sin reconocedor de voz", () => {
  const t = (k: string) => k;
  beforeEach(() => {
    mockAlert.mockClear();
  });

  it("dice por qué no escucha y lleva al dictado de NIDO", async () => {
    mockAvailability.mockResolvedValue({ available: false, reason: "noService" });
    const open = jest.fn();
    expect(await canTalkOrSayWhy(t, open)).toBe(false);
    const [title, message, buttons] = mockAlert.mock.calls[0]!;
    expect([title, message]).toEqual(["voiceInputAlert.unavailableTitle", "voiceInputAlert.unavailableMessage"]);
    buttons[1]!.onPress!();
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("si solo dicta con internet, lo dice; y si no se pudo mirar, no se calla", async () => {
    mockAvailability.mockResolvedValueOnce({ available: false, reason: "onlineOnly" });
    await canTalkOrSayWhy(t, () => {});
    expect(mockAlert.mock.calls[0]![1]).toBe("voiceInputAlert.onlineOnlyMessage");
    mockAvailability.mockRejectedValueOnce(new Error("x"));
    expect(await canTalkOrSayWhy(t, () => {})).toBe(false);
    expect(mockAlert).toHaveBeenCalledTimes(2);
  });

  it("si ya se puede, no molesta", async () => {
    mockAvailability.mockResolvedValue({ available: true });
    expect(await canTalkOrSayWhy(t, () => {})).toBe(true);
    expect(mockAlert).not.toHaveBeenCalled();
  });
});
