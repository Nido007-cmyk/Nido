/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { isPermissionRequestInFlight } from "../p2p/permissionGuard";

const h = vi.hoisted(() => ({ os: "android", check: vi.fn(), requestMultiple: vi.fn(), sawGuard: false }));
vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return h.os;
    },
  },
  PermissionsAndroid: {
    PERMISSIONS: { RECORD_AUDIO: "android.permission.RECORD_AUDIO" },
    check: h.check,
    requestMultiple: h.requestMultiple,
  },
}));

import { ensureMicPermission } from "./micPermission";

const MIC = "android.permission.RECORD_AUDIO";

beforeEach(() => {
  h.os = "android";
  h.check.mockReset().mockResolvedValue(false);
  h.requestMultiple.mockReset();
});

describe("ensureMicPermission", () => {
  it("si ya está dado no pregunta", async () => {
    h.check.mockResolvedValue(true);
    await expect(ensureMicPermission()).resolves.toBe("granted");
    expect(h.requestMultiple).not.toHaveBeenCalled();
  });

  it.each([
    ["granted", "granted"],
    ["denied", "denied"],
    ["never_ask_again", "never"],
  ])("Android contesta %s → %s, y NIDO sabe que es un viaje de ida y vuelta", async (android, ours) => {
    h.requestMultiple.mockImplementation(async () => {
      h.sawGuard = isPermissionRequestInFlight();
      return { [MIC]: android };
    });
    await expect(ensureMicPermission()).resolves.toBe(ours);
    expect(h.sawGuard).toBe(true);
    expect(isPermissionRequestInFlight()).toBe(false);
  });

  it("si Android falla al preguntar, es un no, nunca una excepción", async () => {
    h.requestMultiple.mockRejectedValue(new Error("sin actividad"));
    await expect(ensureMicPermission()).resolves.toBe("denied");
  });

  it("fuera de Android no hay nada que pedir aquí", async () => {
    h.os = "ios";
    await expect(ensureMicPermission()).resolves.toBe("granted");
  });
});
