/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Tablet emulada, 2026-12-22: una acción que se quedó sin confirmar salía en la
// actividad del agente como «Sin confirmar · tú confirmaste».
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

const mockEntry = (outcome: string, tool: string) => ({ id: tool, ts: 1_766_400_000_000, tool, outcome, confirmed: true, undo: null, undone: false });

jest.mock("../agent/actionLogStore", () => ({
  listActions: async () => [mockEntry("cancelled", "calendar_create"), mockEntry("executed", "notes_create")],
  clearActions: async () => {},
  undoAction: async () => {},
  canUndo: () => false,
}));
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "es" } }),
}));

const { AgentPermissionsCard } = require("./AgentPermissionsCard");

describe("actividad del agente", () => {
  it("lo que no se confirmó no dice que lo confirmaste; lo hecho, sí", async () => {
    await render(<AgentPermissionsCard />);
    expect(await screen.findByText("agentPermissions.outcome.cancelled")).toBeTruthy();
    expect(screen.getByText("agentPermissions.outcome.executed · agentPermissions.confirmed")).toBeTruthy();
  });
});
