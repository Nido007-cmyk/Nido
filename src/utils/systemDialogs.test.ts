/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * systemDialogs: lo que abre una pantalla de Android y vuelve no cierra NIDO
 * con llave (tablet emulada, 2026-12-21).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetPermissionGuardForTests, isPermissionFlowActive, isPermissionRequestInFlight, PERMISSION_FLOW_MAX_AWAY_MS } from "../p2p/permissionGuard";

const h = vi.hoisted(() => ({
  listeners: new Set<(s: string) => void>(),
  getDocumentAsync: vi.fn(),
  shareAsync: vi.fn(),
  requestDirectoryPermissionsAsync: vi.fn(),
  requestMultiple: vi.fn(),
  share: vi.fn(),
}));

vi.mock("expo-document-picker", () => ({ getDocumentAsync: h.getDocumentAsync }));
vi.mock("expo-sharing", () => ({ shareAsync: h.shareAsync, isAvailableAsync: async () => true }));
vi.mock("expo-file-system/legacy", () => ({
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: h.requestDirectoryPermissionsAsync,
    getUriForDirectoryInRoot: (folder: string) => `tree:${folder}`,
  },
}));
vi.mock("react-native", () => ({
  AppState: {
    addEventListener: (_: string, f: (s: string) => void) => {
      h.listeners.add(f);
      return { remove: () => h.listeners.delete(f) };
    },
  },
  PermissionsAndroid: { requestMultiple: h.requestMultiple },
  Share: { share: h.share },
}));

import { askPermissions, openAndExpectReturn, pickFiles, pickFolder, shareFile, shareText } from "./systemDialogs";

const state = (s: string) => {
  for (const f of [...h.listeners]) f(s);
};
/** Una promesa que se resuelve cuando la prueba quiere: la persona contestando. */
function answer<T>() {
  let give!: (v: T) => void;
  const promise = new Promise<T>((r) => {
    give = r;
  });
  return { promise, give };
}
const settle = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => {
  vi.useFakeTimers();
  __resetPermissionGuardForTests();
  h.listeners.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("mientras la pantalla del sistema está abierta, el viaje es de ida y vuelta", () => {
  const cases: [string, ReturnType<typeof vi.fn>, () => Promise<unknown>][] = [
    ["elegir un fichero", h.getDocumentAsync, () => pickFiles({ type: "*/*" })],
    ["elegir una carpeta", h.requestDirectoryPermissionsAsync, () => pickFolder()],
    ["compartir un fichero", h.shareAsync, () => shareFile("file:///x")],
    ["pedir permisos", h.requestMultiple, () => askPermissions(["android.permission.RECORD_AUDIO"])],
  ];
  for (const [name, mock, open] of cases) {
    it(name, async () => {
      const a = answer<unknown>();
      mock.mockReturnValueOnce(a.promise);
      expect(isPermissionFlowActive()).toBe(false);
      const p = open();
      await settle();
      expect(isPermissionRequestInFlight()).toBe(true);
      // Buscar un documento lleva su tiempo.
      await vi.advanceTimersByTimeAsync(60_000);
      expect(isPermissionFlowActive()).toBe(true);
      a.give("ok");
      await p;
      expect(isPermissionRequestInFlight()).toBe(false);
      // El «active» llega después de la respuesta: la gracia lo cubre.
      expect(isPermissionFlowActive()).toBe(true);
      await vi.advanceTimersByTimeAsync(5_001);
      expect(isPermissionFlowActive()).toBe(false);
    });
  }

  it("elegir una carpeta se abre en Documentos: en la raíz y en Descargas, Android no deja guardar", async () => {
    h.requestDirectoryPermissionsAsync.mockResolvedValueOnce({ granted: false });
    await pickFolder();
    expect(h.requestDirectoryPermissionsAsync).toHaveBeenLastCalledWith("tree:Documents");
  });

  it("si el selector falla, lo dice y no deja el viaje abierto", async () => {
    h.getDocumentAsync.mockRejectedValueOnce(new Error("sin sitio"));
    await expect(pickFiles({ type: "*/*" })).rejects.toThrow("sin sitio");
    expect(isPermissionRequestInFlight()).toBe(false);
  });

  it("dos a la vez: que acabe uno no cierra el otro", async () => {
    const a = answer<unknown>();
    const b = answer<unknown>();
    h.getDocumentAsync.mockReturnValueOnce(a.promise);
    h.requestMultiple.mockReturnValueOnce(b.promise);
    const one = pickFiles({ type: "*/*" });
    const two = askPermissions(["android.permission.RECORD_AUDIO"]);
    await settle();
    b.give({});
    await two;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(isPermissionFlowActive()).toBe(true);
    a.give({ canceled: true });
    await one;
    await vi.advanceTimersByTimeAsync(5_001);
    expect(isPermissionFlowActive()).toBe(false);
  });
});

describe("openAndExpectReturn", () => {
  it("se cumple al abrir y el viaje dura hasta volver", async () => {
    const open = vi.fn(async () => true);
    await openAndExpectReturn(open);
    expect(open).toHaveBeenCalledOnce();
    state("background");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(isPermissionFlowActive()).toBe(true);
    state("active");
    await settle();
    expect(isPermissionRequestInFlight()).toBe(false);
    expect(h.listeners.size).toBe(0);
  });

  it("un «active» sin haber salido no lo da por terminado", async () => {
    await openAndExpectReturn(async () => undefined);
    state("active");
    await settle();
    expect(isPermissionRequestInFlight()).toBe(true);
    state("background");
    state("active");
    await settle();
    expect(isPermissionRequestInFlight()).toBe(false);
  });

  it("si no se puede abrir, falla y no deja nada pendiente", async () => {
    await expect(openAndExpectReturn(async () => { throw new Error("no hay marcador"); })).rejects.toThrow("no hay marcador");
    expect(isPermissionRequestInFlight()).toBe(false);
    expect(h.listeners.size).toBe(0);
  });

  it("también vale para algo que falla sin promesa", async () => {
    await expect(openAndExpectReturn(() => { throw new Error("nada"); })).rejects.toThrow("nada");
  });

  it("nunca pasa del tope: quien no vuelve encuentra NIDO cerrado", async () => {
    await openAndExpectReturn(async () => undefined);
    state("background");
    await vi.advanceTimersByTimeAsync(PERMISSION_FLOW_MAX_AWAY_MS + 5_001);
    expect(isPermissionFlowActive()).toBe(false);
    expect(h.listeners.size).toBe(0);
  });

  it("compartir un texto usa el mismo camino", async () => {
    h.share.mockResolvedValueOnce({ action: "sharedAction" });
    await shareText("hola");
    expect(h.share).toHaveBeenCalledWith({ message: "hola" });
    expect(isPermissionRequestInFlight()).toBe(true);
  });
});
