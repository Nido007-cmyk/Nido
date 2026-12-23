/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de la casa sobre la 0.1.146 (C-04): la fila memoizada solo se
// vuelve a pintar cuando cambia su mensaje o algo del contexto que la
// afecta a ella. Un token nuevo en OTRA fila no repinta esta.
import { jest, describe, it, expect } from "@jest/globals";

jest.mock("../../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("../../diagnostics/crashReport", () => ({ interruptionCause: () => "unknown" }));
jest.mock("./chatScreenModel", () => ({ crashReportOnce: async () => null }));
jest.mock("../components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../components/calm/NidoMascot", () => ({ NidoMascot: () => null }));
jest.mock("../components/MarkdownMessage", () => ({ MarkdownMessage: () => null }));

const { sameChatRow } = require("./ChatMessageRow");

const noop = () => {};
const baseCtx = {
  processing: null as null | { messageId: string; status: string; label?: string },
  generating: false,
  shownReasoning: new Set<string>(),
  reuseMessage: noop,
  styles: {},
  colors: { id: "daylight" },
  toggleReasoning: noop,
  t: (k: string) => k,
  dangerTextColor: "#f00",
  setGuideReaderChunkId: noop,
  warningTextColor: "#fa0",
  retryLastMessage: noop,
  rateMessage: noop,
  reportMessage: noop,
  toggleListen: noop,
  speakingId: null as string | null,
  handsFreeActive: false,
  copyMessage: noop,
  copiedMessageId: null as string | null,
};
const a = { id: "a", role: "assistant", text: "hola" };

describe("sameChatRow", () => {
  it("mismo mensaje y contexto equivalente: no se repinta", () => {
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx } })).toBe(true);
  });
  it("el proceso de OTRA fila no repinta esta", () => {
    const ctx2 = { ...baseCtx, processing: { messageId: "b", status: "generating" } };
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: ctx2 })).toBe(true);
  });
  it("el proceso de ESTA fila sí", () => {
    const ctx2 = { ...baseCtx, processing: { messageId: "a", status: "retrieving" } };
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: ctx2 })).toBe(false);
  });
  it("su texto nuevo (otro objeto), su razonamiento, sonar o copiarse: sí", () => {
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: { ...a, text: "hola!" }, ctx: baseCtx })).toBe(false);
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, shownReasoning: new Set(["a"]) } })).toBe(false);
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, speakingId: "a" } })).toBe(false);
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, copiedMessageId: "a" } })).toBe(false);
  });
  it("copiar u oír OTRA fila no repinta esta", () => {
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, speakingId: "b", copiedMessageId: "b" } })).toBe(true);
  });
  it("un callback o el tema nuevos: sí (nunca se pinta con un cierre viejo)", () => {
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, rateMessage: () => {} } })).toBe(false);
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, colors: { id: "night" } } })).toBe(false);
    expect(sameChatRow({ item: a, ctx: baseCtx }, { item: a, ctx: { ...baseCtx, generating: true } })).toBe(false);
  });
});
