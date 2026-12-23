/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Defecto D + auditoría de telemetría (pasada 0.1.106, foto del
 * dueño 2026-11-16 07:44 MST): en el cajón lateral, las etiquetas
 * «RAM» y «DISCO» se rompían en vertical, letra por letra («R A M»,
 * «DI SC O»), porque la columna de la etiqueta medía 28 px fijos sin
 * protección contra el encogido. Y las cifras no medían lo que la
 * etiqueta afirma: el denominador era una constante de PRESUPUESTO
 * del manifiesto (12 GB / 50 GB, los topes de la auditoría bounty),
 * no la RAM ni el disco del aparato, y el «DISCO» numeraba solo los
 * archivos del catálogo de NIDO. El dueño: «Asegurarnos que esos
 * datos se miden realmente».
 *
 * Contrato fijado:
 * - La etiqueta va ENTERA en su línea: sin ancho fijo que la parta,
 *   sin encoger (flexShrink 0) y a una línea (numberOfLines 1), en
 *   el ancho real del cajón (drawerWidthFor = min(310, 82 %) con
 *   padding 16 → 278 px útiles en la Tab A9+) y a escala de fuente
 *   grande (aquí, caption a 24 px: el doble).
 * - RAM = RSS real del proceso (ram-monitor) sobre la RAM TOTAL
 *   real del aparato (getDeviceTotalRamBytes), no sobre el tope.
 * - DISCO = disco real usado (capacidad total − libre, vía
 *   expo-file-system) sobre la capacidad total real; la fila no
 *   enseña cifra hasta que la primera medición llega.
 * - tok/s: un turno sin generación (guía literal, texto seguro) no
 *   fabrica un «0,0»: la fila solo enseña la última tasa REAL.
 */
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen, act } from "@testing-library/react-native";

jest.mock("./theme", () => ({
  useTheme: () => ({
    colors: {
      bg: { modalOverlay: "rgba(0,0,0,0.5)" },
      text: { dim: "#888", muted: "#999", accentCyan: "#0ff" },
      border: { default: "#333", subtle: "#444" },
      emerald: { 400: "#0f0" },
      crimson: { 500: "#f00" },
      cyan: { 400: "#0ff" },
    },
    typography: {
      // Escala de fuente grande: el caption al doble de su tamaño.
      ui: { caption: { fontSize: 24 } },
      mono: { xs: { fontSize: 10 } },
    },
  }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, opts?: { rate?: string }) =>
      k === "drawerFooterStats.ram"
        ? "RAM"
        : k === "drawerFooterStats.disk"
          ? "DISCO"
          : k === "drawerFooterStats.lastQuery"
            ? `última consulta · ${opts?.rate ?? "?"} tok/s`
            : k,
    i18n: { language: "es" },
  }),
}));

const GB = 1024 * 1024 * 1024;
const mockStorage = { value: null as { totalBytes: number; freeBytes: number } | null };
jest.mock("ram-monitor", () => ({
  // Un aparato de 8 GB con 1,2 GB residentes del proceso. (No es la Tab A9+
  // del dueño: esa tiene 3416 MiB de RAM total real, la de sus fotos.)
  getMemoryInfo: () => ({ rssBytes: 1.2 * GB, totalPssBytes: 1.3 * GB }),
  getDeviceTotalRamBytes: () => 8 * GB,
  getStorageInfo: () => mockStorage.value,
}));

jest.mock("expo-file-system/legacy", () => ({
  getTotalDiskCapacityAsync: async () => 128 * GB,
  getFreeDiskStorageAsync: async () => 100 * GB,
}));

const mockStorageUsageSpy = jest.fn(async () => 999 * GB);
jest.mock("../models/ModelManager", () => ({
  ModelManager: class {
    currentStorageUsageBytes = mockStorageUsageSpy;
  },
}));

let mockStatsCallback: ((s: { tokPerSec: number }) => void) | null = null;
jest.mock("../services/telemetry", () => ({
  // El último turno registrado fue una guía literal: sin generación.
  getLastQueryStats: () => ({ tokPerSec: 0 }),
  subscribeQueryStats: (cb: (s: { tokPerSec: number }) => void) => {
    mockStatsCallback = cb;
    return () => {};
  },
}));

import { DrawerFooterStats } from "./DrawerFooterStats";

describe("DrawerFooterStats · etiquetas enteras y cifras que miden de verdad", () => {
  it("RAM y DISCO se leen enteros en su línea, sin ancho que los parta", async () => {
    await render(<DrawerFooterStats />);
    const ram = await screen.findByText("RAM");
    const disco = await screen.findByText("DISCO");
    for (const label of [ram, disco]) {
      expect(label.props.numberOfLines).toBe(1);
      const style = Object.assign({}, ...(Array.isArray(label.props.style) ? label.props.style : [label.props.style]));
      expect(style.flexShrink).toBe(0);
      expect(style.width).toBeUndefined();
    }
  });

  it("RAM: el denominador es la RAM total real del aparato (8 GB), no el presupuesto de 12", async () => {
    await render(<DrawerFooterStats />);
    expect(await screen.findByText("1,2 GiB / 8 GiB")).toBeTruthy();
    expect(screen.queryByText(/12 GiB/)).toBeNull();
  });

  it("DISCO: usado y total son el disco real (128 − 100 = 28), no el catálogo contra 50", async () => {
    await render(<DrawerFooterStats />);
    expect(await screen.findByText("28 GiB / 128 GiB")).toBeTruthy();
    expect(screen.queryByText(/50 GiB/)).toBeNull();
    expect(mockStorageUsageSpy).not.toHaveBeenCalled();
  });

  it("tok/s: un turno sin generación no fabrica un 0,0; la última tasa real se queda", async () => {
    await render(<DrawerFooterStats />);
    await screen.findByText("1,2 GiB / 8 GiB");
    expect(screen.queryByText(/tok\/s/)).toBeNull();
    await act(async () => mockStatsCallback?.({ tokPerSec: 12.34 }));
    expect(await screen.findByText("última consulta · 12,3 tok/s")).toBeTruthy();
    // Un turno de guía literal registra 0: la fila NO se degrada a 0,0.
    await act(async () => mockStatsCallback?.({ tokPerSec: 0 }));
    expect(screen.queryByText(/· 0 tok\/s/)).toBeNull();
    expect(screen.getByText("última consulta · 12,3 tok/s")).toBeTruthy();
  });
});

// 0.1.119 (foto del dueño): con «RAM (NIDO)» y la letra grande del
// sistema, la cifra se cortaba («3.3..») y la barra desaparecía porque las
// tres piezas compartían una fila. Ahora la barra va en su propia línea.
describe("DrawerFooterStats · cifra entera y barra visible (0.1.119)", () => {
  const { DrawerFooterStats } = require("./DrawerFooterStats");
  it("la cifra no comparte fila con la barra", async () => {
    await render(<DrawerFooterStats />);
    const value = await screen.findByTestId("drawer-ram-value");
    const row = value.parent?.parent ?? value.parent;
    // La fila de la cifra solo tiene etiqueta y cifra (dos textos).
    const texts = (row?.children ?? []).filter((c: any) => typeof c !== "string");
    expect(texts.length).toBeLessThanOrEqual(2);
    expect(value.props.children).toBe("1,2 GiB / 8 GiB");
  });
});

// 0.1.151 (foto del dueño, Tab A9+ con letra grande, 2026-12-16): la cifra
// de la RAM seguía recortándose por los dos lados («.3 GiB / 3...») porque
// iba a una línea y encogía para dejar sitio a «RAM (NIDO)».
describe("DrawerFooterStats · la cifra nunca se recorta (0.1.151)", () => {
  const { DrawerFooterStats } = require("./DrawerFooterStats");
  const flat = (node: any) =>
    Object.assign({}, ...(Array.isArray(node.props.style) ? node.props.style.flat() : [node.props.style]));
  it("la cifra no lleva tope de líneas ni encoge, y la fila envuelve", async () => {
    await render(<DrawerFooterStats />);
    for (const id of ["drawer-ram-value", "drawer-disk-value"]) {
      const value = await screen.findByTestId(id);
      expect(value.props.numberOfLines).toBeUndefined();
      const style = flat(value);
      expect(style.flexShrink).toBe(0);
      expect(style.maxWidth).toBe("100%");
      expect(style.textAlign).toBe("right");
      let row: any = value.parent;
      while (row && flat(row).flexDirection !== "row") row = row.parent;
      expect(flat(row).flexWrap).toBe("wrap");
    }
  });

  it("el tamaño y lo libre son los que dice Android en Ajustes; sin ellos, la partición de datos", async () => {
    mockStorage.value = { totalBytes: 256 * GB, freeBytes: 200 * GB };
    const ui = await render(<DrawerFooterStats />);
    expect(await screen.findByText(/56.*256/)).toBeTruthy();
    await ui.unmount();
    mockStorage.value = null;
    await render(<DrawerFooterStats />);
    expect(await screen.findByText(/28.*128/)).toBeTruthy();
  });

  it("con el menú cerrado no se mide nada; al abrirlo, sí", async () => {
    const { getMemoryInfo } = jest.requireMock("ram-monitor") as { getMemoryInfo: () => unknown };
    const mod = jest.requireMock("ram-monitor") as Record<string, unknown>;
    const counted = jest.fn(getMemoryInfo);
    mod.getMemoryInfo = counted;
    jest.useFakeTimers();
    try {
      const ui = await render(<DrawerFooterStats visible={false} />);
      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });
      expect(counted).not.toHaveBeenCalled();
      await ui.rerender(<DrawerFooterStats visible />);
      await act(async () => {
        jest.advanceTimersByTime(5_100);
      });
      expect(counted.mock.calls.length).toBeGreaterThanOrEqual(2);
      await ui.rerender(<DrawerFooterStats visible={false} />);
      const settled = counted.mock.calls.length;
      await act(async () => {
        jest.advanceTimersByTime(60_000);
      });
      expect(counted.mock.calls.length).toBe(settled);
    } finally {
      jest.useRealTimers();
      mod.getMemoryInfo = getMemoryInfo;
    }
  });
});
