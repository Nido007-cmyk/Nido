/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { getDb, writeTransaction } from "../rag/db";
import type { ProvenanceOrigin, SentenceProvenance } from "../rag/provenance";
import { WAL_CHECKPOINT_SQL } from "../security/secureDatabase";
import { randomNonce, toHex } from "../p2p/crypto";
import { cutText } from "../utils/textCut";

export interface ChatSession {
  id: string;
  title: string;
  summary: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessageRecord {
  id: string;
  sessionId: string;
  role: "user" | "assistant";
  text: string;
  createdAt: number;
  /** null = no rating given. Present so reopening a past session restores previously-given thumbs. */
  feedback: "up" | "down" | null;
  /**
   * Cierre Play (tanda 2): el usuario marcó esta respuesta con
   * «Reportar» (política de contenido generado por IA). La marca vive en
   * answer_reports, es solo local (nunca se transmite) y se restaura al
   * reabrir, como los pulgares: la UI enseña el estado «Reportada» y el
   * filtrado en el dispositivo tiene la señal persistida.
   */
  reported: boolean;
  /**
   * La respuesta quedó a medias: el proceso murió a mitad de la generación
   * (2026-10-30, prueba física del dueño). La fila nace marcada al empezar
   * la generación (addAssistantDraft) y finishAssistantMessage quita la
   * marca al terminar; si la marca sigue al reabrir, el chat enseña el
   * texto parcial con su aviso, o solo el aviso si no llegó ningún token.
   */
  interrupted: boolean;
  /**
   * CM-1 (auditoría completa 2026-12-06): la procedencia por frase de la
   * respuesta (SentenceProvenance de rag/provenance.ts), persistida como
   * JSON en la columna `provenance` de chat_messages. Antes solo vivía en
   * memoria en la sesión viva y la insignia se perdía entera al reabrir
   * la conversación. null = la respuesta no llevó procedencia (rutas sin
   * grounding, mensajes del usuario, filas anteriores a esta columna) o
   * el JSON guardado no se pudo interpretar (se falla a «sin insignia»,
   * nunca a una insignia inventada).
   */
  provenance: SentenceProvenance[] | null;
  /**
   * 0.1.159 (relevo): la guía de la que sale la respuesta (el id del trozo
   * con que se abre el lector), para que «Abrir la guía completa» siga al
   * reabrir. null = la respuesta no salió de una guía, o la fila es
   * anterior a la columna.
   */
  guideChunkId: string | null;
}

type ModelReason = Extract<ProvenanceOrigin, { kind: "model" }>["reason"];
const MODEL_REASON_LIST = ["no-sources", "too-short-to-check", "unverified-language"] as const satisfies readonly ModelReason[];
// Si ProvenanceOrigin gana un motivo nuevo y no se añade aquí, esto no compila.
const MODEL_REASONS_COMPLETE: Exclude<ModelReason, (typeof MODEL_REASON_LIST)[number]> extends never ? true : never = true;
void MODEL_REASONS_COMPLETE;
const MODEL_REASONS: ReadonlySet<string> = new Set(MODEL_REASON_LIST);
const isOptional = (v: unknown, type: "string" | "boolean") => v === undefined || typeof v === type;

/**
 * Auditoría 0.1.138 (H-08): el origen tiene que ser uno de los que
 * `ProvenanceOrigin` define, con sus campos, tal como `serializeProvenance`
 * los escribe. Antes valía cualquier `kind` de texto: uno desconocido
 * desaparecía del resumen en silencio y un `source` sin `n` llegaba a la
 * pantalla. Cualquier otra forma = sin insignia.
 */
function isStoredOrigin(origin: unknown): boolean {
  if (typeof origin !== "object" || origin === null) return false;
  const o = origin as Record<string, unknown>;
  switch (o.kind) {
    case "guide":
      return isOptional(o.chunkId, "string");
    case "source":
      return (
        typeof o.n === "number" &&
        Number.isInteger(o.n) &&
        o.n >= 1 &&
        typeof o.support === "number" &&
        Number.isFinite(o.support) &&
        isOptional(o.negationFixed, "boolean") &&
        isOptional(o.replaced, "boolean")
      );
    case "tool":
      return typeof o.tool === "string";
    case "model":
      return typeof o.reason === "string" && MODEL_REASONS.has(o.reason);
    case "memory":
    case "fixed":
    case "abstain":
      return true;
    default:
      return false;
  }
}

/** Serializa la procedencia para la columna JSON; sin frases = NULL. */
export function serializeProvenance(sentences: readonly SentenceProvenance[] | undefined | null): string | null {
  if (!sentences || sentences.length === 0) return null;
  return JSON.stringify(sentences);
}

/**
 * Lee la procedencia guardada. Cualquier forma inesperada (JSON roto,
 * algo que no sea una lista de {text, origin:{kind}}) devuelve null:
 * la insignia restaurada tiene que ser la que se guardó, no una
 * reconstrucción.
 */
export function parseProvenance(raw: string | null | undefined): SentenceProvenance[] | null {
  if (raw === null || raw === undefined || raw === "") return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    for (const item of parsed) {
      if (typeof item !== "object" || item === null) return null;
      const rec = item as { text?: unknown; origin?: unknown };
      if (typeof rec.text !== "string") return null;
      if (!isStoredOrigin(rec.origin)) return null;
    }
    return parsed as SentenceProvenance[];
  } catch {
    return null;
  }
}

function newId(): string {
  // Auditoría completa 2026-10-31 (F3-18): el sufijo era
  // Math.random() en base 36 de 6 caracteres (36^6): colisiones
  // plausibles entre sesiones del mismo milisegundo y aleatoriedad
  // débil. Ahora 8 bytes del PRNG seguro (el de p2p/crypto, T-009).
  return `${Date.now()}-${toHex(randomNonce(8))}`;
}

export async function createSession(title = "New chat"): Promise<ChatSession> {
  // R2: por el ciclo de vida guardado + serializado: una sesión obsoleta no
  // puede recrear la base tras Clear All Data.
  const now = Date.now();
  const session: ChatSession = { id: newId(), title, summary: null, createdAt: now, updatedAt: now };
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO chat_sessions (id, title, summary, created_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [session.id, session.title, session.summary, session.createdAt, session.updatedAt]
    );
  });
  return session;
}

export async function listSessions(): Promise<ChatSession[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    summary: string | null;
    created_at: number;
    updated_at: number;
  }>(`SELECT id, title, summary, created_at, updated_at FROM chat_sessions ORDER BY updated_at DESC`);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export async function getMessages(sessionId: string): Promise<ChatMessageRecord[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    session_id: string;
    role: "user" | "assistant";
    text: string;
    created_at: number;
    rating: "up" | "down" | null;
    interrupted: number;
    provenance: string | null;
    guide_chunk_id: string | null;
    reported: number;
  }>(
    `SELECT m.id, m.session_id, m.role, m.text, m.created_at, f.rating, m.interrupted, m.provenance, m.guide_chunk_id,
            CASE WHEN rp.message_id IS NULL THEN 0 ELSE 1 END AS reported
     FROM chat_messages m
     LEFT JOIN answer_feedback f ON f.message_id = m.id
     LEFT JOIN answer_reports rp ON rp.message_id = m.id
     WHERE m.session_id = ? ORDER BY m.created_at ASC, m.rowid ASC`,
    [sessionId]
  );
  return rows.map((r) => ({
    id: r.id,
    sessionId: r.session_id,
    role: r.role,
    text: r.text,
    createdAt: r.created_at,
    feedback: r.rating,
    interrupted: r.interrupted === 1,
    provenance: parseProvenance(r.provenance),
    guideChunkId: typeof r.guide_chunk_id === "string" && r.guide_chunk_id.length > 0 ? r.guide_chunk_id : null,
    reported: r.reported === 1,
  }));
}

/**
 * Auditoría de la casa sobre la 0.1.146 (C-01): abrir una conversación
 * cargaba TODOS sus mensajes (getMessages no tiene LIMIT) y la lista los
 * pintaba todos; una conversación de meses crecía sin tope en memoria y
 * en tiempo de apertura. Ahora la pantalla pide la última página y, si la
 * persona sube, la anterior («Ver mensajes anteriores»).
 *
 * Paginación por clave (created_at, rowid), no por OFFSET: un mensaje
 * nuevo mientras se lee no desplaza las páginas. El orden dentro de la
 * página es el mismo de getMessages (created_at y, en empate, el orden
 * de inserción).
 */
export const CHAT_PAGE_SIZE = 60;

export interface ChatPageCursor {
  createdAt: number;
  seq: number;
}

export interface ChatMessagePage {
  messages: ChatMessageRecord[];
  /** Hay mensajes más antiguos que los de esta página. */
  hasEarlier: boolean;
  /** Para pedir la página anterior; null si no hay mensajes. */
  cursor: ChatPageCursor | null;
}

export async function getMessagesPage(
  sessionId: string,
  opts: { limit?: number; before?: ChatPageCursor | null } = {},
): Promise<ChatMessagePage> {
  const limit = Math.max(1, Math.floor(opts.limit ?? CHAT_PAGE_SIZE));
  const db = await getDb();
  const before = opts.before ?? null;
  const rows = await db.getAllAsync<{
    seq: number;
    id: string;
    session_id: string;
    role: "user" | "assistant";
    text: string;
    created_at: number;
    rating: "up" | "down" | null;
    interrupted: number;
    provenance: string | null;
    guide_chunk_id: string | null;
    reported: number;
  }>(
    `SELECT m.rowid AS seq, m.id, m.session_id, m.role, m.text, m.created_at, f.rating, m.interrupted, m.provenance, m.guide_chunk_id,
            CASE WHEN rp.message_id IS NULL THEN 0 ELSE 1 END AS reported
     FROM chat_messages m
     LEFT JOIN answer_feedback f ON f.message_id = m.id
     LEFT JOIN answer_reports rp ON rp.message_id = m.id
     WHERE m.session_id = ?${before ? " AND (m.created_at < ? OR (m.created_at = ? AND m.rowid < ?))" : ""}
     ORDER BY m.created_at DESC, m.rowid DESC
     LIMIT ?`,
    before ? [sessionId, before.createdAt, before.createdAt, before.seq, limit + 1] : [sessionId, limit + 1],
  );
  const hasEarlier = rows.length > limit;
  const page = (hasEarlier ? rows.slice(0, limit) : rows).reverse();
  const oldest = page[0];
  return {
    messages: page.map((r) => ({
      id: r.id,
      sessionId: r.session_id,
      role: r.role,
      text: r.text,
      createdAt: r.created_at,
      feedback: r.rating,
      interrupted: r.interrupted === 1,
      provenance: parseProvenance(r.provenance),
      guideChunkId: typeof r.guide_chunk_id === "string" && r.guide_chunk_id.length > 0 ? r.guide_chunk_id : null,
      reported: r.reported === 1,
    })),
    hasEarlier,
    cursor: oldest ? { createdAt: oldest.created_at, seq: oldest.seq } : null,
  };
}

/**
 * `id` is optional and defaults to a freshly generated one, but ChatScreen
 * always passes its own in-memory message id explicitly (the same one used
 * as the FlatList key / React state id) — so a thumbs-up/down tap can
 * reference `item.id` directly as `setMessageFeedback`'s foreign key,
 * rather than needing a separate id-mapping step.
 */
/**
 * F6-6 (ROMPER Tanda F, confirmado en V-MEMORIA): topes de la
 * historia de chat. Ni `addMessage` ni el esquema acotaban la
 * longitud por mensaje ni los bytes por sesión; la única poda era
 * por número de sesiones (y 0 = sin tope), así que una sola sesión
 * podía crecer sin límite en disco y en memoria al abrirla.
 *
 * - Tope por mensaje al escribir: 100.000 caracteres (una respuesta
 *   muy larga cabe ~25 veces en el mensaje hostil de 4.000 que la
 *   casa usa de vara; es un tope de cordura, no de uso normal).
 * - Tope por sesión: 4 MiB de texto (bytes UTF-8). Al escribir, la
 *   misma transacción poda los mensajes MÁS ANTIGUOS de esa sesión
 *   hasta volver bajo el tope: la sesión y lo reciente se conservan
 *   siempre, y el conteo de sesiones no cambia.
 */
export const MAX_CHAT_MESSAGE_CHARS = 100_000;
export const MAX_CHAT_SESSION_BYTES = 4 * 1024 * 1024;

/** N-11: lo que se corta se ve cortado. */
const CUT_MARK = "\n\n[…]";

/**
 * IN-10: el corte no parte un emoji ni una letra con su tilde. Por unidades
 * UTF-16 dejaba un sustituto suelto que SQLite guardaba como «�».
 */
export function capMessageText(text: string): string {
  return text.length > MAX_CHAT_MESSAGE_CHARS ? cutText(text, MAX_CHAT_MESSAGE_CHARS - CUT_MARK.length) + CUT_MARK : text;
}

/** N-11: desde aquí (80 % del tope) la pantalla avisa, antes de quitar nada. */
export const CHAT_NEARLY_FULL_BYTES = Math.floor(MAX_CHAT_SESSION_BYTES * 0.8);

export interface ChatSpace {
  usedBytes: number;
  nearlyFull: boolean;
  /** Mensajes antiguos ya quitados de esta conversación por el tope. */
  removed: number;
}

export async function getChatSpace(sessionId: string): Promise<ChatSpace> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ used: number; removed: number }>(
    `SELECT (SELECT COALESCE(SUM(LENGTH(CAST(text AS BLOB))), 0) FROM chat_messages WHERE session_id = ?) AS used,
            (SELECT COALESCE(MAX(removed), 0) FROM chat_trims WHERE session_id = ?) AS removed`,
    [sessionId, sessionId]
  );
  const usedBytes = Number(rows[0]?.used ?? 0);
  return { usedBytes, nearlyFull: usedBytes >= CHAT_NEARLY_FULL_BYTES, removed: Number(rows[0]?.removed ?? 0) };
}

/** Ids de la sesión cuya suma acumulada (de nuevo a viejo) pasa del tope. */
const SESSION_OVERFLOW_IDS = `SELECT id FROM (
  SELECT id, SUM(LENGTH(CAST(text AS BLOB))) OVER (ORDER BY created_at DESC, rowid DESC) AS cum
  FROM chat_messages WHERE session_id = ?
) WHERE cum > ?`;

async function pruneSessionOverflow(
  txn: { runAsync: (sql: string, params?: unknown[]) => Promise<unknown> },
  sessionId: string,
  keepId: string
): Promise<void> {
  // Las marcas (feedback/reportes) de lo podado se borran con su
  // mensaje, como en deleteSession.
  await txn.runAsync(`DELETE FROM answer_feedback WHERE message_id != ? AND message_id IN (${SESSION_OVERFLOW_IDS})`, [
    keepId,
    sessionId,
    MAX_CHAT_SESSION_BYTES,
  ]);
  await txn.runAsync(`DELETE FROM answer_reports WHERE message_id != ? AND message_id IN (${SESSION_OVERFLOW_IDS})`, [
    keepId,
    sessionId,
    MAX_CHAT_SESSION_BYTES,
  ]);
  const gone = await txn.runAsync(`DELETE FROM chat_messages WHERE session_id = ? AND id != ? AND id IN (${SESSION_OVERFLOW_IDS})`, [
    sessionId,
    keepId,
    sessionId,
    MAX_CHAT_SESSION_BYTES,
  ]);
  // N-11: la cuenta de lo quitado va en la misma transacción que el borrado.
  const removed = Number((gone as { changes?: number } | null | undefined)?.changes ?? 0);
  if (removed > 0) {
    await txn.runAsync(
      `INSERT INTO chat_trims (session_id, removed) VALUES (?, ?)
       ON CONFLICT(session_id) DO UPDATE SET removed = removed + excluded.removed`,
      [sessionId, removed]
    );
  }
}

export async function addMessage(
  sessionId: string,
  role: "user" | "assistant",
  text: string,
  id: string = newId(),
  provenance?: readonly SentenceProvenance[] | null
): Promise<void> {
  // R2: el INSERT + el UPDATE van en una sola transacción guardada: o se
  // aplican ambos bajo el ciclo de vida vigente, o el mensaje obsoleto falla
  // explícito sin recrear nada tras Clear All Data.
  const now = Date.now();
  const capped = capMessageText(text);
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO chat_messages (id, session_id, role, text, created_at, provenance) VALUES (?, ?, ?, ?, ?, ?)`,
      [id, sessionId, role, capped, now, serializeProvenance(provenance)]
    );
    await txn.runAsync(`UPDATE chat_sessions SET updated_at = ? WHERE id = ?`, [now, sessionId]);
    // F6-6: la poda de la sesión va en la misma transacción que el
    // mensaje que la desborda.
    await pruneSessionOverflow(txn, sessionId, id);
  });
}

/**
 * 2026-10-30 (prueba física del dueño, Tab A9+): la fila de la respuesta
 * nace al EMPEZAR la generación, vacía y marcada como interrumpida. Antes
 * el mensaje del asistente solo se guardaba al terminar y solo si tenía
 * texto: si la app salía a segundo plano y Android mataba el proceso, no
 * quedaba ni la respuesta parcial ni el aviso — la foto del dueño enseñó
 * su pregunta sin nada debajo. Con la fila nacida, la muerte del proceso
 * deja el aviso (y el texto parcial, si el listener de segundo plano llegó
 * a guardarlo con updateAssistantDraft).
 */
export async function addAssistantDraft(sessionId: string, id: string): Promise<void> {
  // R2: ver addMessage (misma transacción guardada).
  const now = Date.now();
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO chat_messages (id, session_id, role, text, created_at, interrupted) VALUES (?, ?, 'assistant', '', ?, 1)`,
      [id, sessionId, now]
    );
    await txn.runAsync(`UPDATE chat_sessions SET updated_at = ? WHERE id = ?`, [now, sessionId]);
  });
}

/** Lo generado hasta ahora, sin quitar la marca: sigue sin haber terminado. */
export async function updateAssistantDraft(id: string, text: string): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(`UPDATE chat_messages SET text = ? WHERE id = ?`, [capMessageText(text), id]);
  });
}

/**
 * La generación terminó: texto final guardado y marca quitada. Es un
 * upsert para valer igual si la fila borrador no llegó a crearse (un fallo
 * de escritura al empezar no puede costar la respuesta ya generada).
 */
export async function finishAssistantMessage(
  sessionId: string,
  id: string,
  text: string,
  provenance?: readonly SentenceProvenance[] | null,
  guideChunkId?: string | null
): Promise<void> {
  // R2: ver addMessage (misma transacción guardada).
  const now = Date.now();
  const capped = capMessageText(text);
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT INTO chat_messages (id, session_id, role, text, created_at, interrupted, provenance, guide_chunk_id) VALUES (?, ?, 'assistant', ?, ?, 0, ?, ?)
       ON CONFLICT(id) DO UPDATE SET text = excluded.text, interrupted = 0, provenance = excluded.provenance, guide_chunk_id = excluded.guide_chunk_id`,
      [id, sessionId, capped, now, serializeProvenance(provenance), guideChunkId ?? null]
    );
    await txn.runAsync(`UPDATE chat_sessions SET updated_at = ? WHERE id = ?`, [now, sessionId]);
    // F6-6: también al asentar la respuesta se poda la sesión.
    await pruneSessionOverflow(txn, sessionId, id);
  });
}

/**
 * La generación terminó sin respuesta que guardar (vacía o con error): la
 * fila borrador desaparece, como si nunca se hubiera persistido nada — el
 * comportamiento de siempre para esos casos.
 */
export async function deleteMessage(id: string): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(`DELETE FROM answer_feedback WHERE message_id = ?`, [id]);
    await txn.runAsync(`DELETE FROM answer_reports WHERE message_id = ?`, [id]);
    await txn.runAsync(`DELETE FROM chat_messages WHERE id = ?`, [id]);
  });
}

/** `rating: null` clears any existing feedback (tapping the same thumb again to un-rate). */
export async function setMessageFeedback(messageId: string, rating: "up" | "down" | null): Promise<void> {
  // R2: ver addMessage.
  await writeTransaction(async (txn) => {
    if (rating === null) {
      await txn.runAsync(`DELETE FROM answer_feedback WHERE message_id = ?`, [messageId]);
      return;
    }
    await txn.runAsync(
      `INSERT OR REPLACE INTO answer_feedback (message_id, rating, created_at) VALUES (?, ?, ?)`,
      [messageId, rating, Date.now()]
    );
  });
}

/**
 * Cierre Play (tanda 2): persiste la marca de «Reportar» de una respuesta
 * (tabla answer_reports). Es idempotente y no se desmarca: un reporte ya
 * hecho no se retira desde la UI (el correo de reporte, si el usuario lo
 * envió, tampoco se puede retirar). La marca nunca sale del dispositivo.
 */
export async function setMessageReported(messageId: string): Promise<void> {
  // R2: ver addMessage.
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `INSERT OR REPLACE INTO answer_reports (message_id, created_at) VALUES (?, ?)`,
      [messageId, Date.now()]
    );
  });
}

export async function setSessionTitle(sessionId: string, title: string): Promise<void> {
  // R2: ver addMessage.
  await writeTransaction(async (txn) => {
    await txn.runAsync(`UPDATE chat_sessions SET title = ? WHERE id = ?`, [title, sessionId]);
  });
}

export async function setSessionSummary(sessionId: string, summary: string): Promise<void> {
  // R2: ver addMessage.
  await writeTransaction(async (txn) => {
    await txn.runAsync(`UPDATE chat_sessions SET summary = ? WHERE id = ?`, [summary, sessionId]);
  });
}

/**
 * T-03 de la 0.1.99 (P-29): tras borrar, vuelca el WAL a la base y lo
 * trunca — la simetría que la vía de expiración P2P ya tenía
 * (store.ts, checkpointAfterDelete) y a esta le faltaba: sin el
 * checkpoint, el contenido borrado podía permanecer en el `-wal`
 * hasta el próximo cierre limpio. Best-effort.
 */
async function checkpointAfterChatDelete(): Promise<void> {
  try {
    const db = await getDb();
    await db.execAsync(WAL_CHECKPOINT_SQL);
  } catch {
    /* best-effort */
  }
}

export async function deleteSession(sessionId: string): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(
      `DELETE FROM answer_feedback WHERE message_id IN (SELECT id FROM chat_messages WHERE session_id = ?)`,
      [sessionId]
    );
    await txn.runAsync(
      `DELETE FROM answer_reports WHERE message_id IN (SELECT id FROM chat_messages WHERE session_id = ?)`,
      [sessionId]
    );
    await txn.runAsync(`DELETE FROM chat_messages WHERE session_id = ?`, [sessionId]);
    await txn.runAsync(`DELETE FROM chat_trims WHERE session_id = ?`, [sessionId]);
    await txn.runAsync(`DELETE FROM chat_sessions WHERE id = ?`, [sessionId]);
  });
  await checkpointAfterChatDelete();
}

export async function clearAllHistory(): Promise<void> {
  await writeTransaction(async (txn) => {
    await txn.runAsync(`DELETE FROM answer_feedback`);
    await txn.runAsync(`DELETE FROM answer_reports`);
    await txn.runAsync(`DELETE FROM chat_messages`);
    await txn.runAsync(`DELETE FROM chat_trims`);
    await txn.runAsync(`DELETE FROM chat_sessions`);
  });
  await checkpointAfterChatDelete();
}

/** Deletes the oldest sessions beyond `maxSessions` (0 = unlimited). */
export async function pruneSessions(maxSessions: number): Promise<void> {
  if (maxSessions <= 0) return;
  const db = await getDb();
  const rows = await db.getAllAsync<{ id: string }>(
    `SELECT id FROM chat_sessions ORDER BY updated_at DESC LIMIT -1 OFFSET ?`,
    [maxSessions]
  );
  for (const row of rows) {
    await deleteSession(row.id);
  }
}
