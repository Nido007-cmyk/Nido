/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("../../../services/haptics", () => ({}));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: "es" } }) }));

import { PackShareCard } from "./PackShareCard";
import type { PackTransferInfo } from "../../../p2p/packShareService";

const base: PackTransferInfo = {
  sessionId: "s", packId: "map-tucson", packName: "Tucson", peerPkHex: "aa", direction: "receive",
  state: "receiving", progress: 0.4, sizeBytes: 266_000_000, updatedAt: 0,
};
const show = (over: Partial<PackTransferInfo>) =>
  render(<PackShareCard transfer={{ ...base, ...over }} peerName="Ana" onAccept={() => {}} onDecline={() => {}} onCancel={() => {}} />);

describe("PackShareCard", () => {
  it("en pausa lo dice y conserva el avance", async () => {
    await show({ waiting: true });
    expect(screen.getByText("packshare.waiting")).toBeTruthy();
    expect(screen.getByText("40%")).toBeTruthy();
  });
  it("comprobando no es completado", async () => {
    await show({ state: "verifying", progress: 1 });
    expect(screen.getByText("packshare.verifying")).toBeTruthy();
    expect(screen.queryByText("packshare.complete")).toBeNull();
  });
  it("el fallo se explica en el idioma de la persona, no con el texto interno", async () => {
    await show({ state: "failed", error: "Hash mismatch", errorCode: "integrity" });
    expect(screen.getByText("packshare.error.integrity")).toBeTruthy();
    expect(screen.queryByText("Hash mismatch")).toBeNull();
  });
});
