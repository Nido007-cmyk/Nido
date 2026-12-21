/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cierre Play (tanda 2): la marca de «Reportar» de una respuesta
 * (política de contenido generado por IA) se persiste en answer_reports
 * y se restaura al reabrir la conversación, igual que los pulgares. Esta
 * batería cierra el ciclo guardar → reabrir contra un almacén falso que
 * aplica de verdad los INSERT/DELETE que chatHistory emite (la base real
 * es expo-sqlite, nativa, fuera de vitest: se sustituye ../rag/db, como
 * en chatHistory.provenance.test.ts).
 *
 * Se comprueba: sin marca por defecto; la marca sobrevive a la
 * relectura; borrar el mensaje borra su marca; borrar la sesión borra
 * las marcas de sus mensajes; y la marca convive con el pulgar sin
 * pisarlo.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const store = vi.hoisted(() => {
  const messages = new Map<string, Record<string, unknown>>();
  const reports = new Set<string>();
  const feedback = new Map<string, string>();
  return { messages, reports, feedback };
});

vi.mock("../rag/db", () => ({
  writeTransaction: async (fn: (txn: { runAsync: (sql: string, params?: unknown[]) => Promise<void> }) => Promise<void>) => {
    await fn({
      runAsync: async (sql: string, params: unknown[] = []) => {
        if (sql.includes("OVER (ORDER BY created_at DESC, rowid DESC)")) {
          // F6-6: la poda por bytes de la sesión. El almacén falso la
          // aplica de verdad: suma los bytes de nuevo a viejo y borra
          // lo que pasa del tope (salvo el mensaje protegido).
          const isMain = sql.startsWith("DELETE FROM chat_messages");
          const sessionId = (isMain ? params[0] : params[1]) as string;
          const keepId = (isMain ? params[1] : params[0]) as string;
          const cap = params[params.length - 1] as number;
          const rows = [...store.messages.values()]
            .filter((r) => r.session_id === sessionId)
            .reverse();
          let cum = 0;
          const overflow = new Set<string>();
          for (const r of rows) {
            cum += Buffer.byteLength(r.text as string, "utf8");
            if (cum > cap && r.id !== keepId) overflow.add(r.id as string);
          }
          if (sql.startsWith("DELETE FROM answer_feedback")) {
            for (const id of overflow) store.feedback.delete(id);
          } else if (sql.startsWith("DELETE FROM answer_reports")) {
            for (const id of overflow) store.reports.delete(id);
          } else {
            for (const id of overflow) store.messages.delete(id);
          }
        } else if (sql.includes("INSERT INTO chat_messages")) {
          const [id, sessionId, role, text, createdAt, provenance] = params as [string, string, string, string, number, string | null];
          store.messages.set(id, {
            id, session_id: sessionId, role, text,
            created_at: createdAt, interrupted: 0, provenance,
          });
        } else if (sql.includes("INSERT OR REPLACE INTO answer_reports")) {
          store.reports.add(params[0] as string);
        } else if (sql.includes("INSERT OR REPLACE INTO answer_feedback")) {
          store.feedback.set(params[0] as string, params[1] as string);
        } else if (sql.startsWith("DELETE FROM answer_reports WHERE message_id = ?")) {
          store.reports.delete(params[0] as string);
        } else if (sql.includes("DELETE FROM answer_reports WHERE message_id IN")) {
          const sessionId = params[0] as string;
          for (const [id, m] of store.messages) {
            if (m.session_id === sessionId) store.reports.delete(id);
          }
        } else if (sql.startsWith("DELETE FROM answer_reports")) {
          store.reports.clear();
        } else if (sql.startsWith("DELETE FROM chat_messages WHERE id = ?")) {
          store.messages.delete(params[0] as string);
        } else if (sql.startsWith("DELETE FROM chat_messages WHERE session_id = ?")) {
          const sessionId = params[0] as string;
          for (const [id, m] of [...store.messages]) {
            if (m.session_id === sessionId) store.messages.delete(id);
          }
        } else if (sql.startsWith("DELETE FROM chat_messages")) {
          store.messages.clear();
        }
      },
    });
  },
  getDb: async () => ({
    getAllAsync: async (_sql: string, params: unknown[] = []) => {
      const sessionId = params[0];
      return [...store.messages.values()]
        .filter((r) => r.session_id === sessionId)
        .map((r) => ({
          ...r,
          rating: store.feedback.get(r.id as string) ?? null,
          reported: store.reports.has(r.id as string) ? 1 : 0,
        }));
    },
    execAsync: async () => undefined,
  }),
}));

import {
  addMessage,
  clearAllHistory,
  deleteMessage,
  deleteSession,
  getMessages,
  setMessageFeedback,
  setMessageReported,
} from "./chatHistory";

describe("marca de reporte de respuestas (answer_reports)", () => {
  beforeEach(() => {
    store.messages.clear();
    store.reports.clear();
    store.feedback.clear();
  });

  it("sin marca por defecto al guardar y reabrir", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    const msgs = await getMessages("s1");
    expect(msgs).toHaveLength(1);
    expect(msgs[0].reported).toBe(false);
  });

  it("la marca se guarda y se restaura al reabrir", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    await setMessageReported("m1");
    const msgs = await getMessages("s1");
    expect(msgs[0].reported).toBe(true);
  });

  it("marcar dos veces es idempotente", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    await setMessageReported("m1");
    await setMessageReported("m1");
    const msgs = await getMessages("s1");
    expect(msgs[0].reported).toBe(true);
  });

  it("la marca convive con el pulgar sin pisarlo", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    await setMessageFeedback("m1", "down");
    await setMessageReported("m1");
    const msgs = await getMessages("s1");
    expect(msgs[0].feedback).toBe("down");
    expect(msgs[0].reported).toBe(true);
  });

  it("borrar el mensaje borra su marca", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    await setMessageReported("m1");
    await deleteMessage("m1");
    expect(store.reports.has("m1")).toBe(false);
    expect(await getMessages("s1")).toHaveLength(0);
  });

  it("borrar la sesión borra las marcas de sus mensajes", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    await setMessageReported("m1");
    await deleteSession("s1");
    expect(store.reports.size).toBe(0);
  });

  it("borrar todo el historial borra todas las marcas", async () => {
    await addMessage("s1", "assistant", "respuesta", "m1");
    await setMessageReported("m1");
    await clearAllHistory();
    expect(store.reports.size).toBe(0);
  });
});
