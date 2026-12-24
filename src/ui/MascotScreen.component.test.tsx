/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Tu mascota: cada toque se ve y se guarda; lo que falla al guardar se deshace y se dice. */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import React from "react";
import type { MascotLook } from "../mascot/look";

let mockSaved: MascotLook | null = null;
const mockSave = jest.fn(async (l: MascotLook) => void (mockSaved = l));
let mockHidden = false;
const mockSaveHidden = jest.fn(async (h: boolean) => void (mockHidden = h));
jest.mock("../models/settings", () => ({
  getMascotLook: async () => mockSaved,
  setMascotLook: (l: MascotLook) => mockSave(l),
  getMascotHidden: async () => mockHidden,
  setMascotHidden: (h: boolean) => mockSaveHidden(h),
}));
jest.mock("../services/haptics", () => ({ impact: jest.fn(), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock("./theme/ThemeContext", () => {
  const { daylightTheme } = jest.requireActual("./theme/colors") as typeof import("./theme/colors");
  return { useTheme: () => ({ themeId: "daylight", fontScale: "standard", colors: daylightTheme }) };
});
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

import { layersOf, OFFICIAL_LOOK, wearSet } from "../mascot/look";
import { HomeMascot, homeMascotSize } from "./chat/HomeMascot";
import { MascotCard } from "./MascotCard";
import { MascotScreen } from "./MascotScreen";
import { MASCOT_LAYERS } from "./mascot/layers.generated";
import { resetLookForTests } from "./mascot/lookStore";

const option = (part: string, name: string) => screen.getByRole("radio", { name: `mascot.parts.${part}: mascot.options.${part}.${name}` });
const chosen = (part: string, name: string) => option(part, name).props.accessibilityState.checked as boolean;
const set = (name: string) => screen.getByRole("radio", { name: `mascot.parts.sets: mascot.sets.${name}` });
const tab = (name: string) => fireEvent.press(screen.getByRole("tab", { name: `mascot.parts.${name}` }));

beforeEach(() => {
  mockSaved = null;
  mockHidden = false;
  mockSaveHidden.mockReset();
  mockSaveHidden.mockImplementation(async (h) => void (mockHidden = h));
  mockSave.mockReset();
  mockSave.mockImplementation(async (l) => void (mockSaved = l));
  resetLookForTests();
});

describe("vestirla", () => {
  it("un conjunto la viste de una vez; después se cambia pieza a pieza", async () => {
    await render(<MascotScreen onClose={() => {}} />);
    await waitFor(() => expect(mockSave).toHaveBeenCalledWith(OFFICIAL_LOOK)); // la primera visita queda apuntada
    expect(set("home").props.accessibilityState.checked).toBe(true);
    await fireEvent.press(set("explorer"));
    const explorer = wearSet(OFFICIAL_LOOK, "explorer");
    expect(mockSave).toHaveBeenLastCalledWith(explorer);
    await tab("extra");
    await fireEvent.press(option("extra", "glasses"));
    expect(mockSave).toHaveBeenLastCalledWith({ ...explorer, extra: "glasses" });
  });

  it("la prenda se elige por su forma y, aparte, por su color", async () => {
    mockSaved = OFFICIAL_LOOK;
    await render(<MascotScreen onClose={() => {}} />);
    await tab("outfit");
    expect(chosen("outfit", "knit")).toBe(true);
    await fireEvent.press(option("outfit", "hoodie"));
    expect(mockSave).toHaveBeenLastCalledWith({ ...OFFICIAL_LOOK, outfit: "hoodie-coral" });
    await fireEvent.press(screen.getByRole("radio", { name: "mascot.color: mascot.colors.lilac" }));
    expect(mockSave).toHaveBeenLastCalledWith({ ...OFFICIAL_LOOK, outfit: "hoodie-lilac" });
    // Un sombrero de un solo color no enseña colores: enseña su nombre.
    await tab("hat");
    await fireEvent.press(option("hat", "straw"));
    expect(screen.queryAllByRole("radio", { name: /^mascot\.color:/ })).toEqual([]);
    expect(mockSave).toHaveBeenLastCalledWith({ ...OFFICIAL_LOOK, outfit: "hoodie-lilac", hat: "straw" });
  });

  it("al elegir una cara se ve esa, no la de alegría", async () => {
    mockSaved = OFFICIAL_LOOK;
    await render(<MascotScreen onClose={() => {}} />);
    const drawn = () => {
      const sources = screen.getByTestId("mascot-stage", { includeHiddenElements: true }).queryAll((n) => n.type === "Image").map((n) => JSON.stringify(n.props.source));
      return (name: "brows-left" | "lids-happy-left") => sources.includes(JSON.stringify(MASCOT_LAYERS[name].src));
    };
    await tab("face");
    await fireEvent.press(option("face", "brave"));
    expect(drawn()("brows-left")).toBe(true);
    // Con cualquier otra cosa sí salta de alegría.
    await tab("extra");
    await fireEvent.press(option("extra", "glasses"));
    expect(drawn()("brows-left")).toBe(false);
  });

  it("«Sorpréndeme» cambia algo y «Como de fábrica» lo deja como vino", async () => {
    mockSaved = { ...OFFICIAL_LOOK, outfit: "hoodie-blue" };
    await render(<MascotScreen onClose={() => {}} />);
    await waitFor(() => expect(set("home").props.accessibilityState.checked).toBe(false));
    await fireEvent.press(screen.getByRole("button", { name: "mascot.surprise" }));
    expect(mockSave.mock.calls.at(-1)?.[0]).not.toEqual({ ...OFFICIAL_LOOK, outfit: "hoodie-blue" });
    await fireEvent.press(screen.getByRole("button", { name: "mascot.reset" }));
    expect(mockSave).toHaveBeenLastCalledWith(OFFICIAL_LOOK);
    expect(screen.getByRole("button", { name: "mascot.reset" }).props.accessibilityState.disabled).toBe(true);
  });

  it("si no se puede guardar, vuelve a lo que llevaba y lo dice", async () => {
    mockSaved = OFFICIAL_LOOK;
    await render(<MascotScreen onClose={() => {}} />);
    mockSave.mockRejectedValue(new Error("disco lleno"));
    await fireEvent.press(set("winter"));
    await waitFor(() => expect(screen.getByText("mascot.notSaved")).toBeTruthy());
    expect(set("home").props.accessibilityState.checked).toBe(true);
  });
});

describe("en el inicio del chat", () => {
  it("ofrece vestirla solo mientras nadie lo haya hecho", async () => {
    const dress = jest.fn();
    const first = await render(<HomeMascot onDress={dress} room={320} />);
    await waitFor(() => expect(screen.getByTestId("home-dress-mascot")).toBeTruthy());
    await fireEvent.press(screen.getByTestId("home-dress-mascot"));
    expect(dress).toHaveBeenCalled();
    await first.unmount();
    resetLookForTests();
    mockSaved = OFFICIAL_LOOK;
    await render(<HomeMascot onDress={dress} room={320} />);
    await act(async () => {});
    expect(screen.queryByTestId("home-dress-mascot")).toBeNull();
  });
});

it("en el inicio NIDO cabe entero o no sale", () => {
  expect(homeMascotSize(null, 900, false)).toBe(180);
  expect(homeMascotSize(320, 900, false)).toBe(240);
  expect(homeMascotSize(220, 900, false)).toBe(180);
  expect(homeMascotSize(220, 900, true)).toBeLessThanOrEqual(220 - 48);
  // Con el teclado abierto o la letra muy grande no queda sitio.
  expect(homeMascotSize(90, 900, false)).toBe(0);
});

it("la figura pinta las piezas del aspecto, en su orden", async () => {
  mockSaved = OFFICIAL_LOOK;
  await render(<MascotScreen onClose={() => {}} />);
  const images = screen.getByTestId("mascot-stage", { includeHiddenElements: true });
  // Las piezas (con el brazo que levanta para saludar), el resplandor y la sombra.
  expect(images.queryAll((n) => n.type === "Image").length).toBe(layersOf(OFFICIAL_LOOK, "smile", ["left"]).length + 2);
});

describe("2026-12-23: esconder a NIDO", () => {
  const hide = () => screen.getByTestId("mascot-hide");
  it("de fábrica se ve; el interruptor lo esconde del inicio y queda guardado", async () => {
    mockSaved = OFFICIAL_LOOK;
    const page = await render(<MascotScreen onClose={() => {}} />);
    await act(async () => {});
    expect(hide().props.accessibilityState.checked).toBe(false);
    await fireEvent.press(hide());
    expect(mockSaveHidden).toHaveBeenLastCalledWith(true);
    expect(hide().props.accessibilityState.checked).toBe(true);
    // En su propia pantalla sigue a la vista, para poder volver a encenderlo.
    expect(screen.getByTestId("mascot-stage", { includeHiddenElements: true })).toBeTruthy();
    await page.unmount();
    await render(<HomeMascot onDress={() => {}} room={320} />);
    await act(async () => {});
    expect(screen.queryByTestId("home-dress-mascot")).toBeNull();
    expect(screen.toJSON()).toBeNull();
  });

  it("su tarjeta de Ajustes sigue saliendo, con NIDO, para volver a él", async () => {
    mockSaved = OFFICIAL_LOOK;
    mockHidden = true;
    await render(<MascotCard onPress={() => {}} />);
    await act(async () => {});
    expect(screen.getByTestId("mascot-card")).toBeTruthy();
  });

  it("si no se puede guardar, vuelve a como estaba y lo dice", async () => {
    mockSaved = OFFICIAL_LOOK;
    await render(<MascotScreen onClose={() => {}} />);
    await act(async () => {});
    mockSaveHidden.mockRejectedValue(new Error("disco lleno"));
    await fireEvent.press(hide());
    await waitFor(() => expect(screen.getByText("mascot.notSaved")).toBeTruthy());
    expect(hide().props.accessibilityState.checked).toBe(false);
  });
});
