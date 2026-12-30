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
// MN-6: un pack de una versión anterior instalado: no «present», pero sí «outdated».
const mockOutdated = new Set<string>();
const mockStatusOf = jest.fn(async (asset: { id: string }) => ({
  present: mockPresent.get(asset.id) ?? false,
  outdated: mockOutdated.has(asset.id),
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
const mockToast = { last: null as string | null };
jest.mock("./Toast", () => ({
  Toast: ({ message }: { message: string | null }) => {
    if (message) mockToast.last = message;
    return null;
  },
}));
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

const mockHeading = {
  value: null as null | { trueDeg: number; magneticDeg: number; declinationDeg: number; accuracy: string },
  heard: new Set<() => void>(),
};
const mockGeo = {
  fix: null as null | { latitude: number; longitude: number; accuracyM: number; live: boolean },
  status: "live" as const,
  heading: { get: () => mockHeading.value, subscribe: (fn: () => void) => { mockHeading.heard.add(fn); return () => mockHeading.heard.delete(fn); } },
  hasCompass: true,
  compass: "waiting" as string,
  fixLive: false,
  fixAgeMs: null as number | null,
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
const mockRouter = jest.fn(async (): Promise<unknown> => null);
const mockNamed = jest.fn(async (..._args: unknown[]): Promise<unknown[]> => []);
const mockOpenMapPack = jest.fn(async (asset: { id: string }) => {
  const d = mockPackDoubles.get(asset.id);
  if (!d) return { ok: false, reason: "missing" };
  return {
    ok: true,
    pack: {
      id: d.id,
      meta: d.meta,
      places: async () => d.placesList,
      router: mockRouter,
      named: (...args: unknown[]) => mockNamed(...args),
      tile: async () => null,
      close: async () => undefined,
    },
  };
});
jest.mock("../maps/mbtiles", () => ({
  openMapPack: (asset: { id: string }) => mockOpenMapPack(asset),
}));

const mockCatalog: Array<Record<string, unknown>> = [];
type ZoneDouble = { west: number; south: number; east: number; north: number };
const mockInZone = (z: ZoneDouble | null | undefined, lat: number, lon: number) => !!z && lon >= z.west && lon <= z.east && lat >= z.south && lat <= z.north;
jest.mock("../maps/mapPacks", () => ({
  mapPacks: () => mockCatalog,
  // `covers` lo cubre todo; `zone` es la zona del catálogo (MN-6, M-114).
  packCovers: (p: { covers?: boolean; zone?: ZoneDouble }, lat: number, lon: number) => p.covers === true || mockInZone(p.zone, lat, lon),
  mapPackBounds: (p: { zone?: ZoneDouble }) => p.zone ?? null,
  // Primero los que cubren la posición, con la zona que la pantalla les da (la del fichero si lo abrió).
  rankMapPacks: (c: Array<{ zone?: ZoneDouble }>, here: { lat: number; lon: number } | null, zoneOf?: (p: unknown) => ZoneDouble | null) =>
    here ? [...c].sort((a, b) => Number(mockInZone(zoneOf?.(b) ?? b.zone, here.lat, here.lon)) - Number(mockInZone(zoneOf?.(a) ?? a.zone, here.lat, here.lon))) : c,
  // Por país, en el orden en que llegan; sin `country`, todos del mismo.
  groupMapPacks: (c: Array<{ country?: string }>) =>
    [...new Set(c.map((p) => p.country ?? "us"))].map((country) => ({ country, packs: c.filter((p) => (p.country ?? "us") === country) })),
}));
const mockAwake = { on: 0 };
jest.mock("expo-keep-awake", () => ({
  activateKeepAwake: () => {
    mockAwake.on += 1;
    return Promise.resolve();
  },
  deactivateKeepAwake: () => Promise.resolve(),
}));

jest.mock("../voice/tts", () => ({ speakAloud: jest.fn(async () => undefined), stopSpeaking: jest.fn() }));
// El mapa de verdad tiene sus pruebas; aquí se guarda lo que recibe.
const mockMap = { props: null as null | Record<string, unknown>, paints: 0 };
jest.mock("./maps/TileMapView", () => ({
  TileMapView: (props: Record<string, unknown>) => {
    mockMap.props = props;
    mockMap.paints += 1;
    return null;
  },
}));
jest.mock("./maps/CompassRose", () => ({ CompassRose: () => null }));
const mockShare = { what: null as unknown };
jest.mock("./maps/SharePoint", () => ({
  SharePoint: ({ what }: { what: unknown }) => {
    mockShare.what = what;
    return null;
  },
}));
const mockNav = { calls: [] as unknown[][], state: null as unknown };
jest.mock("./maps/useNavigation", () => ({
  // El doble del hook; las funciones puras del módulo (fixIsStale,
  // que la tarjeta de guía usa desde M-104/#650) son las reales.
  ...(jest.requireActual("./maps/useNavigation") as object),
  useNavigation: (...args: unknown[]) => {
    mockNav.calls.push(args);
    return mockNav.state ?? { status: "idle", route: null, progress: null };
  },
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
  mockRouter.mockClear();
  mockRouter.mockImplementation(async () => null);
  mockNamed.mockReset();
  mockNamed.mockImplementation(async () => []);
  mockOutdated.clear();
  mockToast.last = null;
  mockAwake.on = 0;
  mockNav.state = null;
  mockGeo.fix = null;
  mockGeo.fixLive = false;
  mockGeo.hasCompass = true;
  mockGeo.compass = "waiting";
  mockHeading.value = null;
  mockNav.calls = [];
  mockShare.what = null;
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

  it("sin ningún mapa, lo primero es la lista para bajar uno, no un marco vacío (tablet emulada, 2026-12-21)", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    const texts = JSON.stringify(screen.toJSON());
    const at = (k: string) => {
      const i = texts.indexOf(k);
      expect(i).toBeGreaterThan(-1);
      return i;
    };
    expect(at("mapScreen.map.empty")).toBeLessThan(at("Pack A"));
    expect(at("Pack A")).toBeLessThan(at("mapScreen.compass.title"));
    // Una sola vez: la tarjeta cambia de sitio, no se repite.
    expect(screen.getAllByText("mapScreen.packs.title")).toHaveLength(1);
    expect(screen.queryByText("mapScreen.legend.button")).toBeNull();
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
      installButtons.find((b) => b.text === "common.add")?.onPress?.();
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
    // ...y se dice por qué, en vez de desaparecer sin más.
    expect(screen.getByText('mapScreen.nav.lostTarget:{"place":"Banner","map":"Pack C"}')).toBeTruthy();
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

describe("MapScreen · ir a un sitio, sin trabas (2026-12-21)", () => {
  const hospital = { kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 };
  type Tap = (at: { lat: number; lon: number; zoom: number; metersPerPoint: number }) => void;
  const tapMap = (at: Partial<Parameters<Tap>[0]>) =>
    act(async () => (mockMap.props?.onTap as Tap)({ lat: 32.22, lon: -110.97, zoom: 15, metersPerPoint: 4, ...at }));
  const press = (label: string | RegExp) =>
    act(async () => {
      fireEvent.press(screen.getByLabelText(label));
    });
  const lastNav = () => mockNav.calls.at(-1) as [unknown, unknown, { latitude: number } | null, string, { lat: number } | null];

  async function open(metaExtra: Record<string, unknown> = {}) {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(metaExtra), placesList: [hospital] });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await flush();
  }

  it("ir empieza arriba: la tarjeta va antes que el mapa, y el pie del mapa dice qué hacer", async () => {
    await open();
    const ids = screen.root!.queryAll((n) => ["map-search", "map-foot", "map-legend"].includes(String(n.props.testID))).map((n) => n.props.testID);
    expect(ids).toEqual(["map-search", "map-foot", "map-legend"]);
    expect(screen.getByText("mapScreen.search.title")).toBeTruthy();
    expect(screen.getByText("mapScreen.map.tapHint")).toBeTruthy();
  });

  it("tocar un símbolo del mapa elige ese lugar; tocar otra cosa, ese punto; «Ir aquí» empieza la guía", async () => {
    await open();
    await tapMap({ lat: 32.2203 }); // a 33 m del hospital: bajo el dedo
    expect(screen.getByText("Banner")).toBeTruthy();
    expect(mockMap.props?.marked).toEqual(hospital);
    await tapMap({ lat: 32.25 });
    expect(screen.getByText("mapScreen.search.pin")).toBeTruthy();
    // Con el mapa lejano los símbolos no se ven: un toque es un punto, no un lugar.
    await tapMap({ zoom: 11, metersPerPoint: 60 });
    expect(screen.getByText("mapScreen.search.pin")).toBeTruthy();
    await press("mapScreen.map.clearPoint");
    expect(mockMap.props?.marked).toBeNull();
    await tapMap({ lat: 32.2203 });
    await press("mapScreen.map.goHere: Banner");
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
    expect(mockMap.props?.target).toEqual(hospital);
  });

  it("fuera del mapa se elige la salida tocándolo, la ruta sale de ahí y nadie habla ni sigue a la persona", async () => {
    // Phoenix, con el mapa de Tucson abierto.
    mockGeo.fix = { latitude: 33.45, longitude: -112.07, accuracyM: 5, live: true };
    mockGeo.fixLive = true;
    await open();
    await tapMap({});
    await press("mapScreen.map.goHere: Banner");
    expect(screen.getByText("mapScreen.nav.outside")).toBeTruthy();
    // Desde fuera no se pide una ruta que no puede existir.
    expect(lastNav()[2]).toBeNull();
    await tapMap({ lat: 32.4, lon: -111.1 });
    expect(screen.getByText("mapScreen.nav.preview")).toBeTruthy();
    expect(lastNav()[2]).toMatchObject({ latitude: 32.4, longitude: -111.1 });
    expect(lastNav()[4]).toEqual({ lat: 32.4, lon: -111.1 });
    expect(mockMap.props?.start).toEqual({ lat: 32.4, lon: -111.1 });
    expect(mockMap.props?.follow).toBeNull();
    const { speakAloud } = jest.requireMock("../voice/tts") as { speakAloud: jest.Mock };
    await press("mapScreen.route.voice");
    (mockNav.calls.at(-1)![5] as (s: unknown, d: number) => void)({ kind: "left", street: "Speedway", at: 0, lat: 0, lon: 0 }, 50);
    expect(speakAloud).not.toHaveBeenCalled();
    await press("mapScreen.guide.stop");
    expect(mockMap.props?.start).toBeUndefined();
  });

  it("sin red de calles no se ofrece elegir salida: la flecha guía como siempre", async () => {
    mockGeo.fix = { latitude: 33.45, longitude: -112.07, accuracyM: 5, live: true };
    await open({ graphVersion: null });
    await tapMap({});
    await press("mapScreen.map.goHere: Banner");
    expect(screen.queryByText("mapScreen.nav.outside")).toBeNull();
    expect(mockMap.props?.onTap).toBeUndefined();
    expect(lastNav()[2]).toMatchObject({ latitude: 33.45 });
  });

  it("dentro del mapa la guía sale de la posición y la cámara la sigue", async () => {
    mockGeo.fix = { latitude: 32.23, longitude: -110.96, accuracyM: 5, live: true };
    mockGeo.fixLive = true;
    await open();
    await tapMap({});
    await press("mapScreen.map.goHere: Banner");
    expect(mockMap.props?.follow).toEqual({ turn: null });
    expect(mockMap.props?.onTap).toBeUndefined();
    expect(lastNav()[4]).toBeNull();
    await press("mapScreen.nav.headingUp");
    const { turn } = mockMap.props?.follow as { turn: { get: () => number | null } };
    mockHeading.value = { trueDeg: 40, magneticDeg: 30, declinationDeg: 10, accuracy: "high" };
    expect(turn.get()).toBe(40);
  });

  it("la brújula no repinta la pantalla del mapa: solo su tarjeta", async () => {
    await open();
    const settled = mockMap.paints;
    for (let deg = 0; deg < 360; deg += 30) {
      await act(async () => {
        mockHeading.value = { trueDeg: deg, magneticDeg: deg, declinationDeg: 0, accuracy: "high" };
        for (const fn of [...mockHeading.heard]) fn();
      });
    }
    expect(mockMap.paints).toBe(settled);
    expect(screen.getByText(/mapScreen\.compass\.heading:\{"degrees":330/)).toBeTruthy();
  });

  it("compartir: el punto tocado, el destino de la guía, o dónde estoy, y esto solo con la posición viva", async () => {
    mockGeo.fix = { latitude: 32.23, longitude: -110.96, accuracyM: 6.4, live: true };
    mockGeo.fixLive = true;
    await open();
    await tapMap({});
    await press("mapScreen.share.button: Banner");
    expect(mockShare.what).toEqual({ place: hospital });
    await press("mapScreen.share.mine");
    expect(mockShare.what).toEqual({ place: { kind: "pin", name: "", lat: 32.23, lon: -110.96 }, mine: { accuracyM: 6.4, live: true } });
    await press("mapScreen.map.goHere: Banner");
    await press("mapScreen.share.button");
    expect(mockShare.what).toEqual({ place: hospital });
  });

  it("con la posición de hace un rato no se ofrece mandarla", async () => {
    mockGeo.fix = { latitude: 32.23, longitude: -110.96, accuracyM: 6, live: false };
    await open();
    expect(screen.getByLabelText("mapScreen.action.copy")).toBeTruthy();
    expect(screen.queryByLabelText("mapScreen.share.mine")).toBeNull();
  });

  describe("abrir el punto de un mensaje", () => {
    const point = { kind: "pin", name: "La plaza", lat: 32.3, lon: -110.8 };
    const other = { ...asset("pack-b", "Pack B"), covers: true };
    it("abre el mapa que lo cubre, lo marca y deja la decisión a la persona", async () => {
      mockCatalog.push(asset("pack-a", "Pack A"), other);
      mockPresent.set("pack-a", true);
      mockPresent.set("pack-b", true);
      for (const id of ["pack-a", "pack-b"]) mockPackDoubles.set(id, { id, meta: meta(), placesList: [] });
      await render(<MapScreen onClose={() => {}} openAt={point} />);
      for (let i = 0; i < 6; i++) await flush();
      expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-b");
      expect(mockMap.props?.marked).toEqual(point);
      expect(mockMap.props?.focusSignal).toBe(1);
      expect(screen.queryByTestId("map-navigation")).toBeNull();
      expect(screen.getByLabelText("mapScreen.map.goHere: La plaza")).toBeTruthy();
    });
    it("si ese mapa no está bajado, o no existe, lo dice", async () => {
      mockCatalog.push(other);
      const ui = await render(<MapScreen onClose={() => {}} openAt={point} />);
      await flush();
      expect(screen.getByText('mapScreen.share.otherMap:{"map":"Pack B"}')).toBeTruthy();
      await ui.unmount();
      mockCatalog.length = 0;
      await render(<MapScreen onClose={() => {}} openAt={point} />);
      await flush();
      expect(screen.getByText(/^mapScreen\.share\.noMap/)).toBeTruthy();
    });
  });

  it("la red de calles se monta al tocar el campo, y una vez abierta se le pregunta a ella", async () => {
    const searchStreets = jest.fn(async () => []);
    mockRouter.mockImplementation(async () => ({ searchStreets }));
    await open();
    expect(mockRouter).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent(screen.getByLabelText("mapScreen.search.placeholder"), "focus");
    });
    expect(mockRouter).toHaveBeenCalledTimes(1);
    mockRouter.mockImplementation(async () => null);
  });
});

describe("MapScreen · la lista de mapas por país (2026-12-29)", () => {
  const CUBA = { west: -84.5, south: 19.8, east: -74.1, north: 23.3 };
  const many = () => {
    mockCatalog.push({ ...asset("map-tucson", "Tucson"), country: "us", zone: BOUNDS });
    for (const n of ["uno", "dos", "tres"]) mockCatalog.push({ ...asset(`map-cuba-${n}`, `Cuba ${n}`), country: "cu", zone: CUBA });
  };
  const header = (country: string) => screen.getByLabelText(new RegExp(`^mapScreen\\.packs\\.country\\.${country}, `));

  it("sin posición ni mapas, los países salen cerrados y se abren al tocarlos", async () => {
    many();
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(header("cu").props.accessibilityState).toEqual({ expanded: false });
    expect(screen.queryByText("Cuba uno")).toBeNull();
    expect(screen.queryByText("Tucson")).toBeNull();
    await fireEvent.press(header("cu"));
    expect(header("cu").props.accessibilityState).toEqual({ expanded: true });
    for (const n of ["uno", "dos", "tres"]) expect(screen.getByText(`Cuba ${n}`)).toBeTruthy();
    expect(screen.queryByText("Tucson")).toBeNull();
    await fireEvent.press(header("cu"));
    expect(screen.queryByText("Cuba uno")).toBeNull();
  });

  it("sale abierto el país donde estás, y primero", async () => {
    many();
    mockGeo.fix = { latitude: 22.4, longitude: -80, accuracyM: 5, live: true };
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(header("cu").props.accessibilityState).toEqual({ expanded: true });
    expect(header("us").props.accessibilityState).toEqual({ expanded: false });
    const labels = screen.getAllByLabelText(/^mapScreen\.packs\.country\./).map((n) => String(n.props.accessibilityLabel).split(",")[0]);
    expect(labels).toEqual(["mapScreen.packs.country.cu", "mapScreen.packs.country.us"]);
  });

  it("un país con un mapa en el teléfono sale abierto y dice cuántos tienes", async () => {
    many();
    mockPresent.set("map-tucson", true);
    mockPackDoubles.set("map-tucson", { id: "map-tucson", meta: meta(), placesList: [] });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(header("us").props.accessibilityState).toEqual({ expanded: true });
    expect(header("us").props.accessibilityLabel).toContain('mapScreen.packs.onPhone:{"count":1}');
    expect(header("cu").props.accessibilityLabel).toContain('mapScreen.packs.count:{"count":3}');
  });

  it("con mapas de un solo país, la lista de siempre, sin secciones", async () => {
    mockCatalog.push(asset("map-tucson", "Tucson"), asset("map-san-diego", "San Diego"));
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.queryByLabelText(/^mapScreen\.packs\.country\./)).toBeNull();
    expect(screen.getByText("Tucson")).toBeTruthy();
    expect(screen.getByText("San Diego")).toBeTruthy();
  });
});

describe("MapScreen · auditoría 2026-12-23 (MN)", () => {
  const hospital = { kind: "hospital", name: "Banner", lat: 32.22, lon: -110.97 };
  const TUCSON = { west: -111.5, south: 32.0, east: -110.5, north: 32.5 };
  async function guideTo(name = "banner", label = /Banner, mapScreen\.poi\.hospital/) {
    await act(async () => {
      fireEvent.changeText(screen.getByLabelText("mapScreen.search.placeholder"), name);
    });
    await act(async () => {
      fireEvent.press(screen.getByLabelText(label));
    });
    await flush();
  }

  it("MN-3: acabar la descarga de otro mapa a mitad de la guía no cambia el mapa ni corta la guía, y avisa", async () => {
    const { downloadUntilSettled } = jest.requireMock("../services/downloadManager") as {
      downloadUntilSettled: jest.Mock<(a: unknown) => Promise<unknown>>;
    };
    let finish: (v: unknown) => void = () => {};
    downloadUntilSettled.mockImplementationOnce(() => new Promise((res) => { finish = res; }));
    mockCatalog.push(asset("pack-a", "Pack A"), asset("pack-b", "Pack B"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [hospital] });
    mockPackDoubles.set("pack-b", { id: "pack-b", meta: meta({ bounds: { west: -117.3, south: 32.4, east: -116.88, north: 33.15 } }), placesList: [] });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/mapScreen\.packs\.download.*Pack B/));
    });
    await guideTo();
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
    mockPresent.set("pack-b", true);
    await act(async () => {
      finish(null);
    });
    await flush();
    await flush();
    expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-a");
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
    expect(mockToast.last).toBe('mapScreen.packs.readyLater:{"name":"Pack B"}');
    // Al terminar la guía, el mapa sigue siendo el mismo; el nuevo espera en la lista.
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.guide.stop"));
    });
    await flush();
    expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-a");
    expect(screen.getByLabelText("mapScreen.packs.use: Pack B")).toBeTruthy();
  });

  it("M-114: guiando, entrar con la posición en otro mapa no cambia el de la pantalla", async () => {
    const SOUTH = { west: -111.5, south: 31.0, east: -110.5, north: 32.1 };
    mockCatalog.push({ ...asset("pack-a", "Pack A"), zone: TUCSON }, { ...asset("pack-s", "Pack S"), zone: SOUTH });
    mockPresent.set("pack-a", true);
    mockPresent.set("pack-s", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [hospital] });
    mockPackDoubles.set("pack-s", { id: "pack-s", meta: meta({ bounds: SOUTH }), placesList: [] });
    mockGeo.fix = { latitude: 32.3, longitude: -110.97, accuracyM: 5, live: true };
    mockGeo.fixLive = true;
    const ui = await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-a");
    await guideTo();
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
    // La persona camina hacia el sur y entra en la zona que solo cubre el pack S.
    mockGeo.fix = { latitude: 31.5, longitude: -110.97, accuracyM: 5, live: true };
    await ui.rerender(<MapScreen onClose={() => {}} />);
    await flush();
    await flush();
    expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("pack-a");
    expect(screen.getByTestId("map-navigation")).toBeTruthy();
  });

  it("MN-5: fuera del mapa y con destino, la pantalla no se queda encendida", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [hospital] });
    mockGeo.fix = { latitude: 32.7, longitude: -117.1, accuracyM: 5, live: true };
    mockGeo.fixLive = true;
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await guideTo();
    expect(screen.getByTestId("nav-start-from").props.children).toBe("mapScreen.nav.outside");
    expect(mockAwake.on).toBe(0);
  });

  it("MN-5 (control): dentro del mapa y guiando, sí se queda encendida", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [hospital] });
    mockGeo.fix = { latitude: 32.3, longitude: -110.9, accuracyM: 5, live: true };
    mockGeo.fixLive = true;
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await guideTo();
    expect(mockAwake.on).toBeGreaterThan(0);
  });

  describe("MN-6: el San Diego viejo instalado, con el catálogo de San Diego–Tijuana", () => {
    const NEW = { west: -117.3, south: 32.4, east: -116.88, north: 33.15 };
    const OLD = { west: -117.28, south: 32.53, east: -116.92, north: 33.05 };
    const tijuana = { latitude: 32.48, longitude: -117.0, accuracyM: 5, live: true };
    function oldSanDiego() {
      mockCatalog.push({ ...asset("map-san-diego", "San Diego–Tijuana"), zone: NEW });
      mockOutdated.add("map-san-diego");
      mockPackDoubles.set("map-san-diego", { id: "map-san-diego", meta: meta({ bounds: OLD }), placesList: [] });
    }

    it("en Tijuana no dice «cubre el lugar» y avisa de que la versión nueva sí llega", async () => {
      oldSanDiego();
      mockGeo.fix = tijuana;
      mockGeo.fixLive = true;
      await render(<MapScreen onClose={() => {}} />);
      for (let i = 0; i < 3; i++) await flush();
      expect(mockOpenMapPack.mock.calls.at(-1)?.[0].id).toBe("map-san-diego");
      expect(screen.queryByText("mapScreen.packs.covers")).toBeNull();
      expect(screen.getByText('mapScreen.map.outsideOld:{"map":"San Diego–Tijuana"}')).toBeTruthy();
      expect(screen.queryByText("mapScreen.map.outside")).toBeNull();
    });

    it("dentro de lo que trae el fichero, sí lo cubre y no hay aviso", async () => {
      oldSanDiego();
      mockGeo.fix = { latitude: 32.72, longitude: -117.16, accuracyM: 5, live: true };
      mockGeo.fixLive = true;
      await render(<MapScreen onClose={() => {}} />);
      for (let i = 0; i < 3; i++) await flush();
      expect(screen.getByText("mapScreen.packs.covers")).toBeTruthy();
      expect(screen.queryByText(/^mapScreen\.map\.outside/)).toBeNull();
    });

    it("un punto de Tijuana recibido por mensaje no se queda en silencio: pide actualizar", async () => {
      oldSanDiego();
      const point = { kind: "pin", name: "La plaza", lat: 32.48, lon: -117.0 };
      await render(<MapScreen onClose={() => {}} openAt={point} />);
      for (let i = 0; i < 4; i++) await flush();
      expect(mockMap.props?.marked ?? null).toBeNull();
      expect(screen.getByText('mapScreen.share.oldMap:{"map":"San Diego–Tijuana"}')).toBeTruthy();
    });
  });

  describe("MN-9 y MN-2: la búsqueda y la red de calles", () => {
    const balboa = { score: 3, hit: { kind: "park", name: "Balboa Park", lat: 32.22, lon: -110.97, source: "place", distanceM: null } };
    async function openSearch() {
      mockCatalog.push(asset("pack-a", "Pack A"));
      mockPresent.set("pack-a", true);
      mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta({ namedCount: 1 }), placesList: [] });
      await render(<MapScreen onClose={() => {}} />);
      await flush();
    }
    const typeAndWait = async (q: string) => {
      await act(async () => {
        fireEvent.changeText(screen.getByLabelText("mapScreen.search.placeholder"), q);
      });
      await act(async () => {
        await new Promise((r) => setTimeout(r, 200));
      });
      await flush();
    };

    it("MN-9: los nombres salen sin esperar a que se monte la red de calles", async () => {
      mockNamed.mockImplementation(async () => [balboa]);
      mockRouter.mockImplementation(() => new Promise(() => {}));
      await openSearch();
      await typeAndWait("balboa");
      expect(screen.getByLabelText(/Balboa Park/)).toBeTruthy();
    });

    it("MN-9: un fallo de las calles no se lleva los nombres", async () => {
      mockNamed.mockImplementation(async () => [balboa]);
      mockRouter.mockImplementation(async () => ({
        searchStreets: async () => {
          throw new Error("red suelta");
        },
      }));
      const warn = jest.spyOn(console, "warn").mockImplementation(() => {});
      await openSearch();
      await typeAndWait("balboa");
      expect(screen.getByLabelText(/Balboa Park/)).toBeTruthy();
      warn.mockRestore();
    });

    it("MN-2: si el mapa trae red de calles y no se pudo leer, se dice", async () => {
      mockRouter.mockImplementation(async () => null);
      await openSearch();
      expect(screen.queryByText("mapScreen.search.streetsFailed")).toBeNull();
      await act(async () => {
        fireEvent(screen.getByLabelText("mapScreen.search.placeholder"), "focus");
      });
      await flush();
      expect(screen.getByText("mapScreen.search.streetsFailed")).toBeTruthy();
    });
  });

  it("MN-7: el trozo final en recto llega al mapa para dibujarlo aparte", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [hospital] });
    const tail = { lat: hospital.lat, lon: hospital.lon, meters: 190, seconds: 141 };
    mockNav.state = {
      status: "ready",
      route: {
        mode: "foot",
        legs: [],
        points: [
          { lat: 32.21, lon: -110.98, at: 0 },
          { lat: 32.218, lon: -110.98, at: 890 },
        ],
        meters: 1080,
        seconds: 800,
        steps: [],
        tail,
      },
      progress: { along: 0, offM: 0, remaining: 1080, next: null, toNext: 0 },
    };
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await guideTo();
    expect(mockMap.props?.routeTail).toEqual(tail);
  });
});

describe("MapScreen · auditoría del 19 dic: lo viejo de la pantalla (B-2, B-3, B-11, B-12, B-14)", () => {
  it("B-3: mientras el mapa se abre dice «Abriendo el mapa», y la brújula sin lectura dice que espera, no «Comprobando el GPS»", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockOpenMapPack.mockImplementationOnce(() => new Promise(() => {}));
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByText("mapScreen.map.opening")).toBeTruthy();
    expect(screen.getByText("mapScreen.compass.waiting")).toBeTruthy();
    expect(screen.queryByText("mapScreen.status.checking")).toBeNull();
  });

  it("B-2: si la brújula no arrancó, o el sensor no está, la tarjeta lo dice", async () => {
    mockGeo.compass = "failed";
    const ui = await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByText("mapScreen.compass.failed")).toBeTruthy();
    await ui.unmount();
    mockGeo.compass = "none";
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByText("mapScreen.compass.none")).toBeTruthy();
    expect(screen.queryByText("mapScreen.compass.waiting")).toBeNull();
  });

  it("B-11: si borrar falla, se dice y la fila queda como está el teléfono", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [] });
    mockDeleteModel.mockImplementationOnce(async () => {
      throw new Error("EACCES");
    });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    const alertSpy = jest.spyOn(Alert, "alert").mockImplementation(() => undefined);
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await act(async () => {
      fireEvent.press(screen.getByLabelText(/mapScreen\.packs\.remove/));
    });
    const buttons = (alertSpy.mock.calls[0]?.[2] ?? []) as Array<{ style?: string; onPress?: () => void }>;
    const statusCalls = mockStatusOf.mock.calls.length;
    await act(async () => {
      buttons.find((b) => b.style === "destructive")?.onPress?.();
    });
    await flush();
    expect(mockToast.last).toBe("mapScreen.packs.removeFailed");
    expect(mockStatusOf.mock.calls.length).toBeGreaterThan(statusCalls);
    expect(screen.getByLabelText(/mapScreen\.packs\.remove/)).toBeTruthy();
    alertSpy.mockRestore();
    warn.mockRestore();
  });

  it("B-12: un fallo pasajero al abrir no pide borrar el mapa: ofrece volver a abrirlo", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", { id: "pack-a", meta: meta(), placesList: [] });
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    mockOpenMapPack.mockImplementationOnce(async () => ({ ok: false, reason: "error" }) as never);
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    expect(screen.getByText("mapScreen.map.openError")).toBeTruthy();
    expect(screen.queryByText("mapScreen.map.openFailed")).toBeNull();
    const opens = mockOpenMapPack.mock.calls.length;
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.action.reopen"));
    });
    await flush();
    expect(mockOpenMapPack.mock.calls.length).toBe(opens + 1);
    expect(screen.queryByText("mapScreen.map.openError")).toBeNull();
    warn.mockRestore();
  });

  it("B-12: un fichero que ya no está no pide borrarlo, y la fila se pone al día", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    // La primera comprobación lo ve; al abrirlo ya no está (sin doble: «missing»).
    mockStatusOf.mockImplementationOnce(async () => ({ present: true, outdated: false }));
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await flush();
    expect(mockOpenMapPack).toHaveBeenCalled();
    expect(mockStatusOf.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("mapScreen.map.openFailed")).toBeNull();
    expect(screen.getByLabelText(/mapScreen\.packs\.download/)).toBeTruthy();
    warn.mockRestore();
  });

  it("B-14: los créditos enseñan el origen, el constructor y las imágenes del pack", async () => {
    mockCatalog.push(asset("pack-a", "Pack A"));
    mockPresent.set("pack-a", true);
    mockPackDoubles.set("pack-a", {
      id: "pack-a",
      meta: meta({ source: "Geofabrik, arizona-latest", builder: "NIDO build-map-pack.py 11", tileCount: 12345 }),
      placesList: [],
    });
    await render(<MapScreen onClose={() => {}} />);
    await flush();
    await act(async () => {
      fireEvent.press(screen.getByLabelText("mapScreen.action.credits"));
    });
    expect(screen.getByText('mapScreen.credits.source:{"source":"Geofabrik, arizona-latest"}')).toBeTruthy();
    expect(screen.getByText('mapScreen.credits.builder:{"builder":"NIDO build-map-pack.py 11"}')).toBeTruthy();
    expect(screen.getByText('mapScreen.credits.tiles:{"tiles":"12.345"}')).toBeTruthy();
  });
});
