/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Las ideas para preguntar: todas a la vista, y la casilla vale también al usar una. */
import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import { fireEvent, render, screen } from "@testing-library/react-native";

const mockHide = jest.fn(async (_: boolean) => {});
jest.mock("../models/settings", () => ({ ...jest.requireActual<object>("../models/settings"), setHidePromptIdeas: (v: boolean) => mockHide(v) }));
jest.mock("../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Medium: "medium" } }));
jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));

import es from "../i18n/locales/es.json";
import i18n from "../i18n";
import { PromptIdeas } from "./PromptIdeas";

const { title, dontShowAgain, items } = es.promptIdeasCarousel;

beforeEach(async () => {
  mockHide.mockClear();
  await i18n.changeLanguage("es");
});

describe("ideas para preguntar", () => {
  it("se ven todas a la vez y la que se toca queda escrita entera", async () => {
    const use = jest.fn();
    await render(<PromptIdeas onUsePrompt={use} onDismiss={() => {}} />);
    expect(screen.getByText(title)).toBeTruthy();
    for (const idea of items) expect(screen.getByText(idea.prompt)).toBeTruthy();
    await fireEvent.press(screen.getByText(items[3].prompt));
    expect(use).toHaveBeenCalledWith(items[3].prompt);
    expect(mockHide).not.toHaveBeenCalled();
  });

  it("«No mostrar de nuevo» se guarda al cerrar y también al usar una", async () => {
    const close = jest.fn();
    const first = await render(<PromptIdeas onUsePrompt={() => {}} onDismiss={close} />);
    await fireEvent.press(screen.getByLabelText(dontShowAgain));
    await fireEvent.press(screen.getAllByLabelText(es.common.close).at(-1)!);
    expect(close).toHaveBeenCalledTimes(1);
    expect(mockHide).toHaveBeenCalledWith(true);
    await first.unmount();
    mockHide.mockClear();
    await render(<PromptIdeas onUsePrompt={() => {}} onDismiss={() => {}} />);
    await fireEvent.press(screen.getByLabelText(dontShowAgain));
    await fireEvent.press(screen.getByText(items[0].prompt));
    expect(mockHide).toHaveBeenCalledWith(true);
  });
});
