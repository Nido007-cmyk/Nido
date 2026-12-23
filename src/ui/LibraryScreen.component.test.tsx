/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// La Biblioteca empieza por lo que ya se puede leer. Antes empezaba por el
// modelo de búsqueda y las descargas, y las guías eran un renglón al pie.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { PackGuideEntry } from "../rag/packs";

const mockState = { modelSetupProps: [] as Array<Record<string, unknown>>, packs: [] as Array<{ id: string; label: string }>, guides: {} as Record<string, PackGuideEntry[]>, fails: false };

jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("./PersonalDocumentsManager", () => ({ PersonalDocumentsManager: () => null }));
jest.mock("./ModelSetupScreen", () => ({
  ModelSetupScreen: (props: Record<string, unknown>) => {
    mockState.modelSetupProps.push(props);
    return null;
  },
}));
jest.mock("../rag/packs", () => ({
  isCatalogPack: () => true,
  knowledgePacks: async () => {
    if (mockState.fails) throw new Error("sin canal");
    return mockState.packs;
  },
  listPackGuides: async (id: string) => mockState.guides[id] ?? [],
}));

import es from "../i18n/locales/es.json";
import i18n from "../i18n";
import { LibraryScreen } from "./LibraryScreen";

const guide = (id: number, title: string, category: string, lang: string): PackGuideEntry => ({ id, title, category, lang }) as PackGuideEntry;
const nothing = { onOpenGuide: () => {}, onOpenPromptIdeas: () => {}, onOpenLibrary: () => {} };

beforeEach(async () => {
  await i18n.changeLanguage("es");
  mockState.modelSetupProps = [];
  mockState.fails = false;
  mockState.packs = [{ id: "mis-notas", label: "Mis notas" }, { id: "nido-viaje-e5", label: "x" }, { id: "nido-esencial", label: "y" }];
  mockState.guides = {
    "mis-notas": [guide(1, "Receta de la abuela", "Cocina", "")],
    "nido-viaje-e5": [guide(1, "Avería en la carretera", "Coche", "es"), guide(2, "Roadside breakdown", "Car", "en")],
    "nido-esencial": [guide(7, "Quemaduras", "Heridas", "es"), guide(8, "Fiebre en adultos", "Salud", "es"), guide(9, "Burns", "Wounds", "en")],
  };
});

describe("Biblioteca · las guías primero", () => {
  it("enseña las colecciones por su tema, las de la casa delante, y cuenta las del idioma de la app", async () => {
    await render(<LibraryScreen {...nothing} />);
    const names = (await screen.findAllByTestId(/^library-collection-/)).map((b) => b.props.accessibilityLabel);
    expect(names).toEqual(["Primeros auxilios y desastres. 2 guías", "Viajes y coche. 1 guía", "Mis notas. 1 guía"]);
  });

  it("tocar una colección abre el lector en ella", async () => {
    const onOpenLibrary = jest.fn();
    await render(<LibraryScreen {...nothing} onOpenLibrary={onOpenLibrary} />);
    await fireEvent.press(await screen.findByTestId("library-collection-nido-viaje"));
    expect(onOpenLibrary).toHaveBeenCalledWith({ packId: "nido-viaje-e5" });
  });

  it("buscar encuentra sin acentos y abre esa guía", async () => {
    const onOpenLibrary = jest.fn();
    await render(<LibraryScreen {...nothing} onOpenLibrary={onOpenLibrary} />);
    await fireEvent.changeText(await screen.findByLabelText(es.guideLibrary.search), "averia");
    await fireEvent.press(await screen.findByText("Avería en la carretera"));
    expect(onOpenLibrary).toHaveBeenCalledWith({ packId: "nido-viaje-e5", guideId: 1 });
    expect(screen.queryByTestId("library-collection-nido-viaje")).toBeNull();
  });

  it("si en su idioma no hay nada, busca en los otros; y si tampoco, lo dice", async () => {
    await render(<LibraryScreen {...nothing} />);
    const box = await screen.findByLabelText(es.guideLibrary.search);
    await fireEvent.changeText(box, "burns");
    expect(await screen.findByText("Burns")).toBeTruthy();
    await fireEvent.changeText(box, "zapatos");
    expect(await screen.findByText(es.guideLibrary.noMatch.replace("{{query}}", "zapatos"))).toBeTruthy();
  });

  it("un fallo al leerlas no se cuenta como «no hay guías»", async () => {
    const quiet = jest.spyOn(console, "warn").mockImplementation(() => {});
    mockState.fails = true;
    await render(<LibraryScreen {...nothing} />);
    expect(await screen.findByText(es.guideLibrary.loadFailed)).toBeTruthy();
    quiet.mockRestore();
  });

  it("aprender a usar NIDO y las ideas siguen a un toque", async () => {
    const onOpenGuide = jest.fn();
    const onOpenPromptIdeas = jest.fn();
    await render(<LibraryScreen {...nothing} onOpenGuide={onOpenGuide} onOpenPromptIdeas={onOpenPromptIdeas} />);
    await fireEvent.press(await screen.findByText(es.library.learnTitle));
    await fireEvent.press(await screen.findByText(es.library.promptIdeas));
    expect(onOpenGuide).toHaveBeenCalledTimes(1);
    expect(onOpenPromptIdeas).toHaveBeenCalledTimes(1);
  });
});

it("las descargas son las mismas de Ajustes, sin repetir las guías ni los documentos", async () => {
  await render(<LibraryScreen {...nothing} initialSection="packs" />);
  const knowledge = mockState.modelSetupProps.find((p) => p.section === "knowledge");
  expect(knowledge?.inLibrary).toBe(true);
  expect(knowledge?.onOpenLibrary).toBeUndefined();
});

// Auditoría de UI 2026-12-15 (familia del fallo de Contactos): en un tercio
// de 360 dp, «Meus documentos»/«Mis documentos» se cortaba con «…». Y con la letra
// al 130 % salía «Documento / s» (tablet emulada, 2026-12-23): una palabra sola se
// encoge; dos o más usan dos líneas (kit.component.test.tsx).
it("ninguna etiqueta del selector se corta ni se parte, y van centradas", async () => {
  await render(<LibraryScreen {...nothing} />);
  for (const text of [es.library.tabGuides, es.library.tabDocuments, es.library.tabPacks]) {
    const label = screen.getByText(text);
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
    expect(StyleSheet.flatten(label.props.style).textAlign).toBe("center");
  }
});
