/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.159 (relevo): el botón «Abrir la guía completa» desaparecía al
 * reabrir una conversación: la guía de la que salía la respuesta solo
 * vivía en memoria. Ahora se guarda con la respuesta (guide_chunk_id) y
 * vuelve al leerla. Mismo almacén falso que chatHistory.provenance.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const store = vi.hoisted(() => ({ rows: new Map<string, Record<string, unknown>>() }));

vi.mock("../rag/db", () => ({
  writeTransaction: async (fn: (txn: { runAsync: (sql: string, params?: unknown[]) => Promise<void> }) => Promise<void>) => {
    await fn({
      runAsync: async (sql: string, params: unknown[] = []) => {
        if (sql.includes("INSERT INTO chat_messages") && sql.includes("'assistant'")) {
          // finishAssistantMessage: (id, session_id, text, created_at, provenance, guide_chunk_id)
          const [id, sessionId, text, createdAt, provenance, guide] = params as [string, string, string, number, string | null, string | null];
          expect(sql).toContain("guide_chunk_id = excluded.guide_chunk_id");
          store.rows.set(id, { id, session_id: sessionId, role: "assistant", text, created_at: createdAt, rating: null, interrupted: 0, provenance, guide_chunk_id: guide });
        }
      },
    });
  },
  getDb: async () => ({
    getAllAsync: async (sql: string, params: unknown[] = []) => {
      expect(sql).toContain("m.guide_chunk_id");
      return [...store.rows.values()].filter((r) => r.session_id === params[0]);
    },
  }),
}));

import { finishAssistantMessage, getMessages } from "./chatHistory";

beforeEach(() => store.rows.clear());

describe("la guía de una respuesta sobrevive a cerrar y reabrir", () => {
  it("guardada con la respuesta, vuelve al reabrir", async () => {
    await finishAssistantMessage("s1", "a1", "Si alguien se atraganta…", null, "pack:nido-esencial:12:0");
    const [m] = await getMessages("s1");
    expect(m.guideChunkId).toBe("pack:nido-esencial:12:0");
  });

  it("una respuesta sin guía, o una fila de antes de la columna, no tiene botón", async () => {
    await finishAssistantMessage("s1", "a2", "Hola.");
    store.rows.set("a3", { id: "a3", session_id: "s1", role: "assistant", text: "Vieja", created_at: 1, rating: null, interrupted: 0, provenance: null });
    const reopened = await getMessages("s1");
    expect(reopened.map((m) => m.guideChunkId)).toEqual([null, null]);
  });
});
