/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Salir de la app mientras descarga y volver: el bloqueo desmonta el asistente
 * y, al montarlo de nuevo, tiene que seguir donde iba (tablet emulada,
 * 2026-12-22: volvía a «Tu dispositivo»).
 */
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockDl = {
  state: new Map<string, { downloading: boolean; progress: number; error: string | null }>(),
  listeners: new Set<() => void>(),
  started: [] as string[],
  present: new Set<string>(),
};
const mockSeed: { release: () => void } = { release: () => {} };

jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);
jest.mock("./components/calm/NidoMascot", () => ({ NidoMascot: () => null }));
jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null, isIconName: () => true }));
jest.mock("./components/LanguageSelector", () => ({ LanguageSelector: () => null }));
jest.mock("../services/haptics", () => ({
  impact: () => {},
  notification: () => {},
  ImpactFeedbackStyle: { Light: "light", Medium: "medium" },
  NotificationFeedbackType: { Success: "success" },
}));
jest.mock("expo-file-system/legacy", () => ({ getFreeDiskStorageAsync: async () => 64 * 1024 ** 3 }));
jest.mock("expo-keep-awake", () => ({ activateKeepAwake: () => {}, deactivateKeepAwake: () => {} }));
jest.mock("ram-monitor", () => ({ getDeviceTotalRamBytes: () => 6 * 1024 ** 3 }));
jest.mock("../models/settings", () => ({ getActiveModelId: async () => null, setActiveModelId: async () => {}, deviceDefaultLanguage: () => "es", getLanguage: async () => "es" }));
jest.mock("../models/ModelManager", () => ({
  ModelManager: class {
    statusAll = async () => {
      const { MODEL_CATALOG, CORPUS_CATALOG } = jest.requireActual<typeof import("../models/manifest")>("../models/manifest");
      return [...MODEL_CATALOG, ...CORPUS_CATALOG].map((asset) => ({ asset, present: mockDl.present.has(asset.id) }));
    };
  },
}));
jest.mock("../services/downloadManager", () => ({
  startDownload: async (a: { id: string }) => {
    mockDl.started.push(a.id);
    mockDl.state.set(a.id, { downloading: true, progress: 0, error: null });
    mockDl.listeners.forEach((l) => l());
    // La promesa no termina: quien la esperaba ya no está cuando acaba la descarga.
    await new Promise(() => {});
  },
  restartDownload: async () => {},
  getDownloadState: (id: string) => mockDl.state.get(id),
  subscribeDownloads: (l: () => void) => {
    mockDl.listeners.add(l);
    return () => mockDl.listeners.delete(l);
  },
}));
jest.mock("../rag/seedCorpus", () => ({
  onSeedProgress: () => () => {},
  seedKnowledgeBaseIfEmpty: () => new Promise<void>((ok) => { mockSeed.release = ok; }),
}));
jest.mock("../rag/embed", () => ({ embeddingEngine: { load: async () => {} } }));
jest.mock("../rag/db", () => ({ countChunkVectors: async () => ({ withVector: 0 }), resetEmbeddingsForModel: async () => {} }));
jest.mock("../rag/packs", () => ({}));
jest.mock("../privacy/keyManager", () => ({ KeyLossError: class extends Error {} }));

import i18n from "../i18n";
import es from "../i18n/locales/es.json";
import { plainModelName, SetupWizardScreen } from "./SetupWizardScreen";

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const w = es.setupWizard;

describe("SetupWizardScreen · volver a la app", () => {
  beforeEach(async () => { await i18n.changeLanguage("es"); });

  it("sigue donde iba, nota que la descarga terminó y no arranca otra; acabado, vuelve a empezar de cero", async () => {
    const onReady = jest.fn();
    const first = await render(<SetupWizardScreen onReady={onReady} />);
    await settle();
    await fireEvent.press(screen.getByText(w.step1.continue));
    // Elige otro modelo y otro conjunto que los marcados: tampoco se olvidan.
    await fireEvent.press(await screen.findByText("Qwen2.5 0.5B"));
    await fireEvent.press(screen.getByText(w.step2.tierName.encyclopedia));
    await fireEvent.press(screen.getByText(w.step2.startDownload));
    await settle();
    expect(screen.queryByText(w.step1.title)).toBeNull();
    const started = [...mockDl.started];
    expect(started).toContain("qwen2.5-0.5b-instruct-q4km");

    // El bloqueo la desmonta; al volver se monta otra vez.
    await first.unmount();
    const second = await render(<SetupWizardScreen onReady={onReady} />);
    await settle();
    expect(screen.queryByText(w.step1.title)).toBeNull();
    expect(screen.getByText(w.step3.keepOpen)).toBeTruthy();

    // Termina la descarga que empezó antes: pasa sola a preparar los textos.
    await act(async () => {
      for (const id of started) {
        mockDl.present.add(id);
        mockDl.state.set(id, { downloading: false, progress: 1, error: null });
      }
      mockDl.listeners.forEach((l) => l());
    });
    await settle();
    expect(screen.getByText(w.step4.settingUp)).toBeTruthy();
    expect(mockDl.started).toEqual(started);

    await act(async () => mockSeed.release());
    await settle();
    await fireEvent.press(screen.getByText(w.step4.startChatting));
    expect(onReady).toHaveBeenCalledTimes(1);

    await second.unmount();
    await render(<SetupWizardScreen onReady={onReady} />);
    await settle();
    expect(screen.getByText(w.step1.title)).toBeTruthy();
  });

  it("el modelo y el conocimiento son dos grupos, cada uno con su título", async () => {
    await render(<SetupWizardScreen onReady={() => {}} />);
    await settle();
    await fireEvent.press(screen.getByText(w.step1.continue));
    expect(screen.getByText(w.step2.modelTitle)).toBeTruthy();
    expect(screen.getByText(w.step2.knowledgeTitle)).toBeTruthy();
  });

  it("con la letra al doble solo se escribe el paso en curso: los cuatro partían la palabra", async () => {
    const { Dimensions } = require("react-native") as typeof import("react-native");
    const before = Dimensions.get("window");
    Dimensions.set({ window: { width: 411, height: 869, scale: 2.625, fontScale: 2 } });
    try {
      await render(<SetupWizardScreen onReady={() => {}} />);
      await settle();
      const hidden = { includeHiddenElements: true };
      // El asistente sigue donde lo dejó la prueba anterior.
      if (screen.queryByText(w.step2.back)) await fireEvent.press(screen.getByText(w.step2.back));
      expect(screen.getAllByText(w.steps.device, hidden)).toHaveLength(1);
      expect(screen.queryByText(w.steps.download, hidden)).toBeNull();
      expect(screen.getByLabelText(w.steps.download)).toBeTruthy();
      await fireEvent.press(screen.getByText(w.step1.continue));
      expect(screen.getAllByText(w.steps.model, hidden)).toHaveLength(1);
      expect(screen.queryByText(w.steps.device, hidden)).toBeNull();
    } finally {
      Dimensions.set({ window: before });
    }
  });

  it("los modelos se llaman por su nombre, sin la variante ni la cuantización", () => {
    expect(plainModelName("Qwen2.5-1.5B-Instruct (Q4_K_M)")).toBe("Qwen2.5 1.5B");
    expect(plainModelName("Qwen3-0.6B (Q4_K_M)")).toBe("Qwen3 0.6B");
  });
});
