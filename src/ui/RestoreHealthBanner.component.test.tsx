/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de la casa sobre la 0.1.146 (B-2): si la base restaurada no
// pasa la comprobación de integridad en el arranque, el aviso ofrece
// volver a los datos de antes con un toque; si está sana, no aparece.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, fireEvent, screen } from "@testing-library/react-native";

const mockHealth = { value: { state: "none" } as unknown };
const mockRollback = jest.fn(async (_bases: unknown) => {});

jest.mock("../security/backup", () => ({
  checkRestoredDatabases: async () => mockHealth.value,
  rollbackLastRestore: (bases: unknown) => mockRollback(bases),
}));
jest.mock("./theme", () => ({
  useTheme: () => ({ colors: { text: { secondary: "#ccc" } }, typography: { mono: { xs: {} } } }),
}));
jest.mock("./theme/surfaces", () => ({
  makeSurfaces: () => ({ card: {}, sectionLabel: {}, body: {}, primaryButton: {}, primaryButtonText: {} }),
}));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

describe("RestoreHealthBanner", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockHealth.value = { state: "none" };
  });

  it("sin restauración pendiente o con la base sana, no se pinta", async () => {
    const { RestoreHealthBanner } = require("./RestoreHealthBanner");
    mockHealth.value = { state: "healthy", deleted: 2 };
    await render(<RestoreHealthBanner />);
    expect(screen.queryByTestId("restore-health-banner")).toBeNull();
  });

  it("con la base dañada ofrece volver atrás y, al tocar, vuelve y pide reiniciar", async () => {
    const { RestoreHealthBanner } = require("./RestoreHealthBanner");
    mockHealth.value = { state: "unhealthy", bases: ["memory"] };
    await render(<RestoreHealthBanner />);
    expect(await screen.findByText("backup.restoreUnhealthyBody")).toBeTruthy();
    await fireEvent.press(screen.getByTestId("restore-rollback"));
    expect(mockRollback).toHaveBeenCalledWith(["memory"]);
    expect(await screen.findByText("backup.restoreRolledBack")).toBeTruthy();
  });

  it("si volver atrás falla, lo dice", async () => {
    const { RestoreHealthBanner } = require("./RestoreHealthBanner");
    mockHealth.value = { state: "unhealthy", bases: ["knowledge"] };
    mockRollback.mockRejectedValueOnce(new Error("sin espacio"));
    jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<RestoreHealthBanner />);
    await fireEvent.press(await screen.findByTestId("restore-rollback"));
    expect(await screen.findByText("backup.restoreRollbackFailed")).toBeTruthy();
  });
});
