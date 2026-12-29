/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// UI común (2026-12-12): el kit de componentes. Se prueba lo que la
// auditoría pide a cada pieza: rol y nombre accesibles, estados que no
// dependen solo del color, el ancho de un botón que carga, la casilla y
// el interruptor que cambian, el error escrito, las tres acciones de un
// diálogo, el aviso que se anuncia, la letra que nunca baja de 12 y los
// colores de cada tono con contraste suficiente en los dos temas.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { AccessibilityInfo } from "react-native";
import { render, screen, fireEvent, act, waitFor } from "@testing-library/react-native";

let mockThemeId = "daylight";
let mockScale = "standard";
jest.mock("../theme/ThemeContext", () => ({
  useTheme: () => ({ themeId: mockThemeId, fontScale: mockScale }),
}));
jest.mock("../components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../components/PrivateTextInput", () => {
  const { TextInput } = jest.requireActual("react-native") as typeof import("react-native");
  return { PrivateTextInput: TextInput };
});
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));

const kit = require("./index") as typeof import("./index");
const { kitColors, kitText } = require("./theme") as typeof import("./theme");
const { buttonColors } = require("./Button") as typeof import("./Button");
const { pillColors } = require("./Chip") as typeof import("./Chip");
const { bannerColors } = require("./Banner") as typeof import("./Banner");
const { clampProgress } = require("./Progress") as typeof import("./Progress");
const { motionMs, motionDistance } = require("./useReducedMotion") as typeof import("./useReducedMotion");

function lum(hex: string): number {
  const ch = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

beforeEach(() => {
  mockThemeId = "daylight";
  mockScale = "standard";
});

describe("kit · letra y colores", () => {
  it("ningún papel baja de 12 y la escala de Ajustes los mueve", () => {
    for (const role of ["caption", "label", "body", "bodyLg", "title", "titleLg", "display", "mono"] as const) {
      expect(kitText(role, "compact").fontSize).toBeGreaterThanOrEqual(12);
      expect(kitText(role, "large").fontSize as number).toBeGreaterThan(kitText(role, "standard").fontSize as number);
    }
    expect(kitText("body").fontSize).toBe(15);
    expect(kitText("body").lineHeight).toBe(22);
  });

  it("los textos de botón, píldora y banda pasan 4,5:1 en claro y en oscuro", () => {
    const fallos: string[] = [];
    for (const id of ["daylight", "nightgarden"] as const) {
      const c = kitColors(id);
      for (const v of ["primary", "secondary", "tertiary", "danger"] as const) {
        const b = buttonColors(v, c);
        const bg = b.bg === "transparent" ? c.bgPage : b.bg;
        if (ratio(b.fg, bg) < 4.5) fallos.push(`${id} botón ${v} ${ratio(b.fg, bg).toFixed(2)}`);
      }
      for (const t of ["neutral", "ok", "warning", "danger"] as const) {
        const p = pillColors(t, c);
        if (ratio(p.fg, p.bg) < 4.5) fallos.push(`${id} píldora ${t} ${ratio(p.fg, p.bg).toFixed(2)}`);
      }
      for (const t of ["info", "warning", "danger"] as const) {
        const n = bannerColors(t, c);
        if (ratio(n.fg, n.bg) < 4.5) fallos.push(`${id} banda ${t} ${ratio(n.fg, n.bg).toFixed(2)}`);
        if (ratio(n.icon, n.bg) < 3) fallos.push(`${id} icono de banda ${t} ${ratio(n.icon, n.bg).toFixed(2)}`);
      }
    }
    expect(fallos).toEqual([]);
  });

  it("aviso y peligro van sobre sus fondos suaves", () => {
    for (const id of ["daylight", "nightgarden"] as const) {
      const c = kitColors(id);
      expect(pillColors("warning", c).bg).toBe(c.warningSoft);
      expect(pillColors("danger", c).bg).toBe(c.dangerSoft);
      expect(bannerColors("warning", c).bg).toBe(c.warningSoft);
      expect(bannerColors("danger", c).bg).toBe(c.dangerSoft);
    }
  });
});

describe("kit · movimiento", () => {
  it("con «Quitar animaciones» solo funde y no se mueve nada", () => {
    expect(motionMs("base", false)).toBe(200);
    expect(motionMs("base", true)).toBe(150);
    expect(motionDistance(true, 12)).toBe(0);
    expect(motionDistance(false, 40)).toBe(16);
    expect(motionDistance(false, 2)).toBe(8);
  });
});

describe("kit · componentes", () => {
  it("Button: rol y nombre; pulsar llama a onPress", async () => {
    const onPress = jest.fn();
    await render(<kit.Button label="Guardar" onPress={onPress} />);
    fireEvent.press(await screen.findByRole("button", { name: "Guardar" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it("Button cargando: sigue nombrado y con su texto, ocupado y sin pulsar", async () => {
    const onPress = jest.fn();
    await render(<kit.Button label="Guardar" onPress={onPress} loading />);
    const busy = await screen.findByRole("button", { name: "Guardar" });
    expect(busy.props.accessibilityState).toMatchObject({ busy: true, disabled: true });
    expect(await screen.findByText("Guardar")).toBeTruthy();
    fireEvent.press(busy);
    expect(onPress).not.toHaveBeenCalled();
  });

  it("IconButton y TopBar: el botón atrás y las acciones llevan nombre", async () => {
    const back = jest.fn();
    await render(
      <kit.TopBar title="Ajustes" onBack={back} actions={[{ icon: "search", accessibilityLabel: "Buscar", onPress: () => {} }]} />,
    );
    expect(await screen.findByRole("header", { name: "Ajustes" })).toBeTruthy();
    fireEvent.press(await screen.findByRole("button", { name: "kit.back" }));
    expect(back).toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Buscar" })).toBeTruthy();
  });

  it("SegmentedControl: la elegida se anuncia como seleccionada", async () => {
    const onChange = jest.fn();
    await render(
      <kit.SegmentedControl options={[{ value: "a", label: "Chats" }, { value: "b", label: "Guías" }]} value="a" onChange={onChange} />,
    );
    expect((await screen.findByRole("tab", { name: "Chats" })).props.accessibilityState).toMatchObject({ selected: true });
    expect((await screen.findByRole("tab", { name: "Guías" })).props.accessibilityState).toMatchObject({ selected: false });
    fireEvent.press(await screen.findByRole("tab", { name: "Guías" }));
    expect(onChange).toHaveBeenCalledWith("b");
  });

  it("SegmentedControl: una palabra sola se encoge antes que partirse; dos o más usan dos líneas", async () => {
    await render(
      <kit.SegmentedControl options={[{ value: "a", label: "Documentos" }, { value: "b", label: "Mis documentos" }]} value="a" onChange={() => {}} />,
    );
    const one = screen.getByText("Documentos").props;
    expect([one.numberOfLines, one.adjustsFontSizeToFit]).toEqual([1, true]);
    expect(one.minimumFontScale).toBeGreaterThanOrEqual(0.7);
    expect(screen.getByText("Mis documentos").props.numberOfLines).toBe(2);
  });

  it("Checkbox: casilla de verdad, marcada o no", async () => {
    const onChange = jest.fn();
    await render(<kit.Checkbox checked={false} onChange={onChange} label="Recordar" />);
    const box = await screen.findByRole("checkbox", { name: "Recordar" });
    expect(box.props.accessibilityState).toMatchObject({ checked: false });
    fireEvent.press(box);
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("Switch: dice si está encendido, no solo con el color, y apagado no responde si está bloqueado", async () => {
    const change = jest.fn();
    const view = await render(<kit.Switch value={false} onValueChange={change} accessibilityLabel="Voz" />);
    const sw = () => screen.getByRole("switch", { name: "Voz" });
    expect(sw().props.accessibilityState).toEqual({ checked: false, disabled: false });
    await fireEvent.press(sw());
    expect(change).toHaveBeenCalledWith(true);
    await view.rerender(<kit.Switch value onValueChange={change} accessibilityLabel="Voz" disabled />);
    expect(sw().props.accessibilityState).toEqual({ checked: true, disabled: true });
    await fireEvent.press(sw());
    expect(change).toHaveBeenCalledTimes(1);
  });

  it("ListRow con interruptor: toda la fila es el interruptor", async () => {
    const onValueChange = jest.fn();
    await render(<kit.ListRow title="Sonido" toggle={{ value: true, onValueChange }} />);
    const row = await screen.findByRole("switch", { name: "Sonido" });
    expect(row.props.accessibilityState).toMatchObject({ checked: true });
    fireEvent.press(row);
    expect(onValueChange).toHaveBeenCalledWith(false);
  });

  it("TextField: el error va escrito, no solo en rojo", async () => {
    await render(<kit.TextField label="Nombre" value="" onChangeText={() => {}} error="Falta el nombre" />);
    expect(await screen.findByLabelText("Nombre")).toBeTruthy();
    expect(await screen.findByText("Falta el nombre")).toBeTruthy();
  });

  it("Dialog: tres acciones, la primera en primario", async () => {
    const once = jest.fn();
    await render(
      <kit.Dialog
        visible
        title="¿Enviar?"
        onDismiss={() => {}}
        actions={[
          { label: "Solo esta vez", onPress: once },
          { label: "Siempre", onPress: () => {} },
          { label: "Nunca", onPress: () => {}, variant: "tertiary" },
        ]}
      />,
    );
    expect(await screen.findAllByRole("button")).toHaveLength(3);
    fireEvent.press(await screen.findByRole("button", { name: "Solo esta vez" }));
    expect(once).toHaveBeenCalled();
  });

  it("StatusPill y Banner: texto siempre, no solo color", async () => {
    await render(
      <>
        <kit.StatusPill label="Sin conexión" tone="warning" />
        <kit.Banner tone="danger" message="No se pudo guardar" action={{ label: "Reintentar", onPress: () => {} }} />
      </>,
    );
    expect(await screen.findByLabelText("Sin conexión")).toBeTruthy();
    expect(await screen.findByText("No se pudo guardar")).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Reintentar" })).toBeTruthy();
  });

  it("Toast: se anuncia al lector de pantalla", async () => {
    const spy = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
    jest.useFakeTimers();
    await render(<kit.Toast message="Copiado" tone="success" onHide={() => {}} />);
    await waitFor(() => expect(spy).toHaveBeenCalledWith("Copiado"));
    await act(async () => {
      jest.runOnlyPendingTimers();
    });
    jest.useRealTimers();
    spy.mockRestore();
  });

  it("ProgressBar: dice qué se espera y cuánto va; la fracción se acota", async () => {
    await render(<kit.ProgressBar label="Descargando el modelo" value={0.42} />);
    const bar = await screen.findByRole("progressbar", { name: "Descargando el modelo" });
    expect(bar.props.accessibilityValue).toMatchObject({ now: 42 });
    expect(clampProgress(2)).toBe(1);
    expect(clampProgress(Number.NaN)).toBe(0);
  });
});

describe("la hoja y el teclado", () => {
  it("con el teclado abierto la hoja sube por encima de él y al cerrarlo baja", async () => {
    const { Keyboard, StyleSheet, Text } = require("react-native") as typeof import("react-native");
    const on: Record<string, (e: unknown) => void> = {};
    const spy = jest.spyOn(Keyboard, "addListener").mockImplementation(((name: string, f: (e: unknown) => void) => { on[name] = f; return { remove: () => {} }; }) as never);
    const { SafeAreaInsetsContext } = require("react-native-safe-area-context") as typeof import("react-native-safe-area-context");
    await render(<SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 24, left: 0, right: 0 }}><kit.Sheet visible title="Escribir" onDismiss={() => {}} testID="hoja"><Text>dentro</Text></kit.Sheet></SafeAreaInsetsContext.Provider>);
    const low = () => StyleSheet.flatten(screen.getByTestId("hoja-root").props.style).paddingBottom;
    expect(low()).toBe(0);
    await act(async () => on.keyboardDidShow({ endCoordinates: { height: 320 } }));
    expect(low()).toBe(344);
    await act(async () => on.keyboardDidHide({}));
    expect(low()).toBe(0);
    spy.mockRestore();
  });
});
