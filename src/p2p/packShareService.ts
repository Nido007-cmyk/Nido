/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * packShareService.ts — NIDO P2P: Servicio de Pack Sharing en producción.
 *
 * Conecta el transporte P2P (NidoMessenger) con la UI. Es el router que
 * faltaba: antes packSharing.ts tenía cero callers fuera de tests.
 *
 * Flujo sender:
 * 1. UI selecciona pack → packShareService.offerPack(packId, peerPkHex)
 * 2. Servicio crea sesión de envío, envía OFFER via messenger
 * 3. Receiver acepta → servicio recibe ACCEPT → envía chunks
 * 4. Receiver confirma cada chunk (CHUNK_ACK) → progreso
 * 5. Todos confirmados → envía COMPLETE → estado COMPLETE
 *
 * Flujo receiver:
 * 1. Messenger.handleFrame() recibe envelope type="pack_share", action=OFFER
 * 2. Servicio valida advertisement → emite evento offer_received
 * 3. UI muestra oferta → usuario acepta/rechaza
 * 4. Acepta → servicio envía ACCEPT → crea sesión de recepción
 * 5. Recibe CHUNK → verifica hash → almacena → envía CHUNK_ACK
 * 6. Recibe COMPLETE → reensambla → verifica SHA-256 → importa
 *
 * Seguridad:
 * - Nunca se instala un pack sin verificar SHA-256 del contenido completo.
 * - Cada chunk se verifica independientemente antes de almacenar.
 * - Advertisements malformados se rechazan (fail-closed).
 * - Sender revocado → DENY total.
 */

import type { P2PEnvelope, PackSharePayload } from "./protocol";
import type {
  PackAdvertisement,
  PackChunk,
  PackShareSession,
  PackSendSession,
} from "./packSharing";
import {
  createReceiveSession,
  addChunk,
  isValidChunk,
  reassembleChunks,
  isValidAdvertisement,
  hashPackData,
  markChunkAcked,
  nextChunkToSend,
  isSendSessionTimedOut,
} from "./packSharing";
import { globalRevocationRegistry } from "./replayProtection";
import { randomNonce, toHex } from "./crypto";

/** Función para enviar un envelope pack_share (inyectada por el messenger). */
export type PackShareSendFn = (
  peerPkHex: string,
  action: PackSharePayload["action"],
  sessionId: string,
  data: Record<string, unknown>
) => Promise<void>;

/** Función para obtener los bytes de un pack (inyectada por la UI/capa de datos). */
export type PackDataProvider = (
  packId: string
) => Promise<{ base64Data: string; name: string; description: string } | null>;

/** Función para importar un pack verificado (inyectada por la capa de datos). */
export type PackImporter = (
  packId: string,
  name: string,
  base64Data: string
) => Promise<boolean>;

/** Estados unificados para la UI. */
export type PackTransferState =
  | "offered"      // Oferta pendiente (receiver) o enviada (sender)
  | "declined"
  | "sending"
  | "receiving"
  | "complete"
  | "cancelled"
  | "failed";

export interface PackTransferInfo {
  sessionId: string;
  packId: string;
  packName: string;
  peerPkHex: string;
  /** "send" = yo envío, "receive" = yo recibo */
  direction: "send" | "receive";
  state: PackTransferState;
  /** Progreso 0-1 */
  progress: number;
  /** Tamaño en bytes */
  sizeBytes: number;

  /** Error si state=failed */
  error?: string;
  updatedAt: number;
}

export type PackShareEvent =
  | { type: "offer_received"; info: PackTransferInfo; advertisement: PackAdvertisement }
  | { type: "transfer_updated"; info: PackTransferInfo }
  | { type: "transfer_complete"; info: PackTransferInfo }
  | { type: "transfer_failed"; info: PackTransferInfo; error: string }
  | { type: "offer_declined"; info: PackTransferInfo }
  /**
   * T-13 (M-23): la oferta quedó retenida porque la huella del contacto
   * aún no se ha comparado. No hay sesión: la oferta no se enseña como
   * recibida; la UI muestra el aviso de cotejo con este remitente.
   */
  | { type: "offer_held_unverified"; senderPkHex: string; packName: string };

type PackShareEventHandler = (event: PackShareEvent) => void;


/** Ofertas sin aceptar que un mismo contacto puede tener a la vez. */
export const MAX_PENDING_OFFERS_PER_PEER = 3;
/** Ofertas sin aceptar en total, de todos los contactos. */
export const MAX_PENDING_OFFERS_TOTAL = 10;
/** Una oferta que nadie acepta en este tiempo se olvida. */
export const OFFER_TTL_MS = 30 * 60 * 1000;
/**
 * VA-02: una recepción ACEPTADA y muda caduca a los 30 min sin un
 * trozo nuevo. Es inactividad, no duración: una transferencia lenta
 * que sigue trayendo trozos puede durar lo que sea. Antes la
 * aceptada no caducaba nunca y sus trozos quedaban en memoria con
 * la app viva.
 */
export const RECEIVE_IDLE_TTL_MS = 30 * 60 * 1000;
/** Cada cuánto corre el barrido de recepciones aceptadas mudas. */
const RECEIVE_SWEEP_MS = 60 * 1000;

class PackShareService {
  private static instance: PackShareService | null = null;
  private sendSessions = new Map<string, PackSendSession>();
  private receiveSessions = new Map<string, PackShareSession>();
  /**
   * Auditoría 2026-10-29: ofertas que el usuario ACEPTÓ. Hasta ahora un
   * contacto emparejado podía empujar trozos de un pack sin que se aceptara
   * la oferta: no se instalaba nada, pero se guardaban en memoria y se
   * verificaban (memoria y batería). Sin aceptación, los trozos se ignoran.
   */
  private acceptedReceives = new Set<string>();
  /** Barrido de recepciones aceptadas mudas (VA-02): armado solo
   * mientras queda alguna aceptada viva. */
  private receiveSweepTimer: ReturnType<typeof setInterval> | null = null;
  private handlers = new Set<PackShareEventHandler>();
  private myPkHex: string | null = null;
  private sendFn: PackShareSendFn | null = null;
  private dataProvider: PackDataProvider | null = null;
  private importer: PackImporter | null = null;
  /** 0.1.55: qué ofertas se enseñan (la app: solo packs del catálogo). */
  private offerFilter: ((adv: PackAdvertisement) => boolean) | null = null;
  /**
   * VA-03: de dónde sale la etiqueta que la pantalla de decisión
   * enseña. El nombre del anuncio lo escribe el emisor y mentía en la
   * única pantalla donde el nombre es la base de la decisión; con
   * resolvedor puesto, la sesión y todos los eventos llevan la
   * etiqueta que él devuelva (la del catálogo en la app), y un null
   * ignora la oferta.
   */
  private offerLabelResolver: ((adv: PackAdvertisement) => string | null) | null = null;
  /**
   * T-13 (M-23): puerta asíncrona de cotejo de huella. El filtro de
   * ofertas es síncrono y no puede leer el store; esta puerta sí. Una
   * oferta que no la pasa queda retenida con su causa (evento
   * `offer_held_unverified`), sin sesión: no se puede aceptar por la
   * puerta de atrás con trozos sueltos.
   */
  private offerGate: ((senderPkHex: string) => Promise<boolean>) | null = null;

  static getInstance(): PackShareService {
    if (!PackShareService.instance) {
      PackShareService.instance = new PackShareService();
    }
    return PackShareService.instance;
  }

  /**
   * ¿Está conectado el servicio (identidad, envío y proveedor de datos)?
   * PACKS-2026-10-10: en la app todavía no se conecta; la UI lo usa para
   * decir la verdad en vez de culpar a la conexión con el peer.
   */
  isReady(): boolean {
    return this.sendFn !== null && this.dataProvider !== null && this.myPkHex !== null;
  }

  /** Configura la identidad local. */
  setLocalIdentity(pkHex: string): void {
    this.myPkHex = pkHex.toLowerCase();
  }

  /** El messenger inyecta la función de envío. */
  setSendFunction(fn: PackShareSendFn): void {
    this.sendFn = fn;
  }

  /** La capa de datos inyecta el proveedor de bytes del pack. */
  setDataProvider(provider: PackDataProvider): void {
    this.dataProvider = provider;
  }

  /** La capa de datos inyecta el importador de packs verificados. */
  setImporter(importer: PackImporter): void {
    this.importer = importer;
  }

  /**
   * 0.1.55: filtro de ofertas entrantes. Una oferta que no pasa no se
   * enseña ni se contesta (como si no hubiera llegado).
   */
  setOfferFilter(filter: ((adv: PackAdvertisement) => boolean) | null): void {
    this.offerFilter = filter;
  }

  /**
   * VA-03: resolvedor de la etiqueta de una oferta entrante, en la
   * forma de los demás inyectores. La app lo alimenta del catálogo;
   * sin él, la sesión lleva el nombre del anuncio (ya validado en
   * forma por isValidAdvertisement).
   */
  setOfferLabelResolver(resolver: ((adv: PackAdvertisement) => string | null) | null): void {
    this.offerLabelResolver = resolver;
  }

  /**
   * T-13 (M-23): puerta de cotejo para ofertas entrantes. La app la
   * cablea con el estado `verified` del contacto. Si la puerta falla,
   * la oferta se retiene (fail-closed): mejor una oferta esperando al
   * cotejo que una instalada sin él.
   */
  setOfferGate(gate: ((senderPkHex: string) => Promise<boolean>) | null): void {
    this.offerGate = gate;
  }

  subscribe(handler: PackShareEventHandler): () => void {
    this.handlers.add(handler);
    return () => {
      this.handlers.delete(handler);
    };
  }

  private emit(event: PackShareEvent): void {
    for (const h of this.handlers) {
      try {
        h(event);
      } catch {
        // Un handler roto no tumba el servicio
      }
    }
  }

  /** Lista todas las transferencias (para la UI). */
  listTransfers(): PackTransferInfo[] {
    const result: PackTransferInfo[] = [];
    for (const s of this.sendSessions.values()) {
      result.push(this.sendSessionToInfo(s));
    }
    for (const [sessionId, s] of this.receiveSessions) {
      result.push(this.receiveSessionToInfo(sessionId, s));
    }
    return result.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  private sendSessionToInfo(s: PackSendSession): PackTransferInfo {
    const stateMap: Record<PackSendSession["state"], PackTransferState> = {
      OFFERED: "offered",
      ACCEPTED: "sending",
      DECLINED: "declined",
      COMPLETE: "complete",
      CANCELLED: "cancelled",
      FAILED: "failed",
    };
    const total = s.chunks.length;
    return {
      sessionId: s.sessionId,
      packId: s.packId,
      packName: s.advertisement.name,
      peerPkHex: s.peerPkHex,
      direction: "send",
      state: stateMap[s.state],
      progress: total === 0 ? 1 : s.acked.size / total,
      sizeBytes: s.advertisement.sizeBytes,
      updatedAt: s.lastActivityAt,
    };
  }

  private receiveSessionToInfo(
    sessionId: string,
    s: PackShareSession
  ): PackTransferInfo {
    const total = s.advertisement.chunkCount;
    const received = s.received.size;
    // Determinar estado por progreso
    let state: PackTransferState = "receiving";
    if (received === 0) state = "offered";
    else if (received === total) state = "complete";
    return {
      sessionId,
      packId: s.packId,
      packName: s.advertisement.name,
      peerPkHex: s.advertisement.senderId,
      direction: "receive",
      state,
      progress: total === 0 ? 1 : received / total,
      sizeBytes: s.advertisement.sizeBytes,
      updatedAt: s.startedAt,
    };
  }

  // ==========================================================================
  // SENDER: iniciar oferta
  // ==========================================================================

  /**
   * Inicia el envío de un pack a un peer.
   * La UI llama a esto después de que el usuario selecciona pack y peer.
   */
  async offerPack(packId: string, peerPkHex: string): Promise<string | null> {
    if (!this.sendFn || !this.dataProvider || !this.myPkHex) return null;

    // Verificar que el peer no está revocado
    if (globalRevocationRegistry.isPeerRevoked(peerPkHex)) return null;

    const packData = await this.dataProvider(packId);
    if (!packData) return null;

    // T-16 (m-01): la parte impredecible del id sale del CSPRNG de la
    // casa (128 bits). Antes salía del generador no criptográfico del
    // lenguaje, en base 36 y recortado a 6 caracteres: unos 31 bits, con
    // la marca de tiempo a la vista. El prefijo y la marca se conservan
    // (los registros y la depuración los usan).
    const sessionId = `ps-${Date.now()}-${toHex(randomNonce(16))}`;

    // Importar createSendSession dinámicamente para evitar ciclos
    const { createSendSession } = await import("./packSharing");
    const session = await createSendSession(
      sessionId,
      packId,
      packData.name,
      packData.description,
      packData.base64Data,
      this.myPkHex,
      peerPkHex
    );
    if (!session) return null;

    this.sendSessions.set(sessionId, session);

    // Enviar OFFER. 0.1.55: si no sale (contacto sin conexión), la sesión
    // no se queda colgada como «oferta enviada»: se borra y se devuelve null.
    try {
      await this.sendFn(peerPkHex, "OFFER", sessionId, {
        advertisement: session.advertisement,
      });
    } catch {
      this.sendSessions.delete(sessionId);
      return null;
    }

    this.emit({ type: "transfer_updated", info: this.sendSessionToInfo(session) });
    return sessionId;
  }

  /**
   * Cancela un envío.
   */
  async cancelSend(sessionId: string): Promise<void> {
    const session = this.sendSessions.get(sessionId);
    if (!session || !this.sendFn) return;
    if (session.state === "COMPLETE" || session.state === "CANCELLED") return;

    session.state = "CANCELLED";
    session.lastActivityAt = Date.now();
    await this.sendFn(session.peerPkHex, "CANCEL", sessionId, {}).catch(() => {});
    this.emit({ type: "transfer_updated", info: this.sendSessionToInfo(session) });
  }

  // ==========================================================================
  // RECEIVER: aceptar/rechazar oferta
  // ==========================================================================

  /**
   * Acepta una oferta recibida. La UI llama a esto cuando el usuario acepta.
   */
  async acceptOffer(sessionId: string): Promise<boolean> {
    // VA-02: barrido oportunista, para no depender del reloj de pared.
    this.expireStaleReceives();
    const session = this.receiveSessions.get(sessionId);
    if (!session || !this.sendFn) return false;

    const senderPkHex = session.advertisement.senderId;
    this.acceptedReceives.add(sessionId);
    // El plazo de inactividad corre desde la aceptación, no desde la oferta.
    session.lastActivityAt = Date.now();
    this.armReceiveSweep();
    await this.sendFn(senderPkHex, "ACCEPT", sessionId, {});
    // El estado cambia a "receiving" cuando llegue el primer chunk
    this.emit({
      type: "transfer_updated",
      info: this.receiveSessionToInfo(sessionId, session),
    });
    return true;
  }

  /**
   * Rechaza una oferta recibida.
   */
  async declineOffer(sessionId: string): Promise<boolean> {
    const session = this.receiveSessions.get(sessionId);
    if (!session || !this.sendFn) return false;

    const senderPkHex = session.advertisement.senderId;
    await this.sendFn(senderPkHex, "DECLINE", sessionId, {}).catch(() => {});
    this.removeReceiveSession(sessionId);
    this.emit({
      type: "offer_declined",
      info: {
        sessionId,
        packId: session.packId,
        packName: session.advertisement.name,
        peerPkHex: senderPkHex,
        direction: "receive",
        state: "declined",
        progress: 0,
        sizeBytes: session.advertisement.sizeBytes,
        updatedAt: Date.now(),
      },
    });
    return true;
  }

  // ==========================================================================
  // ROUTING: punto de entrada desde el messenger
  // ==========================================================================

  async handleEnvelope(env: P2PEnvelope): Promise<void> {
    if (env.type !== "pack_share") return;
    // VA-02: barrido oportunista al entrar cualquier sobre.
    this.expireStaleReceives();

    const payload = env.payload as unknown as PackSharePayload;
    if (!payload || typeof payload.action !== "string") return;

    const { action, sessionId, data } = payload;
    if (!sessionId || !data) return;

    // Verificar que el sender no está revocado (para mensajes entrantes)
    const senderPkHex = env.from.toLowerCase();
    if (globalRevocationRegistry.isPeerRevoked(senderPkHex)) return;

    switch (action) {
      case "OFFER":
        await this.handleOffer(env, sessionId, data);
        break;
      case "ACCEPT":
        await this.handleAccept(sessionId, senderPkHex);
        break;
      case "DECLINE":
        this.handleDecline(sessionId, senderPkHex);
        break;
      case "CHUNK":
        await this.handleChunk(sessionId, senderPkHex, data);
        break;
      case "CHUNK_ACK":
        await this.handleChunkAck(sessionId, data);
        break;
      case "COMPLETE":
        await this.handleComplete(sessionId, senderPkHex);
        break;
      case "CANCEL":
        this.handleCancel(sessionId, senderPkHex);
        break;
      default:
        // Acción desconocida: se ignora (fail-closed)
        break;
    }
  }

  private async handleOffer(
    env: P2PEnvelope,
    sessionId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    const adv = data.advertisement as PackAdvertisement;
    if (!isValidAdvertisement(adv)) return; // Malformado: se ignora

    // Verificar que el senderId del advertisement coincide con el remitente
    if (adv.senderId.toLowerCase() !== env.from.toLowerCase()) return;

    // No aceptar ofertas duplicadas
    if (this.receiveSessions.has(sessionId)) return;

    // Lecciones de Briar (ETH 2023: un contacto tumbaba la app de todos sus
    // contactos; cuota por contacto propuesta para Mailbox): las ofertas sin
    // aceptar caducan y cada contacto tiene un máximo de ofertas pendientes.
    this.expireUnacceptedOffers();
    const sender = adv.senderId.toLowerCase();
    let pendingFromSender = 0;
    let pendingTotal = 0;
    for (const [id, s] of this.receiveSessions) {
      if (this.acceptedReceives.has(id)) continue;
      pendingTotal++;
      if (s.advertisement.senderId.toLowerCase() === sender) pendingFromSender++;
    }
    if (pendingFromSender >= MAX_PENDING_OFFERS_PER_PEER || pendingTotal >= MAX_PENDING_OFFERS_TOTAL) return;

    // 0.1.55: solo las ofertas que la app sabe instalar.
    if (this.offerFilter) {
      let ok = false;
      try {
        ok = this.offerFilter(adv);
      } catch {
        ok = false;
      }
      if (!ok) return;
    }

    // VA-03: la etiqueta se resuelve aquí, antes de la puerta, para
    // que TODOS los eventos de esta oferta (también el de retenida)
    // salgan ya con la etiqueta y ninguno con el nombre del anuncio.
    // Resolvedor puesto y etiqueta null: la oferta se ignora.
    let advForSession = adv;
    if (this.offerLabelResolver) {
      let label: string | null = null;
      try {
        label = this.offerLabelResolver(adv);
      } catch {
        label = null;
      }
      if (label === null) return;
      advForSession = { ...adv, name: label };
    }

    // T-13 (M-23): la huella del remitente debe estar comparada antes de
    // que su oferta se enseñe como recibida. Retenida con su causa, sin
    // sesión: quien la mande otra vez tras el cotejo entrará normal.
    if (this.offerGate) {
      let allowed = false;
      try {
        allowed = await this.offerGate(adv.senderId);
      } catch {
        allowed = false;
      }
      if (!allowed) {
        this.emit({
          type: "offer_held_unverified",
          senderPkHex: adv.senderId.toLowerCase(),
          packName: advForSession.name,
        });
        return;
      }
    }

    const session = createReceiveSession(advForSession, this.myPkHex ?? "");
    this.receiveSessions.set(sessionId, session);

    this.emit({
      type: "offer_received",
      info: this.receiveSessionToInfo(sessionId, session),
      advertisement: advForSession,
    });
  }

  private async handleAccept(
    sessionId: string,
    senderPkHex: string
  ): Promise<void> {
    const session = this.sendSessions.get(sessionId);
    if (!session) return;
    if (session.state !== "OFFERED") return; // Solo se acepta una oferta pendiente
    if (session.peerPkHex !== senderPkHex) return; // Solo el peer destinatario

    session.state = "ACCEPTED";
    session.lastActivityAt = Date.now();
    this.emit({ type: "transfer_updated", info: this.sendSessionToInfo(session) });

    // Empezar a enviar chunks
    await this.sendNextChunks(sessionId);
  }

  private handleDecline(sessionId: string, senderPkHex: string): void {
    const session = this.sendSessions.get(sessionId);
    if (!session) return;
    if (session.state !== "OFFERED") return;
    // T-16 (m-01): misma ligadura que ACCEPT. Solo el destinatario de la
    // oferta puede declinarla; un DECLINE de otro contacto se ignora.
    if (session.peerPkHex !== senderPkHex) return;

    session.state = "DECLINED";
    session.lastActivityAt = Date.now();
    this.emit({ type: "transfer_updated", info: this.sendSessionToInfo(session) });
  }

  private async handleChunk(
    sessionId: string,
    senderPkHex: string,
    data: Record<string, unknown>
  ): Promise<void> {
    const session = this.receiveSessions.get(sessionId);
    if (!session || !this.sendFn) return;

    // Verificar que el chunk viene del sender correcto
    if (session.advertisement.senderId.toLowerCase() !== senderPkHex) return;
    // Sin aceptación del usuario no se guarda nada.
    if (!this.acceptedReceives.has(sessionId)) return;

    const chunk = data.chunk;
    // Auditoría 2026-12-15 (MS5): índice, total, base64 y longitud exacta
    // contra el anuncio. El contenido se verifica al final con el hash del
    // pack entero (handleComplete), no trozo a trozo.
    if (!isValidChunk(chunk, session.advertisement)) return;

    // addChunk rechaza los índices repetidos (no se sobrescribe nada).
    const complete = await addChunk(session, chunk);
    // Solo se confirma un índice que de verdad está guardado (un repetido
    // se vuelve a confirmar por si se perdió el primer acuse).
    if (!session.received.has(chunk.index)) return;

    // Enviar ACK
    await this.sendFn(senderPkHex, "CHUNK_ACK", sessionId, {
      index: chunk.index,
    }).catch(() => {});

    this.emit({
      type: "transfer_updated",
      info: this.receiveSessionToInfo(sessionId, session),
    });

    if (complete) {
      // Todos los chunks recibidos, esperar COMPLETE para verificar
      // (la verificación final se hace en handleComplete)
    }
  }

  private async handleChunkAck(
    sessionId: string,
    data: Record<string, unknown>
  ): Promise<void> {
    const session = this.sendSessions.get(sessionId);
    if (!session) return;
    if (session.state !== "ACCEPTED") return;

    const index = data.index as number;
    if (typeof index !== "number") return;

    const allAcked = markChunkAcked(session, index);
    this.emit({ type: "transfer_updated", info: this.sendSessionToInfo(session) });

    if (allAcked) {
      // Todos confirmados: enviar COMPLETE
      if (this.sendFn) {
        await this.sendFn(session.peerPkHex, "COMPLETE", sessionId, {}).catch(() => {});
      }
      session.state = "COMPLETE";
      session.lastActivityAt = Date.now();
      this.emit({ type: "transfer_complete", info: this.sendSessionToInfo(session) });
    } else {
      // Enviar el siguiente chunk
      await this.sendNextChunks(sessionId);
    }
  }

  private async handleComplete(
    sessionId: string,
    senderPkHex: string
  ): Promise<void> {
    const session = this.receiveSessions.get(sessionId);
    if (!session) return;
    if (session.advertisement.senderId.toLowerCase() !== senderPkHex) return;
    if (!this.acceptedReceives.has(sessionId)) return;

    // Reensamblar y verificar SHA-256
    const chunks = Array.from(session.received.values());
    const reassembled = reassembleChunks(chunks);
    if (!reassembled) {
      this.failReceive(sessionId, session, "Chunks incompletos o desordenados");
      return;
    }

    const actualHash = await hashPackData(reassembled);
    if (actualHash !== session.advertisement.hash.toLowerCase()) {
      this.failReceive(sessionId, session, "Hash mismatch: integridad comprometida");
      return;
    }

    // ¡Integridad verificada! Importar el pack.
    // 0.1.55: sin importador NO se anuncia «completado»: antes se decía que
    // el pack había llegado aunque no se guardaba en ninguna parte.
    if (!this.importer) {
      this.failReceive(sessionId, session, "Error al importar el pack");
      return;
    }
    let imported = false;
    try {
      imported = await this.importer(session.packId, session.advertisement.name, reassembled);
    } catch {
      imported = false;
    }
    if (!imported) {
      this.failReceive(sessionId, session, "Error al importar el pack");
      return;
    }

    // Éxito: limpiar la sesión y notificar
    const info = this.receiveSessionToInfo(sessionId, session);
    info.state = "complete";
    info.progress = 1;
    info.updatedAt = Date.now();
    this.removeReceiveSession(sessionId);
    this.emit({ type: "transfer_complete", info });
  }

  private handleCancel(sessionId: string, senderPkHex: string): void {
    // Puede ser sender o receiver, pero T-16 (m-01): solo una de las dos
    // partes de la sesión. En una sesión de envío manda el destinatario
    // de la oferta; en una de recepción, su emisor. Un CANCEL de otro
    // contacto se ignora (antes cancelaba transferencias ajenas).
    const sendSession = this.sendSessions.get(sessionId);
    if (sendSession) {
      if (sendSession.peerPkHex !== senderPkHex) return;
      sendSession.state = "CANCELLED";
      sendSession.lastActivityAt = Date.now();
      this.emit({ type: "transfer_updated", info: this.sendSessionToInfo(sendSession) });
      return;
    }
    const recvSession = this.receiveSessions.get(sessionId);
    if (recvSession) {
      if (recvSession.advertisement.senderId.toLowerCase() !== senderPkHex) return;
      const info = this.receiveSessionToInfo(sessionId, recvSession);
      info.state = "cancelled";
      info.updatedAt = Date.now();
      this.removeReceiveSession(sessionId);
      this.emit({ type: "transfer_updated", info });
    }
  }

  private failReceive(
    sessionId: string,
    session: PackShareSession,
    error: string
  ): void {
    const info = this.receiveSessionToInfo(sessionId, session);
    info.state = "failed";
    info.error = error;
    info.updatedAt = Date.now();
    this.removeReceiveSession(sessionId);
    this.emit({ type: "transfer_failed", info, error });
  }

  /**
   * VA-02: ÚNICO sitio donde una sesión de recepción sale del mapa.
   * Su id sale también de acceptedReceives, siempre: failReceive, el
   * éxito de handleComplete y la rama de recepción de handleCancel
   * dejaban el marcador puesto, y un emisor que re-ofertaba con el
   * MISMO id heredaba la aceptación vieja (entraban trozos de una
   * oferta nunca aceptada: el daño que la guarda del 2026-10-29
   * nació para impedir). declineOffer ya lo hacía; ahora es el
   * patrón de todos los caminos.
   */
  private removeReceiveSession(sessionId: string): void {
    this.receiveSessions.delete(sessionId);
    this.acceptedReceives.delete(sessionId);
    if (this.acceptedReceives.size === 0) this.disarmReceiveSweep();
  }

  /**
   * VA-02: falla las recepciones aceptadas que llevan más de
   * RECEIVE_IDLE_TTL_MS sin un trozo nuevo. Corre por temporizador
   * mientras haya aceptadas y, oportunista, al principio de
   * handleEnvelope y de acceptOffer.
   */
  private expireStaleReceives(now = Date.now()): void {
    const stale: Array<[string, PackShareSession]> = [];
    for (const [id, s] of this.receiveSessions) {
      if (this.acceptedReceives.has(id) && now - s.lastActivityAt > RECEIVE_IDLE_TTL_MS) {
        stale.push([id, s]);
      }
    }
    for (const [id, s] of stale) {
      this.failReceive(id, s, "Timeout: sin actividad del emisor");
    }
  }

  private armReceiveSweep(): void {
    if (this.receiveSweepTimer !== null) return;
    this.receiveSweepTimer = setInterval(() => this.expireStaleReceives(), RECEIVE_SWEEP_MS);
    // En Node el temporizador no debe sujetar el proceso; en RN no
    // hay unref y el ?. lo deja en paz.
    (this.receiveSweepTimer as unknown as { unref?: () => void }).unref?.();
  }

  private disarmReceiveSweep(): void {
    if (this.receiveSweepTimer === null) return;
    clearInterval(this.receiveSweepTimer);
    this.receiveSweepTimer = null;
  }

  /**
   * Envía los siguientes chunks pendientes.
   * Por simplicidad, envía de uno en uno esperando ACK (stop-and-wait).
   * Esto es más lento pero más robusto y simple de razonar.
   */
  private async sendNextChunks(sessionId: string): Promise<void> {
    const session = this.sendSessions.get(sessionId);
    if (!session || !this.sendFn) return;
    if (session.state !== "ACCEPTED") return;

    // Verificar timeout
    if (isSendSessionTimedOut(session)) {
      session.state = "FAILED";
      this.emit({
        type: "transfer_failed",
        info: this.sendSessionToInfo(session),
        error: "Timeout: sin actividad del receiver",
      });
      return;
    }

    const chunk = nextChunkToSend(session);
    if (!chunk) return; // Todos enviados, esperando ACKs

    await this.sendFn(session.peerPkHex, "CHUNK", sessionId, {
      chunk,
    }).catch(() => {
      // Error de envío: se reintentará cuando llegue el próximo ACK
      // o cuando la UI reintente manualmente
    });
  }

  /** Borra las ofertas que nadie aceptó en OFFER_TTL_MS. */
  private expireUnacceptedOffers(now = Date.now()): void {
    for (const [id, s] of this.receiveSessions) {
      if (!this.acceptedReceives.has(id) && now - s.startedAt > OFFER_TTL_MS) {
        this.removeReceiveSession(id);
      }
    }
  }

  /** Limpia sesiones en estado terminal (para la UI). */
  pruneTerminal(): void {
    const oneHour = 3600000;
    const now = Date.now();
    for (const [id, s] of this.sendSessions) {
      if ((s.state === "COMPLETE" || s.state === "CANCELLED" || s.state === "FAILED" || s.state === "DECLINED") &&
          now - s.lastActivityAt > oneHour) {
        this.sendSessions.delete(id);
      }
    }
    // Las sesiones de recepción se limpian al completarse/fallir
  }

  /** Para tests: acceso a las sesiones. */
  _getSendSession(sessionId: string): PackSendSession | undefined {
    return this.sendSessions.get(sessionId);
  }

  _getReceiveSession(sessionId: string): PackShareSession | undefined {
    return this.receiveSessions.get(sessionId);
  }

  /** Para tests: limpiar todo el estado. */
  _reset(): void {
    this.disarmReceiveSweep();
    this.sendSessions.clear();
    this.receiveSessions.clear();
    this.acceptedReceives.clear();
    this.myPkHex = null;
    this.sendFn = null;
    this.dataProvider = null;
    this.importer = null;
    this.offerFilter = null;
    this.offerGate = null;
    this.offerLabelResolver = null;
  }
}

export const packShareService = PackShareService.getInstance();
