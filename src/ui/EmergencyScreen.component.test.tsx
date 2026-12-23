/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// EmergencyScreen: la pestaña de emergencia en flujo (sana por el
// SafeAreaView raíz del app) y su hoja de elección de país, un
// <Modal> anclado al borde inferior de la ventana. 0.1.90: la
// hoja cerraba con 12 de padding de diseño y el final de la
// lista podía quedar bajo la barra del sistema; la regresión
// fija el inset inferior en 34 y exige 12 + 34 en la hoja.
import { jest, describe, it, expect, afterEach } from "@jest/globals";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
// Países que «tiene» el pack simulado; vacío = sin NIDO Local instalado.
const mockRegions: {
  list: { code: string; name: string; label: string }[];
  numbers: { key?: string; label: string; value: string; tel: string; note?: string }[];
} = {
  list: [{ code: "US", name: "United States", label: "United States" }],
  numbers: [{ label: "Emergency", value: "911", tel: "tel:911" }],
};

jest.mock("../rag/packs", () => ({
  loadAllPackFacts: async () => ({ regions: [], facts: [], outdatedPacks: [] }),
}));

jest.mock("../rag/packFacts", () => ({
  countryLabel: jest.requireActual<typeof import("../rag/packFacts")>("../rag/packFacts").countryLabel,
  emergencyRegions: () => mockRegions.list,
  emergencyCard: () => ({
    name: "United States",
    numbers: mockRegions.numbers,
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
    t: (k: string, opts?: { name?: string }) => (opts?.name ? `${k}:${opts.name}` : k),
    i18n: { language: "es", resolvedLanguage: "es" },
  }),
}));

// Área segura fijada: abajo 34 (en el aparato la da el sistema).
jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 24, bottom: 34, left: 0, right: 0 }),
}));

const flatStyle = (s: any) => Object.assign({}, ...(Array.isArray(s) ? s : [s]).filter(Boolean));
const findByStyle = (tree: any, pred: (st: any) => boolean) => {
  const found: any[] = [];
  const walk = (n: any) => {
    if (!n || typeof n !== "object") return;
    if (pred(flatStyle(n.props?.style))) found.push(n);
    (n.children ?? []).forEach(walk);
  };
  walk(tree);
  return found;
};

describe("EmergencyScreen", () => {
  it("0.1.90: la hoja de países suma el inset inferior a su padding de diseño", async () => {
    const { EmergencyScreen } = require("./EmergencyScreen");
    const view = await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    await fireEvent.press(await screen.findByLabelText("emergency.pickCountry"));
    // Sin país elegido la tarjeta ya lleva este título; la hoja abierta es la segunda.
    expect(await screen.findAllByText("emergency.chooseCountry")).toHaveLength(2);
    // La hoja: paddingBottom de diseño (12) + el inset del sistema (34).
    expect(findByStyle(view.toJSON(), (st) => st.paddingBottom === 46).length).toBeGreaterThanOrEqual(1);
  });
});

// 0.1.95: la misma pestaña dentro del asistente de instalación, antes de
// que exista el chat. Sin onAsk no hay a dónde mandar una pregunta: la caja
// «describe lo que pasa» no se pinta y las guías rápidas abren la
// biblioteca, que lee las guías sin modelo. Llamar sigue igual.
describe("EmergencyScreen sin chat (asistente, 0.1.95)", () => {
  const { EmergencyScreen } = require("./EmergencyScreen");
  it("con chat: la caja de describir está y las guías rápidas preguntan en el chat", async () => {
    const onAsk = jest.fn();
    const onOpenLibrary = jest.fn();
    await render(<EmergencyScreen onAsk={onAsk} onOpenLibrary={onOpenLibrary} />);
    expect(await screen.findByTestId("emergency-describe-card")).toBeTruthy();
    await fireEvent.press(screen.getByText("emergency.guides.cpr"));
    expect(onAsk).toHaveBeenCalledWith("emergency.questions.cpr", "esencial-rcp-adultos");
    expect(onOpenLibrary).not.toHaveBeenCalled();
  });

  it("sin chat: no hay caja de describir y las guías rápidas abren la biblioteca", async () => {
    const onOpenLibrary = jest.fn();
    await render(<EmergencyScreen onOpenLibrary={onOpenLibrary} />);
    // Los números siguen al alcance: el selector de país está.
    expect(await screen.findByLabelText("emergency.pickCountry")).toBeTruthy();
    expect(screen.queryByTestId("emergency-describe-card")).toBeNull();
    await fireEvent.press(screen.getByText("emergency.guides.cpr"));
    expect(onOpenLibrary).toHaveBeenCalledTimes(1);
  });
});

// 0.1.95 (verificación): si los packs del APK no se instalaran, el aviso
// «Descarga NIDO Local» no ofrece en el asistente un botón «Ir a la
// Biblioteca» que lleve al lector de guías, donde no se descarga nada.
describe("EmergencyScreen sin NIDO Local", () => {
  const { EmergencyScreen } = require("./EmergencyScreen");
  afterEach(() => {
    mockRegions.list = [{ code: "US", name: "United States", label: "United States" }];
  });

  it("con chat: el aviso lleva su botón a la Biblioteca", async () => {
    mockRegions.list = [];
    const onOpenLibrary = jest.fn();
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={onOpenLibrary} />);
    await fireEvent.press(await screen.findByTestId("emergency-open-library"));
    expect(onOpenLibrary).toHaveBeenCalledTimes(1);
  });

  it("sin chat (asistente): el aviso sale sin el botón que llevaría a un sitio equivocado", async () => {
    mockRegions.list = [];
    await render(<EmergencyScreen onOpenLibrary={() => {}} />);
    expect(await screen.findByText("emergency.noPackBody")).toBeTruthy();
    expect(screen.queryByTestId("emergency-open-library")).toBeNull();
  });
});


// 0.1.117 (UI nueva): la cabecera roja lleva el título, el país y el
// número principal. El número sigue siendo un botón que abre el marcador.
describe("EmergencyScreen · cabecera nueva (0.1.117)", () => {
  const { EmergencyScreen } = require("./EmergencyScreen");
  it("el número principal está en la cabecera y abre el marcador", async () => {
    const { Linking } = require("react-native");
    const open = jest.spyOn(Linking, "openURL").mockResolvedValue(true as never);
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    await fireEvent.press(await screen.findByLabelText("emergency.pickCountry"));
    await fireEvent.press(await screen.findByText("United States"));
    const hero = await screen.findByTestId("emergency-hero");
    const call = await screen.findByTestId("emergency-call-primary");
    // El botón de llamar vive dentro de la cabecera.
    const inHero = (node: any): boolean => !!node && (node === hero || inHero(node.parent));
    expect(inHero(call)).toBe(true);
    await fireEvent.press(call);
    expect(open).toHaveBeenCalledWith("tel:911");
    // Las demás opciones de la pestaña siguen ahí.
    expect(screen.getByTestId("emergency-describe-card")).toBeTruthy();
    expect(screen.getByTestId("emergency-cpr-practice")).toBeTruthy();
    expect(screen.getByText("emergency.guides.cpr")).toBeTruthy();
    open.mockRestore();
  });
});

// Auditoría 2026-12-15 (MA1 y MA12): la nota de cada número se oye con el
// lector de pantalla (va en la etiqueta del botón) y no se corta con la
// letra grande.
describe("EmergencyScreen · notas de los números (MA1, MA12)", () => {
  const { EmergencyScreen } = require("./EmergencyScreen");
  afterEach(() => {
    mockRegions.numbers = [{ label: "Emergency", value: "911", tel: "tel:911" }];
  });
  it("la nota va en la etiqueta del botón y su texto no tiene límite de líneas", async () => {
    mockRegions.numbers = [
      { key: "a", label: "Emergency", value: "911", tel: "tel:911", note: "Free from any phone" },
      { key: "b", label: "Poison control", value: "18002221222", tel: "tel:18002221222", note: "Line open 24 hours, interpreters available" },
    ];
    await render(<EmergencyScreen onAsk={() => {}} onOpenLibrary={() => {}} />);
    await fireEvent.press(await screen.findByLabelText("emergency.pickCountry"));
    await fireEvent.press(await screen.findByText("United States"));
    const primary = await screen.findByTestId("emergency-call-primary");
    expect(primary.props.accessibilityLabel).toContain("Free from any phone");
    const note = await screen.findByText("Line open 24 hours, interpreters available");
    expect(note.props.numberOfLines).toBeUndefined();
    const label = screen.getByText("Poison control");
    expect(label.props.numberOfLines).toBeUndefined();
    const labelled = screen
      .getAllByRole("button")
      .filter((b: any) => String(b.props.accessibilityLabel ?? "").includes("Line open 24 hours, interpreters available"));
    expect(labelled.length).toBe(1);
  });
});
