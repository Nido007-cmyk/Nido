/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ROMPER Tanda F (resto) — escudo permanente de F6-6 (confirmado en
 * V-MEMORIA): `addMessage` y el esquema no acotaban ni la longitud por
 * mensaje ni los bytes por sesión; la única poda era por número de
 * sesiones y 0 = sin tope. Una sola sesión podía crecer sin límite.
 *
 * La cura: tope de longitud por mensaje al escribir (addMessage,
 * updateAssistantDraft y finishAssistantMessage truncan) y tope de
 * bytes por sesión con poda de los mensajes más antiguos DE LA SESIÓN
 * en la misma transacción (la sesión y lo reciente se conservan; el
 * conteo de sesiones no cambia). Se prueba con SQLite real
 * (node:sqlite), como la suite de páginas de la 0.1.146.
 */
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it, vi } from "vitest";

const DDL = `
CREATE TABLE chat_sessions (id TEXT PRIMARY KEY, title TEXT NOT NULL, summary TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE chat_messages (id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES chat_sessions(id), role TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL, interrupted INTEGER NOT NULL DEFAULT 0, provenance TEXT, guide_chunk_id TEXT);
CREATE INDEX idx_chat_messages_session ON chat_messages(session_id, created_at);
CREATE TABLE answer_feedback (message_id TEXT PRIMARY KEY REFERENCES chat_messages(id), rating TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE answer_reports (message_id TEXT PRIMARY KEY REFERENCES chat_messages(id), created_at INTEGER NOT NULL);
CREATE TABLE chat_trims (session_id TEXT PRIMARY KEY REFERENCES chat_sessions(id), removed INTEGER NOT NULL);
`;

interface Txn {
  runAsync: (sql: string, params?: unknown[]) => Promise<{ lastInsertRowId: number; changes: number }>;
  getAllAsync: (sql: string, params?: unknown[]) => Promise<unknown[]>;
  getFirstAsync: (sql: string, params?: unknown[]) => Promise<unknown>;
}

const h = vi.hoisted(() => ({ sqlite: null as unknown as DatabaseSync }));

function adapter(): Txn {
  const sqlite = h.sqlite;
  return {
    runAsync: async (sql, params = []) => {
      const info = sqlite.prepare(sql).run(...(params as never[]));
      return { lastInsertRowId: Number(info.lastInsertRowid), changes: Number(info.changes) };
    },
    getAllAsync: async (sql, params = []) => sqlite.prepare(sql).all(...(params as never[])) as unknown[],
    getFirstAsync: async (sql, params = []) => sqlite.prepare(sql).get(...(params as never[])) ?? null,
  };
}

vi.mock("../rag/db", () => ({
  getDb: async () => adapter(),
  writeTransaction: async (fn: (txn: Txn) => Promise<unknown>) => fn(adapter()),
}));

import {
  addMessage,
  CHAT_NEARLY_FULL_BYTES,
  clearAllHistory,
  deleteSession,
  getChatSpace,
  createSession,
  finishAssistantMessage,
  getMessages,
  listSessions,
  MAX_CHAT_MESSAGE_CHARS,
  MAX_CHAT_SESSION_BYTES,
} from "./chatHistory";

beforeEach(() => {
  h.sqlite = new DatabaseSync(":memory:");
  h.sqlite.exec(DDL);
});

const sessionBytes = (sessionId: string): number =>
  Number(
    (
      h.sqlite
        .prepare("SELECT COALESCE(SUM(LENGTH(CAST(text AS BLOB))), 0) AS n FROM chat_messages WHERE session_id = ?")
        .get(sessionId) as { n: number }
    ).n
  );

describe("F6-6 · topes de la historia de chat", () => {
  it("un mensaje más largo que el tope se guarda truncado al tope", async () => {
    const s = await createSession("larga");
    const big = "x".repeat(MAX_CHAT_MESSAGE_CHARS + 5000);
    await addMessage(s.id, "user", big, "m-big");
    const msgs = await getMessages(s.id);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].text.length).toBe(MAX_CHAT_MESSAGE_CHARS);
  });

  it("el borrador del asistente también se acota al terminar", async () => {
    const s = await createSession("larga");
    const big = "y".repeat(MAX_CHAT_MESSAGE_CHARS + 1000);
    await finishAssistantMessage(s.id, "m-fin", big);
    const msgs = await getMessages(s.id);
    expect(msgs[0].text.length).toBe(MAX_CHAT_MESSAGE_CHARS);
  });

  it("una sesión empujada más allá del tope queda acotada, conserva lo reciente y su sesión", async () => {
    const s = await createSession("pesada");
    const other = await createSession("otra");
    await addMessage(other.id, "user", "intocable", "o-1");
    // 50 mensajes del tamaño máximo por mensaje (100.000): 5 MB >
    // tope de sesión (4 MiB).
    const chunk = "z".repeat(100_000);
    for (let i = 0; i < 50; i++) {
      await addMessage(s.id, i % 2 ? "assistant" : "user", chunk, `m-${i}`);
    }
    expect(sessionBytes(s.id)).toBeLessThanOrEqual(MAX_CHAT_SESSION_BYTES);
    const msgs = await getMessages(s.id);
    // Lo reciente se conserva: el último mensaje sigue ahí.
    expect(msgs[msgs.length - 1].id).toBe("m-49");
    // Los más antiguos de LA sesión se podaron.
    expect(msgs.some((m) => m.id === "m-0")).toBe(false);
    expect(msgs.length).toBeLessThan(50);
    // La sesión sigue existiendo y el conteo de sesiones no cambia;
    // la otra sesión no se tocó.
    const sessions = await listSessions();
    expect(sessions.map((x) => x.id).sort()).toEqual([s.id, other.id].sort());
    expect((await getMessages(other.id)).map((m) => m.id)).toEqual(["o-1"]);
  });
});

describe("N-11 · el tope no quita nada en silencio", () => {
  it("avisa antes de llenarse y cuenta lo que quitó, por conversación", async () => {
    const s = await createSession("larga");
    const chunk = "z".repeat(100_000);
    let warnedAt = -1;
    let sent = 0;
    while ((await getChatSpace(s.id)).removed === 0) {
      await addMessage(s.id, "user", chunk, `m-${sent++}`);
      if (warnedAt < 0 && (await getChatSpace(s.id)).nearlyFull) warnedAt = sent;
    }
    expect(warnedAt).toBeGreaterThan(0);
    expect(sent - warnedAt).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < 3; i++) await finishAssistantMessage(s.id, `f-${i}`, chunk);
    sent += 3;
    const space = await getChatSpace(s.id);
    expect(space.removed).toBe(sent - (await getMessages(s.id)).length);
    expect(space.usedBytes).toBeGreaterThanOrEqual(CHAT_NEARLY_FULL_BYTES);
    const other = await createSession("otra");
    expect(await getChatSpace(other.id)).toEqual({ usedBytes: 0, nearlyFull: false, removed: 0 });
    await deleteSession(s.id);
    expect((await getChatSpace(s.id)).removed).toBe(0);
  });

  it("un texto cortado se ve cortado, y borrar todo borra también la cuenta", async () => {
    const s = await createSession("corte");
    await addMessage(s.id, "user", "x".repeat(MAX_CHAT_MESSAGE_CHARS + 1), "m-1");
    expect((await getMessages(s.id))[0].text.endsWith("[…]")).toBe(true);
    await addMessage(s.id, "user", "y".repeat(MAX_CHAT_MESSAGE_CHARS), "m-2");
    expect((await getMessages(s.id))[1].text.endsWith("y")).toBe(true);
    h.sqlite.prepare("INSERT INTO chat_trims VALUES (?, 4)").run(s.id);
    await clearAllHistory();
    expect(h.sqlite.prepare("SELECT COUNT(*) AS n FROM chat_trims").get()).toEqual({ n: 0 });
  });
});
