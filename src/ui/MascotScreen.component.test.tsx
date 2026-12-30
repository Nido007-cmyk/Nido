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
// La fila de descarga habla con el catálogo y el gestor de descargas: aquí solo importa que esté donde toca.
jest.mock("./mascot/ExtrasRow", () => {
  const { Text } = jest.requireActual("react-native") as typeof import("react-native");
  return { ExtrasRow: () => <Text testID="mascot-extras">extras</Text> };
});

import { layersOf, OFFICIAL_LOOK, wearSet } from "../mascot/look";
import { HomeMascot, homeMascotSize } from "./chat/HomeMascot";
import { MascotCard } from "./MascotCard";
import { MascotScreen } from "./MascotScreen";
import { MASCOT_LAYERS } from "./mascot/layers.generated";
import { resetLookForTests } from "./mascot/lookStore";
import { setExtrasForTests } from "./mascot/extras";
import { describeChange, editorFigure } from "./MascotScreen";
import { NidoMascot } from "./components/calm/NidoMascot";
import { hopRoom, HOP_REACH } from "./mascot/hop";
import { AccessibilityInfo, Keyboard, StyleSheet } from "react-native";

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
  // Con el aire de su salto encima (2026-12-25, F1).
  for (const room of [150, 220, 260, 300]) for (const button of [false, true]) {
    const size = homeMascotSize(room, 900, button);
    expect(size + hopRoom(size) + 40 + (button ? 48 : 0)).toBeLessThanOrEqual(room + 1);
  }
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

/** Auditoría de la mascota (2026-12-25): F1, F3, F5, F6, F7 y F8. */
describe("auditoría de la mascota", () => {
  const NAMES = new Map(Object.entries(MASCOT_LAYERS).map(([name, l]) => [JSON.stringify(l.src), name]));
  const pieces = () => screen.container.queryAll((n) => n.type === "Image").map((n) => NAMES.get(JSON.stringify(n.props.source))).filter(Boolean) as string[];
  const asleep = () => pieces().includes("lids-closed-left");

  it("F1: si puede saltar, trae encima el aire del salto; si no, no", async () => {
    mockSaved = OFFICIAL_LOOK;
    const jumpy = await render(<NidoMascot role="guide" size={100} />);
    await act(async () => {});
    expect(jumpy.container.queryAll((n) => StyleSheet.flatten(n.props.style)?.paddingTop === hopRoom(100)).length).toBeGreaterThan(0);
    await jumpy.unmount();
    const quiet = await render(<NidoMascot role="guide" size={100} playful={false} />);
    await act(async () => {});
    expect(quiet.container.queryAll((n) => StyleSheet.flatten(n.props.style)?.paddingTop === hopRoom(100)).length).toBe(0);
  });

  it("F1 y F7: en el editor deja el aire del salto y no se estira hasta verse borroso", () => {
    for (const [width, room, ratio] of [[390, 300, 3], [390, 420, 2.75], [800, 900, 2], [360, 200, 2]]) {
      const size = editorFigure(width, room, ratio);
      expect((room - size) / 2).toBeGreaterThanOrEqual(Math.max(12, size * HOP_REACH) - 0.5);
      expect(size * ratio).toBeLessThanOrEqual(720 * 1.25 + 1);
    }
    expect(editorFigure(390, 10, 3)).toBe(0);
  });

  it("F3: se duerme al minuto, pero tocar el inicio o escribir lo despierta", async () => {
    jest.useFakeTimers();
    try {
      const keys: Record<string, () => void> = {};
      jest.spyOn(Keyboard, "addListener").mockImplementation(((event: string, fn: () => void) => {
        keys[event] = fn;
        return { remove: () => {} };
      }) as never);
      mockSaved = OFFICIAL_LOOK;
      const view = await render(<HomeMascot onDress={() => {}} room={320} poke={0} />);
      await act(async () => {});
      await act(async () => { jest.advanceTimersByTime(59_000); });
      await view.rerender(<HomeMascot onDress={() => {}} room={320} poke={1} />);
      await act(async () => { jest.advanceTimersByTime(59_000); });
      expect(asleep()).toBe(false);
      await act(async () => { keys.keyboardDidShow?.(); });
      await act(async () => { jest.advanceTimersByTime(5 * 60_000); });
      expect(asleep()).toBe(false);
      await act(async () => { keys.keyboardDidHide?.(); });
      await act(async () => { jest.advanceTimersByTime(61_000); });
      expect(asleep()).toBe(true);
    } finally {
      jest.useRealTimers();
      jest.restoreAllMocks();
    }
  });

  it("F5: hasta saber cómo va, el inicio no lo enseña (y luego no cambia de tamaño)", async () => {
    let answer: (l: MascotLook | null) => void = () => {};
    const settings = jest.requireMock("../models/settings") as { getMascotLook: () => Promise<MascotLook | null> };
    const real = settings.getMascotLook;
    settings.getMascotLook = () => new Promise((r) => (answer = r));
    try {
      await render(<HomeMascot onDress={() => {}} room={320} />);
      await act(async () => {});
      expect(screen.toJSON()).toBeNull();
      await act(async () => answer(null));
      await waitFor(() => expect(screen.getByTestId("home-dress-mascot")).toBeTruthy());
    } finally {
      settings.getMascotLook = real;
    }
  });

  it("F6: con la letra grande, las pestañas, el interruptor y los botones siguen en la pantalla", async () => {
    mockSaved = OFFICIAL_LOOK;
    jest.spyOn(require("react-native").PixelRatio, "getFontScale").mockReturnValue(2);
    try {
      await render(<MascotScreen onClose={() => {}} />);
      await act(async () => {});
      expect(screen.getByRole("tab", { name: "mascot.parts.sets" })).toBeTruthy();
      expect(screen.getByTestId("mascot-hide")).toBeTruthy();
      expect(screen.getByText("mascot.surprise")).toBeTruthy();
    } finally {
      jest.restoreAllMocks();
    }
  });

  it("F8: con lector de pantalla dice cómo quedó tras un cambio", async () => {
    const t = ((k: string, o?: { list?: string }) => (o?.list ? `${k}(${o.list})` : k)) as never;
    expect(describeChange(OFFICIAL_LOOK, { ...OFFICIAL_LOOK, outfit: "hoodie-blue", face: "wink" }, t)).toBe(
      "mascot.nowWearing(mascot.parts.outfit: mascot.options.outfit.hoodie mascot.colors.blue, mascot.parts.face: mascot.options.face.wink)",
    );
    expect(describeChange(OFFICIAL_LOOK, OFFICIAL_LOOK, t)).toBe("");
    jest.spyOn(AccessibilityInfo, "isScreenReaderEnabled").mockResolvedValue(true);
    const say = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    try {
      mockSaved = OFFICIAL_LOOK;
      await render(<MascotScreen onClose={() => {}} />);
      await act(async () => {});
      await fireEvent.press(set("explorer"));
      expect(say).toHaveBeenCalledWith(expect.stringContaining("mascot.nowWearing"));
    } finally {
      jest.restoreAllMocks();
    }
  });
});

/**
 * Los complementos van como descarga aparte (2026-12-29): sin el paquete no se
 * ofrecen, la fila dice cuánto pesan, y lo que se llevaba de ellos se ve con lo de fábrica.
 */
describe("los complementos, aparte", () => {
  beforeEach(() => {
    resetLookForTests();
    mockSaved = null;
    setExtrasForTests(null);
  });

  it("sin el paquete no se ofrecen, y la fila de descarga está en sombreros, en la mano y lugar", async () => {
    await render(<MascotScreen onClose={() => {}} />);
    for (const part of ["hat", "object", "scene"]) {
      await tab(part);
      expect(screen.getByTestId("mascot-extras")).toBeTruthy();
    }
    await tab("hat");
    expect(screen.queryByRole("radio", { name: "mascot.parts.hat: mascot.options.hat.beret" })).toBeNull();
    await tab("face");
    expect(screen.queryByTestId("mascot-extras")).toBeNull();
  });

  it("con el paquete instalado se ofrecen", async () => {
    setExtrasForTests({ ready: true, layers: {}, thumbs: {}, avatar: {}, sprout: {}, scenes: {} });
    await render(<MascotScreen onClose={() => {}} />);
    await tab("hat");
    expect(screen.getByRole("radio", { name: "mascot.parts.hat: mascot.options.hat.beret" })).toBeTruthy();
    await tab("scene");
    expect(screen.getByRole("radio", { name: "mascot.parts.scene: mascot.options.scene.beach" })).toBeTruthy();
  });

  it("lo guardado con un complemento se ve con lo de fábrica si el paquete no está, sin perder lo guardado", async () => {
    mockSaved = { ...OFFICIAL_LOOK, hat: "beret", outfit: "hoodie-blue" };
    const view = await render(<MascotScreen onClose={() => {}} />);
    await act(async () => { await Promise.resolve(); });
    const names = view.container.queryAll((n) => n.type === "Image").map((n) => JSON.stringify(n.props.source));
    expect(names).toContain(JSON.stringify(MASCOT_LAYERS["hat-felt-cream"].src));
    expect(mockSaved.hat).toBe("beret");
  });
});

describe("2026-12-29: abrir el editor en un Android de verdad", () => {
  // En una tablet emulada, el editor se cerraba al abrirlo: «Cannot read property 'layout' of null».
  // React Native recicla el evento de onLayout, y la función que se le pasaba a setFrame leía
  // e.nativeEvent cuando ya era null. La altura se lee al momento.
  it("las medidas del marco se leen dentro del evento, no después", async () => {
    await render(<MascotScreen onClose={() => {}} />);
    for (const [id, h] of [["mascot-frame-top", 80], ["mascot-frame-tabs", 44], ["mascot-frame-bottom", 64]] as const) {
      const ev: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } | null } = { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: h } } };
      const onLayout = screen.getByTestId(id).props.onLayout as (e: unknown) => void;
      await act(async () => {
        onLayout(ev);
        ev.nativeEvent = null; // lo que hace React Native en cuanto vuelve el manejador
      });
    }
    expect(screen.getByTestId("mascot-hide")).toBeTruthy();
  });
});
