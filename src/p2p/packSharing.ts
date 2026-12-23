/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * P2P Knowledge Pack Sharing Protocol
 *
 * NIDO P2P Pack Sharing (2026-10-05). From deep research DR-7.
 *
 * The upstream project has this on their roadmap (not shipped). NIDO can ship first.
 * Zero-network-native: share knowledge packs phone-to-phone over
 * the existing P2P encrypted channel.
 *
 * Protocol:
 * 1. Sender: export pack to portable format (JSON + embeddings)
 * 2. Sender: advertise pack via P2P (name, size, hash)
 * 3. Receiver: request pack (with user approval)
 * 4. Sender: stream pack in chunks over encrypted P2P
 * 5. Receiver: verify hash, import as custom collection
 *
 * Security:
 * - All transfers over existing P2P encrypted channel (handshakeV3)
 * - Pack hash (SHA-256) verified before import
 * - User approval required before sending or receiving
 * - Packs are signed by sender's device key (attestation)
 */

import * as Crypto from "expo-crypto";

export interface PackAdvertisement {
  /** Pack ID */
  id: string;
  /** Human-readable name */
  name: string;
  /** Description */
  description: string;
  /** Size in bytes */
  sizeBytes: number;
  /** SHA-256 hash of the pack data */
  hash: string;
  /** Number of chunks for streaming */
  chunkCount: number;
  /** Sender device ID */
  senderId: string;
  /** `file`: mapas y paquetes grandes, del disco al disco (ver más abajo). */
  transfer?: "file";
}

export interface PackChunk {
  /** Pack ID */
  packId: string;
  /** Chunk index (0-based) */
  index: number;
  /** Total chunks */
  total: number;
  /** Chunk data (base64) */
  data: string;
  /** Hash of this chunk */
  hash: string;
}

/** Chunk size: 64KB (fits in P2P message limits) */
export const PACK_CHUNK_SIZE = 64 * 1024;

/** Maximum pack size: 100MB (prevents memory exhaustion attacks). */
export const MAX_PACK_SIZE_BYTES = 100 * 1024 * 1024;

/**
 * Auditoría 2026-12-15 (MS2): los trozos se cortan sobre el texto base64,
 * que ocupa 4/3 de los bytes. Antes el número de trozos se calculaba con
 * los bytes, así que un pack de más de 48 KB anunciaba más trozos de los
 * que el receptor aceptaba y no se podía compartir.
 */
export function base64LengthFor(sizeBytes: number): number {
  return 4 * Math.ceil(sizeBytes / 3);
}

/** Bytes reales de un texto base64 (descuenta el relleno «=»). */
export function bytesOfBase64(base64Data: string): number {
  const pad = base64Data.endsWith("==") ? 2 : base64Data.endsWith("=") ? 1 : 0;
  return Math.floor((base64Data.length * 3) / 4) - pad;
}

/** Maximum chunks per pack (prevents index overflow). */
export const MAX_CHUNKS = Math.ceil(base64LengthFor(MAX_PACK_SIZE_BYTES) / PACK_CHUNK_SIZE);

/**
 * Split base64 pack data into chunks for sending.
 * Pure function - testable. Returns chunks in order.
 */
export function chunkPackData(
  packId: string,
  base64Data: string
): PackChunk[] {
  const chunks: PackChunk[] = [];
  const total = Math.ceil(base64Data.length / PACK_CHUNK_SIZE);

  for (let i = 0; i < total; i++) {
    const start = i * PACK_CHUNK_SIZE;
    const end = Math.min(start + PACK_CHUNK_SIZE, base64Data.length);
    const data = base64Data.slice(start, end);
    chunks.push({
      packId,
      index: i,
      total,
      data,
      // Hash is computed by sender; receiver verifies independently.
      // This field is informational - receiver must verify via verifyChunk.
      hash: "",
    });
  }

  return chunks;
}

/**
 * Compute SHA-256 hash of pack data (base64 string).
 * Used for the advertisement and final verification.
 */
export async function hashPackData(base64Data: string): Promise<string> {
  const hash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    base64Data
  );
  return hash.toLowerCase();
}

/**
 * Validate a pack advertisement before accepting.
 * Fail-closed: returns false for any malformed advertisement.
 */
/** VA-03: tope del nombre de un anuncio (el mismo que
 * MAX_UNTRUSTED_TITLE_CHARS de VA-04 para títulos no fiables). */
export const MAX_ADVERTISEMENT_NAME_CHARS = 120;

export function isValidAdvertisement(adv: PackAdvertisement): boolean {
  if (!adv || typeof adv !== "object") return false;
  if (typeof adv.id !== "string" || !adv.id) return false;
  if (typeof adv.name !== "string" || !adv.name) return false;
  // VA-03 (defensa en profundidad): el nombre del anuncio se enseña en
  // la tarjeta donde la persona decide aceptar o rechazar. Ni un
  // nombre de un megabyte que tire la interfaz, ni caracteres
  // invisibles o bidi que inviertan lo que se lee: la misma clase que
  // contactName.ts y policyEngine.ts descartan al normalizar. La cura
  // de fondo (la etiqueta del catálogo) vive en el servicio; esto
  // vale también sin resolvedor puesto.
  if (adv.name.length > MAX_ADVERTISEMENT_NAME_CHARS) return false;
  if (/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/.test(adv.name)) return false;
  if (typeof adv.sizeBytes !== "number" || adv.sizeBytes <= 0) return false;
  if (adv.transfer !== undefined && adv.transfer !== "file") return false;
  if (!Number.isInteger(adv.sizeBytes)) return false;
  if (adv.sizeBytes > (isFileOffer(adv) ? MAX_FILE_TRANSFER_BYTES : MAX_PACK_SIZE_BYTES)) return false;
  if (typeof adv.hash !== "string" || !/^[0-9a-f]{64}$/i.test(adv.hash)) return false;
  if (typeof adv.chunkCount !== "number" || adv.chunkCount <= 0) return false;
  if (!isFileOffer(adv) && adv.chunkCount > MAX_CHUNKS) return false;
  if (typeof adv.senderId !== "string" || !adv.senderId) return false;
  // Chunk count must match size
  const expectedChunks = chunkCountFor(adv.sizeBytes);
  if (adv.chunkCount !== expectedChunks) return false;
  return true;
}

/**
 * Calculate number of chunks needed for a pack.
 */
export function chunkCountFor(sizeBytes: number): number {
  return Math.ceil(base64LengthFor(sizeBytes) / PACK_CHUNK_SIZE);
}

// ============================================================================
// PAQUETES GRANDES Y MAPAS (2026-12-21): del disco al disco
// ============================================================================

/**
 * Hasta hoy un pack viajaba entero por la memoria (tope de 100 MB) y si la
 * conexión se cortaba había que empezar de cero: ningún mapa cabía. En el
 * modo `file` el emisor lee cada trozo del disco y el receptor lo escribe en
 * el suyo; la rejilla de trozos es la misma (64 KB de base64 = 48 KB justos).
 * El hash del anuncio es el del FICHERO, el mismo que el catálogo firmado.
 * Una versión anterior ignora estas ofertas: no conoce el id o pasa de su tope.
 */
export const FILE_CHUNK_BYTES = (PACK_CHUNK_SIZE / 4) * 3;
/** Tope de cordura del anuncio; el tamaño de verdad lo fija el catálogo. */
export const MAX_FILE_TRANSFER_BYTES = 2 * 1024 * 1024 * 1024;

export function isFileOffer(adv: Pick<PackAdvertisement, "transfer">): boolean {
  return adv.transfer === "file";
}

/** Trozos que ya tiene el receptor, en cualquiera de los dos modos. */
export function receivedCount(session: PackShareSession): number {
  return session.file ? session.file.next : session.received.size;
}

/** Trozos que el receptor ya confirmó, en cualquiera de los dos modos. */
export function ackedCount(session: PackSendSession): number {
  return session.file ? session.file.next : session.acked.size;
}

/** Sesión de envío de un fichero ya probado contra el catálogo. */
export function createFileSendSession(
  sessionId: string,
  pack: { id: string; name: string; description: string; sizeBytes: number; sha256: string },
  senderId: string,
  peerPkHex: string
): PackSendSession | null {
  const advertisement: PackAdvertisement = {
    id: pack.id,
    name: pack.name,
    description: pack.description,
    sizeBytes: pack.sizeBytes,
    hash: pack.sha256.toLowerCase(),
    chunkCount: chunkCountFor(pack.sizeBytes),
    senderId,
    transfer: "file",
  };
  if (!isValidAdvertisement(advertisement)) return null;
  const now = Date.now();
  return {
    sessionId,
    packId: pack.id,
    peerPkHex: peerPkHex.toLowerCase(),
    advertisement,
    chunks: [],
    acked: new Set(),
    file: { next: 0 },
    state: "OFFERED",
    startedAt: now,
    lastActivityAt: now,
  };
}

const BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;

/**
 * Auditoría 2026-12-15 (MS5): un trozo recibido se comprueba entero
 * antes de guardarlo: índice entero dentro del anuncio, mismo total que el
 * anuncio, texto base64 y longitud EXACTA que le toca (todos llenos menos
 * el último). Así un contacto no puede llenar la memoria con trozos
 * enormes ni cambiar el total con el que se recompone. La integridad del
 * contenido la da el hash del pack entero al final.
 */
export function isValidChunk(chunk: unknown, adv: PackAdvertisement): chunk is PackChunk {
  if (!chunk || typeof chunk !== "object") return false;
  const c = chunk as Partial<PackChunk>;
  if (c.packId !== adv.id) return false;
  if (typeof c.index !== "number" || !Number.isInteger(c.index)) return false;
  if (c.index < 0 || c.index >= adv.chunkCount) return false;
  if (c.total !== adv.chunkCount) return false;
  if (typeof c.data !== "string") return false;
  const totalLen = base64LengthFor(adv.sizeBytes);
  const expectedLen = c.index < adv.chunkCount - 1 ? PACK_CHUNK_SIZE : totalLen - PACK_CHUNK_SIZE * (adv.chunkCount - 1);
  if (c.data.length !== expectedLen) return false;
  return BASE64_RE.test(c.data);
}

/**
 * Verify a received chunk's hash.
 * Pure function - testable.
 */
export async function verifyChunk(
  chunk: PackChunk,
  expectedHash: string
): Promise<boolean> {
  // Real SHA-256 verification: hash the actual chunk data and compare.
  // Never trust the self-reported chunk.hash from the peer.
  try {
    const actualHash = await Crypto.digestStringAsync(
      Crypto.CryptoDigestAlgorithm.SHA256,
      chunk.data
    );
    return actualHash.toLowerCase() === expectedHash.toLowerCase();
  } catch {
    return false;
  }
}

/**
 * Reassemble chunks into complete pack data.
 * Returns null if chunks are missing or out of order.
 */
export function reassembleChunks(chunks: PackChunk[]): string | null {
  if (chunks.length === 0) return null;

  const sorted = [...chunks].sort((a, b) => a.index - b.index);
  const total = sorted[0].total;

  if (sorted.length !== total) return null;

  for (let i = 0; i < total; i++) {
    if (sorted[i].index !== i) return null;
  }

  return sorted.map((c) => c.data).join("");
}

export interface PackShareSession {
  packId: string;
  advertisement: PackAdvertisement;
  /** Chunks received (by index) */
  received: Map<number, PackChunk>;
  /** When the transfer started */
  startedAt: number;
  /**
   * Última actividad real (VA-02): nace con la sesión, se mueve al
   * aceptar y SOLO cuando entra un trozo nuevo. Es el reloj de la
   * caducidad por inactividad de las recepciones aceptadas; el lado
   * emisor ya tenía el suyo (isSendSessionTimedOut).
   */
  lastActivityAt: number;
  /** Receiver device ID */
  receiverId: string;
  /** Modo fichero: siguiente trozo que falta (los anteriores están en disco). */
  file?: { next: number; busy: boolean };
  /** Última vez que se volvió a pedir el trozo que falta. */
  lastNudgeAt?: number;
}

/**
 * Create a new share session for receiving a pack.
 */
export function createReceiveSession(
  adv: PackAdvertisement,
  receiverId: string
): PackShareSession {
  const now = Date.now();
  return {
    packId: adv.id,
    advertisement: adv,
    received: new Map(),
    startedAt: now,
    lastActivityAt: now,
    receiverId,
    ...(isFileOffer(adv) ? { file: { next: 0, busy: false } } : {}),
  };
}

/**
 * Add a received chunk to the session.
 * Returns true if the pack is now complete.
 */
export async function addChunk(
  session: PackShareSession,
  chunk: PackChunk,
  expectedChunkHash?: string
): Promise<boolean> {
  if (chunk.packId !== session.packId) return false;
  // Auditoría 2026-12-15 (MS5): forma y tamaño del trozo contra el anuncio.
  if (!isValidChunk(chunk, session.advertisement)) return false;
  // El anuncio no lleva hash por trozo: la integridad del contenido se
  // comprueba con el hash del pack entero al recomponerlo. Este hash por
  // trozo solo se usa si quien llama lo tiene.
  if (expectedChunkHash) {
    const valid = await verifyChunk(chunk, expectedChunkHash);
    if (!valid) return false;
  }
  // Prevent overwrite attacks: reject duplicate indices
  if (session.received.has(chunk.index)) return false;
  session.received.set(chunk.index, chunk);
  // VA-02: solo el trozo NUEVO es actividad. El duplicado salió por el
  // return de arriba sin tocar el reloj: repetir el mismo trozo no
  // puede mantener la sesión viva.
  session.lastActivityAt = Date.now();
  return session.received.size === session.advertisement.chunkCount;
}

/**
 * Get transfer progress (0-1).
 */
export function transferProgress(session: PackShareSession): number {
  const total = session.advertisement.chunkCount;
  if (total === 0) return 1;
  return session.received.size / total;
}

// ============================================================================
// SENDER (v2.1 - 2026-10-05)
// ============================================================================

/** Estados de una sesión de envío. */
export type SendSessionState =
  | "OFFERED"      // Oferta enviada, esperando respuesta
  | "ACCEPTED"     // Aceptada, transfiriendo chunks
  | "DECLINED"     // Rechazada por el receiver
  | "COMPLETE"     // Todos los chunks enviados y confirmados
  | "CANCELLED"    // Cancelada por el sender o receiver
  | "FAILED";      // Error (timeout, storage, etc.)

export interface PackSendSession {
  sessionId: string;
  packId: string;
  peerPkHex: string;
  advertisement: PackAdvertisement;
  /** Chunks to send (in order) */
  chunks: PackChunk[];
  /** Indices acknowledged by receiver */
  acked: Set<number>;
  /** Current state */
  state: SendSessionState;
  /** When the session started */
  startedAt: number;
  /** Last activity (for timeout) */
  lastActivityAt: number;
  /** Modo fichero: siguiente trozo por enviar (los anteriores, confirmados). */
  file?: { next: number };
  /** Cuándo salió el último trozo (no repetir el que aún va de camino). */
  lastSentAt?: number;
  /** Código del fallo, si lo hubo (PackShareErrorCode). */
  error?: string;
}

/**
 * Create a new send session.
 * Validates the pack data before creating the session.
 */
export async function createSendSession(
  sessionId: string,
  packId: string,
  packName: string,
  packDescription: string,
  base64Data: string,
  senderId: string,
  peerPkHex: string
): Promise<PackSendSession | null> {
  // Validate size
  if (!BASE64_RE.test(base64Data) || base64Data.length % 4 !== 0) return null;
  const sizeBytes = bytesOfBase64(base64Data);
  if (sizeBytes <= 0 || sizeBytes > MAX_PACK_SIZE_BYTES) return null;

  // Compute hash
  const hash = await hashPackData(base64Data);

  // Create chunks
  const chunks = chunkPackData(packId, base64Data);
  if (chunks.length === 0 || chunks.length > MAX_CHUNKS) return null;

  const advertisement: PackAdvertisement = {
    id: packId,
    name: packName,
    description: packDescription,
    sizeBytes,
    hash,
    chunkCount: chunks.length,
    senderId,
  };

  if (!isValidAdvertisement(advertisement)) return null;

  const now = Date.now();
  return {
    sessionId,
    packId,
    peerPkHex: peerPkHex.toLowerCase(),
    advertisement,
    chunks,
    acked: new Set(),
    state: "OFFERED",
    startedAt: now,
    lastActivityAt: now,
  };
}

/**
 * Get the next chunk to send (lowest unacked index).
 * Returns null if all chunks are acked or session is not in ACCEPTED state.
 */
export function nextChunkToSend(session: PackSendSession): PackChunk | null {
  if (session.state !== "ACCEPTED") return null;
  for (const chunk of session.chunks) {
    if (!session.acked.has(chunk.index)) {
      return chunk;
    }
  }
  return null;
}

/**
 * Mark a chunk as acknowledged.
 * Returns true if all chunks are now acked.
 */
export function markChunkAcked(
  session: PackSendSession,
  index: number
): boolean {
  if (!Number.isInteger(index) || index < 0 || index >= session.chunks.length) return false;
  session.acked.add(index);
  session.lastActivityAt = Date.now();
  return session.acked.size === session.chunks.length;
}

/**
 * Get send progress (0-1).
 */
export function sendProgress(session: PackSendSession): number {
  if (session.chunks.length === 0) return 1;
  return session.acked.size / session.chunks.length;
}

/**
 * Check if a send session has timed out (no activity for 5 minutes).
 */
export function isSendSessionTimedOut(
  session: PackSendSession,
  nowMs: number = Date.now()
): boolean {
  // Un mapa tarda mucho más y se reanuda: aguanta un rato sin alcance.
  const TIMEOUT_MS = (session.file ? 30 : 5) * 60 * 1000;
  return nowMs - session.lastActivityAt > TIMEOUT_MS;
}
