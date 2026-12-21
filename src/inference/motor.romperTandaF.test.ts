/**
 * ROMPER Tanda F (resto) — escudo permanente de F6-8 (confirmado como
 * hecho de código en V-MEMORIA): la foto de presión solo se refrescaba
 * al montar, al volver a primer plano y al recargar el modelo; una
 * generación larga (y cada paso del agente) corría con la foto de la
 * carga. La cura refresca la foto al inicio de CADA generación en el
 * motor (y en ensureChatModel aunque el modelo ya esté cargado, en
 * ChatScreen). Aquí se prueba el camino del motor: con el modelo ya
 * cargado y la foto en calma, el aparato se calienta y la SIGUIENTE
 * generación relee la sonda y la foto queda con los topes térmicos.
 *
 * Arnés calcado de LlamaEngine.test.ts (los mismos dobles).
 */
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type FakeContext = {
  // m-80 (auditoría 2026-11-13, F2-m9): en llama.rn real, context.model
  // es un OBJETO (NativeLlamaContext.model) y el motor lee de él los
  // metadatos del GGUF (loadTimeSampling). El doble anterior lo traía
  // como string y SIN metadata: la capa de muestreo de la carga no se
  // podía ejercer de punta a punta. Ahora trae los metadatos que el
  // test declare en mockModelMetadata.
  model: { metadata: Record<string, unknown> };
  isJinjaSupported: () => boolean;
  released: boolean;
  release: () => Promise<void>;
  completion: (params: unknown, onToken: (d: { token: string }) => void) => Promise<{ text: string } & Record<string, unknown>>;
  stopCompletion: () => Promise<void>;
  releasedWhileGenerating: boolean;
  lastParams: unknown;
  // VEL-5 acto 3: el bench() del upstream, alimentado por mockBenchResults.
  bench: (
    pp: number,
    tg: number,
    pl: number,
    nr: number,
  ) => Promise<{ speedPp: number; speedTg: number; nGpuLayers: number; nThreads: number; nBatch: number; nUBatch: number; flashAttn: number }>;
};
const created: FakeContext[] = [];
let inFlightInits = 0;
// RAM-2026-10-11: parámetros de cada initLlama y rechazo simulado por perfil.
const initCalls: Array<Record<string, unknown>> = [];
let rejectInit: ((p: Record<string, unknown>) => boolean) | null = null;
let maxConcurrentInits = 0;
// H-09/H-10: puerta del resumen de dispositivos (ver getBackendDevicesInfo).
let backendGate: Promise<void> | null = null;
// La variante nativa que llama.rn expone como context.androidLib (null: sin ella).
let mockAndroidLib: string | null = null;
// m-80: los metadatos del GGUF que el contexto falso declara (los lee
// loadTimeSampling al cargar); {} = el fichero no declara nada.
let mockModelMetadata: Record<string, unknown> = {};
// m-80: si el contexto falso «soporta» Jinja (hasEmbeddedChatTemplate).
let mockJinjaSupported = true;
// m-80: el veredicto nativo con el que la completion falsa se asienta
// (stopped_eos / stopped_limit / context_full / interrupted…), como el
// NativeCompletionResult real; null = sin veredicto (cae al conteo).
let mockStopVerdict: Record<string, unknown> | null = null;
// m-80: si está puesto, la completion falsa rechaza con este error.
let mockCompletionError: Error | null = null;
// m-80: si está puesto, la puerta de confianza rechaza la carga con él.
let mockTrustError: Error | null = null;
// T-07: mensaje de error por intento de initLlama (para la cascada de
// perfiles de m-73: cada perfil puede fallar con su propia causa).
let mockInitErrorFor: ((p: Record<string, unknown>, attempt: number) => string) | null = null;
// T-07: dispositivos que getBackendDevicesInfo devuelve; null = el de
// siempre. mockBackendDevicesError lo hace lanzar (P-32).
let mockBackendDevices: Array<{ backend: string; type: string; deviceName: string }> | null = null;
let mockBackendDevicesError: Error | null = null;
// VEL-5 acto 3: resultados del bench() falso, por orden de llamada, y
// el registro de sus argumentos (la forma de la medición se cobra).
let mockBenchResults: Array<{ speedPp: number; speedTg: number; nGpuLayers: number; nThreads: number; nBatch: number; nUBatch: number; flashAttn: number }> | null = null;
const mockBenchCalls: Array<[number, number, number, number]> = [];
// Tanda too-heavy (0.1.115): el bench nativo se cuelga (su promesa no
// se asienta nunca) y el contexto nace SIN bench (builds sin la
// función): los dos cuelgues del «Measuring…» eterno del dueño.
let mockBenchHangs = false;
let mockOmitBench = false;
// T-07: stopCompletion lanza (m-76: la envoltura defensiva del motor).
let mockStopCompletionThrows = false;
// T-07: el contexto falso nace SIN isJinjaSupported (builds viejos, P-33).
let mockOmitJinja = false;

vi.mock("llama.rn", () => ({
  initLlama: async (params: { model: string } & Record<string, unknown>) => {
    const { model } = params;
    initCalls.push(params);
    if (rejectInit?.(params)) {
      throw new Error(mockInitErrorFor?.(params, initCalls.length) ?? "Failed to initialize context");
    }
    inFlightInits++;
    maxConcurrentInits = Math.max(maxConcurrentInits, inFlightInits);
    await new Promise((r) => setTimeout(r, 5));
    inFlightInits--;
    const finishes: Array<() => void> = [];
    let generating = false;
    const ctx: FakeContext = {
      model: { metadata: mockModelMetadata },
      isJinjaSupported: () => mockJinjaSupported,
      released: false,
      releasedWhileGenerating: false,
      lastParams: undefined,
      release: async () => {
        if (generating) ctx.releasedWhileGenerating = true;
        ctx.released = true;
      },
      // Like llama.cpp: runs until stopped, and settles a moment after the stop (prompt still processing).
      // m-80: se asienta con el veredicto nativo que el test declare
      // (mockStopVerdict) o rechaza si mockCompletionError está puesto.
      // T-07: el texto se emite por trozos, como el nativo (la guarda de
      // bucle necesita tokens durante el streaming para poder marcar),
      // y con veredicto declarado la completion se asienta SOLA a los
      // pocos ms (un EOS/límite real no espera a que nadie pare nada).
      completion: (params, onToken) =>
        new Promise((resolve, reject) => {
          generating = true;
          ctx.lastParams = params;
          for (let i = 0; i < mockReplyText.length; i += 12) {
            onToken({ token: mockReplyText.slice(i, i + 12) });
          }
          if (mockReplyText.length === 0) onToken({ token: "" });
          finishes.push(() =>
            setTimeout(() => {
              generating = false;
              if (mockCompletionError) reject(mockCompletionError);
              else resolve({ text: mockReplyText, ...(mockStopVerdict ?? {}) });
            }, 20)
          );
          if (mockStopVerdict) {
            setTimeout(() => finishes.splice(0).forEach((f) => f()), 5);
          }
        }),
      stopCompletion: async () => {
        if (mockStopCompletionThrows) throw new Error("native stop failed");
        finishes.splice(0).forEach((f) => f());
      },
      bench: (pp: number, tg: number, pl: number, nr: number) => {
        mockBenchCalls.push([pp, tg, pl, nr]);
        if (mockBenchHangs) return new Promise<never>(() => {});
        const r = mockBenchResults?.[mockBenchCalls.length - 1];
        return Promise.resolve(
          r ?? { speedPp: 100, speedTg: 10, nGpuLayers: 0, nThreads: 4, nBatch: 512, nUBatch: 256, flashAttn: 0 },
        );
      },
    };
    if (mockOmitJinja) delete (ctx as { isJinjaSupported?: unknown }).isJinjaSupported;
    if (mockOmitBench) delete (ctx as { bench?: unknown }).bench;
    if (mockAndroidLib) (ctx as FakeContext & { androidLib?: string }).androidLib = mockAndroidLib;
    created.push(ctx);
    return ctx;
  },
  // H-09/H-10: el sustituto de variante (getBackendDevicesInfo) existe
  // en este mock para poder ejercer la cola del registro; la puerta
  // `backendGate` lo retiene cuando un test quiere decidir cuándo
  // «llega» el resumen de dispositivos.
  getBackendDevicesInfo: async () => {
    if (backendGate) await backendGate;
    if (mockBackendDevicesError) throw mockBackendDevicesError;
    return mockBackendDevices ?? [{ backend: "CPU", type: "cpu", deviceName: "Probe" }];
  },
}));
// Bounty tanda 3: el CrashGuard persiste en un JSON junto a los
// modelos; el mock guarda los ficheros en memoria para poder sembrarlo.
const fsStore = new Map<string, string>();
// H-09/H-10: compuerta de aterrizaje para las escrituras del registro
// de sesión nativa SOLO (el resto de ficheros aterriza al instante).
// En modo «manual» cada escritura queda retenida hasta que el test la
// aterriza (flush) o la descarta (drop = el proceso murió antes);
// `failSessionWrites` las hace rechazar (disco lleno). Es el arnés de
// la sonda de la preparación nido-prep-h09h10, hecho permanente.
const SESSION_PATH_SUFFIX = "nido-native-session.json";
let sessionWriteMode: "auto" | "manual" = "auto";
let failSessionWrites = false;
let pendingSessionWrites: Array<{ path: string; data: string; resolve: () => void }> = [];
function flushNextSessionWrite(): boolean {
  const w = pendingSessionWrites.shift();
  if (!w) return false;
  fsStore.set(w.path, w.data);
  // Frente B (0.1.141): la escritura va a un temporal que el motor
  // renombra en cuanto aterriza; aquí aterrizan juntos, como lo vería
  // quien lea el fichero después.
  if (w.path.endsWith(".tmp")) fsStore.set(w.path.slice(0, -4), w.data);
  w.resolve();
  return true;
}
function flushAllSessionWrites(): void {
  while (flushNextSessionWrite()) {
    /* drena */
  }
}
/** La muerte del proceso: lo que no aterrizó, no aterriza nunca. */
function dropSessionWrites(): void {
  pendingSessionWrites = [];
}
// 0.1.122: caché del prompt en disco. null = sin carpeta de caché (los
// tests de siempre: la caché queda «unsupported» y nada cambia).
let mockCacheDir: string | null = null;
const promptCacheFiles = new Map<string, number>();
const fsOps: string[] = [];
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  get cacheDirectory() {
    return mockCacheDir;
  },
  makeDirectoryAsync: async () => {},
  deleteAsync: async (path: string) => {
    fsOps.push(`delete:${path}`);
    promptCacheFiles.delete(path);
  },
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    fsOps.push(`move:${to}`);
    // Frente B (0.1.141): los registros del motor se escriben a un
    // temporal y se renombran (utils/atomicFile.ts): el renombrado mueve
    // también su contenido.
    if (fsStore.has(from)) {
      fsStore.set(to, fsStore.get(from)!);
      fsStore.delete(from);
      return;
    }
    promptCacheFiles.delete(from);
    promptCacheFiles.set(to, Date.now());
  },
  readDirectoryAsync: async (dir: string) =>
    [...promptCacheFiles.keys()].filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length)),
  getInfoAsync: async (path: string) => mockCacheDir && path.startsWith(mockCacheDir) ? {
    exists: promptCacheFiles.has(path),
    modificationTime: promptCacheFiles.get(path),
  } : ({
    exists: true,
    // 0.1.84: el tamaño declarado en el catálogo por fichero — el
    // pre-flight cobra el peso REAL del modelo pedido, no un genérico.
    size: mockFileSizes[path.split("/").pop() ?? ""] ?? 1_000_000,
  }),
  readAsStringAsync: async (path: string) => {
    const v = fsStore.get(path);
    if (v === undefined) throw new Error("File not found");
    return v;
  },
  writeAsStringAsync: async (path: string, data: string) => {
    if (path.replace(/\.tmp$/, "").endsWith(SESSION_PATH_SUFFIX)) {
      if (failSessionWrites) throw new Error("ENOSPC simulado");
      if (sessionWriteMode === "manual") {
        return new Promise<void>((resolve) => {
          pendingSessionWrites.push({ path, data, resolve });
        });
      }
    }
    fsStore.set(path, data);
  },
}));
let mockTotalRamBytes = 12 * 1024 ** 3;
let mockRssBytes = 1024 ** 3;
// M2+M3 (crash nativo): el informe de cierres simulado; null = el
// build no lo soporta (sin cruce, comportamiento de siempre).
let mockCrashReport: unknown = null;
// P-03: los núcleos que la sonda nativa «ve»; null = build sin sonda.
let mockProcessorCount: number | null = null;
// Texto que la completion falsa emite/resuelve (los tests de noThink lo
// cambian por una respuesta con bloque <think>).
let mockReplyText = "Hi";
// Fase 3 (optimización 2026-11-08): la sonda de batería del mock.
let mockBattery: { levelPct: number; charging: boolean; powerSave: boolean } | null = null;
let mockThermal: number | null = null;
const pressureReads = { battery: 0, thermal: 0 };
// 0.1.84: la lectura de memoria libre en vivo del mock (availMem del
// sistema); null = el build no la lee y el pre-flight va solo por total.
let mockAvailMemory: { availBytes: number; thresholdBytes: number; lowMemory: boolean } | null = null;
// 0.1.84: tamaños de fichero por nombre para el mock de FileSystem —
// el pre-flight pesa el modelo REAL (los del catálogo pesan ~400 MB).
const mockFileSizes: Record<string, number> = {
  "qwen2.5-0.5b-instruct-q4km.gguf": 397_808_192,
  "qwen2.5-0.5b-instruct-q5km.gguf": 420_086_336,
};
vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => mockTotalRamBytes,
  getMemoryInfo: () => ({ rssBytes: mockRssBytes }),
  getCrashReport: () => mockCrashReport,
  getProcessorCount: () => mockProcessorCount,
  getBatteryStatus: () => { pressureReads.battery++; return mockBattery; },
  getThermalStatus: () => { pressureReads.thermal++; return mockThermal; },
  // 0.1.84: la lectura en vivo (availMem) que el snapshot del motor
  // consume; null = build sin ella (manda solo la cuenta por total).
  getAvailableMemory: () => mockAvailMemory,
}));
// The integrity gate is covered by src/models/modelTrust.test.ts; here it
// is stubbed so engine behavior is tested in isolation.
// m-80: el stub ya no es «siempre válido» a ciegas — un test puede poner
// mockTrustError y probar que la carga se niega antes de initLlama.
// 0.1.127: el ajuste de la decodificación especulativa (por defecto apagado).
let mockSpeculativeEnabled = false;
vi.mock("../models/settings", async (orig) => ({
  ...(await orig<typeof import("../models/settings")>()),
  getSpeculativeEnabled: async () => mockSpeculativeEnabled,
}));
vi.mock("../models/modelTrust", () => ({
  assertTrustedModelFileByName: vi.fn(async () => {
    if (mockTrustError) throw mockTrustError;
  }),
}));

import { LlamaEngine, resolveSampling, SAMPLING_PRESETS, loadTimeSampling, LLAMA_CPP_SAMPLING_DEFAULTS, BenchTimeoutError, BenchUnavailableError } from "./LlamaEngine";
import { setFeatureOverrideForTests, resetFeatureFlagsForTests } from "../config/featureFlags";
import { isNativeGateTaken } from "./nativeGate";
import { refreshDevicePressure, currentDevicePressure } from "./devicePressure";
import {
  isBackgroundIndexingHeld,
  resetBackgroundIndexingHold,
  type NativeSessionRecord,
} from "../diagnostics/nativeSession";

const live = () => created.filter((c) => !c.released);

beforeEach(() => {
  created.length = 0;
  inFlightInits = 0;
  maxConcurrentInits = 0;
  mockTotalRamBytes = 12 * 1024 ** 3;
  mockRssBytes = 1024 ** 3;
  initCalls.length = 0;
  rejectInit = null;
  mockReplyText = "Hi";
  mockCrashReport = null;
  mockProcessorCount = null;
  mockAvailMemory = null;
  fsStore.clear();
  sessionWriteMode = "auto";
  failSessionWrites = false;
  pendingSessionWrites = [];
  backendGate = null;
  mockAndroidLib = null;
  mockModelMetadata = {};
  mockJinjaSupported = true;
  mockStopVerdict = null;
  mockCompletionError = null;
  mockTrustError = null;
  mockInitErrorFor = null;
  mockBackendDevices = null;
  mockBackendDevicesError = null;
  mockStopCompletionThrows = false;
  mockOmitJinja = false;
  mockBenchResults = null;
  mockBenchCalls.length = 0;
  mockBenchHangs = false;
  mockOmitBench = false;
  resetFeatureFlagsForTests();
  resetBackgroundIndexingHold();
});


describe("F6-8 · cada generación refresca la foto de presión", () => {
  it("con el modelo cargado, una generación nueva relee batería y temperatura", async () => {
    mockBattery = { levelPct: 90, charging: false, powerSave: false };
    mockThermal = 0;
    refreshDevicePressure();
    expect(currentDevicePressure()).toEqual({ threadCap: null, ubatchCap: null });
    const engine = new LlamaEngine();
    await engine.load("models/a.gguf");
    mockStopVerdict = { stopped_eos: true };
    expect(engine.isLoaded).toBe(true);
    // El aparato se calienta DESPUÉS de la carga: la foto cacheada
    // sigue en calma hasta que algo la refresque.
    mockThermal = 4; // CRITICAL en la escala de PowerManager
    const readsBefore = { ...pressureReads };
    const reply = await engine.generate({ prompt: "say hi" });
    expect(reply).toBe("Hi");
    expect(pressureReads.battery).toBeGreaterThan(readsBefore.battery);
    expect(pressureReads.thermal).toBeGreaterThan(readsBefore.thermal);
    expect(currentDevicePressure()).toEqual({ threadCap: 2, ubatchCap: 128 });
  });
});
