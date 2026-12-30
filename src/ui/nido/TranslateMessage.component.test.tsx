/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: "es" } }) }));
const mockEngine = {
  isLoaded: false,
  file: null as string | null,
  answer: "Llego mañana a las 5 con tu hermana.",
  getModelInfo: () => (mockEngine.file ? { filename: mockEngine.file } : null),
  isGenerating: jest.fn(() => false),
  hasEmbeddedChatTemplate: () => true,
  load: jest.fn(async (f: string) => {
    mockEngine.isLoaded = true;
    mockEngine.file = f;
  }),
  unload: jest.fn(async () => {
    mockEngine.isLoaded = false;
    mockEngine.file = null;
  }),
  generate: jest.fn(async () => mockEngine.answer),
};
jest.mock("../../inference/LlamaEngine", () => ({
  get llamaEngine() {
    return mockEngine;
  },
}));
let mockOwn: { id: string; filename: string } | null = null;
jest.mock("../../translate/translatorModel", () => ({
  installedTranslator: async () => mockOwn,
  isTranslatorFile: (f?: string) => f === "models/traductor.gguf",
  loadTranslator: async (e: typeof mockEngine, m: { filename: string }) => (await e.load(m.filename), true),
  dropTranslator: async (e: typeof mockEngine) => {
    if (e.file === "models/traductor.gguf") await e.unload();
  },
}));
import { TranslateMessage, usualLang } from "./TranslateMessage";

const styles = {} as Parameters<typeof TranslateMessage>[0]["styles"];
const EN = "I will arrive tomorrow at 5 with your sister.";

beforeEach(() => {
  mockEngine.isLoaded = false;
  mockEngine.file = null;
  mockEngine.answer = "Llego mañana a las 5 con tu hermana.";
  mockOwn = { id: "x", filename: "models/traductor.gguf" };
  jest.clearAllMocks();
});

describe("traducir un mensaje que llegó", () => {
  it("un mensaje en mi lengua no ofrece nada", async () => {
    await render(<TranslateMessage text="Mañana llego a las cinco con tu hermana." usual={null} styles={styles} />);
    expect(screen.queryByTestId("message-translate")).toBeNull();
  });

  it("uno muy corto se guía por la lengua en que suele escribir", async () => {
    expect(usualLang([EN, "ok", "Where are you going to be tonight?"])).toBe("en");
    await render(<TranslateMessage text="Good morning" usual="en" styles={styles} />);
    expect(screen.getByTestId("message-translate")).toBeTruthy();
  });

  it("lo traduce en el teléfono, y al acabar deja sitio al modelo del chat", async () => {
    await render(<TranslateMessage text={EN} usual={null} styles={styles} />);
    await fireEvent.press(screen.getByTestId("message-translate"));
    await waitFor(() => expect(screen.getByTestId("message-translation").props.children).toBe("Llego mañana a las 5 con tu hermana."));
    await waitFor(() => expect(mockEngine.unload).toHaveBeenCalled());
    expect(screen.queryByText("translate.doubts.title")).toBeNull();
  });

  it("si un número cambia, avisa", async () => {
    mockEngine.answer = "Llego mañana a las 7 con tu hermana.";
    await render(<TranslateMessage text={EN} usual={null} styles={styles} />);
    await fireEvent.press(screen.getByTestId("message-translate"));
    await waitFor(() => expect(screen.getByText("translate.doubts.title")).toBeTruthy());
  });

  it("sin ningún modelo, dice qué falta", async () => {
    mockOwn = null;
    await render(<TranslateMessage text={EN} usual={null} styles={styles} />);
    await fireEvent.press(screen.getByTestId("message-translate"));
    await waitFor(() => expect(screen.getByText("translate.failed.noModel")).toBeTruthy());
    expect(mockEngine.generate).not.toHaveBeenCalled();
  });
});
