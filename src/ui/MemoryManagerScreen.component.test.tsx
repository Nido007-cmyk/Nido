/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// 0.1.128 (auditoría profunda M-5/M-6): «Mi memoria» pagina (lo que pasa
// del tope se ve y se puede borrar) y enseña de dónde viene cada dato.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("./theme", () => {
  const { daylightTheme } = require("./theme/colors");
  const { getTypography } = require("./theme/typography");
  return {
    useTheme: () => ({
      themeId: "daylight",
      fontScale: "standard",
      colors: daylightTheme,
      typography: getTypography("standard"),
      setTheme: async () => {},
      setFontScale: async () => {},
    }),
  };
});

const stableT = (key: string) => key;
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: stableT, i18n: { language: "es" } }),
}));

jest.mock("../services/haptics", () => ({
  impact: jest.fn(),
  ImpactFeedbackStyle: { Light: "light" },
}));

type Row = { id: string; content: string; source: string };
let mockFacts: Row[] = [];
let mockNotes: { id: string; title: string; body: string }[] = [];
const getFactsCalls: number[] = [];

jest.mock("../agent/memory/memoryStore", () => ({
  getFacts: async (limit: number) => {
    getFactsCalls.push(limit);
    return mockFacts.slice(0, limit);
  },
  deleteFact: async () => {},
  getPeople: async () => [],
  deletePerson: async () => {},
  listNotes: async (limit: number) => mockNotes.slice(0, limit),
  deleteNote: async () => {},
  listReminders: async () => [],
  deleteReminder: async () => {},
  completeReminder: async () => {},
}));

jest.mock("../agent/loop/toolRouter", () => ({ reminderWhen: () => "" }));

const facts = (n: number, source = "user"): Row[] =>
  Array.from({ length: n }, (_, i) => ({ id: `f${i}`, content: `dato ${i}`, source }));

async function renderScreen() {
  const { MemoryManagerScreen } = require("./MemoryManagerScreen");
  await render(<MemoryManagerScreen onClose={() => {}} />);
}

describe("MemoryManagerScreen · paginación (M-5)", () => {
  beforeEach(() => {
    mockFacts = [];
    mockNotes = [];
    getFactsCalls.length = 0;
  });

  it("con más de 100 datos: enseña 100 y «Ver más»; al pulsarlo enseña los siguientes, hasta el último", async () => {
    mockFacts = facts(230);
    await renderScreen();
    expect(await screen.findByText("dato 99")).toBeTruthy();
    expect(screen.queryByText("dato 100")).toBeNull();
    await fireEvent.press(screen.getByLabelText("memoryManager.loadMore"));
    expect(await screen.findByText("dato 199")).toBeTruthy();
    expect(screen.queryByText("dato 200")).toBeNull();
    await fireEvent.press(screen.getByLabelText("memoryManager.loadMore"));
    expect(await screen.findByText("dato 229")).toBeTruthy();
    // Ya no queda nada: sin botón.
    expect(screen.queryByLabelText("memoryManager.loadMore")).toBeNull();
    // Se pide una fila de más para saber si sigue.
    expect(getFactsCalls).toEqual([101, 201, 301]);
  });

  it("con 100 justos no hay «Ver más»", async () => {
    mockFacts = facts(100);
    await renderScreen();
    expect(await screen.findByText("dato 99")).toBeTruthy();
    expect(screen.queryByLabelText("memoryManager.loadMore")).toBeNull();
  });

  it("las notas también pasan del tope de 50", async () => {
    mockNotes = Array.from({ length: 60 }, (_, i) => ({ id: `n${i}`, title: `nota ${i}`, body: "" }));
    await renderScreen();
    await fireEvent.press(screen.getByLabelText("memoryManager.tabs.notes"));
    expect(await screen.findByText("nota 49")).toBeTruthy();
    expect(screen.queryByText("nota 50")).toBeNull();
    await fireEvent.press(screen.getByLabelText("memoryManager.loadMore"));
    expect(await screen.findByText("nota 59")).toBeTruthy();
  });
});

describe("MemoryManagerScreen · la fuente de cada dato (M-6)", () => {
  it("los datos del dueño, de un contacto y deducidos se distinguen", async () => {
    mockFacts = [
      { id: "a", content: "mi perro se llama Toby", source: "user" },
      { id: "b", content: "peer:abc: cumple de Ana el 3", source: "peer" },
      { id: "c", content: "le gusta el café", source: "inferred" },
    ];
    await renderScreen();
    expect(await screen.findByText("memoryManager.source.user")).toBeTruthy();
    expect(screen.getByText("memoryManager.source.peer")).toBeTruthy();
    expect(screen.getByText("memoryManager.source.inferred")).toBeTruthy();
  });
});

// Auditoría de UI 2026-12-15 (familia del fallo de Contactos): con la letra
// grande del sistema, «Recordatorios»/«Lembretes» se salía por la derecha
// de la fila de pestañas en 360 dp. La fila baja de línea en su lugar.
describe("MemoryManagerScreen · las pestañas no se salen", () => {
  it("la fila de pestañas envuelve", async () => {
    const { StyleSheet } = require("react-native");
    mockFacts = [];
    await renderScreen();
    const tab = screen.getByLabelText("memoryManager.tabs.reminders");
    let row = tab.parent;
    while (row && StyleSheet.flatten(row.props?.style)?.flexDirection !== "row") row = row.parent;
    expect(row).not.toBeNull();
    expect(StyleSheet.flatten(row!.props.style).flexWrap).toBe("wrap");
  });
});
