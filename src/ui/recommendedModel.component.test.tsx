/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Desde 8 GB se recomienda Gemma 4 E2B, con lo que gana y lo que cuesta, sin marcarlo ni bajarlo solo. */
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import { act, fireEvent, render, screen } from "@testing-library/react-native";

const mockRam = { total: 7.4 * 1024 ** 3, advertised: 8 * 1024 ** 3 };
const mockStarted: string[] = [];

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
jest.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => mockRam.total,
  getDeviceRamInfo: () => ({ totalBytes: mockRam.total, advertisedBytes: mockRam.advertised, swapTotalBytes: 0, swapFreeBytes: 0 }),
  getMemoryInfo: () => ({ rssBytes: 400 * 1024 ** 2, totalPssBytes: 400 * 1024 ** 2 }),
  getAvailableMemory: () => null,
}));
jest.mock("../models/settings", () => ({ getActiveModelId: async () => null, setActiveModelId: async () => {}, deviceDefaultLanguage: () => "es", getLanguage: async () => "es" }));
jest.mock("../models/ModelManager", () => ({ ModelManager: class { statusAll = async () => []; } }));
jest.mock("../services/downloadManager", () => ({
  startDownload: async (a: { id: string }) => { mockStarted.push(a.id); await new Promise(() => {}); },
  restartDownload: async () => {},
  getDownloadState: () => undefined,
  subscribeDownloads: () => () => {},
}));
jest.mock("../rag/seedCorpus", () => ({ onSeedProgress: () => () => {}, seedKnowledgeBaseIfEmpty: async () => {} }));
jest.mock("../rag/embed", () => ({ embeddingEngine: { load: async () => {} } }));
jest.mock("../rag/db", () => ({ countChunkVectors: async () => ({ withVector: 0 }), resetEmbeddingsForModel: async () => {} }));
jest.mock("../rag/packs", () => ({}));
jest.mock("../privacy/keyManager", () => ({ KeyLossError: class extends Error {} }));

import i18n from "../i18n";
import es from "../i18n/locales/es.json";
import { MODEL_CATALOG } from "../models/manifest";
import { CatalogItemCard } from "./CatalogItemCard";
import { SetupWizardScreen } from "./SetupWizardScreen";

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const why = es.recommendedModel.why;
const w = es.setupWizard;
const gemma = MODEL_CATALOG.find((m) => m.id === "gemma-4-e2b-it-q4_0")!;
const card = (active = false) => <CatalogItemCard item={gemma} row={undefined} isActive={active} onDownload={() => {}} onUse={() => {}} onRemove={() => {}} />;

beforeEach(async () => {
  await i18n.changeLanguage("es");
  mockRam.total = 7.4 * 1024 ** 3;
  mockRam.advertised = 8 * 1024 ** 3;
  mockStarted.length = 0;
});

describe("la recomendación", () => {
  it.each(["en", "pt"])("con NIDO en %s no sale, ni en Modelos ni al empezar", async (lang) => {
    await act(async () => { await i18n.changeLanguage(lang); });
    const r = await render(card());
    await settle();
    expect(screen.queryByText(i18n.t("recommendedModel.chip"))).toBeNull();
    await r.unmount();
    await render(<SetupWizardScreen onReady={() => {}} />);
    await settle();
    await fireEvent.press(screen.getByText(i18n.t("setupWizard.step1.continue")));
    expect(await screen.findByText("Qwen2.5 1.5B")).toBeTruthy();
    expect(screen.queryByText("Gemma 4 E2B")).toBeNull();
    expect(screen.getAllByText(i18n.t("setupWizard.step2.modelRecommendedForDevice"))).toHaveLength(1);
    // El asistente recuerda por dónde iba: se deja como estaba para la siguiente prueba.
    await fireEvent.press(screen.getByText(i18n.t("setupWizard.step2.back")));
  });

  it("al empezar, sale con su motivo; el normal sigue marcado y es el que se baja si no se toca nada", async () => {
    await render(<SetupWizardScreen onReady={() => {}} />);
    await settle();
    await fireEvent.press(screen.getByText(w.step1.continue));
    expect(await screen.findByText(why)).toBeTruthy();
    expect(screen.getAllByText(w.step2.modelRecommendedForDevice)).toHaveLength(1);
    await fireEvent.press(screen.getByText(w.step2.startDownload));
    await settle();
    expect(mockStarted).toContain("qwen2.5-1.5b-instruct-q4km");
    expect(mockStarted).not.toContain(gemma.id);
  });

  it("en Modelos lleva la etiqueta y el motivo; en uso, solo la etiqueta", async () => {
    const r = await render(card());
    expect(await screen.findByText(es.recommendedModel.chip)).toBeTruthy();
    expect(screen.getByText(why)).toBeTruthy();
    await r.unmount();
    await render(card(true));
    expect(await screen.findByText(es.recommendedModel.chip)).toBeTruthy();
    expect(screen.queryByText(why)).toBeNull();
  });

  it("con 6 GB no se recomienda", async () => {
    mockRam.total = 5.6 * 1024 ** 3;
    mockRam.advertised = 6 * 1024 ** 3;
    await render(card());
    await settle();
    expect(screen.queryByText(es.recommendedModel.chip)).toBeNull();
  });
});
