/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de la casa sobre la 0.1.146 (B-1): la pestaña de Emergencia
// sin ningún pack con números (el del APK no se instaló, o los packs no
// se pudieron leer) sirve la tabla fija comprobada con un aviso visible,
// y si el marcador no abre lo dice para marcar a mano.
import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
// Países que «tiene» el pack simulado; vacío = sin NIDO Local instalado.
const mockRegions = { list: [] as Array<{ code: string; name: string; label: string }> };

const mockPacks = { fail: false };
jest.mock("../rag/packs", () => ({
  loadAllPackFacts: async () => {
    if (mockPacks.fail) throw new Error("sqlite dañado");
    return { regions: [], facts: [], outdatedPacks: [] };
  },
}));
const mockInstall = { failed: false };
jest.mock("../models/firstRunPacks", () => ({ bundledPacksFailed: () => mockInstall.failed }));

jest.mock("../rag/packFacts", () => ({
  countryLabel: jest.requireActual<typeof import("../rag/packFacts")>("../rag/packFacts").countryLabel,
  emergencyRegions: () => mockRegions.list,
  emergencyCard: () => ({
    name: "United States",
    numbers: [{ label: "Emergency", value: "911", tel: "tel:911" }],
    sources: [{ title: "PHMSA", url: "https://www.phmsa.dot.gov/", checked: "2026-10-28" }],
  }),
  crisisCard: () => null,
  outdatedPackNote: () => null,
}));

jest.mock("../models/settings", () => ({
  getEmergencyRegion: async () => null,
  setEmergencyRegion: async () => {},
  deviceRegion: () => "VE",
}));

jest.mock("../services/haptics", () => ({
  impact: () => {},
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
}));

jest.mock("./theme/ThemeContext", () => ({
  useTheme: () => ({
    colors: {
      bg: { black: "#000", surface: "#111", modalOverlay: "rgba(0,0,0,0.5)", subtle: "#222", card: "#111" },
      text: { heading: "#fff", primary: "#eee", secondary: "#bbb", dim: "#888", muted: "#777", inverse: "#000", accentAmber: "#fa0", accentEmerald: "#0f0" },
      border: { default: "#333", subtle: "#444" },
      emerald: { 400: "#0f0", 500: "#0c0", 600: "#0a0", bgSubtle: "#021" },
      crimson: { 400: "#f66", 500: "#c33", 600: "#933" },
      amber: { 500: "#fa0", 600: "#c80", bgSubtle: "#210" },
      cyan: { 400: "#0ff", 500: "#0cc" },
    },
    typography: { ui: new Proxy({}, { get: () => ({}) }) },
  }),
}));

jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("./emergency/CprPractice", () => ({ CprPractice: () => null }));
jest.mock("./components/PrivateTextInput", () => {
  const { TextInput } = require("react-native");
  return { PrivateTextInput: TextInput };
});

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, opts?: { name?: string; number?: string; n?: number }) =>
      opts?.name ? `${k}:${opts.name}` : opts?.number ? `${k}:${opts.number}` : opts?.n !== undefined ? `${k}:${opts.n}` : k,
    i18n: { language: "es", resolvedLanguage: "es" },
  }),
}));

// Área segura fijada: abajo 34 (en el aparato la da el sistema).
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 34, left: 0, right: 0 }),
}));


describe("B-1: Emergencia sin pack con números", () => {
  const { EmergencyScreen } = require("./EmergencyScreen");
  afterEach(() => {
    mockPacks.fail = false;
    mockInstall.failed = false;
    jest.restoreAllMocks();
  });

  it("sirve la tabla fija de 8 países y marca el número del país elegido", async () => {
    const { Linking } = require("react-native");
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true as never);
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    expect(await screen.findByText("emergency.fallbackTitle:8")).toBeTruthy();
    expect(screen.queryByTestId("emergency-install-warning")).toBeNull();
    await fireEvent.press(screen.getByTestId("emergency-fallback-ES"));
    expect(await screen.findByText(/112, gratis desde fijos y móviles/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId("emergency-fallback-call-112"));
    expect(open).toHaveBeenCalledWith("tel:112");
  });

  it("Brasil ofrece sus tres números", async () => {
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    await fireEvent.press(await screen.findByTestId("emergency-fallback-BR"));
    for (const n of ["190", "192", "193"]) expect(screen.getByTestId(`emergency-fallback-call-${n}`)).toBeTruthy();
  });

  it("si el pack del APK no se instaló, el aviso es visible", async () => {
    mockInstall.failed = true;
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    expect(await screen.findByText("emergency.fallbackInstallFailed")).toBeTruthy();
  });

  it("si los packs no se pueden leer, la pestaña no se queda vacía: respaldo y aviso", async () => {
    mockPacks.fail = true;
    jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    expect(await screen.findByTestId("emergency-install-warning")).toBeTruthy();
    expect(screen.getByTestId("emergency-fallback-US")).toBeTruthy();
  });

  it("si el marcador no abre, lo dice con el número para marcar a mano", async () => {
    const { Linking } = require("react-native");
    jest.spyOn(Linking, "openURL").mockRejectedValue(new Error("sin marcador") as never);
    jest.spyOn(console, "warn").mockImplementation(() => {});
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    await fireEvent.press(await screen.findByTestId("emergency-fallback-MX"));
    await fireEvent.press(screen.getByTestId("emergency-fallback-call-911"));
    expect(await screen.findByText("emergency.callFailed:911")).toBeTruthy();
  });
});
