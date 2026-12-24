/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría de la casa sobre la 0.1.146 (C-01): abrir una conversación
 * ya no carga todos sus mensajes. Se prueba con SQLite de verdad
 * (node:sqlite) y el DDL de rag/db.ts: las páginas se encadenan sin
 * huecos ni repetidos, los empates de created_at mantienen el orden de
 * inserción, y un mensaje nuevo mientras se lee no desplaza las páginas.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DDL = `
CREATE TABLE chat_sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL, summary TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE chat_messages (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES chat_sessions(id), role TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, interrupted INTEGER NOT NULL DEFAULT 0, provenance TEXT, guide_chunk_id TEXT);
CREATE INDEX idx_chat_messages_session ON chat_messages(session_id, created_at);
CREATE TABLE answer_feedback (message_id TEXT PRIMARY KEY REFERENCES chat_messages(id), rating TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE answer_reports (message_id TEXT PRIMARY KEY REFERENCES chat_messages(id), created_at INTEGER NOT NULL);
`;

const h = vi.hoisted(() => ({ db: null as unknown as { getAllAsync: Function } }));
vi.mock("../rag/db", () => ({ getDb: async () => h.db, writeTransaction: async () => {} }));

import { getMessages, getMessagesPage, type ChatPageCursor } from "./chatHistory";

let sqlite: DatabaseSync;
const add = (id: string, at: number, session = "s1") =>
  sqlite.prepare("INSERT INTO chat_messages (id, session_id, role, text, created_at) VALUES (?, ?, 'user', ?, ?)").run(id, session, `t-${id}`, at);

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(DDL);
  sqlite.prepare("INSERT INTO chat_sessions VALUES ('s1','a',NULL,0,0), ('s2','b',NULL,0,0)").run();
  h.db = {
    getAllAsync: async (sql: string, params: unknown[] = []) => sqlite.prepare(sql).all(...(params as never[])),
  };
});

async function allPages(limit: number) {
  const pages: string[][] = [];
  let cursor: ChatPageCursor | null = null;
  for (let i = 0; i < 1000; i++) {
    const p = await getMessagesPage("s1", { limit, before: cursor });
    pages.unshift(p.messages.map((m) => m.id));
    if (!p.hasEarlier) break;
    cursor = p.cursor;
  }
  return pages;
}

describe("C-01: páginas de mensajes", () => {
  it("la última página trae los más recientes en orden ascendente y avisa de que hay anteriores", async () => {
    for (let i = 0; i < 150; i++) add(`m${String(i).padStart(3, "0")}`, 1000 + i);
    const p = await getMessagesPage("s1", { limit: 60 });
    expect(p.messages).toHaveLength(60);
    expect(p.messages[0].id).toBe("m090");
    expect(p.messages[59].id).toBe("m149");
    expect(p.hasEarlier).toBe(true);
  });

  it("encadenar páginas da exactamente lo mismo que getMessages, con empates de hora incluidos", async () => {
    // Ids en orden NO alfabético y muchas horas repetidas.
    const ids = Array.from({ length: 137 }, (_, i) => `x${(i * 7919) % 1000}`);
    ids.forEach((id, i) => add(id, 5000 + Math.floor(i / 4)));
    add("otra", 5001, "s2");
    const full = (await getMessages("s1")).map((m) => m.id);
    expect(full).toEqual(ids);
    for (const limit of [1, 7, 60, 136, 137, 500]) {
      expect((await allPages(limit)).flat(), `limit ${limit}`).toEqual(full);
    }
  });

  it("un mensaje nuevo mientras se lee no mueve las páginas anteriores", async () => {
    for (let i = 0; i < 30; i++) add(`m${i}`, 100 + i);
    const last = await getMessagesPage("s1", { limit: 10 });
    add("nuevo", 999);
    const prev = await getMessagesPage("s1", { limit: 10, before: last.cursor });
    expect(prev.messages.map((m) => m.id)).toEqual(Array.from({ length: 10 }, (_, i) => `m${10 + i}`));
  });

  it("conversación vacía o corta: sin anteriores", async () => {
    expect(await getMessagesPage("s1")).toEqual({ messages: [], hasEarlier: false, cursor: null });
    add("a", 1);
    const p = await getMessagesPage("s1");
    expect(p.hasEarlier).toBe(false);
    expect(p.messages.map((m) => m.id)).toEqual(["a"]);
  });

  it("la consulta usa el índice de la sesión (no recorre la tabla entera)", () => {
    const plan = sqlite
      .prepare(
        "EXPLAIN QUERY PLAN SELECT m.rowid FROM chat_messages m WHERE m.session_id = ? AND (m.created_at < ? OR (m.created_at = ? AND m.rowid < ?)) ORDER BY m.created_at DESC, m.rowid DESC LIMIT ?",
      )
      .all("s1", 1, 1, 1, 10)
      .map((r) => String((r as { detail: string }).detail))
      .join(" | ");
    expect(plan).toMatch(/idx_chat_messages_session/);
  });
});
