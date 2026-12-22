/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Test de componente de MapScreen (tanda 2, G-M5): la pantalla del
// mapa no tenía test de componente. Aquí se prueba lo de las
// partidas M-106, M-107, M-108 y M-114 con dobles en cada frontera
// (descargas, presencia, geo, apertura de packs): lo que se
// renderiza de verdad es la pantalla y sus tarjetas reales.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { Alert } from "react-native";

const mockPresent = new Map<string, boolean>();
const mockDl = new Map<string, { downloading: boolean; progress?: number; error?: string }>();
let mockListener: (() => void) | null = null;
const mockStatusOf = jest.fn(async (asset: { id: string }) => ({
  present: mockPresent.get(asset.id) ?? false,
  outdated: false,
}));
const mockDeleteModel = jest.fn(async (_asset: unknown) => undefined);
const mockDiscard = jest.fn(async (_asset: unknown) => undefined);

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

const stableT = (key: string, opts?: Record<string, unknown>) => (opts ? `${key}:${JSON.stringify(opts)}` : key);
jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: stableT, i18n: { language: "es" } }),
}));

jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("./Toast", () => ({ Toast: () => null }));
jest.mock("../services/haptics", () => ({
  impact: jest.fn(),
  notification: jest.fn(),
  setHapticsEnabledCache: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));
jest.mock("expo-clipboard", () => ({
  setStringAsync: jest.fn(async () => true),
  getStringAsync: jest.fn(async () => ""),
}));

jest.mock("../services/downloadManager", () => ({
  subscribeDownloads: (fn: () => void) => {
    mockListener = fn;
    return () => {
      mockListener = null;
    };
  },
  getDownloadState: (id: string) => mockDl.get(id),
  listDownloadStates: () => [...mockDl.entries()].map(([assetId, state]) => ({ assetId, state })),
  downloadUntilSettled: jest.fn(async () => null),
  discardPartialDownload: (asset: unknown) => mockDiscard(asset),
  // D-08: el borrado va por la vía de descargas, que en la real
  // termina en ModelManager.deleteModel; el doble lo registra en el
  // mismo eje para juzgar el orden con el descarte (M-106).
  deleteDownloadedModel: (asset: unknown) => mockDeleteModel(asset),
}));

type ImportOutcomeDouble = { status: string; entry?: { id: string; label: string } };
const mockImportMap = jest.fn(async (_confirm: unknown): Promise<ImportOutcomeDouble> => ({ status: "cancelled" }));
jest.mock("../services/mapPackImporter", () => ({
  importMapFromFile: (confirm: unknown) => mockImportMap(confirm),
}));

jest.mock("../models/ModelManager", () => ({
  ModelManager: class {
    statusOf(asset: { id: string }) {
      return mockStatusOf(asset);
    }
    deleteModel(asset: unknown) {
      return mockDeleteModel(asset);
    }
  },
}));

const mockGeo = {
  fix: null,
  status: "live" as const,
  heading: null,
  fixLive: false,
  fixAgeMs: null,
  preciseBlocked: false,
  requestPermission: jest.fn(async () => "granted"),
  openAppSettings: jest.fn(),
  openGpsSettings: jest.fn(),
};
jest.mock("../maps/useGeo", () => ({ useGeo: () => mockGeo }));

interface PackDouble {
  id: string;
  meta: Record<string, unknown>;
  placesList: Array<{ kind: string; name: string; lat: number; lon: number }>;
}
const mockPackDoubles = new Map<string, PackDouble>();
const mockOpenMapPack = jest.fn(async (asset: { id: string }) => {
  const d = mockPackDoubles.get(asset.id);
  if (!d) return { ok: false, reason: "missing" };
  return {
    ok: true,
    pack: {
      id: d.id,
      meta: d.meta,
      places: async () => d.placesList,
      router: async () => null,
      tile: async () => null,
      close: async () => undefined,
    },
  };
});
jest.mock("../maps/mbtiles", () => ({
  openMapPack: (asset: { id: string }) => mockOpenMapPack(asset),
}));

const mockCatalog: Array<Record<string, unknown>> = [];
jest.mock("../maps/mapPacks", () => ({
  mapPacks: () => mockCatalog,
  packCovers: () => false,
  rankMapPacks: (c: unknown) => c,
}));

jest.mock("../voice/tts", () => ({ speakAloud: jest.fn(async () => undefined), stopSpeaking: jest.fn() }));
jest.mock("./maps/TileMapView", () => ({ TileMapView: () => null }));
jest.mock("./maps/CompassRose", () => ({ CompassRose: () => null }));
jest.mock("./maps/useNavigation", () => ({
  // El doble del hook; las funciones puras del módulo (fixIsStale,
  // que la tarjeta de guía usa desde M-104/#650) son las reales.
  ...(jest.requireActual("./maps/useNavigation") as object),
  useNavigation: () => ({ status: "idle", route: null, progress: null }),
}));

import { MapScreen } from "./MapScreen";

const BOUNDS = { west: -111.5, south: 32.0, east: -110.5, north: 32.5 };
function meta(extra: Record<string, unknown> = {}) {
  return {
    name: "Doble",
    bounds: BOUNDS,
    center: { lon: -111, lat: 32.25, zoom: 10 },
    minZoom: 0,
    maxZoom: 14,
    tileSize: 512,
    attribution: "© OpenStreetMap contributors",
    license: "ODbL 1.0",
    osmDataDate: null,
    source: null,
    tileCount: null,
    builder: "6",
    poiCount: 2,
    graphVersion: 1,
    ...extra,
  };
}
function asset(id: string, label: string) {
  return { id, kind: "map", format: "mbtiles-raster", filename: `maps/${id}.mbtiles`, label, description: "", sizeBytes: 1000, sha256: "0".repeat(64) };
}

async function flush() {
  await act(async () => {});
}

beforeEach(() => {
  mockPresent.clear();
  mockDl.clear();
  mockPackDoubles.clear();
  mockCatalog.length = 0;
  mockListener = null;
  mockStatusOf.mockClear();
  mockDeleteModel.mockClear();
  mockDiscard.mockClear();
  mockOpenMapPack.mockClear();
  mockImportMap.mockClear();
  mockImportMap.mockImplementation(async () => ({ status: "cancelled" }));
});

describe("MapScreen · G-M5", () => {
  it("M-107: la presencia se refresca al asentarse una descarga, no por tick", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByLabelText(/mapScreen\.packs\.download/)).toBeTruthy();
    const callsAfterOpen = mockStatusOf.mock.calls.length;
    // Tres ticks de progreso: ni un refresco de presencia.
    mockDl.set("pack-a", { downloading: true, progress: 0.5 });
    await act(async () => {
      mockListener?.();
      mockListener?.();
      mockListener?.();
    });
    await flush();
    expect(mockStatusOf.mock.calls.length).toBe(callsAfterOpen);
    // La descarga se asienta y el pack ya está: un refresco, y la fila
    // pasa a presente sin reabrir la pantalla.
    mockDl.set("pack-a", { downloading: false });
    mockPresent.set("pack-a", true);
    await act(async () => {
      mockListener?.();
    });
    await flush();
    expect(mockStatusOf.mock.calls.length).toBeGreaterThan(callsAfterOpen);
    expect(screen.getByLabelText(/mapScreen\.packs\.remove/)).toBeTruthy();
  });

  it("M-106: durante la descarga la fila no ofrece Borrar", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockDl.set("pack-a", { downloading: true, progress: 0.5 });
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [] });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByText(/mapScreen\.packs\.downloading/)).toBeTruthy();
    expect(screen.queryByLabelText(/mapScreen\.packs\.remove/)).toBeNull();
  });

  it("M-106: borrar descarta la descarga por la vía de descargas antes de borrar el modelo", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [] });
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/mapScreen\.packs\.remove/));
    });
    const buttons = (alertSpy.mock.calls[0]?.[2] ?? []) as Array<{ style?: string; onPress?: () => void }>;
    const destructive = buttons.find((b) => b.style === "destructive");
    expect(destructive).toBeTruthy();
    await act(async () => {
      destructive?.onPress?.();
    });
    await flush();
    expect(mockDiscard).toHaveBeenCalledTimes(1);
    expect(mockDeleteModel).toHaveBeenCalledTimes(1);
    const discardOrder = (mockDiscard as unknown as { mock: { invocationCallOrder: number[] } }).mock.invocationCallOrder[0];
    const deleteOrder = (mockDeleteModel as unknown as { mock: { invocationCallOrder: number[] } }).mock.invocationCallOrder[0];
    expect(discardOrder).toBeLessThan(deleteOrder);
    alertSpy.mockRestore();
  });

  it("M-108: un pack sin lugares ni calles no ofrece la búsqueda; la nota de pack viejo queda", async () => {
    mockCatalog.push(asset("pack-viejo", "Pack Viejo"));
    mockPresent.set("pack-viejo", true);
    mockPackDoubles.set("pack-viejo", {
      id: "pack-viejo",
      meta: meta({ poiCount: null, graphVersion: null }),
      placesList: [],
    });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.queryByTestId("map-search")).toBeNull();
    expect(screen.getByText("mapScreen.places.oldPack")).toBeTruthy();
  });

  it("M-108: un pack solo con lugares enseña la búsqueda y su «no hay nada» es verdad", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", {
      id: "pack-a",
      meta: meta({ poiCount: 2, graphVersion: null }),
      placesList: [{ kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 }],
    });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByTestId("map-search")).toBeTruthy();
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText("mapScreen.search.placeholder"), "zz");
    });
    expect(screen.getByText("mapScreen.search.none")).toBeTruthy();
  });

  it("la leyenda va bajo el mapa con su botón, enseña solo lo del pack y el botón la pliega", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", {
      id: "pack-a",
      // El constructor real firma «build-map-pack.py 6, …»; con ese
      // texto builderVersionOf da 6 y la leyenda es la moderna.
      meta: meta({ builder: "build-map-pack.py 6" }),
      placesList: [{ kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 }],
    });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByTestId("map-legend")).toBeTruthy();
    // Sin filtrar aún cabría farmacia; cuando la lista de lugares se
    // asienta, la leyenda se queda solo con lo que el pack trae.
    for (let i = 0; i < 20 && screen.queryByText("mapScreen.poi.pharmacy"); i++) await flush();
    expect(screen.queryByText("mapScreen.poi.pharmacy")).toBeNull();
    expect(screen.getByText("mapScreen.legend.hospitalClinic")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.legend.button"));
    });
    expect(screen.queryByTestId("map-legend")).toBeNull();
  });

  it("Agregar mapa: el botón vive en la tarjeta de packs y corre la puerta; la confirmación enseña el mapa y su clase", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByLabelText("mapScreen.packs.add")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.packs.add"));
    });
    await flush();
    expect(mockImportMap).toHaveBeenCalledTimes(1);
    // La confirmación que la pantalla pasa a la puerta: enseña el
    // título de instalación o de actualización según la clase, y el
    // botón de confirmar resuelve true.
    const confirm = mockImportMap.mock.calls[0]?.[0] as (
      entry: Record<string, unknown>,
      kind: string
    ) => Promise<boolean>;
    let settled: boolean | undefined;
    await act(async () => {
      void confirm({ id: "pack-a", label: "Pack A" }, "install").then((v) => {
        settled = v;
      });
    });
    expect(alertSpy.mock.calls.at(-1)?.[0]).toBe("mapScreen.packs.addTitle");
    const installButtons = (alertSpy.mock.calls.at(-1)?.[2] ?? []) as Array<{ text?: string; onPress?: () => void }>;
    await act(async () => {
      installButtons.find((b) => b.text === "common.confirm")?.onPress?.();
    });
    expect(settled).toBe(true);
    // N-04: la descarga a medias del mismo mapa se limpia antes de instalar.
    expect(mockDiscard).toHaveBeenCalledWith(expect.objectContaining({ id: "pack-a" }));
    await act(async () => {
      void confirm({ id: "pack-a", label: "Pack A" }, "update");
    });
    expect(alertSpy.mock.calls.at(-1)?.[0]).toBe("mapScreen.packs.addUpdateTitle");
    alertSpy.mockRestore();
  });

  it("Agregar mapa: un mapa importado refresca la presencia de la tarjeta", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockImportMap.mockImplementation(async () => ({
      status: "imported",
      entry: { id: "pack-a", label: "Pack A" },
    }));
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    const callsAfterOpen = mockStatusOf.mock.calls.length;
    mockPresent.set("pack-a", true);
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.packs.add"));
    });
    await flush();
    expect(mockStatusOf.mock.calls.length).toBeGreaterThan(callsAfterOpen);
    expect(screen.getByLabelText(/mapScreen\.packs\.remove/)).toBeTruthy();
  });

  it("M-114: cambiar a un pack que cubre el destino conserva la guía; a uno que no, la corta", async () => {
    const target = { kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 };
    mockCatalog.push(asset("pack-a", "Pack A"), asset("pack-b", "Pack B"), asset("pack-c", "Pack C"));
    for (const id of ["pack-a", "pack-b", "pack-c"]) mockPresent.set(id, true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [target] });
    mockPackDoubles.set("pack-b", { id: "pack-b", meta: meta(), placesList: [] });
    mockPackDoubles.set("pack-c", {
      id: "pack-c",
      meta: meta({ bounds: { west: -100, south: 40, east: -99, north: 41 } }),
      placesList: [],
    });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    // Se elige el destino buscando en el pack A (sin fijo, la tarjeta
    // de lugares no lista filas: la búsqueda sí).
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText("mapScreen.search.placeholder"), "banner");
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/Banner, mapScreen\.poi\.hospital/));
    });
    await flush();
    expect(screen.queryByLabelText(/mapScreen\.guide\.noFix/)).not.toBeNull();
    // Guiando, la pantalla es la navegación: la búsqueda y los paquetes no
    // se montan a la vez, y el mapa cambia solo si el abierto desaparece.
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
    expect(screen.queryByTestId("map-search")).toBeNull();
    const drop = async (id: string) => {
      mockDl.set(id, { downloading: true });
      await act(async () => mockListener?.());
      mockPresent.set(id, false);
      mockDl.set(id, { downloading: false });
      await act(async () => mockListener?.());
      await flush();
      await flush();
    };
    // Queda el pack B, que cubre el destino: la guía se conserva.
    await drop("pack-a");
    expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-b");
    expect(screen.queryByLabelText(/mapScreen\.guide\.noFix/)).not.toBeNull();
    // Queda el pack C, que no lo cubre: la guía se corta.
    await drop("pack-b");
    expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-c");
    expect(screen.queryByLabelText(/mapScreen\.guide\.noFix/)).toBeNull();
  });

  it("navegación: terminar vuelve a la pantalla de siempre", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [{ kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 }] });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText("mapScreen.search.placeholder"), "banner");
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/Banner, mapScreen\.poi\.hospital/));
    });
    await flush();
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.guide.stop"));
    });
    expect(screen.queryByTestId("map-navigation")).toBeNull();
    expect(screen.getByTestId("map-search")).toBeTruthy();
  });
});
