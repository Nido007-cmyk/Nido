/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * CM-1 (auditoría completa 2026-12-06): la procedencia por frase se
 * calculaba (rag/provenance.ts, devuelta por grounding.ts en
 * GroundingResult.sentences) pero NO se persistía: ChatMessageRecord no
 * tenía campo para ella y al reabrir una conversación la insignia se
 * perdía entera. Esta batería cierra el ciclo guardar → cerrar →
 * reabrir contra un almacén falso que guarda de verdad las filas que
 * los INSERT emiten y las devuelve en el SELECT de getMessages, y
 * comprueba que la procedencia —y el texto de la insignia que
 * SourceFootnotes pinta con summarizeProvenance— es la misma tras
 * reabrir. La base real es expo-sqlite (nativo, fuera de vitest): se
 * sustituye ../rag/db, como en chatHistory.interrupted.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SentenceProvenance } from "../rag/provenance";
import { summarizeProvenance } from "../rag/provenance";

const store = vi.hoisted(() => {
  const rows = new Map<string, Record<string, unknown>>();
  return { rows };
});

vi.mock("../rag/db", () => ({
  writeTransaction: async (fn: (txn: { runAsync: (sql: string, params?: unknown[]) => Promise<void> }) => Promise<void>) => {
    await fn({
      runAsync: async (sql: string, params: unknown[] = []) => {
        if (sql.includes("INSERT INTO chat_messages") && sql.includes("'assistant'")) {
          // finishAssistantMessage: (id, session_id, text, created_at, provenance)
          const [id, sessionId, text, createdAt, provenance] = params as [string, string, string, number, string | null];
          store.rows.set(id, {
            id, session_id: sessionId, role: "assistant", text,
            created_at: createdAt, rating: null, interrupted: 0, provenance,
          });
        } else if (sql.includes("INSERT INTO chat_messages")) {
          // addMessage: (id, session_id, role, text, created_at, provenance)
          const [id, sessionId, role, text, createdAt, provenance] = params as [string, string, string, string, number, string | null];
          store.rows.set(id, {
            id, session_id: sessionId, role, text,
            created_at: createdAt, rating: null, interrupted: 0, provenance,
          });
        }
      },
    });
  },
  getDb: async () => ({
    getAllAsync: async (_sql: string, params: unknown[] = []) => {
      const sessionId = params[0];
      return [...store.rows.values()].filter((r) => r.session_id === sessionId);
    },
  }),
}));

import { addMessage, finishAssistantMessage, getMessages, parseProvenance, serializeProvenance } from "./chatHistory";

const SENTENCES: SentenceProvenance[] = [
  { text: "El agua hierve a 100 grados.", origin: { kind: "source", n: 1, support: 0.92, replaced: true } },
  { text: "Recuerdo que vives en Tucson.", origin: { kind: "memory" } },
  { text: "Esto lo digo sin fuente.", origin: { kind: "model", reason: "unverified-language" } },
];

beforeEach(() => {
  store.rows.clear();
});

describe("CM-1: la procedencia por frase sobrevive a cerrar y reabrir", () => {
  it("guardar → reabrir: la procedencia vuelve idéntica y la insignia es la misma", async () => {
    await addMessage("s1", "user", "¿A cuánto hierve el agua?", "u1");
    await finishAssistantMessage("s1", "a1", SENTENCES.map((s) => s.text).join(" "), SENTENCES);

    // «Cerrar»: se descarta todo estado en memoria y se lee solo de la base.
    const reopened = await getMessages("s1");
    expect(reopened).toHaveLength(2);
    const assistant = reopened.find((m) => m.id === "a1")!;
    expect(assistant.provenance).toEqual(SENTENCES);
    // La insignia que pinta SourceFootnotes es este resumen: tiene que
    // salir idéntico con la procedencia viva y con la restaurada.
    for (const lang of ["es", "en", "pt"] as const) {
      expect(summarizeProvenance(assistant.provenance!, lang)).toBe(summarizeProvenance(SENTENCES, lang));
      expect(summarizeProvenance(assistant.provenance!, lang).length).toBeGreaterThan(0);
    }
    // El mensaje del usuario nunca lleva procedencia.
    expect(reopened.find((m) => m.id === "u1")!.provenance).toBeNull();
  });

  it("sin procedencia, la fila reabre con null (sin insignia inventada)", async () => {
    await finishAssistantMessage("s1", "a1", "Respuesta sin grounding.");
    const reopened = await getMessages("s1");
    expect(reopened[0].provenance).toBeNull();
  });

  it("un JSON guardado roto o con forma ajena reabre con null, nunca con una insignia falsa", async () => {
    store.rows.set("a1", {
      id: "a1", session_id: "s1", role: "assistant", text: "x", created_at: 1,
      rating: null, interrupted: 0, provenance: "{roto",
    });
    store.rows.set("a2", {
      id: "a2", session_id: "s1", role: "assistant", text: "y", created_at: 2,
      rating: null, interrupted: 0, provenance: JSON.stringify([{ texto: "sin origin" }]),
    });
    const reopened = await getMessages("s1");
    expect(reopened.map((m) => m.provenance)).toEqual([null, null]);
  });

  it("auditoría 0.1.138 (H-08): solo vuelven los orígenes que ProvenanceOrigin define, con sus campos", () => {
    const one = (origin: unknown) => JSON.stringify([{ text: "Frase.", origin }]);
    // Formas que serializeProvenance nunca escribe: sin insignia.
    expect(parseProvenance(one({ kind: "inventado" }))).toBeNull();
    expect(parseProvenance(one({ kind: "source" }))).toBeNull();
    expect(parseProvenance(one({ kind: "source", n: 0, support: 0.8 }))).toBeNull();
    expect(parseProvenance(one({ kind: "source", n: 1.5, support: 0.8 }))).toBeNull();
    expect(parseProvenance(one({ kind: "source", n: 1, support: "alto" }))).toBeNull();
    expect(parseProvenance(one({ kind: "source", n: 1, support: 0.8, replaced: "sí" }))).toBeNull();
    expect(parseProvenance(one({ kind: "tool" }))).toBeNull();
    expect(parseProvenance(one({ kind: "model", reason: "porque sí" }))).toBeNull();
    expect(parseProvenance(one({ kind: "guide", chunkId: 7 }))).toBeNull();
    // Las que sí escribe, todas vuelven.
    for (const origin of [
      { kind: "guide" },
      { kind: "guide", chunkId: "pack:esencial:3" },
      { kind: "source", n: 2, support: 0.75, replaced: true },
      { kind: "source", n: 1, support: 0.5, negationFixed: true },
      { kind: "memory" },
      { kind: "tool", tool: "time" },
      { kind: "fixed" },
      { kind: "abstain" },
      { kind: "model", reason: "no-sources" },
      { kind: "model", reason: "too-short-to-check" },
      { kind: "model", reason: "unverified-language" },
    ]) {
      expect(parseProvenance(one(origin)), JSON.stringify(origin)).toEqual([{ text: "Frase.", origin }]);
    }
  });

  it("serialize/parse hacen ida y vuelta exacta, y la lista vacía es NULL", () => {
    expect(parseProvenance(serializeProvenance(SENTENCES))).toEqual(SENTENCES);
    expect(serializeProvenance([])).toBeNull();
    expect(serializeProvenance(undefined)).toBeNull();
    expect(parseProvenance(null)).toBeNull();
    expect(parseProvenance("[]")).toBeNull();
  });
});
