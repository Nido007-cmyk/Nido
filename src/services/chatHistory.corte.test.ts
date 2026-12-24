/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría IN-10 (2026-12-23): el tope de 100.000 caracteres por mensaje
 * (N-11) cortaba por unidades UTF-16. Un emoji en el corte dejaba un
 * sustituto suelto que SQLite (node:sqlite, como el aparato) guarda como «�»
 * justo antes de «[…]». Ahora el corte no parte ni el emoji ni la letra.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DDL = `
CREATE TABLE chat_sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL, summary TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE chat_messages (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES chat_sessions(id), role TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, interrupted INTEGER NOT NULL DEFAULT 0, provenance TEXT, guide_chunk_id TEXT);
CREATE TABLE answer_feedback (message_id TEXT PRIMARY KEY, rating TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE answer_reports (message_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
CREATE TABLE chat_trims (session_id TEXT PRIMARY KEY, removed INTEGER NOT NULL);`;

const h = vi.hoisted(() => ({ sqlite: null as unknown as DatabaseSync }));
const adapter = () => ({
  runAsync: async (sql: string, p: unknown[] = []) => {
    const r = h.sqlite.prepare(sql).run(...(p as never[]));
    return { lastInsertRowId: Number(r.lastInsertRowid), changes: Number(r.changes) };
  },
  getAllAsync: async (sql: string, p: unknown[] = []) => h.sqlite.prepare(sql).all(...(p as never[])),
  getFirstAsync: async (sql: string, p: unknown[] = []) => h.sqlite.prepare(sql).get(...(p as never[])) ?? null,
});
vi.mock("../rag/db", () => ({
  getDb: async () => adapter(),
  writeTransaction: async (fn: (t: unknown) => Promise<unknown>) => fn(adapter()),
}));

import { addMessage, capMessageText, createSession, getMessages, MAX_CHAT_MESSAGE_CHARS } from "./chatHistory";

const MARK = "\n\n[…]";
const CUT = MAX_CHAT_MESSAGE_CHARS - MARK.length;

beforeEach(() => {
  h.sqlite = new DatabaseSync(":memory:");
  h.sqlite.exec(DDL);
});

describe("IN-10: el corte de 100.000 caracteres no parte una letra", () => {
  it("un emoji en el corte no se guarda como «�»", async () => {
    const s = await createSession("larga");
    await addMessage(s.id, "user", "a".repeat(CUT - 1) + "😀".repeat(10), "m1");
    const saved = (await getMessages(s.id))[0].text;
    expect(saved.endsWith(MARK)).toBe(true);
    const kept = saved.slice(0, -MARK.length);
    expect(kept).not.toContain("\uFFFD");
    expect(kept).toBe("a".repeat(CUT - 1));
  });

  it.each([
    ["una tilde combinada", "e\u0301"],
    ["una bandera", "🇲🇽"],
    ["una familia unida con ZWJ", "👩\u200D👩\u200D👧"],
    ["un tono de piel", "👍🏽"],
  ])("tampoco parte %s", (_name, unit) => {
    const text = "a".repeat(CUT - 1) + unit.repeat(5);
    const kept = capMessageText(text).slice(0, -MARK.length);
    expect(kept.length).toBeLessThanOrEqual(CUT);
    // Lo que queda es lo de antes más letras enteras.
    const tail = kept.slice(CUT - 1);
    expect(tail.length % unit.length).toBe(0);
    expect(tail).toBe(unit.repeat(tail.length / unit.length));
  });

  it("un mensaje que cabe no se toca", () => {
    expect(capMessageText("hola 😀")).toBe("hola 😀");
  });
});
