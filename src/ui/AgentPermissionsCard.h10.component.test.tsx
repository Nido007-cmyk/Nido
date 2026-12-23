/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría 0.1.138 (H-10): con los permisos del agente sin leer, la tarjeta
// lo dice, muestra todas las herramientas apagadas, no deja tocar ningún
// interruptor y, si la lectura falló, ofrece reintentar. Al leerse la lista,
// los interruptores vuelven a reflejarla y a funcionar.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockSettings = {
  getDisabledToolNames: jest.fn<() => Promise<string[]>>(),
  setDisabledToolNames: jest.fn<(n: string[]) => Promise<void>>(async () => {}),
};

jest.mock("./theme", () => ({
  useTheme: () => ({
    colors: {
      bg: { card: "#111", cardElevated: "#222" },
      border: { elevated: "#666" },
      emerald: { 400: "#0f0", 600: "#0a0" },
      amber: { 600: "#B07C2A" },
      crimson: { 500: "#B3442F" },
      text: { primary: "#fff", secondary: "#ccc" },
    },
    typography: { ui: { body: { fontSize: 14 }, caption: { fontSize: 12 } }, mono: { xs: { fontSize: 11 } } },
  }),
}));

jest.mock("./theme/surfaces", () => ({
  makeSurfaces: () => ({ card: {}, sectionLabel: {}, body: {} }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "es" } }),
}));

jest.mock("../agent/actionLogStore", () => ({
  listActions: async () => [],
  clearActions: async () => {},
  undoAction: async () => {},
  canUndo: () => false,
}));

jest.mock("../models/settings", () => ({
  getDisabledToolNames: () => mockSettings.getDisabledToolNames(),
  setDisabledToolNames: (n: string[]) => mockSettings.setDisabledToolNames(n),
}));

import { AgentPermissionsCard } from "./AgentPermissionsCard";
import {
  getToolPermissionsState,
  isToolDisabled,
  markToolPermissionsUnreadable,
  noteToolPermissionsBlockKind,
  resetToolPermissionsForTests,
  setDisabledTools,
} from "../agent/tools/toolPermissions";
import { LOCAL_TOOLS } from "../agent/tools/manifest";

const switches = () => screen.getAllByLabelText("agentPermissions.toggleLabel");

describe("AgentPermissionsCard con permisos sin leer (H-10)", () => {
  beforeEach(() => {
    resetToolPermissionsForTests();
    mockSettings.getDisabledToolNames.mockReset();
    mockSettings.setDisabledToolNames.mockClear();
  });

  it("pendiente: lo dice, todo apagado y bloqueado, sin botón de reintento", async () => {
    await render(<AgentPermissionsCard />);
    expect(screen.getByText("agentPermissions.permsPending")).toBeTruthy();
    expect(screen.queryByTestId("tool-permissions-retry")).toBeNull();
    const sw = switches();
    expect(sw.length).toBe(LOCAL_TOOLS.length);
    for (const s of sw) {
      expect(s.props.accessibilityState.checked).toBe(false);
      expect(s.props.accessibilityState.disabled).toBe(true);
    }
    // Aunque el evento llegara, no cambia nada ni se guarda una lista parcial.
    await act(async () => {
      await fireEvent.press(sw[0]!);
    });
    expect(mockSettings.setDisabledToolNames).not.toHaveBeenCalled();
    expect(getToolPermissionsState()).toBe("pending");
  });

  it("ilegible: ofrece reintentar; si la lectura vuelve, aplica la lista y desbloquea", async () => {
    markToolPermissionsUnreadable();
    const [first, second] = LOCAL_TOOLS;
    mockSettings.getDisabledToolNames.mockResolvedValue([first!.name]);
    await render(<AgentPermissionsCard />);
    expect(screen.getByText("agentPermissions.permsUnreadable")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId("tool-permissions-retry"));
    });
    expect(getToolPermissionsState()).toBe("loaded");
    expect(isToolDisabled(first!.name)).toBe(true);
    expect(isToolDisabled(second!.name)).toBe(false);
    expect(screen.queryByTestId("tool-permissions-not-read")).toBeNull();
    const sw = switches();
    expect(sw[0]!.props.accessibilityState.checked).toBe(false);
    expect(sw[1]!.props.accessibilityState.checked).toBe(true);
    expect(sw[1]!.props.accessibilityState.disabled).toBe(false);
  });

  it("ilegible y el reintento vuelve a fallar: sigue cerrado y no guarda nada", async () => {
    markToolPermissionsUnreadable();
    mockSettings.getDisabledToolNames.mockRejectedValue(new Error("ajustes corruptos"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<AgentPermissionsCard />);
    await act(async () => {
      await fireEvent.press(screen.getByTestId("tool-permissions-retry"));
    });
    warn.mockRestore();
    expect(getToolPermissionsState()).toBe("unreadable");
    expect(screen.getByText("agentPermissions.permsUnreadable")).toBeTruthy();
    expect(mockSettings.setDisabledToolNames).not.toHaveBeenCalled();
  });

  it("la tarjeta se actualiza sola cuando el arranque termina de leer la lista", async () => {
    await render(<AgentPermissionsCard />);
    expect(screen.getByTestId("tool-permissions-not-read")).toBeTruthy();
    await act(async () => {
      setDisabledTools([]);
    });
    expect(screen.queryByTestId("tool-permissions-not-read")).toBeNull();
    for (const s of switches()) expect(s.props.accessibilityState.checked).toBe(true);
  });

  it("0.1.141: ilegible (p. ej. ajustes dañados): «empezar con todas apagadas» guarda la lista y desbloquea con todo apagado", async () => {
    markToolPermissionsUnreadable();
    await render(<AgentPermissionsCard />);
    expect(screen.getByText("agentPermissions.permsStartAllOffHint")).toBeTruthy();
    await act(async () => {
      await fireEvent.press(screen.getByTestId("tool-permissions-start-all-off"));
    });
    const all = LOCAL_TOOLS.map((tool) => tool.name);
    expect(mockSettings.setDisabledToolNames).toHaveBeenCalledWith(all);
    expect(getToolPermissionsState()).toBe("loaded");
    for (const name of all) expect(isToolDisabled(name)).toBe(true);
    const sw = switches();
    for (const one of sw) {
      expect(one.props.accessibilityState.checked).toBe(false);
      expect(one.props.accessibilityState.disabled).toBe(false);
    }
  });

  it("0.1.141: si guardar la lista con todas apagadas falla, sigue cerrado", async () => {
    markToolPermissionsUnreadable();
    mockSettings.setDisabledToolNames.mockRejectedValueOnce(new Error("disco lleno"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<AgentPermissionsCard />);
    await act(async () => {
      await fireEvent.press(screen.getByTestId("tool-permissions-start-all-off"));
    });
    warn.mockRestore();
    expect(getToolPermissionsState()).toBe("unreadable");
  });

  it("0.1.141: pendiente (arrancando) no ofrece empezar con todas apagadas", async () => {
    await render(<AgentPermissionsCard />);
    expect(screen.queryByTestId("tool-permissions-start-all-off")).toBeNull();
  });

  it("H-3: bloqueo dañado: cuerpo propio, sin botón de reintento, con la salida de todas apagadas", async () => {
    noteToolPermissionsBlockKind("damaged");
    markToolPermissionsUnreadable();
    await render(<AgentPermissionsCard />);
    expect(screen.getByText("agentPermissions.permsDamaged")).toBeTruthy();
    expect(screen.queryByText("agentPermissions.permsUnreadable")).toBeNull();
    expect(screen.queryByTestId("tool-permissions-retry")).toBeNull();
    expect(screen.getByTestId("tool-permissions-start-all-off")).toBeTruthy();
  });

  it("H-3: bloqueo pasajero: el cuerpo de siempre y su botón de reintento", async () => {
    noteToolPermissionsBlockKind("transient");
    markToolPermissionsUnreadable();
    await render(<AgentPermissionsCard />);
    expect(screen.getByText("agentPermissions.permsUnreadable")).toBeTruthy();
    expect(screen.queryByText("agentPermissions.permsDamaged")).toBeNull();
    expect(screen.getByTestId("tool-permissions-retry")).toBeTruthy();
    expect(screen.getByText("agentPermissions.permsStartAllOffHint")).toBeTruthy();
  });

  it("auditoría 0.1.146: si guardar un cambio falla, la tarjeta lo dice (antes en silencio)", async () => {
    setDisabledTools([]);
    mockSettings.setDisabledToolNames.mockRejectedValueOnce(new Error("disco lleno"));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<AgentPermissionsCard />);
    expect(screen.queryByTestId("tool-permissions-save-failed")).toBeNull();
    await act(async () => {
      await fireEvent.press(switches()[0]!);
    });
    expect(await screen.findByTestId("tool-permissions-save-failed")).toBeTruthy();
    warn.mockRestore();
  });
});
