/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Test de componente de ModelSetupScreen (0.1.112): la pantalla de
// modelos no tenía test de componente y el cable del interruptor de
// NPU solo estaba probado por lectura (verificación de la 0.1.111,
// bloque UI-GUÍA). Aquí se prueba lo que la orden del dueño manda:
// - El texto de la GPU automática (settings.gpuAccelTitle/Desc) está
//   SIEMPRE en la sección de modelos: la GPU no tiene interruptor,
//   pero ya no es invisible.
// - El interruptor de NPU (settings.npuAccelTitle) SOLO aparece
//   cuando la sonda del motor detecta el chip (probeNpuDevice), y
//   nace apagado: es la visibilidad condicionada de la puerta.
// La maquinaria pesada (motor, descargas, pestañas hijas) va
// sustituida; lo que se renderiza de verdad es la pantalla, su
// sección de modelos y el acordeón real.
import { jest, describe, it, expect, beforeEach, afterEach } from "@jest/globals";
import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

// La sonda de NPU que el motor «detecta» en cada prueba: null = el
// teléfono no trae chip que la puerta reconozca.
let mockNpuDevice: string | null = null;

// La carga residente que el motor declara en cada prueba (tanda
// too-heavy): null = ningún modelo cargado en el motor, aunque el
// ajuste marque uno como activo.
let mockResidentInfo: { filename: string; nCtx: number; memoryProfile?: string } | null = null;

// 0.1.127 (auditoría F-1): RAM total que el aparato declara (null = sin
// lectura) y el ajuste del borrador guardado.
let mockTotalRam: number | null = null;
let mockSpecEnabled = false;
jest.mock("ram-monitor", () => ({
  ...(jest.requireActual("ram-monitor") as object),
  getDeviceTotalRamBytes: () => mockTotalRam,
}));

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

// La `t` ha de ser ESTABLE entre renders: la pantalla memoriza
// efectos sobre ella (refreshStatus) y una `t` nueva en cada render
// los vuelve a disparar en bucle (la real de i18next es estable).
const stableT = (key: string) => key;
jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: stableT,
    i18n: { language: "es" },
  }),
}));

jest.mock("../services/haptics", () => ({
  impact: jest.fn(),
  notification: jest.fn(),
  setHapticsEnabledCache: jest.fn(),
  ImpactFeedbackStyle: { Light: "light", Medium: "medium", Heavy: "heavy" },
  NotificationFeedbackType: { Success: "success", Warning: "warning", Error: "error" },
}));

const mockTune = jest.fn<() => Promise<unknown>>();
jest.mock("../inference/LlamaEngine", () => ({
  llamaEngine: {
    probeNpuDevice: jest.fn(async () => mockNpuDevice),
    getModelInfo: () => mockResidentInfo,
    benchLoadedModel: async () => null,
    tuneThreads: () => mockTune(),
    provenContexts: async () => ({}),
    predictedCrashSafety: async () => 1,
  },
  BenchUnavailableError: class BenchUnavailableError extends Error {},
  BenchTimeoutError: class BenchTimeoutError extends Error {},
}));

jest.mock("../models/ModelManager", () => ({
  ModelManager: class {
    statusAll = async () => [];
  },
}));

jest.mock("../models/settings", () => ({
  getActiveModelId: async () => null,
  setActiveModelId: async () => {},
  getHapticsEnabled: async () => true,
  setHapticsEnabled: async () => {},
  getScreenCaptureAllowed: async () => false,
  getSpeculativeEnabled: async () => mockSpecEnabled,
  setSpeculativeEnabled: async () => {},
}));

jest.mock("../models/defaultModel", () => ({
  defaultLlmForDevice: () => ({ id: "qwen3-0.6b-q4km" }),
}));

jest.mock("../models/installState", () => ({
  getInstallRecord: async () => null,
}));

jest.mock("../models/installNotice", () => ({
  installNoticeFor: () => null,
}));

jest.mock("../services/downloadManager", () => ({
  startDownload: async () => {},
  discardPartialDownload: async () => {},
  getDownloadState: () => null,
  isDownloading: () => false,
  subscribeDownloads: () => () => {},
}));

const mockWipe = { run: async (): Promise<void> => {}, pending: false };
jest.mock("../services/appReset", () => ({
  resetAllAppData: () => mockWipe.run(),
  wipeInterrupted: async () => mockWipe.pending,
}));

jest.mock("../rag/seedCorpus", () => ({
  seedKnowledgeBaseIfEmpty: async () => {},
}));

jest.mock("../rag/packs", () => ({
  closePack: async () => {},
  prepareVectorIndexes: async () => {},
}));

jest.mock("../rag/vectorIndex", () => ({
  deletePackIndexes: async () => {},
}));

jest.mock("../security/secureDatabase", () => ({
  DbLifecycleEndedError: class extends Error {},
}));

jest.mock("../config/featureFlags", () => ({
  isFeatureEnabled: () => false,
  loadFeatureFlags: async () => {},
  setFeatureEnabled: async () => {},
}));

jest.mock("./useSecureScreen", () => ({
  useSecureScreen: () => {},
}));

// Las piezas hijas con maquinaria propia van sustituidas por un
// marcador vacío: lo que se prueba es la sección de modelos de
// esta pantalla, no las pestañas.
const nullChild = (name: string) => ({
  [name]: () => null,
});
jest.mock("./CatalogItemCard", () => ({
  CatalogItemCard: () => null,
}));
jest.mock("./CorpusSettingsTab", () => nullChild("CorpusSettingsTab"));
jest.mock("./PersonalitySettings", () => nullChild("PersonalitySettings"));
jest.mock("./UsageStatsContent", () => nullChild("UsageStatsContent"));
jest.mock("./VoiceSettings", () => nullChild("VoiceSettings"));
jest.mock("./MemorySettings", () => nullChild("MemorySettings"));
jest.mock("./SetupWizardScreen", () => nullChild("SetupWizardScreen"));
jest.mock("./BackupScreen", () => nullChild("BackupScreen"));
jest.mock("./HardwareProtectionCard", () => nullChild("HardwareProtectionCard"));
jest.mock("./VersionNoticeCard", () => nullChild("VersionNoticeCard"));
jest.mock("./ExactAlarmCard", () => nullChild("ExactAlarmCard"));
jest.mock("./DailySummaryCard", () => nullChild("DailySummaryCard"));
jest.mock("./SecurityStatusCard", () => nullChild("SecurityStatusCard"));
jest.mock("./NetworkAuditCard", () => nullChild("NetworkAuditCard"));
jest.mock("./AgentPermissionsCard", () => nullChild("AgentPermissionsCard"));
jest.mock("./SkillsCard", () => nullChild("SkillsCard"));
jest.mock("./ScheduledTasksCard", () => nullChild("ScheduledTasksCard"));
jest.mock("./CrashReportCard", () => nullChild("CrashReportCard"));
jest.mock("./BackupKeyModal", () => nullChild("BackupKeyModal"));
jest.mock("./Toast", () => nullChild("Toast"));
jest.mock("./components/ThemeSelector", () => nullChild("ThemeSelector"));
jest.mock("./components/LanguageSelector", () => nullChild("LanguageSelector"));
jest.mock("./components/calm/NidoMascot", () => nullChild("NidoMascot"));
jest.mock("./components/icons/NidoIcon", () => ({
  NidoIcon: () => null,
  isIconName: () => true,
}));
jest.mock("./components/PrivateTextInput", () => {
  const { TextInput } = require("react-native");
  return { PrivateTextInput: TextInput };
});

// Respaldo: el archivo elegido y lo que tarda en comprobarse los decide cada prueba.
const mockAlerts: unknown[][] = [];
jest.mock("./kit/alert", () => ({ Alert: { alert: (...args: unknown[]) => void mockAlerts.push(args) } }));
const mockPick = jest.fn<() => Promise<unknown>>();
jest.mock("../utils/systemDialogs", () => ({ pickFiles: () => mockPick() }));
const mockValidate = jest.fn<(uri: string, key?: string) => Promise<unknown>>();
const mockRestore = jest.fn<(uri: string) => Promise<unknown>>();
const mockRestoreWithKey = jest.fn<(uri: string, key: string) => Promise<unknown>>();
jest.mock("../security/backup", () => ({
  validateBackup: (uri: string, key?: string) => mockValidate(uri, key),
  restoreBackup: (uri: string) => mockRestore(uri),
  restoreBackupWithKey: (uri: string, key: string) => mockRestoreWithKey(uri, key),
  isPortableBundle: async () => true,
  normalizeBackupKey: (k: string) => (/^[0-9a-f]{64}$/i.test(k.trim()) ? k.trim().toLowerCase() : null),
}));
jest.mock("../security/restoreNotice", () => ({ restoreConfirmText: () => "aviso" }));
jest.mock("../security/biometricGate", () => ({
  ...(jest.requireActual("../security/biometricGate") as object),
  unlockForSecret: async () => "ok",
}));
const mockRelaunch = jest.fn<() => Promise<boolean>>();
jest.mock("../services/launchActions", () => ({ relaunchApp: () => mockRelaunch() }));
const mockDiscard = jest.fn();
jest.mock("../services/pickedFileCleanup", () => ({ discardPickedFiles: async (uris: string[]) => mockDiscard(uris) }));

async function renderModelsSection() {
  const { ModelSetupScreen } = require("./ModelSetupScreen");
  await render(<ModelSetupScreen mode="optional" />);
  // La sección de modelos nace cerrada (acordeón real): se abre
  // tocando su cabecera, como hace la persona en la app.
  await fireEvent.press(screen.getByLabelText("modelSetupScreen.sections.models"));
}

describe("ModelSetupScreen · aceleración en la UI (0.1.112)", () => {
  beforeEach(() => {
    mockNpuDevice = null;
    mockResidentInfo = null;
  });

  it("el texto de la GPU automática está siempre en la sección de modelos", async () => {
    await renderModelsSection();
    expect(screen.getByText("settings.gpuAccelTitle")).toBeTruthy();
    expect(screen.getByText("settings.gpuAccelDesc")).toBeTruthy();
  });

  it("sin chip detectado, el interruptor de NPU ni se pinta", async () => {
    await renderModelsSection();
    expect(screen.queryByText("settings.npuAccelTitle")).toBeNull();
    expect(screen.queryByLabelText(/^settings\.npuAccelTitle/)).toBeNull();
    // Y la GPU automática sigue explicada: no depende del chip.
    expect(screen.getByText("settings.gpuAccelDesc")).toBeTruthy();
  });

  it("con chip detectado, el interruptor de NPU aparece y nace apagado", async () => {
    mockNpuDevice = "HTP0";
    await renderModelsSection();
    expect(await screen.findByText("settings.npuAccelTitle")).toBeTruthy();
    expect(screen.getByText("settings.npuAccelDesc")).toBeTruthy();
    const toggle = screen.getByLabelText(/^settings\.npuAccelTitle/);
    expect(toggle.props.value ?? toggle.props.accessibilityState?.checked ?? false).toBe(false);
    // La explicación de la GPU convive con la del NPU.
    expect(screen.getByText("settings.gpuAccelDesc")).toBeTruthy();
  });
});

describe("ModelSetupScreen · borrador del 7B (0.1.127, auditoría de la casa F-1)", () => {
  const GiB = 1024 ** 3;
  beforeEach(() => {
    mockNpuDevice = null;
    mockResidentInfo = null;
    mockSpecEnabled = false;
    mockTotalRam = null;
  });

  afterEach(() => {
    mockTotalRam = null;
    mockSpecEnabled = false;
  });

  it("en un aparato de menos de 8 GB (la Tab A9+, 3416 MiB) la fila del borrador NI SE PINTA, ni en gris", async () => {
    mockTotalRam = 3416 * 1024 * 1024;
    await renderModelsSection();
    expect(screen.getByText("settings.gpuAccelDesc")).toBeTruthy();
    expect(screen.queryByText("settings.specTitle")).toBeNull();
    expect(screen.queryByLabelText(/^settings\.specTitle/)).toBeNull();
    expect(screen.queryByText("settings.specDesc")).toBeNull();
  });

  it("justo por debajo de 8 GiB tampoco", async () => {
    mockTotalRam = 8 * GiB - 1;
    await renderModelsSection();
    expect(screen.queryByLabelText(/^settings\.specTitle/)).toBeNull();
  });

  it("sin lectura de RAM tampoco (fallo cerrado)", async () => {
    mockTotalRam = null;
    await renderModelsSection();
    expect(screen.queryByLabelText(/^settings\.specTitle/)).toBeNull();
  });

  it("con 8 GiB o más aparece habilitado y nace apagado", async () => {
    mockTotalRam = 12 * GiB;
    await renderModelsSection();
    const toggle = await screen.findByLabelText(/^settings\.specTitle/);
    expect(screen.getByText("settings.specDesc")).toBeTruthy();
    expect(toggle.props.disabled ?? toggle.props.accessibilityState?.disabled ?? false).toBe(false);
    expect(toggle.props.value ?? toggle.props.accessibilityState?.checked ?? false).toBe(false);
  });

  it("con 8 GiB exactos y el ajuste guardado encendido, aparece encendido", async () => {
    mockTotalRam = 8 * GiB;
    mockSpecEnabled = true;
    await renderModelsSection();
    const on = await screen.findByLabelText(/^settings\.specTitle/);
    expect(on.props.value ?? on.props.accessibilityState?.checked).toBe(true);
  });
});

describe("ModelSetupScreen · medir velocidad (tanda too-heavy, 0.1.115)", () => {
  beforeEach(() => {
    mockResidentInfo = null;
  });

  it("sin modelo residente, medir nace deshabilitado y la nota «sin modelo» se pinta sin pulsar", async () => {
    // La foto del dueño: la sección decía «No model is loaded yet»
    // con el botón activo; lo pulsó y la medición se quedó en
    // «Measuring…». Pulsar y esperar para aprender lo que la
    // pantalla ya sabía es el defecto: sin residente, la nota se
    // pinta antes y el botón no corre.
    await renderModelsSection();
    expect(screen.getByText("modelSetupScreen.benchNoModel")).toBeTruthy();
    const btn = screen.getByLabelText("modelSetupScreen.benchRun");
    expect(btn.props.disabled ?? btn.props.accessibilityState?.disabled).toBe(true);
  });

  it("con modelo residente, el botón nace habilitado y sin la nota previa", async () => {
    mockResidentInfo = { filename: "qwen3-0.6b-q4_k_m.gguf", nCtx: 2048, memoryProfile: "default" };
    await renderModelsSection();
    const btn = screen.getByLabelText("modelSetupScreen.benchRun");
    expect(btn.props.disabled ?? btn.props.accessibilityState?.disabled ?? false).toBe(false);
    expect(screen.queryByText("modelSetupScreen.benchNoModel")).toBeNull();
  });

  it("buscar la forma más rápida enseña cada prueba y cuál ganó; con el teléfono frenado, por qué no mide", async () => {
    mockResidentInfo = { filename: "qwen3-0.6b-q4_k_m.gguf", nCtx: 2048, memoryProfile: "default" };
    mockTune.mockResolvedValueOnce({ best: 2, trials: [{ threads: 2, read: 21, write: 9 }, { threads: 4, read: 15, write: 6 }] });
    await renderModelsSection();
    await act(async () => fireEvent.press(screen.getByTestId("tune-threads")));
    expect(screen.getAllByText(/tuneTrial/)).toHaveLength(2);
    expect(screen.getByText(/tuneBest/)).toBeTruthy();
    mockTune.mockResolvedValueOnce("pressure");
    await act(async () => fireEvent.press(screen.getByTestId("tune-threads")));
    expect(screen.getByText("modelSetupScreen.tunePressure")).toBeTruthy();
    expect(screen.queryByText(/tuneBest/)).toBeNull();
    mockTune.mockRejectedValueOnce(new Error("x"));
    await act(async () => fireEvent.press(screen.getByTestId("tune-threads")));
    expect(screen.getByText("modelSetupScreen.benchFailed")).toBeTruthy();
  });
});

describe("ModelSetupScreen · respaldo: se ve que está trabajando y dice cómo acabó", () => {
  const PICKED = { canceled: false, assets: [{ uri: "/cache/respaldo.json" }] };
  const KEY = "ab".repeat(32);
  const LABELS = ["backup.createButton", "backup.shareButton", "backup.saveToDownloads", "backup.restoreButton"];
  /** Contesta la última pregunta con el botón que se diga. */
  const answer = async (label: string) => {
    const buttons = mockAlerts.at(-1)?.[2] as { text: string; onPress?: () => void }[];
    await act(async () => buttons.find((b) => b.text === label)?.onPress?.());
  };
  const state = (label: string) => screen.getByLabelText(label).props.accessibilityState as { disabled?: boolean; busy?: boolean };

  beforeEach(async () => {
    mockAlerts.length = 0;
    for (const m of [mockPick, mockValidate, mockRestore, mockRestoreWithKey, mockDiscard]) m.mockReset();
    mockPick.mockResolvedValue(PICKED);
    const { ModelSetupScreen } = require("./ModelSetupScreen");
    await render(<ModelSetupScreen mode="optional" initialQuery="backup.restoreButton" />);
  });

  it("mientras comprueba el archivo gira ese botón y los demás esperan", async () => {
    let done!: (v: unknown) => void;
    mockValidate.mockReturnValue(new Promise((resolve) => (done = resolve)));
    await fireEvent.press(screen.getByLabelText("backup.restoreButton"));
    expect(state("backup.restoreButton")).toMatchObject({ busy: true, disabled: true });
    for (const label of LABELS.slice(0, 3)) expect(state(label)).toMatchObject({ busy: false, disabled: true });
    await fireEvent.press(screen.getByLabelText("backup.createButton"));
    expect(mockPick).toHaveBeenCalledTimes(1);
    mockRestore.mockResolvedValue({ knowledgeIncluded: true });
    await act(async () => done({ valid: true }));
    expect(mockAlerts.at(-1)?.[0]).toBe("backup.restoreTitle");
    expect(mockRestore).not.toHaveBeenCalled();
    await answer("backup.restoreConfirmButton");
    expect(mockRestore).toHaveBeenCalledWith("/cache/respaldo.json");
    expect(mockAlerts.at(-1)?.slice(0, 2)).toEqual(["backup.restoreDoneTitle", "backup.restoreDoneBody"]);
    for (const label of LABELS) expect(state(label)).toMatchObject({ busy: false, disabled: false });
    expect(mockDiscard).toHaveBeenCalledWith(["/cache/respaldo.json"]);
    // El mismo aviso reinicia NIDO: con los datos de antes en memoria no se sigue.
    mockRelaunch.mockResolvedValue(true);
    await answer("backup.restartNow");
    expect(mockRelaunch).toHaveBeenCalledTimes(1);
  });

  it("si se cancela, no toca nada, borra la copia y los botones vuelven", async () => {
    mockValidate.mockResolvedValue({ valid: true });
    await fireEvent.press(screen.getByLabelText("backup.restoreButton"));
    await answer("backup.cancel");
    expect(mockRestore).not.toHaveBeenCalled();
    expect(mockDiscard).toHaveBeenCalledWith(["/cache/respaldo.json"]);
    expect(state("backup.restoreButton")).toMatchObject({ busy: false, disabled: false });
  });

  it("un archivo que no sirve, un fallo al restaurar y un selector que no abre se dicen", async () => {
    mockValidate.mockResolvedValue({ valid: false, reasonCode: "corrupt" });
    await fireEvent.press(screen.getByLabelText("backup.restoreButton"));
    expect(mockAlerts.at(-1)?.[0]).toBe("backup.invalidTitle");
    mockValidate.mockResolvedValue({ valid: true });
    mockRestore.mockRejectedValue(new Error("disco"));
    await fireEvent.press(screen.getByLabelText("backup.restoreButton"));
    await answer("backup.restoreConfirmButton");
    expect(mockAlerts.at(-1)?.slice(0, 2)).toEqual(["backup.errorTitle", "backup.restoreFailed"]);
    mockPick.mockRejectedValue(new Error("sin selector"));
    await fireEvent.press(screen.getByLabelText("backup.restoreButton"));
    expect(mockAlerts.at(-1)?.slice(0, 2)).toEqual(["backup.errorTitle", "backup.pickerFailed"]);
    expect(state("backup.restoreButton")).toMatchObject({ busy: false, disabled: false });
  });

  it("SN-7: el campo de la clave pide teclado de incógnito y sin autorrelleno", async () => {
    await fireEvent.press(screen.getByLabelText("backup.restoreWithKeyButton"));
    const field = screen.getByLabelText("backup.keyPlaceholder");
    expect(field.props).toMatchObject({
      autoComplete: "off",
      importantForAutofill: "no",
      autoCorrect: false,
      spellCheck: false,
      autoCapitalize: "none",
    });
  });

  it("con la clave: se comprueba con la clave escrita, y si no es la suya se dice sin preguntar", async () => {
    await fireEvent.press(screen.getByLabelText("backup.restoreWithKeyButton"));
    await fireEvent.changeText(screen.getByLabelText("backup.keyPlaceholder"), KEY.toUpperCase());
    mockValidate.mockResolvedValue({ valid: false, reasonCode: "otherInstall" });
    await fireEvent.press(screen.getByLabelText("backup.chooseFile"));
    expect(mockValidate).toHaveBeenCalledWith("/cache/respaldo.json", KEY);
    expect(mockAlerts.at(-1)?.slice(0, 2)).toEqual(["backup.invalidTitle", "backup.errors.wrongKey"]);
    expect(mockRestoreWithKey).not.toHaveBeenCalled();
    mockValidate.mockResolvedValue({ valid: true });
    mockRestoreWithKey.mockResolvedValue({ knowledgeSkipped: false });
    await fireEvent.press(screen.getByLabelText("backup.chooseFile"));
    await answer("backup.restoreConfirmButton");
    expect(mockRestoreWithKey).toHaveBeenCalledTimes(1);
    expect(mockAlerts.at(-1)?.[0]).toBe("backup.restoreDoneTitle");
    expect(screen.queryByLabelText("backup.keyPlaceholder")).toBeNull();
  });
});

describe("ModelSetupScreen · borrar todo: nunca se queda el diálogo sin decir nada", () => {
  const relaunch = jest.fn();
  const open = async () => {
    const { ModelSetupScreen } = require("./ModelSetupScreen");
    await render(<ModelSetupScreen mode="optional" initialQuery="modelSetupScreen.recovery.dangerButton" onRelaunchWizard={relaunch} />);
    await fireEvent.press(screen.getByLabelText("modelSetupScreen.recovery.dangerButton"));
  };
  const confirm = () => fireEvent.press(screen.getByLabelText("modelSetupScreen.dangerModal.confirm"));
  const dialog = () => screen.queryByLabelText("modelSetupScreen.dangerModal.confirm");

  beforeEach(() => {
    relaunch.mockReset();
    mockWipe.run = async () => {};
    mockWipe.pending = false;
  });

  it("al terminar cierra el diálogo y sigue al asistente", async () => {
    await open();
    await confirm();
    expect(relaunch).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it("a medias cierra el diálogo y deja que App lo termine", async () => {
    mockWipe.run = async () => Promise.reject(new Error("quedó un resto"));
    mockWipe.pending = true;
    await open();
    await confirm();
    expect(relaunch).toHaveBeenCalledTimes(1);
    expect(dialog()).toBeNull();
  });

  it("si ni siquiera empezó, cierra el diálogo y no hace como si hubiera borrado", async () => {
    mockWipe.run = async () => Promise.reject(new Error("disco lleno"));
    await open();
    await confirm();
    expect(relaunch).not.toHaveBeenCalled();
    expect(dialog()).toBeNull();
  });
});
