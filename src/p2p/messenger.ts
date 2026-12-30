/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * messenger.ts — NIDO P2P: API de alto nivel (Fase E).
 *
 * - ensureIdentity(): crea o recupera la identidad del dispositivo.
 * - pairWith(qr): empareja un contacto escaneando su QR.
 * - sendChat(contactName, text): encola (y envía si hay transporte).
 * - establishSession(...): tras el handshake del transporte.
 * - handleFrame(...): procesa frames entrantes → bandeja de entrada.
 *
 * Regla NIDO-a-NIDO: los `agent_task` entrantes NUNCA se auto-ejecutan;
 * se guardan para que el usuario los apruebe explícitamente.
 */

import { isFeatureEnabled } from "../config/featureFlags";
import { p2pTermsAccepted } from "./termsGate";
import {
  fingerprint,
  fromHex,
  generateEphemeral,
  generateIdentity,
  toHex,
} from "./crypto";
import { decodePairingPayload, encodePairingPayload, isSafeContactName } from "./pairing";
import { NO_CHAIN, type ChainKeys } from "./ratchet";
import { newPqAuth, type PqIdentity } from "./pqIdentity";
import * as relay from "./relay/relayService";
import {
  deriveAckSessionTag,
  FrameReassembler,
  P2PEnvelope,
  P2PMessageType,
  P2PSession,
  makeEnvelope,
  MAX_WIRE_ID_CHARS,
  V5_HOLD_MS,
  type AgentTaskPayload,
  type DeliveryAckPayload,
} from "./protocol";
import {
  archiveAndClearP2PIdentity,
  clearRepairIntent,
  commitRepair,
  deleteContact,
  setContactVerified,
  resolveContactByName,
  failAllOutbox,
  findContactByPk,
  findContactRowAny,
  getDeliveryAckLogEntry,
  getIdentity,
  getLateAckRecord,
  getLiveSuccessorPk,
  getOutboundMessage,
  getOutbox,
  getSentOutbox,
  getSigningKeypair,
  getPqIdentity,
  getContactPqPin,
  loadPqPins,
  getUnreadInbox,
  incrementAckAttempts,
  listContacts,
  markMessageStatus,
  markOutboundDelivered,
  markOutboundFailed,
  markOutboundSent,
  messageExists,
  pruneDeliveryAckLog,
  recordLateAck,
  recoverSentOutboxToQueued,
  resetOutboundForRetry,
  runP2PBootRepair,
  saveIdentity,
  saveInboundMessageWithAckLog,
  getContactDisappear,
  getContactDisappearSec,
  setContactDisappearSec,
  adoptContactDisappear,
  getPendingDisappear,
  setContactV5Capable,
  isContactV5Capable,
  loadV5Chains,
  saveV5Chains,
  hasV5ChainAlert,
  clearPendingDisappear,
  deleteExpiredMessages,
  purgeExpiredIfDue,
  startOutgoingTimer,
  startIncomingTimers,
  isValidDisappearSec,
  saveMessage,
  isContactBlocked,
  StaleReplaceConflictError,
  type N6FailureReason,
  type P2PContact,
  type P2PIdentityArchiveRecord,
  type P2PStoredMessage,
} from "./store";
import { DEFAULT_P2P_NAME, LEGACY_IDENTITY_NAME } from "./defaultNames";
import { normalizeContactName } from "./contactName";
import { LoopbackTransport, type P2PTransport, type P2PTransportEvents, type P2PPeerInfo } from "./transport";
import { createPlatformTransport } from "./nativeTransport";
import { inboundQuota } from "./inboundQuota";
import nacl from "tweetnacl";

/**
 * N6 — constantes temporales del protocolo de ACK.
 *
 * **PROVISIONAL** (owner gate): no están congeladas; las pruebas físicas
 * sobre enlaces Bluetooth reales deben decidirlas. ACK_TIMEOUT_MS es el
 * tiempo de espera por intento; ACK_MAX_ATTEMPTS, el presupuesto de
 * TIMEOUTS (no de envíos): el envío inicial no consume presupuesto; cada
 * timeout con sesión viva incrementa `ack_attempts` y reintenta mientras
 * `ack_attempts <= ACK_MAX_ATTEMPTS`; el timeout que lo llevaría a
 * `ACK_MAX_ATTEMPTS + 1` es terminal → `failed(timeout)` (packet §4.2:
 * "on timeout … Increment ack_attempts … when ack_attempts >
 * ACK_MAX_ATTEMPTS"). Con el valor 3: 1 envío inicial + hasta 3 reintentos
 * = 4 transmisiones como máximo, 4 timeouts observados;
 * DEDUP_RETENTION_DAYS, el horizonte contractual de dedup (dentro del
 * horizonte, un retry manual reusa el mismo message_id; más allá, es un
 * envío nuevo con id fresco — §7).
 */
export const ACK_TIMEOUT_MS = 30_000;
export const ACK_MAX_ATTEMPTS = 3;
export const DEDUP_RETENTION_DAYS = 90;
/**
 * 0.1.145 (conexión fantasma): cada cuánto se manda el latido a los
 * contactos con ruta abierta, y cuánto silencio de un contacto que SÍ manda
 * latidos se tolera antes de cerrar su ruta. Sin latido, un contacto que se
 * iba de la red sin cerrar el socket (Wi-Fi apagada, fuera de cobertura)
 * seguía «conectado» hasta que un envío fallaba, a veces muchos minutos
 * después. Con un contacto de una versión anterior (no manda latidos) no se
 * corta nada: su silencio no prueba que se haya ido.
 */
export const HEARTBEAT_INTERVAL_MS = 45_000;
export const HEARTBEAT_DEAD_MS = 150_000;

/** T-13 (m-55): ventana de la cuota de avisos entrantes (un aviso por par). */
let incomingSignalWindowMs = 30_000;

/** Solo para tests: ajusta la ventana de la cuota de avisos entrantes. */
export function setIncomingSignalWindowForTests(ms: number): void {
  incomingSignalWindowMs = ms;
}

/**
 * N6 §3.2 — tipos de envelope con semántica ACK: el receptor solo emite
 * ACK después del commit de persistencia, y el emisor solo alcanza
 * "delivered" con un ACK validado.
 */
/** Lo que ocupa una fila además del texto (ids, claves, índices), a ojo por arriba. */
const ROW_OVERHEAD_BYTES = 256;
/** Tope del texto de una tarea entrante; el chat tiene el suyo (4.000). */
export const MAX_TASK_TEXT_CHARS = 16_000;

const N6_ACK_TYPES: ReadonlySet<string> = new Set(["chat", "agent_task"]);

/**
 * N6 §3.2: validación de forma EXACTA del payload de un delivery_ack.
 * Sin claves extra, sin tipos laxos: cualquier desviación se rechaza.
 * Exportado para tests; el path de producción lo usa processDeliveryAck.
 */
export function isValidAckPayload(p: unknown): p is DeliveryAckPayload {
  if (typeof p !== "object" || p === null) return false;
  const q = p as Record<string, unknown>;
  // Forma EXACTA: ni una clave de más ni de menos (D3/cross-session replay).
  const keys = Object.keys(q).sort();
  if (keys.length !== 5 || keys.join(",") !== "attest,for_id,for_type,persisted_at,session_tag") {
    return false;
  }
  return (
    typeof q.for_id === "string" && q.for_id.length > 0 &&
    typeof q.for_type === "string" && N6_ACK_TYPES.has(q.for_type) &&
    typeof q.persisted_at === "number" && Number.isFinite(q.persisted_at) && q.persisted_at >= 0 &&
    typeof q.session_tag === "string" && /^[0-9a-f]{128}$/.test(q.session_tag) &&
    q.attest === "persisted"
  );
}

/**
 * Textos visibles de errores de sendChat (M-4), localizados vía i18n
 * (inglés primero). Si la resolución falla se usa el inglés como respaldo
 * para no mostrar nunca una clave cruda. Patrón: lazy-require, nunca
 * import de nivel superior (ver downloadErrors.ts).
 */
const EN_P2P_FALLBACK: Record<string, string> = {
  "p2p.sendChatEmpty": "The message is empty.",
  "p2p.sendChatTooLong": "Message too long (max 4000 characters).",
  "p2p.sendChatContactNotFound":
    "You have no NIDO contact named “{{name}}”. Pair first by scanning their QR code.",
  "p2p.sendChatContactAmbiguous":
    "There are {{count}} NIDO contacts named “{{name}}”. I don't know which one you mean; choose one:\n{{options}}",
  "p2p.sendChatBlocked":
    "You blocked {{name}}: nothing can be sent to them. Unblock them in their contact if you want to write to them.",
  "p2p.termsRequired":
    "Before using NIDO messages, accept its terms in the NIDO tab.",
};
function p2pT(key: string, vars?: Record<string, string>): string {
  let s: string | undefined;
  try {
    const i18n = require("../i18n").default as {
      t(k: string, o?: unknown): string;
    };
    const r = i18n.t(key, vars);
    if (r && r !== key) s = r;
  } catch {
    // respaldo en inglés
  }
  s = s ?? EN_P2P_FALLBACK[key] ?? key;
  for (const [k, v] of Object.entries(vars ?? {})) s = s.split(`{{${k}}}`).join(v);
  return s;
}

/**
 * ID de mensaje (UUID v4). Usa nacl.randomBytes — CSPRNG respaldado por el
 * PRNG seguro instalado en T-009 — y NO Math.random: los IDs alimentan el
 * anti-replay (seenIds por sesión + dedup persistente), así que IDs
 * predecibles o con colisiones entre reinicios harían que mensajes
 * legítimos se descartaran en silencio.
 */
function newId(): string {
  const b = nacl.randomBytes(16);
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return (
    `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-` +
    `${h.slice(16, 20)}-${h.slice(20, 32)}`
  );
}

/**
 * UNIT B (R2): elección explícita de desambiguación en el emparejamiento.
 * Mismo nombre ≠ misma identidad: cuando el QR escaneado colisiona en
 * nombre normalizado con un contacto VIVO de otra pk, el usuario DEBE
 * elegir. Sin elección explícita, pairWith falla cerrado (nunca "Replace").
 */
export type PairDisambiguation = "replace" | "different_person" | "cancel";

export interface PairWithOptions {
  /** Elección de desambiguación (requerida si hay colisión de nombre). */
  disambiguation?: PairDisambiguation;
  /** Requerido con "different_person": nombre único para el contacto nuevo. */
  newName?: string;
  /**
   * UNIT B concurrency closure: pks viejas EXACTAS que la ceremonia mostró
   * y el usuario confirmó retirar con "replace". Fija el supersede-set por
   * PK, no por nombre. Cada una debe seguir viva al confirmar; si alguna
   * ya murió, falla cerrado (StaleReplaceConflictError). Sin este campo,
   * el conjunto se deriva de la colisión viva actual (compatibilidad).
   */
  replaceTargets?: string[];
}

/**
 * UNIT B (R2): se lanzó porque el QR colisiona en nombre con otro
 * contacto vivo y no se dio una elección explícita de desambiguación.
 * Fail-closed: nada se escribió. El path del agente lo traduce a
 * "cancelled" (default = cancel, nunca "Replace").
 */
/**
 * CRYPTO-AUDIT-2026-10-11: el QR escaneado trae la identidad de un contacto
 * que YA tienes, pero con otra clave de firma. Antes se sobrescribía en
 * silencio, y como la huella mostrada (solo identidad) era la misma, un QR
 * alterado convertía al atacante en ese contacto. Ahora no se escribe nada:
 * para aceptar una clave nueva hay que borrar el contacto y emparejar de
 * nuevo, verificando la huella en persona.
 */
/**
 * 0.1.49: el QR (escaneado en persona, auténtico) dice qué sabe hacer el otro
 * NIDO. Así desde la PRIMERA conexión se llama con saludo sellado y se exige
 * el CONFIRM v2, sin una primera conexión que un atacante pudiera degradar.
 * Best-effort: si falla, se aprende igual en la primera conexión.
 */
async function applyPairingCapabilities(payload: { pk: string; caps?: string[] }): Promise<void> {
  const caps = payload.caps ?? [];
  try {
    const store = await import("./store");
    if (caps.includes("c4")) await store.setContactV4Capable(payload.pk, true);
    if (caps.includes("cf2")) await store.setContactConfirmV2(payload.pk);
    // T-12 (M-26): el QR también acredita v5 desde el nacimiento del
    // contacto. sessionV5Warning funciona desde la primera conexión: si
    // el contacto consta v5-capable y la sesión sigue en clásico pasado
    // el margen, el aviso de posible degradación puede saltar ya.
    // Cobertura honesta: solo cuando un 0.1.99 escanea el QR de un 0.1.99.
    if (caps.includes("r5")) await store.setContactV5Capable(payload.pk, true);
  } catch {
    /* best-effort */
  }
}

export class PairingKeyChangedError extends Error {
  readonly code = "NIDO_PAIR_KEY_CHANGED";
  readonly contactName: string;
  constructor(contactName: string) {
    super(
      `La clave de seguridad de «${contactName}» cambió. Si no lo esperabas, NO continúes: ` +
        "alguien podría estar haciéndose pasar por tu contacto. Si sabes que reinstaló NIDO, " +
        "bórralo de tus contactos y empareja de nuevo verificando la huella en persona. No se guardó nada.",
    );
    this.name = "PairingKeyChangedError";
    this.contactName = contactName;
  }
}

export class PairingDisambiguationRequiredError extends Error {
  readonly code = "NIDO_PAIR_DISAMBIGUATION_REQUIRED";
  readonly candidates: P2PContact[];
  constructor(candidates: P2PContact[]) {
    super(
      "Pairing ambiguous: the scanned code collides by name with " +
        `${candidates.length} live contact(s) with a different identity. ` +
        "An explicit disambiguation choice (replace | different_person | cancel) is required; " +
        "defaulting to cancel; nothing was written.",
    );
    this.name = "PairingDisambiguationRequiredError";
    this.candidates = candidates;
  }
}

/**
 * UNIT B (§7): por qué el reintento fue rechazado.
 * - peer_superseded: la identidad destino murió por Replace explícito; el
 *   mensaje solo puede reenviarse como nuevo envío a la identidad viva
 *   (resendToSupersedingIdentity), nunca revivir el mensaje viejo.
 * - orphaned_destination: la causa real se desconoce (R3); reintentar
 *   podría enviar a una identidad equivocada.
 * - user_cancelled: la cancelación es terminal para la intención; solo un
 *   gesto explícito NUEVO del usuario puede reenviar (y siempre con
 *   message_id fresco, R4).
 */
export type RetryRefusalKind = "peer_superseded" | "orphaned_destination" | "user_cancelled";

export type RetryOutcome =
  | { id: string; freshId: boolean }
  | { refused: RetryRefusalKind; supersededBy?: string | null };


export class NidoMessenger {
  private transport: P2PTransport;
  private sessions = new Map<string, P2PSession>();
  /**
   * N6: timers de espera de ACK por message_id saliente. Un timer vivo
   * significa "esperando confirmación del peer"; al expirar se reintenta
   * (mismo message_id, envelope id fresco) o se marca failed(timeout).
   * `lastAttemptAt` guarda el epoch ms del último intento (para reanudar
   * la espera tras una desconexión sin consumir presupuesto).
   */
  private ackTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private lastAttemptAt = new Map<string, number>();
  /**
   * N6 §4.4: la recuperación del outbox tras reinicio (sent→queued) corre
   * una sola vez por instancia, al activar el enlace.
   */
  private linkRecovered = false;
  /**
   * Sesiones CANDIDATAS (H-8): un handshake nuevo NO sustituye la sesión viva
   * hasta que el peer demuestre liveness con un frame válido bajo la clave
   * de la candidata. Así, un HELLO repetido por un atacante (o un handshake
   * a medias) jamás desaloja una sesión viva: la candidata solo se
   * promociona en `handleFrame` tras una autenticación exitosa.
   */
  private pendingSessions = new Map<string, P2PSession>();
  private reassemblers = new Map<string, FrameReassembler>();
  private myPk: Uint8Array | null = null;
  /** 0.1.145: último frame válido recibido de cada contacto (epoch ms). */
  private lastInboundAt = new Map<string, number>();
  /** 0.1.145: contactos que ya mandaron algún latido en esta conexión. */
  private peerSendsHeartbeat = new Set<string>();
  /**
   * Cadena v5 por contacto, en memoria porque el handshake no puede esperar a
   * la base. null hasta cargarla: sin saber qué había no se acusa a nadie.
   */
  private v5Chains: Map<string, ChainKeys> | null = null;
  /** Identidad poscuántica propia (ver pqIdentity.ts). En memoria: el saludo es síncrono. */
  private pqSelf: PqIdentity | null = null;
  /** Huellas poscuánticas de los QR de los contactos. */
  private pqPins: Map<string, string> | null = null;
  /** Contactos cuya última conexión no pudo probar la clave de su QR. */
  private pqFailed = new Set<string>();
  /** Sesiones cortadas por seguir en clásico con quien tiene v5 (una vez cada una). */
  private v5Dropped = new WeakSet<P2PSession>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  /**
   * R6 (wipe-terminal): una vez destruida (Clear All Data), la instancia no
   * puede seguir operando: ni descifrar/procesar frames, ni enviar, ni
   * reanudar sesiones. El uso legítimo posterior requiere una instancia
   * nueva (ver invalidateSharedNidoMessenger).
   */
  private destroyed = false;

  constructor(transport?: P2PTransport) {
    // En producción: el mejor transporte disponible (Bluetooth nativo si el
    // módulo está compilado; si no, stub que falla explícito). En tests/UI:
    // se inyecta LoopbackTransport.
    this.transport = transport ?? createPlatformTransport();
  }

  private assertLive(): void {
    if (this.destroyed) {
      throw new Error(
        "NidoMessenger invalidado por Clear All Data: se requiere una instancia nueva."
      );
    }
  }

  /**
   * Invalidación terminal (la llama appReset durante Clear All Data):
   * 1. marca la instancia como destruida PRIMERO (síncrono): desde aquí
   *    ningún método puede seguir operando como si la identidad existiera;
   * 2. detiene el transporte (discovery/servidor) best-effort: ningún frame
   *    nuevo debe entrar;
   * 3. B/F4: termina el lado nativo (sockets RFCOMM + servidor) best-effort
   *    vía `transport.shutdownNative?.()`. Orden: primero stopDiscovery()
   *    (desuscribe listeners, rechaza HELLOs pendientes, limpia rutas) y
   *    DESPUÉS el apagado nativo, para que los eventos onDisconnected que
   *    emite el nativo al cerrar caigan sobre un emitter ya desuscrito.
   *    Si el nativo lanza, el resultado nativo es DESCONOCIDO pero la
   *    invalidación en memoria ya es efectiva: el wipe sigue fail-closed y
   *    la recuperación es una instancia fresca (post-wipe siempre se crea
   *    una nueva). stopLink() NO invoca este paso: es un apagado temporal.
   * 4. descarta sesiones cifradas vivas, candidatas, reensambladores y la
   *    identidad en memoria: la sesión criptográfica anterior no sobrevive
   *    en memoria.
   *
   * Invariante B/F4: destruir el P2P termina las conexiones RFCOMM nativas
   * además del estado JS de rutas/sesiones y del discovery/servidor.
   *
   * Después de esto, un frame entrante se descarta (los métodos públicos
   * fallan explícito vía assertLive; el callback del transporte lo traga y
   * el frame se pierde, fail closed).
   */
  async destroy(): Promise<void> {
    this.destroyed = true;
    // N6: ningún timer de ACK puede sobrevivir a la invalidación.
    for (const t of this.ackTimers.values()) clearTimeout(t);
    this.ackTimers.clear();
    this.lastAttemptAt.clear();
    for (const t of this.holdTimers.values()) clearTimeout(t);
    this.holdTimers.clear();
    this.stopHeartbeat();
    try {
      await this.transport.stopDiscovery();
    } catch {
      /* best-effort: la invalidación en memoria ya es efectiva */
    }
    try {
      await this.transport.shutdownNative?.();
    } catch {
      /* best-effort: ver paso 3 — el wipe sigue fail-closed */
    }
    this.sessions.clear();
    this.pendingSessions.clear();
    this.reassemblers.clear();
    this.myPk = null;
  }

  /**
   * Cierre Play (tanda 2), auditoría de Claude: la puerta de términos del
   * relevo vivía solo en la pantalla NIDO, y el asistente podía emparejar
   * (nido_pair) y enviar (nido_send_message) desde el chat sin haberla
   * aceptado. Ahora la exige el propio mensajero en cada entrada que
   * empareja, conecta o envía. Una lectura de ajustes que falla cuenta
   * como NO aceptada (fail-closed, como la tarjeta).
   */
  private async assertTermsAccepted(): Promise<void> {
    // La respuesta la da termsGate.ts (ajustes reales; en pruebas, la que
    // fije vitest.setup.mts con setP2pTermsGateForTests).
    if (!(await p2pTermsAccepted())) throw new Error(p2pT("p2p.termsRequired"));
  }

  /**
   * Activa el enlace P2P: servidor RFCOMM + discovery + handshake automático.
   * La UI lo llama una vez al entrar a la pantalla NIDO; `stopLink` al salir.
   */
  async startLink(events?: Omit<P2PTransportEvents, "onHandshakeComplete" | "onFrame">): Promise<void> {
    this.assertLive();
    await this.assertTermsAccepted();
    await this.ensureIdentity();
    // Post-await: el messenger pudo ser destruido mientras se resolvía la
    // identidad; no arrancar discovery sobre una instancia muerta.
    this.assertLive();
    // UNIT B (§6): boot repair ANTES de recoverOutbox. Si un re-pair murió
    // entre el commit y los efectos in-memory (o hay filas huérfanas de un
    // crash anterior), el repair falla las filas stranded como
    // peer_superseded/orphaned_destination PRIMERO: recoverOutbox jamás
    // puede revivir una fila failed, así que el orden garantiza que las
    // huérfanas no resuciten como 'queued'.
    if (!this.linkRecovered) {
      this.linkRecovered = true;
      await runP2PBootRepair();
      this.assertLive();
      await this.recoverOutbox();
      this.assertLive();
    }
    try {
      this.v5Chains ??= await loadV5Chains();
    } catch {
      /* sin cadena se conecta como antes; se reintenta al volver a activar el enlace */
    }
    // Sin try: sin saber qué contactos exigen la prueba, activar el enlace
    // sería conectar con ellos sin pedirla.
    this.pqPins ??= await loadPqPins();
    this.pqSelf ??= await getPqIdentity();
    this.assertLive();
    await this.transport.startDiscovery({
      onPeerFound: events?.onPeerFound,
      onPeerLost: (pkHex) => {
        this.handleDisconnect(pkHex);
        events?.onPeerLost?.(pkHex);
      },
      onHandshakeComplete: (peerPkHex, myEphSecret, theirEphPk, myNonce, theirNonce, confirmV2) => {
        void this.completeHandshake(peerPkHex, myEphSecret, theirEphPk, myNonce, theirNonce, confirmV2).catch(() => {});
      },
      onFrame: (peerPkHex, frame) => {
        void this.handleFrame(peerPkHex, frame).catch(() => {});
      },
      onError: events?.onError,
      onInfo: events?.onInfo,
    });
    this.startHeartbeat();
  }

  /** Detiene discovery y servidor. */
  async stopLink(): Promise<void> {
    this.stopHeartbeat();
    await this.transport.stopDiscovery();
  }

  /* ---------- Latido (0.1.145, conexión fantasma) ---------- */

  private startHeartbeat(): void {
    if (this.heartbeatTimer) return;
    const t = setInterval(() => {
      void this.heartbeatTick().catch(() => {});
    }, HEARTBEAT_INTERVAL_MS);
    if (typeof (t as unknown as { unref?: () => void }).unref === "function") {
      (t as unknown as { unref: () => void }).unref();
    }
    this.heartbeatTimer = t;
  }

  private stopHeartbeat(): void {
    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = null;
    this.lastInboundAt.clear();
    this.peerSendsHeartbeat.clear();
  }

  /**
   * Una vuelta del latido. Para cada contacto con ruta abierta y sesión
   * confirmada: si ya mandaba latidos y lleva más de HEARTBEAT_DEAD_MS sin
   * dar ninguna señal, su ruta se cierra como una caída normal (el
   * transporte avisa onPeerLost y la reconexión de siempre se encarga). Si
   * no, se le manda un latido. Público para las pruebas.
   */
  async heartbeatTick(now: number = Date.now()): Promise<void> {
    if (this.destroyed || !this.myPk) return;
    const connected = this.transport.connectedPeers
      ? this.transport.connectedPeers().map((k) => k.toLowerCase())
      : [...this.sessions.keys()];
    for (const key of connected) {
      const session = this.sessions.get(key);
      if (!session || !session.isPeerLive) continue;
      const last = this.lastInboundAt.get(key);
      if (this.peerSendsHeartbeat.has(key) && last !== undefined && now - last > HEARTBEAT_DEAD_MS) {
        this.lastInboundAt.delete(key);
        this.peerSendsHeartbeat.delete(key);
        this.reassemblers.get(key)?.reset();
        try {
          await this.transport.dropDeadRoute?.(key);
        } catch {
          /* best-effort: el siguiente envío fallará y cerrará igual */
        }
        continue;
      }
      try {
        const env = makeEnvelope("ping", newId(), this.myPk, key, {});
        await this.transport.sendFrame(key, session.pack(env));
      } catch {
        /* sin ruta en este momento: la próxima vuelta lo vuelve a mirar */
      }
    }
  }

  /**
   * DIAG-2026-10-07: estado del servidor RFCOMM nativo para la UI de
   * diagnóstico. Null si el transporte no lo expone.
   */
  serverStatus(): { alive: boolean; acceptedCount: number; lastAcceptAt: number } | null {
    this.assertLive();
    return this.transport.readServerStatus ? this.transport.readServerStatus() : null;
  }

  /**
   * FIX 2026-10-09: pkHex con ruta establecida (handshake completo).
   * La UI lo usa para restaurar el estado "en línea" al remontar tras navegar,
   * evitando que muestre "desconectado" cuando el socket sigue vivo.
   */
  connectedPeers(): string[] {
    this.assertLive();
    return this.transport.connectedPeers ? this.transport.connectedPeers() : [];
  }

  /** DIAL-ROLE-2026-10-11: ¿alguien nos está llamando ahora mismo? */
  handshakeInProgress(): boolean {
    this.assertLive();
    return this.transport.handshakeInProgress ? this.transport.handshakeInProgress() : false;
  }

  /**
   * Conecta con un dispositivo descubierto (alias con MAC, p. ej. lo que
   * muestra la lista de cercanos) y hace el handshake. Resuelve con la
   * identidad verificada del peer (debe ser un contacto emparejado por QR).
   */
  /**
   * P7: tag de la sesión establecida con un peer (igual en ambos lados), o
   * null si no hay sesión viva. Lo usan los tokens de tareas delegadas.
   */
  getSessionTag(peerPkHex: string): string | null {
    return this.sessions.get(peerPkHex.toLowerCase())?.sessionTag ?? null;
  }

  async connectPeer(alias: string, opts?: { targetPkHex?: string }): Promise<P2PPeerInfo> {
    this.assertLive();
    await this.assertTermsAccepted();
    await this.ensureIdentity();
    this.assertLive();
    return opts ? this.transport.connect(alias, opts) : this.transport.connect(alias);
  }

  /**
   * BUG-6-2026-10-07: MACs emparejadas a nivel OS. [] si el transporte no
   * lo soporta o falla (best-effort; el barrido sigue con nearby).
   */
  async getBondedMacs(): Promise<string[]> {
    try {
      return (await this.transport.getBondedMacs?.()) ?? [];
    } catch {
      return [];
    }
  }

  /**
   * BUG-5-2026-10-06: desconecta un peer por su pkHex. Necesario para el
   * barrido de MACs en NidoScreen: si el handshake tiene éxito pero es
   * otro peer (no el contacto paired objetivo), hay que cerrar esa
   * conexión antes de probar la siguiente MAC. Sin esto, las conexiones
   * con peers equivocados quedan abiertas acumulándose.
   */
  async disconnectPeer(peerPkHex: string): Promise<void> {
    this.assertLive();
    await this.transport.disconnect(peerPkHex);
    this.handleDisconnect(peerPkHex);
  }

  /**
   * FIX 2026-10-09 (CR-4): revoca un contacto. Delega al transporte nativo
   * si soporta revocación; si no, falla explícitamente.
   */
  async revokePeer(peerPkHex: string): Promise<void> {
    this.assertLive();
    const t = this.transport as unknown as { revokePeer?: (pk: string) => Promise<void> };
    if (typeof t.revokePeer !== "function") {
      throw new Error("El transporte no soporta revocación");
    }
    await t.revokePeer(peerPkHex);
  }

  /**
   * FIX 2026-10-09 (CR-4): levanta la revocación (solo vía re-pair explícito).
   */
  async unrevokePeer(peerPkHex: string): Promise<void> {
    this.assertLive();
    const t = this.transport as unknown as { unrevokePeer?: (pk: string) => Promise<void> };
    if (typeof t.unrevokePeer !== "function") {
      throw new Error("El transporte no soporta revocación");
    }
    await t.unrevokePeer(peerPkHex);
  }

  /**
   * FIX 2026-10-09: verifica si un contacto está revocado.
   */
  async isRevoked(peerPkHex: string): Promise<boolean> {
    this.assertLive();
    const t = this.transport as unknown as { isRevoked?: (pk: string) => Promise<boolean> };
    if (typeof t.isRevoked !== "function") {
      return false;
    }
    return t.isRevoked(peerPkHex);
  }

  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): estado de salud del
   * almacenamiento de revocaciones. La UI lo usa para mostrar advertencia
   * cuando el store está corrupto y ofrecer recuperación explícita.
   */
  async getRevocationStoreStatus(): Promise<{
    loaded: boolean;
    healthy: boolean;
    revokedCount: number;
  }> {
    this.assertLive();
    const t = this.transport as unknown as {
      getRevocationStoreStatus?: () => {
        loaded: boolean;
        healthy: boolean;
        revokedCount: number;
      };
    };
    if (typeof t.getRevocationStoreStatus !== "function") {
      // Transporte sin soporte: asumir sano (sin persistencia).
      return { loaded: true, healthy: true, revokedCount: 0 };
    }
    return t.getRevocationStoreStatus();
  }

  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): recuperación explícita
   * del almacenamiento de revocaciones corrupto. Solo debe llamarse tras
   * confirmación explícita del propietario en la UI.
   */
  async resetRevocationStore(): Promise<boolean> {
    this.assertLive();
    const t = this.transport as unknown as {
      resetRevocationStore?: () => Promise<boolean>;
    };
    if (typeof t.resetRevocationStore !== "function") {
      throw new Error("El transporte no soporta recuperación de revocaciones");
    }
    return t.resetRevocationStore();
  }

  /**
   * BRIAR-2026-10-06: rol de dial determinístico para evitar colisiones
   * de dial simultáneo en la fuente.
   *
   * Briar (briarproject.org) resolvió este problema con commitment-ordering:
   * ambos lados acuerdan independientemente quién marca y quién escucha,
   * sin coordinación extra. Adaptado a NIDO: al momento del pairing QR
   * ambos ya intercambian pkHex, así que la regla es determinística:
   *
   *   dialer = (myPkHex < peerPkHex) ? yo : peer
   *
   * Solo el dialer inicia connect(); el otro solo mantiene su servidor
   * escuchando. Esto elimina la condición de carrera de sockets RFCOMM
   * cuando ambas tablets tocan Connect al mismo tiempo.
   *
   * @returns true si este dispositivo debe iniciar la conexión saliente.
   */
  async shouldDialPeer(peerPkHex: string): Promise<boolean> {
    this.assertLive();
    const identity = await getIdentity();
    if (!identity) throw new Error("No hay identidad P2P.");
    const myPkHex = toHex(identity.publicKey).toLowerCase();
    const target = peerPkHex.toLowerCase();
    return myPkHex < target;
  }

  /**
   * Crea la identidad si no existe y la deja en memoria.
   *
   * M-2 (fail-closed): si el Keystore falla al leer, getIdentity() lanza y
   * el error se propaga — esta función solo genera cuando la identidad está
   * genuinamente ausente, nunca ante un fallo de lectura.
   *
   * F-2 (fail-closed): si la fila durable existe pero falta algún secreto
   * del Keystore, getIdentity() lanza P2PIdentityKeyLossError — NUNCA se
   * genera una identidad nueva en silencio (eso sería un fork silencioso).
   * La clave de firma Ed25519 nace JUNTO con la identidad: así la regla
   * "fila existe + secreto ausente = KEY_LOSS" vale también para ella y no
   * hay ventana en la que una pérdida pase por "aún no generada".
   */
  async ensureIdentity(name = DEFAULT_P2P_NAME): Promise<{ pkHex: string; fingerprint: string }> {
    this.assertLive();
    let identity = await getIdentity();
    this.assertLive();
    if (!identity) {
      const kp = generateIdentity();
      await saveIdentity(kp.publicKey, kp.secretKey, name);
      try {
        await relay.resetRelay();
      } catch {
        /* best-effort: el estado viejo además no sirve (otra identidad) */
      }
      this.assertLive();
      identity = { publicKey: kp.publicKey, secretKey: kp.secretKey, name };
      // F-2: la firma nace con la identidad; su ausencia futura = KEY_LOSS.
      await getSigningKeypair();
      this.assertLive();
    }
    this.myPk = identity.publicKey;
    // CRYPTO-AUDIT-2026-10-11: la huella propia cubre identidad + firma,
    // igual que la que calcula quien escanea nuestro QR (v2).
    // Si la clave de firma no está disponible (p. ej. pérdida del Keystore,
    // que ya tiene su propia pantalla de recuperación), no se rompe esta
    // llamada: se muestra la huella legada.
    let signingPk: Uint8Array | null = null;
    try {
      signingPk = (await getSigningKeypair()).publicKey;
    } catch {
      signingPk = null;
    }
    this.assertLive();
    return {
      pkHex: toHex(identity.publicKey),
      fingerprint: fingerprint(identity.publicKey, signingPk),
    };
  }

  /**
   * F-2 — Recovery honesto tras pérdida de claves de identidad P2P.
   *
   * Requiere `confirmed: true`: solo se invoca tras la confirmación
   * EXPLÍCITA (doble) del usuario en la pantalla de recovery. Sin
   * confirmación, lanza: jamás hay regeneración silenciosa.
   *
   * Qué hace, en orden:
   * 1. Archiva la identidad vieja (p2p_identity_archive — N4: los datos no
   *    fueron borrados) y limpia fila + Keystore + cache de nonces.
   * 2. Invalida sesiones en memoria (criptográficamente muertas), timers
   *    de ACK y la cache de identidad del transporte.
   * 3. Falla el outbox pendiente como identity_changed: se envió bajo una
   *    identidad que ya no existe; los peers no nos reconocerán hasta
   *    re-emparejar. Reintentable por el usuario tras el re-pair.
   * 4. Crea la identidad nueva (first-run real ahora).
   *
   * La UI debe decirlo claro: los peers emparejados ya no reconocerán este
   * NIDO; hay que re-emparejar. Decisión documentada (F-13): la clave de
   * firma Ed25519 también rota con la identidad — no se reutiliza la
   * superviviente, para que el recovery sea un corte criptográfico limpio
   * sin enlace forense entre la identidad vieja y la nueva.
   */
  async recoverP2PIdentityAfterKeyLoss(confirmed: boolean): Promise<{
    oldPkHex: string | null;
    newPkHex: string;
    failedOutbox: number;
  }> {
    this.assertLive();
    if (!confirmed) {
      throw new Error(
        "recoverP2PIdentityAfterKeyLoss: requiere confirmación explícita del " +
          "usuario (aviso de pérdida de identidad). NIDO nunca regenera la " +
          "identidad P2P en silencio.",
      );
    }
    this.assertLive();
    const archived = await archiveAndClearP2PIdentity("p2p-identity-keystore-key-loss");
    this.assertLive();
    // Sesiones muertas: la identidad que las firmó ya no existe.
    this.lastInboundAt.clear();
    this.peerSendsHeartbeat.clear();
    for (const t of this.ackTimers.values()) clearTimeout(t);
    this.ackTimers.clear();
    this.lastAttemptAt.clear();
    this.sessions.clear();
    this.pendingSessions.clear();
    this.reassemblers.clear();
    this.myPk = null;
    this.pqSelf = null;
    this.transport.resetMyIdentityCache?.();
    const failedOutbox = await failAllOutbox("identity_changed");
    this.assertLive();
    const id = await this.ensureIdentity();
    return { oldPkHex: archived?.oldPkHex ?? null, newPkHex: id.pkHex, failedOutbox };
  }

  /** Mi QR de emparejamiento (texto para renderizar como QR en la UI). */
  async myPairingCode(): Promise<string> {
    this.assertLive();
    const identity = await getIdentity();
    this.assertLive();
    if (!identity) throw new Error("Primero crea tu identidad NIDO.");
    const signing = await getSigningKeypair();
    this.assertLive();
    this.pqSelf ??= await getPqIdentity();
    this.assertLive();
    // MA5: las identidades antiguas guardan «Mi NIDO»; al QR va el nombre
    // neutro para que el contacto no lo vea en español.
    const qrName = identity.name === LEGACY_IDENTITY_NAME ? DEFAULT_P2P_NAME : identity.name;
    return encodePairingPayload(qrName, identity.publicKey, signing.publicKey, this.pqSelf.pin);
  }

  /**
   * Escanea el QR del otro NIDO y lo guarda como contacto verificado.
   *
   * UNIT B — ceremonia con desambiguación (R2) y commit atómico (§3.1):
   * - self-QR se rechaza (sin cambios);
   * - pk ya emparejada y VIVA → binding conocido: idempotente, sin
   *   preguntas de supersesión;
   * - mismo nombre normalizado + pk DISTINTA y viva → exige elección
   *   explícita: "replace" (confirmación destructiva: retira la identidad
   *   vieja), "different_person" (conviven; exige nombre nuevo único) o
   *   "cancel" (dismiss = cancel: no se escribe nada);
   * - el commit durable es UNA transacción (commitRepair): supersede +
   *   upsert + fail del outbox viejo + higiene de nonces + journal;
   * - post-commit: teardown in-memory (timers, sesiones, ruta) y borrado
   *   del intent journalizado.
   *
   * Devuelve null si el usuario eligió "cancel" (nada escrito).
   */
  async pairWith(qrText: string, opts?: PairWithOptions): Promise<P2PContact | null> {
    this.assertLive();
    await this.assertTermsAccepted();
    const payload = decodePairingPayload(qrText);
    const me = await getIdentity();
    this.assertLive();
    // Por clave pública y sin distinguir mayúsculas: un QR propio recodificado
    // (otro nombre, hex en mayúsculas) también es el propio.
    if (me && payload.pk.toLowerCase() === toHex(me.publicKey).toLowerCase()) {
      throw new Error("Ese es tu propio QR.");
    }
    const newPkLower = payload.pk.toLowerCase();
    // Binding conocido y vivo: re-escaneo idempotente, sin desambiguación.
    // (El upsert con supersede-set vacío también cubre "la identidad
    // volvió": si la pk estaba superseded, la ceremonia explícita la
    // restaura — §8 Q10.)
    const knownLive = await findContactByPk(payload.pk);
    this.assertLive();
    if (knownLive) {
      // CRYPTO-AUDIT-2026-10-11: misma identidad, OTRA clave de firma →
      // nunca se reemplaza en silencio (ver PairingKeyChangedError).
      if (
        knownLive.sigPkHex &&
        payload.spk &&
        knownLive.sigPkHex.toLowerCase() !== payload.spk.toLowerCase()
      ) {
        throw new PairingKeyChangedError(knownLive.name);
      }
      // Lo mismo con la huella poscuántica: la primera se queda.
      const knownPin = await getContactPqPin(payload.pk);
      this.assertLive();
      if (knownPin && payload.pq && knownPin !== payload.pq) throw new PairingKeyChangedError(knownLive.name);
      await commitRepair({
        oldPkHexes: [],
        newPkHex: payload.pk,
        name: payload.name,
        sigPkHex: payload.spk ?? null,
        pqPin: payload.pq ?? null,
      });
      await this.refreshPqPin(newPkLower);
      // Un contacto de antes que ahora trae la huella: la conexión que hubiera
      // no la comprobó. Se corta y la siguiente ya la exige.
      if (!knownPin && payload.pq) await this.dropRoute(newPkLower);
      this.assertLive();
      const contact = await findContactByPk(payload.pk);
      this.assertLive();
      if (!contact) throw new Error("No se pudo guardar el contacto.");
      await applyPairingCapabilities(payload);
      this.transport.contactsChanged?.();
      return contact;
    }
    // UNIT B (R2): mismo nombre normalizado + pk distinta y VIVA →
    // desambiguación explícita. El nombre no prueba continuidad de
    // identidad: jamás se infiere reemplazo del nombre.
    const existingSameName = (await listContacts()).filter(
      (c) =>
        normalizeContactName(c.name) === normalizeContactName(payload.name) &&
        c.pkHex.toLowerCase() !== newPkLower,
    );
    this.assertLive();
    let supersedeSet: string[] = [];
    let contactName = payload.name;
    if (existingSameName.length > 0) {
      const choice = opts?.disambiguation;
      if (!choice) throw new PairingDisambiguationRequiredError(existingSameName);
      if (choice === "cancel") return null; // dismiss = cancel: nada escrito
      // Una elección que no es ninguna de las tres falla cerrado: nunca se
      // trata como «persona distinta» por descarte.
      if (choice !== "replace" && choice !== "different_person") {
        throw new Error("Elección de emparejamiento no válida. No se guardó nada.");
      }
      if (choice === "replace") {
        // Confirmación destructiva explícita: retira la(s) identidad(es)
        // vieja(s). Solo este camino puede superseder.
        //
        // UNIT B concurrency closure: el supersede-set se fija por PK, no
        // por nombre. Si la ceremonia fijó los objetivos (las pks exactas
        // que el usuario vio y confirmó), cada uno debe seguir vivo AHORA;
        // si alguno ya murió, otro Replace ganó la carrera → fail closed,
        // jamás se retira en silencio otra identidad con el mismo nombre.
        // La guarda SQL de commitRepair cubre la ventana entre este
        // pre-check y el commit (ella es la autoridad).
        const pinned = (opts?.replaceTargets ?? []).map((p) => p.toLowerCase());
        if (pinned.length > 0) {
          for (const p of pinned) {
            const row = await findContactRowAny(p);
            this.assertLive();
            if (!row || row.supersededBy) {
              throw new StaleReplaceConflictError(pinned, row?.supersededBy ?? null);
            }
          }
          supersedeSet = pinned;
        } else {
          supersedeSet = existingSameName.map((c) => c.pkHex);
        }
        if (supersedeSet.length === 0) {
          // La(s) identidad(es) que se pretendía(n) reemplazar ya no
          // está(n) viva(s): otro Replace ganó la carrera (o el mundo
          // cambió entre la ceremonia y el confirm). Fail closed: nada
          // escrito, nunca se convierte en silencio en un emparejamiento
          // plano.
          throw new StaleReplaceConflictError([], null);
        }
      } else {
        // different_person: conviven; el contacto nuevo exige un nombre
        // único entre los vivos (la ceremonia lo pide; aquí se valida en
        // defensa en profundidad).
        // El nombre se valida entero antes de guardarlo: nada se recorta en
        // silencio (se guardaría otro nombre del que la persona escribió) y
        // nada con caracteres invisibles o de control (la misma guarda que
        // el nombre que trae el QR).
        const newName = (opts?.newName ?? "").trim();
        if (!newName || !normalizeContactName(newName)) {
          throw new Error(
            "Para emparejar como persona distinta, el contacto nuevo necesita un nombre único.",
          );
        }
        if (newName.length > 40) {
          throw new Error("El nombre nuevo es demasiado largo (máximo 40 caracteres). No se guardó nada.");
        }
        if (!isSafeContactName(newName)) {
          throw new Error("El nombre nuevo tiene caracteres no permitidos. No se guardó nada.");
        }
        const liveNames = new Set(
          (await listContacts()).map((c) => normalizeContactName(c.name)),
        );
        this.assertLive();
        if (liveNames.has(normalizeContactName(newName))) {
          throw new Error(`Ya tienes un contacto vivo llamado «${newName}». Elige otro nombre.`);
        }
        contactName = newName;
      }
    }
    this.assertLive();
    const { superseded } = await commitRepair({
      oldPkHexes: supersedeSet,
      newPkHex: payload.pk,
      name: contactName,
      sigPkHex: payload.spk ?? null,
      pqPin: payload.pq ?? null,
    });
    await this.refreshPqPin(newPkLower);
    this.assertLive();
    // Post-commit, orden fijo: teardown in-memory por identidad retirada,
    // luego borrado del intent journalizado.
    for (const oldPk of superseded) {
      await this.teardownSupersededPeer(oldPk);
      this.assertLive();
      await clearRepairIntent(oldPk);
      this.assertLive();
    }
    // Búsqueda por clave pública, no por nombre: la resolución por nombre
    // (M-4) es exacta y puede ser ambigua; aquí la clave es única.
    const contact = await findContactByPk(payload.pk);
    this.assertLive();
    if (!contact) throw new Error("No se pudo guardar el contacto.");
    await applyPairingCapabilities(payload);
    this.transport.contactsChanged?.();
    // FIX 2026-10-09: si esta identidad estaba revocada, el re-emparejamiento
    // explícito (ceremonia QR con confirmación) la rehabilita. Sin esto, revocar
    // y volver a emparejar el mismo dispositivo lo dejaba invisible para siempre:
    // el contador mostraba el contacto pero el filtro de revocados ocultaba la fila.
    try {
      const t = this.transport as unknown as { unrevokePeer?: (pk: string) => Promise<void> };
      if (typeof t.unrevokePeer === "function") {
        await t.unrevokePeer(payload.pk);
      }
    } catch {
      /* best-effort: el emparejamiento ya es válido sin esto */
    }
    this.assertLive();
    return contact;
  }

  /**
   * Trae a memoria la huella que quedó guardada. Si el mapa aún no se cargó no
   * se crea: startLink lo lee entero, y uno a medias parecería completo.
   */
  private async refreshPqPin(key: string): Promise<void> {
    this.pqFailed.delete(key);
    const pin = await getContactPqPin(key);
    if (!this.pqPins) return;
    if (pin) this.pqPins.set(key, pin);
    else this.pqPins.delete(key);
  }

  /** La otra punta tiene la clave clásica pero no la del QR. Ver pqStatus. */
  private async rejectPqRefused(key: string): Promise<null> {
    this.pqFailed.add(key);
    await this.dropRoute(key);
    return null;
  }

  /** Suelta las sesiones con este contacto y corta la ruta; la reconexión empieza de cero. */
  private async dropRoute(key: string): Promise<void> {
    this.sessions.delete(key);
    this.pendingSessions.delete(key);
    try {
      await this.transport.disconnect(key);
    } catch {
      /* si la ruta ya no está, no hay nada que cortar */
    }
  }

  /**
   * UNIT B (§3.3): teardown in-memory post-commit de una identidad
   * superseded: timers de ACK, sesiones (vivas y candidatas),
   * reensambladores y ruta de transporte. La muerte durable ya la decidió
   * el SQL; esto solo limpia la memoria.
   */
  private async teardownSupersededPeer(oldPeerPkHex: string): Promise<void> {
    const key = oldPeerPkHex.toLowerCase();
    // Cancela los timers de ese peer antes de soltar las sesiones.
    const sent = await getSentOutbox();
    for (const m of sent) {
      if (m.peerPk.toLowerCase() === key) this.cancelAckTimer(m.id);
    }
    this.sessions.delete(key);
    this.pendingSessions.delete(key);
    this.reassemblers.get(key)?.reset();
    try {
      // R5: teardown obligatorio; el transporte real lo implementa.
      // Post-commit: un fallo se registra, no revierte (Q9).
      await this.transport.teardownRouteForPeer(oldPeerPkHex);
    } catch {
      /* logged-not-fatal: la muerte SQL ya es autoritativa */
    }
  }

  async contacts(): Promise<P2PContact[]> {
    this.assertLive();
    return listContacts();
  }

  /**
   * Huella de un contacto, la misma que su NIDO muestra en «Mi código». Para
   * compararla en voz alta antes de marcarlo como verificado.
   */
  contactFingerprint(contact: Pick<P2PContact, "pkHex" | "sigPkHex">): string {
    return fingerprint(fromHex(contact.pkHex), contact.sigPkHex ? fromHex(contact.sigPkHex) : null);
  }

  /**
   * Lecciones de Signal/Briar (2026-10-29): la persona confirma que comparó
   * la huella. Es lo único que marca un contacto como verificado.
   */
  async setContactVerified(pkHex: string, verified: boolean): Promise<boolean> {
    this.assertLive();
    return setContactVerified(pkHex, verified);
  }

  /**
   * Elimina un contacto pareado (desparear). Limpia sus mensajes y nonces.
   */
  async removeContact(pkHex: string): Promise<void> {
    this.assertLive();
    // Desconectar si hay una conexión activa con este peer.
    try {
      await this.transport.disconnect?.(pkHex).catch(() => {});
    } catch {
      /* best-effort */
    }
    await deleteContact(pkHex);
    this.pqPins?.delete(pkHex.toLowerCase());
    this.pqFailed.delete(pkHex.toLowerCase());
  }

  /**
   * 0.1.48: alguien quitó la firma v2 del CONFIRM del peer (el peer la usa,
   * lo dice dentro de la sesión cifrada). Se corta la conexión y el contacto
   * queda marcado: desde ahora su CONFIRM sin v2 se rechaza ya en el saludo.
   */
  /**
   * 0.1.52: el otro lado tiene nuestra clave de sesión pero cree hablar con
   * otra persona (unknown key share, ver P2PSession.unknownKeyShare). Se corta
   * la conexión. Si su frame decía `cf2` (firma CONFIRM v2), el contacto queda
   * marcado: desde ahora su CONFIRM sin v2 se rechaza, y con v2 este ataque
   * ya no es posible.
   */
  private async rejectUnknownKeyShare(key: string, peerSaidCf2: boolean): Promise<void> {
    if (peerSaidCf2) {
      try {
        const { setContactConfirmV2 } = await import("./store");
        await setContactConfirmV2(key);
      } catch {
        /* best-effort */
      }
    }
    try {
      await this.transport.disconnect(key);
    } catch {
      /* best-effort */
    }
  }

  private async rejectConfirmV2Downgrade(key: string): Promise<void> {
    try {
      const { setContactConfirmV2 } = await import("./store");
      await setContactConfirmV2(key);
    } catch {
      /* best-effort: la conexión se corta igual */
    }
    try {
      await this.transport.disconnect(key);
    } catch {
      /* best-effort */
    }
  }

  /**
   * Completa el handshake v3 tras el intercambio HELLO + CONFIRM firmados:
   * 1. `const eph = messenger.newHandshakeEphemeral()` → se envía `eph.publicKey` al peer.
   * 2. Se recibe `theirEphemeralPk` + `theirNonce` del peer.
   * 3. El transporte verifica el CONFIRM del peer (liveness en esta conexión).
   * 4. `await messenger.completeHandshake(peerPkHex, eph.secretKey, theirEphemeralPk, myNonce, theirNonce)`.
   *
   * La sesión queda ligada a ambos nonces: un HELLO repetido no resucita
   * sesiones pasadas (ver docs/HANDSHAKE_THREAT_MODEL.md).
   *
   * N6 §3.3 (D3): además deriva el session_tag desde los pares canónicos
   * identidad↔nonce — `myNonce` es el nonce del HELLO de MI identidad y
   * `theirNonce` el del HELLO del peer (asociación que el transporte R4 ya
   * estableció). Puramente aditivo y read-only: no toca el KDF, los bytes
   * del handshake, el CONFIRM ni el establecimiento de la ruta. Sin tag,
   * los ACK se rechazan fail-closed.
   *
   * H-8: la sesión derivada queda como CANDIDATA (`pendingSessions`). La
   * sesión viva existente, si la hay, NO se sustituye aquí: solo se
   * promociona la candidata cuando `handleFrame` recibe un frame válido
   * bajo su clave (liveness demostrada por el peer).
   */
  async completeHandshake(
    peerPkHex: string,
    myEphemeralSecret: Uint8Array,
    theirEphemeralPk: Uint8Array,
    myNonce: Uint8Array,
    theirNonce: Uint8Array,
    /** 0.1.48: el transporte verificó la firma v2 del CONFIRM del peer. */
    confirmV2?: boolean,
  ): Promise<void> {
    this.assertLive();
    const session = P2PSession.fromHandshakeV2(
      myEphemeralSecret,
      theirEphemeralPk,
      peerPkHex,
      myNonce,
      theirNonce,
    );
    if (confirmV2 !== undefined) session.setPeerConfirmV2(confirmV2);
    if (this.myPk) {
      session.expectRecipient(toHex(this.myPk));
      // N6: derivación read-only del session_tag (R4 congelado).
      try {
        session.setSessionTag(
          deriveAckSessionTag(toHex(this.myPk), peerPkHex, myNonce, theirNonce),
        );
      } catch {
        // Tag inválido: queda null y los ACK se rechazan fail-closed.
      }
    }
    // 0.1.46 — v5 (Double Ratchet + ML-KEM) si el interruptor está activado.
    // Solo arranca si el peer también lo tiene; si no, todo sigue igual.
    // Síncrono a propósito: nada de await antes de registrar la candidata,
    // o el session_confirm del peer podría llegar sin sesión que lo abra.
    const key = peerPkHex.toLowerCase();
    // Con la huella del QR del contacto, v5 va siempre: el interruptor no
    // puede dejar sin comprobar a quien prometió esa clave.
    const pin = this.pqPins?.get(key) ?? null;
    session.enableV5(isFeatureEnabled("p2p.ratchetV5") || pin !== null, this.v5Chains?.get(key) ?? NO_CHAIN, newPqAuth(this.pqSelf, pin));
    // H-8: candidata, no sustitución. La sesión viva sigue en `sessions`.
    this.pendingSessions.set(key, session);
    // Confirmación de sesión: un frame autenticado que demuestra al peer
    // que conozco la clave. La cola NO se vacía aquí: solo cuando el peer
    // confirma a su vez (liveness) y la candidata se promociona. Así, un
    // HELLO repetido por un atacante crea una sesión fantasma bajo la cual
    // jamás llega un frame válido y ningún mensaje encolado se pierde en ella.
    if (this.myPk && this.transport.available) {
      try {
        const confirm = makeEnvelope(
          "session_confirm",
          newId(),
          this.myPk,
          peerPkHex,
          session.confirmPayload(),
        );
        this.assertLive();
        await this.transport.sendFrame(key, session.pack(confirm));
      } catch {
        // Si el envío falla, el confirm del peer activará el flush igual.
      }
    }
  }

  /** El transporte debe llamar esto al cerrarse un socket: descarta bytes a medias. */
  handleDisconnect(peerPkHex: string): void {
    const key = peerPkHex.toLowerCase();
    this.reassemblers.get(key)?.reset();
    this.lastInboundAt.delete(key);
    this.peerSendsHeartbeat.delete(key);
    // La sesión muere con su conexión: la siguiente siempre negocia otra. Antes
    // se quedaba como «viva» y lo escrito justo al reconectar salía con la clave
    // vieja; el otro teléfono ya no la abría y el mensaje tardaba 30 s más.
    // Un aviso tardío del socket anterior no toca la ruta nueva.
    if (this.transport.connectedPeers && !this.connectedNow(key)) this.sessions.delete(key);
  }

  private connectedNow(key: string): boolean {
    return (this.transport.connectedPeers?.() ?? []).some((k) => k.toLowerCase() === key);
  }

  /** Crea mi par efímero para iniciar un handshake (el transporte lo envía). */
  newHandshakeEphemeral(): { publicKey: Uint8Array; secretKey: Uint8Array } {
    return generateEphemeral();
  }

  /**
   * Envía un mensaje de chat a un contacto: por nombre, o el contacto mismo
   * cuando la persona lo eligió de una lista (así dos «Ana» no son un problema).
   *
   * N6 §4.2 (P1, persist-first): la fila del outbox se persiste en estado
   * 'queued' ANTES de cualquier I/O de red. Un crash antes del envío deja
   * 'queued' → reintento limpio. 'sent' significa solo "entregado al stack
   * Bluetooth local" (honesto: sin checkmark); 'delivered' solo llega vía
   * ACK validado (§4.5).
   */
  async sendChat(to: string | P2PContact, text: string): Promise<{ id: string; queued: boolean }> {
    this.assertLive();
    await this.assertTermsAccepted();
    const clean = text.trim();
    if (!clean) throw new Error(p2pT("p2p.sendChatEmpty"));
    if (clean.length > 4000) throw new Error(p2pT("p2p.sendChatTooLong"));
    // M-4: resolución exacta por nombre; nunca se adivina el destinatario.
    const contactName = typeof to === "string" ? to : to.name;
    const live = typeof to === "string" ? null : await findContactByPk(to.pkHex);
    const resolution =
      typeof to === "string" ? await resolveContactByName(to) : live ? { kind: "ok" as const, contact: live } : { kind: "not_found" as const };
    this.assertLive();
    if (resolution.kind === "not_found") {
      throw new Error(p2pT("p2p.sendChatContactNotFound", { name: contactName }));
    }
    if (resolution.kind === "ambiguous") {
      const options = resolution.candidates
        .map((c) => `• ${c.name} (id ${c.pkHex.slice(0, 8)}…)`)
        .join("\n");
      throw new Error(
        p2pT("p2p.sendChatContactAmbiguous", {
          count: String(resolution.candidates.length),
          name: contactName,
          options,
        }),
      );
    }
    const contact = resolution.contact;
    // Cierre Play (tanda 2): a un contacto bloqueado no se le envía nada.
    if (await isContactBlocked(contact.pkHex)) {
      throw new Error(p2pT("p2p.sendChatBlocked", { name: contact.name }));
    }
    if (!this.myPk) {
      const identity = await getIdentity();
      this.assertLive();
      if (!identity) throw new Error("Primero crea tu identidad NIDO.");
      this.myPk = identity.publicKey;
    }
    const id = newId(); // N6: message_id estable en todos los reintentos (§5.1, Tier 2)
    // 0.1.46: temporizador de mensajes temporales de esta conversación.
    let timer = { sec: 0, v: 0 };
    try {
      timer = await getContactDisappear(contact.pkHex);
    } catch {
      timer = { sec: 0, v: 0 };
    }
    // P1: persistir ANTES del primer intento de envío.
    this.assertLive();
    await saveMessage({
      id,
      dir: "out",
      peerPk: contact.pkHex,
      type: "chat",
      text: clean,
      status: "queued",
      ts: Date.now(),
      ackAttempts: 0,
      ttlSec: timer.sec,
      ttlV: timer.v,
    });
    const sent = await this.attemptOutboundSend(id);
    // De amigo en amigo: si no salió directo, también va en sobre sellado
    // por los contactos que lo lleven. Nunca en conversaciones con mensajes
    // temporales (la copia cifrada quedaría hasta 72 h en otros teléfonos).
    if (!sent && timer.sec === 0) void this.relaySealOwn(contact.pkHex, id, "chat", clean);
    return { id, queued: !sent };
  }

  /**
   * N6 §5.1 — payload saliente: el `message_id` es estable en todos los
   * intentos; el envelope id (transmisión) se re-acuña fresco en cada
   * intento. El contenido del payload es byte-idéntico entre reintentos
   * (N2 parity preservado sobre el payload).
   */
  private buildOutboundPayload(msg: P2PStoredMessage): Record<string, unknown> {
    // 0.1.46: `ttl` = temporizador de la conversación (0 = apagado). El otro
    // teléfono lo adopta, como en Signal. Las versiones anteriores lo ignoran.
    return {
      text: msg.text,
      message_id: msg.id,
      ttl: msg.type === "chat" ? (msg.ttlSec ?? 0) : 0,
      ttl_v: msg.type === "chat" ? (msg.ttlV ?? 0) : 0,
    };
  }

  /**
   * N6: un intento de envío de una fila del outbox. Devuelve true si los
   * bytes salieron al transporte (→ estado 'sent' + timer de ACK).
   * Envío directo solo con sesión viva: el peer ya demostró conocer la
   * clave de esta sesión (confirmación mutua tras el handshake).
   */
  private async attemptOutboundSend(id: string): Promise<boolean> {
    const msg = await getOutboundMessage(id);
    this.assertLive();
    if (!msg || !this.myPk) return false;
    const key = msg.peerPk.toLowerCase();
    const session = this.sessions.get(key);
    if (!session || !session.isPeerLive || !this.transport.available) return false;
    // Auditoría de Claude (cierre Play, tanda 2): a un contacto bloqueado no
    // sale nada, tampoco lo que ya estaba en cola o esperando reintento. El
    // mensaje se queda en la bandeja de salida: si se desbloquea, sale.
    if (await isContactBlocked(key)) return false;
    // v5: el primer frame v5 del peer está al llegar; el mensaje espera en
    // cola (como mucho V5_HOLD_MS) para salir ya con clave por mensaje.
    if (session.holdForV5) {
      this.scheduleHoldFlush(key, session);
      return false;
    }
    if (await this.classicRefused(key, session)) return false;
    try {
      const envelope = makeEnvelope(
        msg.type as P2PMessageType,
        newId(), // N6 §5.1: envelope id = nonce de transmisión, fresco por intento (Tier 1)
        this.myPk,
        key,
        this.buildOutboundPayload(msg),
      );
      this.assertLive();
      await this.transport.sendFrame(key, session.pack(envelope));
    } catch {
      return false; // el peer no está al alcance: queda en cola
    }
    // Post-await: no marcar nada desde una instancia destruida.
    this.assertLive();
    // F-1: la transición a 'sent' es GUARDADA en SQL. Si la fila alcanzó un
    // estado terminal mientras los bytes estaban en vuelo (cancel del
    // usuario, re-pair, o delivered por un ACK ya procesado), esta
    // transición pierde y el estado terminal gana: no se arma el timer ni
    // se toca failure_reason. La BD decide la carrera, no un re-check en JS
    // (que seguiría siendo vencible por otro await).
    const won = await markOutboundSent(msg.id);
    if (!won) return false; // bytes ya salidos al OS; la terminal mandó
    // 0.1.46: el temporizador del remitente empieza al enviar (como Signal).
    if ((msg.ttlSec ?? 0) > 0) {
      try {
        await startOutgoingTimer(msg.id);
      } catch {
        /* best-effort */
      }
    }
    this.startAckTimer(msg.id);
    return true;
  }

  /**
   * N6: cancela un mensaje saliente por decisión explícita del usuario.
   * queued|sent → failed(user_cancelled). La cancelación es terminal para
   * la intención del usuario: un ACK tardío genuino se registra
   * internamente pero NUNCA cambia el estado visible (D7).
   */
  async cancelOutboundMessage(id: string): Promise<boolean> {
    this.assertLive();
    const msg = await getOutboundMessage(id);
    this.assertLive();
    if (!msg || (msg.status !== "queued" && msg.status !== "sent")) return false;
    this.cancelAckTimer(id);
    const cancelled = await markOutboundFailed(id, "user_cancelled");
    // De amigo en amigo: este teléfono deja de repartir su sobre. Las copias
    // que ya lleva algún contacto pueden llegar aún (docs/RELAY.md).
    if (cancelled) await relay.forgetOwn(id).catch(() => {});
    return cancelled;
  }

  /**
   * N6 §4.3 / §7 + UNIT B (§7): reintento manual desde 'failed', con la
   * matriz de causas de UNIT B:
   * - identity_changed/peer_superseded → rechazado; usar
   *   resendToSupersedingIdentity (nuevo envío, nuevo message_id).
   * - identity_changed/orphaned_destination (o causa legacy nula) →
   *   rechazado (R3: nunca inventar una supersesión).
   * - identity_changed/own_identity_recovered → permitido (el peer sigue
   *   siendo legítimo; el reintento espera su re-pair).
   * - user_cancelled → rechazado salvo gesto explícito NUEVO
   *   ({explicitGesture: true}), y entonces SIEMPRE con message_id fresco
   *   (R4); la fila vieja queda failed para siempre.
   * - timeout → permitido (gate SQL: resetOutboundForRetry).
   *
   * El gate autoritativo es SQL (resetOutboundForRetry); este despacho
   * produce el rechazo tipado antes de tocar la BD.
   */
  async retryOutboundMessage(
    id: string,
    opts?: { explicitGesture?: boolean },
  ): Promise<RetryOutcome | null> {
    this.assertLive();
    const msg = await getOutboundMessage(id);
    this.assertLive();
    if (!msg || msg.status !== "failed") return null;
    if (msg.failureReason === "identity_changed") {
      const cause = msg.identityChangeCause;
      if (cause === "peer_superseded") {
        const supersededBy = await getLiveSuccessorPk(msg.peerPk);
        this.assertLive();
        return { refused: "peer_superseded", supersededBy };
      }
      if (cause === "orphaned_destination" || cause === null) {
        // R3: causa real desconocida — nunca inventar una supersesión.
        return { refused: "orphaned_destination" };
      }
      // own_identity_recovered: permitido — sigue el camino normal.
    }
    if (msg.failureReason === "user_cancelled") {
      // R4: la cancelación es terminal para la intención. Solo un gesto
      // explícito nuevo del usuario la reenvía, y SIEMPRE con message_id
      // fresco: la fila vieja nunca se muta.
      if (!opts?.explicitGesture) return { refused: "user_cancelled" };
      return this.resendAsFreshMessage(msg);
    }
    const horizonMs = DEDUP_RETENTION_DAYS * 86_400_000;
    if (Date.now() - msg.ts > horizonMs) {
      // Más allá del horizonte: nuevo envío con id fresco.
      return this.resendAsFreshMessage(msg);
    }
    const ok = await resetOutboundForRetry(id);
    if (!ok) {
      // El gate SQL no reseteó. Dos posibilidades: (a) rechazo genuino
      // (peer_superseded/orphaned_destination); (b) carrera benigna — otro
      // retry concurrente ya movió la fila (N6: el mismo message_id
      // compartido es benigno por diseño). Se relee la fila para
      // distinguir: solo un 'failed' con causa que rechaza es un rechazo.
      const cur = await getOutboundMessage(id);
      this.assertLive();
      if (cur && cur.status === "failed") {
        if (cur.failureReason === "identity_changed") {
          const cause = cur.identityChangeCause;
          if (cause === "peer_superseded") {
            return {
              refused: "peer_superseded",
              supersededBy: await getLiveSuccessorPk(cur.peerPk),
            };
          }
          return { refused: "orphaned_destination" };
        }
        if (cur.failureReason === "user_cancelled") {
          // Una cancelación que aterrizó en medio del retry gana.
          return { refused: "user_cancelled" };
        }
      }
      // (b): el reintento ya está en curso por el ganador de la carrera.
      return { id, freshId: false };
    }
    this.assertLive();
    await this.attemptOutboundSend(id);
    return { id, freshId: false };
  }

  /**
   * UNIT B (R4): crea un envío NUEVO del mismo contenido con message_id
   * FRESCO; la fila original queda 'failed' para siempre. Usado para el
   * reenvío explícito tras user_cancelled y para envíos más allá del
   * horizonte de dedup.
   */
  private async resendAsFreshMessage(msg: P2PStoredMessage): Promise<RetryOutcome> {
    const freshId = newId();
    await saveMessage({
      id: freshId,
      dir: "out",
      peerPk: msg.peerPk,
      type: msg.type,
      text: msg.text,
      status: "queued",
      ts: Date.now(),
      ackAttempts: 0,
      // 0.1.46: un reenvío conserva el temporizador del original.
      ttlSec: msg.ttlSec,
      ttlV: msg.ttlV,
    });
    this.assertLive();
    await this.attemptOutboundSend(freshId);
    return { id: freshId, freshId: true };
  }

  /**
   * UNIT B (§7.1): reenvío explícito de una fila fallada por
   * peer_superseded a la identidad viva sucesora. NO es un retry: crea una
   * fila NUEVA con message_id FRESCO dirigida a la pk viva; la fila vieja
   * NUNCA se muta (su causa peer_superseded queda como historia). Requiere
   * sucesor vivo (one-hop: sin perseguir cadenas).
   */
  async resendToSupersedingIdentity(
    failedId: string,
  ): Promise<{ id: string } | { refused: "not_peer_superseded" | "no_live_successor" }> {
    this.assertLive();
    const msg = await getOutboundMessage(failedId);
    this.assertLive();
    if (
      !msg ||
      msg.status !== "failed" ||
      msg.failureReason !== "identity_changed" ||
      msg.identityChangeCause !== "peer_superseded"
    ) {
      return { refused: "not_peer_superseded" };
    }
    const successor = await getLiveSuccessorPk(msg.peerPk);
    this.assertLive();
    if (!successor) return { refused: "no_live_successor" };
    const freshId = newId();
    await saveMessage({
      id: freshId,
      dir: "out",
      peerPk: successor,
      type: msg.type,
      text: msg.text,
      status: "queued",
      ts: Date.now(),
      ackAttempts: 0,
      ttlSec: msg.ttlSec,
      ttlV: msg.ttlV,
    });
    this.assertLive();
    await this.attemptOutboundSend(freshId);
    return { id: freshId };
  }

  /**
   * N6 §4.4: recuperación tras reinicio/crash del emisor. Toda fila 'sent'
   * vuelve a 'queued' — NUNCA 'delivered'. El reenvío usa el mismo
   * message_id; el receptor hace dedup.
   */
  async recoverOutbox(): Promise<number> {
    this.assertLive();
    return recoverSentOutboxToQueued();
  }

  /** N6: arranca (o re-arranca) el timer de espera de ACK para un message_id. */
  private startAckTimer(id: string): void {
    this.cancelAckTimer(id);
    this.lastAttemptAt.set(id, Date.now());
    const t = setTimeout(() => {
      void this.onAckTimeout(id).catch(() => {});
    }, ACK_TIMEOUT_MS);
    // En tests (fake timers) o entornos sin unref, no bloquear la salida.
    if (typeof (t as unknown as { unref?: () => void }).unref === "function") {
      (t as unknown as { unref: () => void }).unref();
    }
    this.ackTimers.set(id, t);
  }

  /** N6: cancela el timer de ACK (entrega confirmada, cancelación o fallo terminal). */
  private cancelAckTimer(id: string): void {
    const t = this.ackTimers.get(id);
    if (t) clearTimeout(t);
    this.ackTimers.delete(id);
    this.lastAttemptAt.delete(id);
  }

  /**
   * N6 §4.3: expiración de la espera de ACK.
   * - Sin sesión viva: el timer se PAUSA (no consume presupuesto); el
   *   reintento ocurre al reconectar (flushOutbox barre 'sent' expirados).
   * - Con sesión viva: reintento (mismo message_id, envelope fresco) hasta
   *   agotar ACK_MAX_ATTEMPTS → failed(timeout).
   */
  private async onAckTimeout(id: string): Promise<void> {
    this.ackTimers.delete(id);
    const msg = await getOutboundMessage(id);
    if (!msg || msg.status !== "sent") return;
    const key = msg.peerPk.toLowerCase();
    const session = this.sessions.get(key);
    const live = !!session?.isPeerLive && this.transport.available;
    if (!live) return; // timer pausado: no consume presupuesto
    const attempts = await incrementAckAttempts(id);
    if (attempts > ACK_MAX_ATTEMPTS) {
      await markOutboundFailed(id, "timeout");
      return;
    }
    await this.attemptOutboundSend(id);
  }

  /**
   * N6: barrido determinista de ACKs expirados (para tests y para el
   * timer). Expira los 'sent' cuyo último intento superó ACK_TIMEOUT_MS.
   */
  async runAckSweep(nowMs = Date.now()): Promise<void> {
    this.assertLive();
    const sent = await getSentOutbox();
    this.assertLive();
    for (const m of sent) {
      const last = this.lastAttemptAt.get(m.id);
      if (last === undefined || nowMs - last >= ACK_TIMEOUT_MS) {
        this.cancelAckTimer(m.id);
        await this.onAckTimeout(m.id);
      }
    }
  }

  /** Procesa bytes crudos del transporte (chunks arbitrarios). */
  async handleBytes(peerPkHex: string, chunk: Uint8Array): Promise<P2PEnvelope[]> {
    this.assertLive();
    const key = peerPkHex.toLowerCase();
    let re = this.reassemblers.get(key);
    if (!re) {
      re = new FrameReassembler();
      this.reassemblers.set(key, re);
    }
    const frames = re.push(chunk);
    const received: P2PEnvelope[] = [];
    for (const frame of frames) {
      const env = await this.handleFrame(key, frame);
      if (env) received.push(env);
    }
    return received;
  }

  /**
   * Procesa un frame completo ya reensamblado.
   *
   * N6 §5 / §5.1 — ruta de recepción en dos niveles:
   * - Tier 1: `unpack` ya aplicó anti-replay sobre el envelope id
   *   (transmisión), sin excepciones, para todos los tipos de frame.
   * - Tier 2: para tipos ACK-enabled (chat, agent_task), el dedup gate
   *   sobre el payload `message_id` decide entre ruta dedup/re-ACK
   *   (id conocido: sin insert, sin efectos, ACK fresco igual) y ruta de
   *   proceso (id nuevo: persistir PRIMERO, y solo tras el commit emitir
   *   el ACK — D4).
   */
  async handleFrame(peerPkHex: string, frame: Uint8Array): Promise<P2PEnvelope | null> {
    this.assertLive();
    // 0.1.46: aunque la app pase días en segundo plano con el enlace activo,
    // los mensajes temporales vencidos se borran (como mucho cada 5 s).
    try {
      void purgeExpiredIfDue().catch(() => {});
    } catch {
      /* store simulado en tests: sin purga */
    }
    const key = peerPkHex.toLowerCase();
    let session = this.sessions.get(key) ?? null;
    let env = session?.unpack(frame) ?? null;
    if (session?.pqRefused) return this.rejectPqRefused(key);
    if (!env) {
      // ¿Es un frame válido bajo la sesión CANDIDATA? Si sí, el peer
      // demostró conocer la clave del nuevo handshake: liveness → se
      // promociona y SUSTITUYE a la viva. Hasta este momento, la viva
      // anterior siguió intacta (H-8): un HELLO repetido no la desaloja.
      const candidate = this.pendingSessions.get(key);
      const candEnv = candidate?.unpack(frame) ?? null;
      // El contacto tiene la clave clásica pero no la del QR: o no es él, o
      // alguien en medio rompió la criptografía clásica. No hay sesión.
      if (candidate?.pqRefused) return this.rejectPqRefused(key);
      // 0.1.52: un frame auténtico de esta sesión pero para otra persona es un
      // "unknown key share": la sesión no se usa y se corta.
      const liveUks = session?.unknownKeyShare ?? null;
      const candUks = candidate && !candEnv ? candidate.unknownKeyShare : null;
      if (liveUks || candUks) {
        if (liveUks) this.sessions.delete(key);
        if (candUks) this.pendingSessions.delete(key);
        await this.rejectUnknownKeyShare(key, (liveUks?.cf2 ?? false) || (candUks?.cf2 ?? false));
        return null;
      }
      if (candidate && candEnv && candidate.confirmV2Downgrade(candEnv)) {
        // 0.1.48: el peer firma CONFIRM v2 pero el que nos llegó venía sin
        // ella: alguien la quitó. La candidata no se promociona nunca.
        this.pendingSessions.delete(key);
        await this.rejectConfirmV2Downgrade(key);
        return null;
      }
      if (candidate && candEnv) {
        this.sessions.set(key, candidate);
        this.pendingSessions.delete(key);
        session = candidate;
        env = candEnv;
      } else {
        return null; // sin sesión válida: manipulado, replay o corrupto; se descarta en silencio
      }
    }
    if (session && session.confirmV2Downgrade(env)) {
      this.sessions.delete(key);
      await this.rejectConfirmV2Downgrade(key);
      return null;
    }
    // Quien trae la huella en su QR no manda contenido en clásico: un frame
    // así solo prueba X25519. Del arranque solo pasa la confirmación, que no
    // lleva contenido.
    if (session && this.pqPins?.has(key) && !session.peerUsesV5 && env.type !== "session_confirm" && env.type !== "ping") return null;
    if (session?.pqVerified && session.peerUsesV5) this.pqFailed.delete(key);
    this.lastInboundAt.set(key, Date.now());
    if (session) await this.recordV5Chain(key, session);
    if (env.type === "ping") {
      // 0.1.145: el latido solo prueba que el contacto sigue ahí. Ni va al
      // inbox ni tiene más efectos.
      this.assertLive();
      this.peerSendsHeartbeat.add(key);
      return env;
    }
    if (env.type === "delivery_ack") {
      // N6 §3.2/§4.5: un ACK nunca va al inbox, nunca dispara flushOutbox
      // y nunca marca la sesión como viva por sí solo (la liveness ya la
      // dio unpack). Solo puede mover la máquina de estados del emisor.
      this.assertLive();
      if (!session) return null; // inalcanzable: env no nulo implica sesión
      await this.processDeliveryAck(key, env, session);
      return env;
    }
    // Un contacto bloqueado no nos hace llegar NADA. Antes esta puerta estaba
    // después de los ajustes, los sobres, las tareas, la negociación (que lleva
    // texto libre) y los paquetes: bloqueado, seguía pudiendo escribir por ahí.
    if (env.type !== "session_confirm" && (await isContactBlocked(key))) return null;
    if (env.type === "settings") {
      // 0.1.46: aviso de ajustes del contacto (temporizador de la conversación).
      this.assertLive();
      const d = (env.payload as { disappear?: unknown }).disappear;
      const timer = incomingTimer(d && typeof d === "object" ? { ttl: (d as { sec?: unknown }).sec, ttl_v: (d as { v?: unknown }).v } : {});
      if (timer) await this.adoptIncomingTimer(key, timer);
      await this.flushOutbox(key);
      return env;
    }
    if (env.type === "carry") {
      // Mensajes de amigo en amigo: clave de buzón del contacto y sobres
      // sellados (para mí, o para llevar si lo activé). Nunca va al inbox
      // tal cual; lo que es para mí se guarda como mensaje normal.
      this.assertLive();
      await this.handleCarry(key, env.payload);
      await this.flushOutbox(key);
      return env;
    }
    if (session) await this.recordV5Capability(key, session);
    if (env.type === "session_confirm") {
      // Confirmación de sesión: no va a la bandeja. El peer demostró
      // conocer la clave → la sesión está viva → se vacía la cola.
      this.assertLive();
      // v5: si este lado (H) acaba de arrancar el ratchet, manda ya un
      // frame v5 para que el peer (L) arranque aunque no haya nada en cola.
      if (session?.takeV5Kickoff() && this.myPk && this.transport.available) {
        try {
          const kick = makeEnvelope("session_confirm", newId(), this.myPk, key, {});
          await this.transport.sendFrame(key, session.pack(kick));
        } catch {
          /* best-effort: el siguiente mensaje normal también arranca a L */
        }
        this.assertLive();
      }
      await this.flushOutbox(key);
      return env;
    }
    if (env.type === "delegation") {
      // TESTFIX-2026-10-08 (Fix 7): routing de tareas delegadas.
      // Doble gate: aquí y dentro de delegationService.handleTaskMessage.
      // Con el flag OFF el mensaje se descarta en silencio y el resto
      // del stack P2P nunca lo ve.
      this.assertLive();
      if (isFeatureEnabled("delegation.enabled")) {
        const { delegationService } = await import("../agent/delegation/delegationService");
        const payload = env.payload as { taskType?: unknown; body?: unknown };
        if (typeof payload.taskType === "string") {
          await delegationService.handleTaskMessage(
            env.from,
            payload.taskType as never,
            payload.body
          );
        }
      }
      await this.flushOutbox(key);
      return env;
    }
    if (env.type === "negotiation") {
      // v2 (2026-10-05): routing real de negociación NIDO↔NIDO.
      // Antes processIncomingProposal() tenía cero callers; ahora el
      // transporte lo invoca via NegotiationService.
      // No va al inbox de mensajes: tiene su propia state machine y UI.
      this.assertLive();
      const { negotiationService } = await import("./negotiationService");
      await negotiationService.handleEnvelope(env);
      // Cualquier frame válido confirma la sesión.
      await this.flushOutbox(key);
      return env;
    }
    if (env.type === "pack_share") {
      // v2.1 (2026-10-05): routing real de Pack Sharing NIDO↔NIDO.
      // Antes packSharing.ts tenía cero callers fuera de tests; ahora el
      // transporte lo invoca via PackShareService.
      // No va al inbox de mensajes: tiene su propia state machine y UI.
      this.assertLive();
      const { packShareService } = await import("./packShareService");
      await packShareService.handleEnvelope(env);
      // Cualquier frame válido confirma la sesión.
      await this.flushOutbox(key);
      return env;
    }
    // Cierre Play (tanda 2): un contacto bloqueado no nos hace llegar
    // nada. El descarte es silencioso y anterior a persistir o a acusar
    // recibo: no se guarda el mensaje, no se emite ACK y no se señala
    // actividad (el par no aprende que fue bloqueado). Cubre las rutas
    // N6 y legada de chat, agent_task, agent_result y receipt; los
    // canales de protocolo (negociación, paquetes) no son contenido del
    // usuario y siguen su propia máquina de estados.
    const payload = env.payload as unknown as AgentTaskPayload & { message_id?: unknown; text?: unknown };
    if (N6_ACK_TYPES.has(env.type)) {
      // N6 §5.1: el message_id del payload (estable entre reintentos);
      // fallback al envelope id para peers sin soporte N6.
      const messageId =
        typeof payload.message_id === "string" && payload.message_id.length > 0
          ? payload.message_id
          : env.id;
      if (messageId.length > MAX_WIRE_ID_CHARS) return null;
      const known =
        (await messageExists(messageId)) || (await getDeliveryAckLogEntry(messageId)) !== null;
      this.assertLive();
      if (!session) return null; // inalcanzable: env no nulo implica sesión
      if (known) {
        // Ruta dedup/re-ACK: NO se reinserta, NO se construyen efectos
        // (agent_task no puede ejecutarse dos veces — prueba en §5.1),
        // pero SIEMPRE se emite un ACK fresco bajo el tag de la sesión
        // actual (D11). Es el lynchpin del caso persist→crash→retry.
        await this.emitDeliveryAck(key, session, messageId, env.type);
        return null;
      }
      return this.processInboundMessage(key, session, env, messageId);
    }
    // Tipos sin ACK (agent_result, receipt): ruta legacy con env.id.
    // M-6: la tarea queda en la bandeja de aprobación con su contexto
    // (kind + args resumidos); nunca se auto-ejecuta.
    const kind = String(payload.kind ?? "tarea");
    const taskText = String(payload.text ?? "");
    const argsJson = payload.args ? JSON.stringify(payload.args).slice(0, 300) : "";
    const text =
      env.type === "chat"
        ? String((env.payload as { text?: unknown }).text ?? "")
        : env.type === "agent_task"
          ? `[Tarea de su NIDO · ${kind}] ${taskText}${argsJson ? ` (datos: ${argsJson})` : ""}`
          : "";
    // No persistir frames desde una instancia destruida a mitad del
    // procesamiento (el guard de epoch de la base lo rechazaría tras un
    // wipe, pero la instancia muerta no debe ni intentarlo).
    this.assertLive();
    // T-12 (M-24 capas 2 y 3): la misma disciplina de cuotas que en la
    // ruta N6 — texto por encima del tope del propio envío se descarta, y
    // el volumen persistido por par tiene cuota. Se descarta entero y se
    // cuenta; nunca se guarda un mensaje recortado.
    if (env.type === "chat") {
      if (text.length > inboundQuota.chatTextLimit) {
        inboundQuota.noteOversizedText();
        return null;
      }
    }
    // La cuota cuenta para TODO lo que deja una fila, no solo el chat.
    if (!inboundQuota.tryPersist(key, new TextEncoder().encode(text).length + ROW_OVERHEAD_BYTES)) return null;
    const legacyTimer = env.type === "chat" ? incomingTimer(env.payload) : null;
    // T-12 (m-47): el temporizador de la conversación manda también aquí.
    const legacyTtlSec =
      env.type === "chat" ? await this.clampInboundTtlSec(key, legacyTimer) : legacyTimer?.sec;
    const isNew = await saveMessage({
      id: env.id,
      dir: "in",
      peerPk: key,
      type: env.type,
      text,
      status: env.type === "agent_task" ? "queued" : "delivered",
      ts: env.ts,
      ttlSec: legacyTtlSec,
      ttlV: legacyTimer?.v,
    });
    if (!isNew) return null; // duplicado persistente (p. ej. tras reinicio): no reprocesar
    if (legacyTimer) await this.adoptIncomingTimerFromChat(key, legacyTimer);
    if (env.type === "chat" || env.type === "agent_task") this.signalIncoming(key, env.type);
    // Cualquier frame válido confirma la sesión: es seguro vaciar la cola.
    this.assertLive();
    await this.flushOutbox(key);
    return env;
  }

  /**
   * N6 §5: ruta de proceso para un message_id nuevo. Construye el texto
   * (misma lógica que el path legacy), persiste el mensaje + entrada del
   * ack log EN LA MISMA TRANSACCIÓN, y SOLO DESPUÉS del commit emite el
   * ACK (D4: ACK únicamente post-commit).
   */
  private async processInboundMessage(
    key: string,
    session: P2PSession,
    env: P2PEnvelope,
    messageId: string,
  ): Promise<P2PEnvelope | null> {
    const payload = env.payload as unknown as AgentTaskPayload & { text?: unknown };
    const kind = String(payload.kind ?? "tarea");
    const taskText = String(payload.text ?? "");
    const argsJson = payload.args ? JSON.stringify(payload.args).slice(0, 300) : "";
    const text =
      env.type === "chat"
        ? String((env.payload as { text?: unknown }).text ?? "")
        : env.type === "agent_task"
          ? `[Tarea de su NIDO · ${kind}] ${taskText}${argsJson ? ` (datos: ${argsJson})` : ""}`
          : "";
    this.assertLive();
    // T-12 (M-24 capa 2): un texto de chat por encima del tope que el
    // propio envío aplica (4.000) se descarta ENTERO y se cuenta. No se
    // trunca (un mensaje recortado sería un mensaje falso) y no hay ACK:
    // el descarte ocurre antes de persistir, así que no se atestigua nada.
    if (env.type === "chat" && text.length > inboundQuota.chatTextLimit) {
      inboundQuota.noteOversizedText();
      return null;
    }
    // T-12 (M-24 capa 3): cuota de volumen persistido por par y ventana.
    // Una tarea también: con la cuota solo en el chat, un contacto llenaba el
    // teléfono a unos 500 MB por minuto con tareas de 250 KB.
    if (env.type === "agent_task" && text.length > MAX_TASK_TEXT_CHARS) {
      inboundQuota.noteOversizedText();
      return null;
    }
    if (!inboundQuota.tryPersist(key, new TextEncoder().encode(text).length + ROW_OVERHEAD_BYTES)) return null;
    const tag = session.sessionTag;
    // 0.1.46: temporizador del mensaje, guardado en el mismo insert.
    const timer = env.type === "chat" ? incomingTimer(env.payload) : null;
    // T-12 (m-47): si la conversación tiene temporizador activo, el del
    // payload solo puede ACORTAR la vida de este mensaje.
    const ttlSec = env.type === "chat" ? await this.clampInboundTtlSec(key, timer) : timer?.sec;
    let isNew: boolean;
    if (tag) {
      // D4: mensaje + entrada del ack log EN LA MISMA TRANSACCIÓN; el ACK
      // solo se emite después de que este commit resuelva.
      isNew = await saveInboundMessageWithAckLog({
        id: messageId,
        peerPk: key,
        type: env.type,
        text,
        status: env.type === "agent_task" ? "queued" : "delivered",
        ts: env.ts,
        sessionTag: tag,
        persistedAt: Date.now(),
        ttlSec,
        ttlV: timer?.v,
      });
    } else {
      // Fail-closed en el ACK, no en el mensaje: sin tag no podemos
      // atestiguar la sesión, pero el frame es auténtico y el mensaje es
      // real. Se persiste sin entrada de ack log (el emisor expirará a
      // failed honestamente; su reintento hará dedup por inbox).
      isNew = await saveMessage({
        id: messageId,
        dir: "in",
        peerPk: key,
        type: env.type,
        text,
        status: env.type === "agent_task" ? "queued" : "delivered",
        ts: env.ts,
        ttlSec,
        ttlV: timer?.v,
      });
    }
    if (!isNew) {
      // Carrera ganada por otro procesamiento: ruta dedup.
      await this.emitDeliveryAck(key, session, messageId, env.type);
      return null;
    }
    if (timer) await this.adoptIncomingTimerFromChat(key, timer);
    if (env.type === "chat" || env.type === "agent_task") this.signalIncoming(key, env.type);
    if (tag) {
      await this.emitDeliveryAck(key, session, messageId, env.type);
    }
    // Cualquier frame válido confirma la sesión: es seguro vaciar la cola.
    this.assertLive();
    await this.flushOutbox(key);
    return env;
  }

  /**
   * N6 §5 paso 4 / D11: emite un (re-)ACK. El session_tag se lee SIEMPRE
   * del objeto de sesión actualmente establecido; el tag guardado en el
   * ack log es solo auditoría y jamás se copia a un envelope.
   */
  private async emitDeliveryAck(
    peerKey: string,
    session: P2PSession,
    messageId: string,
    forType: string,
  ): Promise<void> {
    const tag = session.sessionTag;
    if (!tag || !this.myPk || !this.transport.available) return;
    const ackPayload: DeliveryAckPayload = {
      for_id: messageId,
      for_type: forType,
      persisted_at: Date.now(),
      session_tag: tag,
      attest: "persisted",
    };
    try {
      const envelope = makeEnvelope(
        "delivery_ack",
        newId(), // cada ACK lleva envelope id fresco (Tier 1 lo protege)
        this.myPk,
        peerKey,
        ackPayload as unknown as Record<string, unknown>,
      );
      await this.transport.sendFrame(peerKey, session.pack(envelope));
    } catch {
      // Si el ACK no sale, el emisor reintentará y el dedup lo re-ACKeará.
    }
  }

  /**
   * N6 §3.2 + §4.5: procesa un delivery_ack entrante. Las 5 validaciones:
   * 1. el frame abrió bajo la clave de la sesión ACTUAL (unpack);
   * 2. env.from == peer de la sesión (unpack);
   * 3. forma exacta del payload;
   * 4. session_tag == tag de la sesión actualmente establecida;
   * 5. for_id corresponde a un mensaje saliente conocido en estado no terminal.
   * Cualquier fallo → descarte silencioso, sin cambio de estado (fail closed).
   */
  private async processDeliveryAck(
    peerKey: string,
    env: P2PEnvelope,
    session: P2PSession,
  ): Promise<void> {
    if (!isValidAckPayload(env.payload)) return;
    const ack = env.payload as DeliveryAckPayload;
    const tag = session.sessionTag;
    if (!tag || ack.session_tag !== tag) return; // validación 4: cross-session / stale tag
    const row = await getOutboundMessage(ack.for_id);
    if (!row) return; // validación 5: ACK para un mensaje que nunca enviamos
    if (row.peerPk.toLowerCase() !== peerKey) return; // el mensaje pertenece a otro peer
    // validación 5b (D3 §3.2): el tipo declarado en el ACK debe coincidir con
    // el tipo del mensaje que emitimos. Sin esto, un ACK "válido" para un
    // chat podría cerrar un agent_task y viceversa (confusión de tipos que
    // rompe la semántica de la auditoría).
    if (ack.for_type !== row.type) return;
    this.assertLive();
    if (row.status === "delivered") return; // idempotente: terminal
    if (row.status === "failed") {
      // D7: despacho por causa interna.
      if (row.failureReason === "timeout") {
        // Confirmación tardía genuina: "timeout" significaba "no pude
        // confirmar"; la confirmación llegó. Transición honesta.
        await this.transitionToDelivered(row.id);
      } else if (row.failureReason === "user_cancelled") {
        // La intención del usuario gana: se registra internamente, el
        // estado visible NO cambia.
        await recordLateAck(row.id, ack.session_tag, Date.now());
      }
      // identity_changed: muere aquí (además ya habría fallado la
      // validación 1/4: la clave vieja no existe y el tag no puede coincidir).
      return;
    }
    if (row.status === "queued" || row.status === "sent") {
      await this.transitionToDelivered(row.id);
    }
  }

  /**
   * N6 P2: LA ÚNICA función que puede escribir 'delivered' en un mensaje
   * saliente, y solo se la llama con un ACK ya validado. Estructuralmente
   * imposible que timeout/desconexión/crash produzcan 'delivered'.
   */
  private async transitionToDelivered(id: string): Promise<void> {
    this.cancelAckTimer(id);
    await markOutboundDelivered(id);
    // Llegó: su sobre (si lo había) deja de viajar desde aquí.
    try {
      await relay.forgetOwn(id);
    } catch {
      /* best-effort */
    }
  }

  /* ---------- 0.1.46: mensajes temporales ---------- */

  /**
   * Mensaje de chat recibido: aplica su temporizador y, si el remitente
   * cambió el de la conversación, lo adopta (como Signal). Un valor fuera de
   * la lista permitida se ignora; un peer viejo no manda `ttl` y no cambia nada.
   */
  /**
   * T-12 (m-47): vida efectiva de un mensaje de chat entrante. Si la
   * conversación tiene un temporizador activo, ese manda: el payload del
   * emisor solo puede ACORTAR la vida del mensaje (un ttl menor se
   * respeta), nunca alargarla (se recorta al de la conversación) ni
   * quitarla (ttl 0 o ausente → se aplica el de la conversación). Sin
   * temporizador de conversación, el payload manda como hasta ahora.
   * Devuelve undefined cuando el mensaje no lleva caducidad alguna.
   */
  private async clampInboundTtlSec(
    peerKey: string,
    timer: { sec: number; v: number } | null,
  ): Promise<number | undefined> {
    try {
      const conv = await getContactDisappear(peerKey);
      if (conv.sec > 0) {
        if (timer === null || timer.sec === 0) return conv.sec;
        return Math.min(timer.sec, conv.sec);
      }
    } catch {
      /* best-effort: sin lectura, manda el payload como antes */
    }
    return timer?.sec;
  }

  /**
   * T-12 (m-47): adopción del temporizador desde el PAYLOAD de un chat.
   * A diferencia del frame `settings` (el canal deliberado de cambio,
   * que llama a adoptIncomingTimer directamente), un payload de chat no
   * puede APAGAR ni ALARGAR un temporizador de conversación activo: esos
   * cambios llegan por el canal deliberado o no llegan. Acortar o
   * encender vía chat sigue el camino de siempre.
   */
  private async adoptIncomingTimerFromChat(
    peerKey: string,
    timer: { sec: number; v: number },
  ): Promise<void> {
    try {
      const current = await getContactDisappear(peerKey);
      if (current.sec > 0 && (timer.sec === 0 || timer.sec > current.sec)) return;
    } catch {
      /* best-effort: sin lectura, se adopta como antes */
    }
    await this.adoptIncomingTimer(peerKey, timer);
  }

  /**
   * Adopta el temporizador de la conversación que trae un mensaje o un aviso
   * del contacto, si es más nuevo (UPDATE condicional y atómico en el store).
   */
  private async adoptIncomingTimer(peerKey: string, timer: { sec: number; v: number }): Promise<void> {
    try {
      await adoptContactDisappear(peerKey, timer.sec, timer.v);
      // Si el contacto ya trae la versión que le avisamos, el aviso llegó.
      await clearPendingDisappear(peerKey, timer.v);
      // Misma regla que al activarlo yo: lo ya sellado de esta conversación
      // deja de viajar desde este teléfono.
      if (timer.sec > 0) await this.relayForgetSealedFor(peerKey);
    } catch {
      /* best-effort: el mensaje ya está guardado */
    }
  }

  /** Sesiones cuyo estado v5 ya se guardó (para no escribir en cada frame). */
  private v5Recorded = new WeakSet<P2PSession>();
  private async recordV5Capability(key: string, session: P2PSession): Promise<void> {
    if (this.v5Recorded.has(session)) return;
    let value: boolean | null = null;
    if (session.usesV5) value = true;
    else if (session.peerDeclinedV5) value = false;
    if (value === null) return;
    this.v5Recorded.add(session);
    try {
      await setContactV5Capable(key, value);
    } catch {
      /* best-effort */
    }
  }

  /**
   * Aviso de posible degradación: este teléfono tiene v5, el contacto ya lo
   * usó antes y no lo ha apagado (ningún frame suyo auténtico lo dice), pero
   * la sesión actual sigue en clásico pasado el margen de arranque. Puede
   * ser que alguien descartara la oferta en el aire.
   */
  async sessionV5Warning(peerPkHex: string): Promise<boolean> {
    const key = peerPkHex.toLowerCase();
    const session = this.sessions.get(key);
    if (!session || !session.isPeerLive || session.usesV5 || session.peerDeclinedV5) return false;
    if (!isFeatureEnabled("p2p.ratchetV5")) return false;
    if (Date.now() - session.createdAt < V5_HOLD_MS + 2000) return false;
    try {
      return await isContactV5Capable(key);
    } catch {
      return false;
    }
  }

  /**
   * Nada con contenido sale en clásico hacia un contacto que tiene v5 y no lo
   * ha apagado. Antes se esperaban 5 s y se mandaba igual, con un aviso: a un
   * atacante le bastaba tirar UN frame en el aire para que la conversación
   * fuera solo con X25519 y poder abrirla con un ordenador cuántico futuro.
   * Ahora el mensaje se queda en cola, y si v5 no arranca se corta la ruta
   * para que la reconexión de siempre lo intente otra vez desde cero.
   */
  private async classicRefused(key: string, session: P2PSession): Promise<boolean> {
    if (session.usesV5) return false;
    if (this.pqPins?.has(key)) {
      // El «no tengo v5» solo va con firma clásica: aquí no basta. Se espera
      // en cola y la pantalla lo dice (ver pqStatus).
      if (session.peerDeclinedV5) return true;
    } else if (!isFeatureEnabled("p2p.ratchetV5") || session.peerDeclinedV5) return false;
    let capable = false;
    try {
      capable = this.pqPins?.has(key) || (await isContactV5Capable(key));
    } catch {
      return false;
    }
    if (!capable || session.usesV5) return false;
    if (!session.v5Overdue) {
      this.scheduleHoldFlush(key, session);
    } else if (!this.v5Dropped.has(session)) {
      this.v5Dropped.add(session);
      await this.transport.disconnect(key).catch(() => {}); // silencio-justificado: si la ruta ya no está, no hay nada que cortar
    }
    return true;
  }

  /** Guarda las claves para la próxima conexión y avisa si faltaba la anterior. */
  private async recordV5Chain(key: string, session: P2PSession): Promise<void> {
    const status = session.v5Chain;
    const next = status ? session.takeNextV5Chains() : null;
    if (!next) return;
    // `known`: sin haber cargado lo que había no se acusa a nadie.
    const known = this.v5Chains !== null;
    (this.v5Chains ??= new Map()).set(key, next);
    try {
      await saveV5Chains(key, next, known && status === "missing");
    } catch {
      /* sin guardar, la próxima conexión usa la anterior: los dos lados la conservan */
    }
  }

  /** ¿La última conexión no reconoció la clave de la anterior? Se quita al volver a comparar. */
  async chainAlert(peerPkHex: string): Promise<boolean> {
    try {
      return await hasV5ChainAlert(peerPkHex);
    } catch {
      return false;
    }
  }

  /**
   * Estado de la comprobación poscuántica con un contacto:
   * - verified: esta conexión comprobó la firma de la clave de su QR.
   * - failed: la última conexión no pudo probarla y se cortó.
   * - waiting: su QR la trae, pero él dice no tener v5; los mensajes esperan.
   * - pinned: su QR la trae y ahora mismo no hay conexión comprobada.
   * - none: su QR es de antes de esto.
   */
  pqStatus(peerPkHex: string): "verified" | "failed" | "waiting" | "pinned" | "none" {
    const key = peerPkHex.toLowerCase();
    if (!this.pqPins?.has(key)) return "none";
    const session = this.sessions.get(key);
    if (session?.pqVerified && session.usesV5) return "verified";
    if (this.pqFailed.has(key)) return "failed";
    return session?.peerDeclinedV5 ? "waiting" : "pinned";
  }

  /** Espera a que arranque v5 antes de un envío directo. */
  private async waitForV5Hold(session: P2PSession): Promise<void> {
    while (session.holdForV5) {
      await new Promise((r) => setTimeout(r, Math.min(100, session.v5HoldRemainingMs + 10)));
    }
  }

  /** ¿La sesión con este contacto ya cifra en v5? (indicador de la UI). */
  sessionUsesV5(peerPkHex: string): boolean {
    return this.sessions.get(peerPkHex.toLowerCase())?.usesV5 === true;
  }

  /** Borra los mensajes temporales vencidos (al arrancar y al volver a primer plano). */
  async purgeExpiredMessages(): Promise<number> {
    this.assertLive();
    return deleteExpiredMessages();
  }

  /** Temporizador de la conversación con un contacto (segundos, 0 = apagado). */
  async getDisappearingTimer(peerPkHex: string): Promise<number> {
    this.assertLive();
    return getContactDisappearSec(peerPkHex);
  }

  /**
   * Cambia el temporizador. Vale para los mensajes nuevos; el contacto lo
   * adopta al recibir tu siguiente mensaje.
   */
  async setDisappearingTimer(peerPkHex: string, sec: number): Promise<void> {
    this.assertLive();
    await setContactDisappearSec(peerPkHex, sec);
    // Al activarlo, los sobres ya sellados de esta conversación dejan de
    // viajar desde este teléfono (nunca viajan mensajes temporales).
    if (sec > 0) await this.relayForgetSealedFor(peerPkHex);
  }

  /**
   * La pantalla del chat muestra la conversación: arranca la cuenta atrás de
   * los mensajes recibidos (para quien recibe, empieza al verlos).
   */
  async markConversationSeen(peerPkHex: string): Promise<number> {
    this.assertLive();
    return startIncomingTimers(peerPkHex);
  }

  /** Bandeja de entrada sin leer (y la marca como leída). */
  async readInbox(): Promise<P2PStoredMessage[]> {
    return (await this.readInboxWithHidden()).messages;
  }

  /**
   * 0.1.46: como readInbox, pero los mensajes TEMPORALES no se entregan
   * (el asistente los guardaría en su historial, fuera del temporizador) ni
   * se marcan como leídos: solo se cuentan. Se leen en el chat NIDO.
   */
  async readInboxWithHidden(): Promise<{ messages: P2PStoredMessage[]; hiddenTemporal: number }> {
    this.assertLive();
    const all = await getUnreadInbox();
    this.assertLive();
    const unread = all.filter((m) => !((m.ttlSec ?? 0) > 0));
    const hiddenTemporal = all.length - unread.length;
    for (const m of unread) {
      // M-6: una agent_task encolada NO se marca como leída al leer la
      // bandeja: sigue pendiente de aprobación explícita. Marcarla "read"
      // la sacaría silenciosamente de la bandeja de aprobación.
      if (m.type === "agent_task" && m.status === "queued") continue;
      await markMessageStatus(m.id, "read");
    }
    return { messages: unread, hiddenTemporal };
  }

  async pendingOutbox(): Promise<P2PStoredMessage[]> {
    this.assertLive();
    return getOutbox();
  }

  /**
   * v2.1 (2026-10-05): Envía un envelope pack_share directamente via la
   * sesión P2P (no pasa por el outbox: los chunks necesitan control de
   * flujo propio y la sesión ya aplica anti-replay sobre el envelope id).
   *
   * Usado por PackShareService para OFFER/ACCEPT/DECLINE/CHUNK/CHUNK_ACK/
   * COMPLETE/CANCEL. Si no hay sesión viva, el envío falla silenciosamente
   * (el servicio maneja el reintento/timeout).
   */
  async sendPackShare(
    peerPkHex: string,
    action: "OFFER" | "ACCEPT" | "DECLINE" | "CHUNK" | "CHUNK_ACK" | "COMPLETE" | "CANCEL",
    sessionId: string,
    data: Record<string, unknown>
  ): Promise<boolean> {
    this.assertLive();
    if (!this.myPk) {
      const identity = await getIdentity();
      this.assertLive();
      if (!identity) return false;
      this.myPk = identity.publicKey;
    }
    const key = peerPkHex.toLowerCase();
    const session = this.sessions.get(key);
    if (!session || !session.isPeerLive || !this.transport.available) return false;
    await this.waitForV5Hold(session);
    if (await this.classicRefused(key, session)) return false;
    this.assertLive();
    try {
      const envelope = makeEnvelope(
        "pack_share",
        newId(),
        this.myPk,
        key,
        { action, sessionId, data }
      );
      this.assertLive();
      await this.transport.sendFrame(key, session.pack(envelope));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Envía una respuesta de negociación firmada (ACCEPT/DECLINE/COUNTER) al peer.
   * Crea el mensaje firmado con la identidad local, lo envuelve en un
   * P2PEnvelope type="negotiation" y lo envía por el transporte.
   * Retorna true si se envió, false si no hay sesión viva/transporte.
   */
  async sendNegotiationResponse(
    peerPkHex: string,
    action: "ACCEPT" | "DECLINE" | "COUNTER" | "PROPOSE",
    negotiationId: string,
    signed: Record<string, unknown>
  ): Promise<boolean> {
    this.assertLive();
    if (!this.myPk) {
      const identity = await getIdentity();
      this.assertLive();
      if (!identity) return false;
      this.myPk = identity.publicKey;
    }
    const key = peerPkHex.toLowerCase();
    const session = this.sessions.get(key);
    if (!session || !session.isPeerLive || !this.transport.available) return false;
    await this.waitForV5Hold(session);
    if (await this.classicRefused(key, session)) return false;
    this.assertLive();
    try {
      const envelope = makeEnvelope(
        "negotiation",
        newId(),
        this.myPk,
        key,
        { action, negotiationId, signed }
      );
      this.assertLive();
      await this.transport.sendFrame(key, session.pack(envelope));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Envía un mensaje de tarea delegada (TASK_REQUEST/STATUS/RESULT/CANCEL/
   * REJECT) al peer. Crea el envelope type="delegation" y lo envía por el
   * transporte. TESTFIX-2026-10-08 (Fix 7).
   * Retorna true si se envió, false si no hay sesión viva/transporte.
   */
  async sendDelegationMessage(
    peerPkHex: string,
    taskType: string,
    body: Record<string, unknown>
  ): Promise<boolean> {
    this.assertLive();
    if (!this.myPk) {
      const identity = await getIdentity();
      this.assertLive();
      if (!identity) return false;
      this.myPk = identity.publicKey;
    }
    const key = peerPkHex.toLowerCase();
    const session = this.sessions.get(key);
    if (!session || !session.isPeerLive || !this.transport.available) return false;
    await this.waitForV5Hold(session);
    if (await this.classicRefused(key, session)) return false;
    this.assertLive();
    try {
      const envelope = makeEnvelope(
        "delegation",
        newId(),
        this.myPk,
        key,
        { taskType, body }
      );
      this.assertLive();
      await this.transport.sendFrame(key, session.pack(envelope));
      return true;
    } catch {
      return false;
    }
  }

  /**
   * 0.1.47: se llama al guardar un mensaje entrante NUEVO (chat o tarea).
   * El servicio compartido lo usa para el aviso genérico de mensaje nuevo.
   */
  onIncomingMessage: ((peerPkHex: string, type: string) => void) | null = null;
  /**
   * T-13 (m-55): cuota del aviso entrante. La pantalla reproduce un sonido
   * y vibra con CADA aviso: una ráfaga de 20 mensajes del mismo par eran
   * 20 avisos. Un aviso por par y ventana (30 s); el mensaje se guarda
   * igual y el contador de no leídos no se toca. Solo se calla la señal.
   */
  private incomingSignalLastAt = new Map<string, number>();

  private signalIncoming(peerKey: string, type: string): void {
    const now = Date.now();
    const last = this.incomingSignalLastAt.get(peerKey);
    if (last !== undefined && now - last < incomingSignalWindowMs) return;
    this.incomingSignalLastAt.set(peerKey, now);
    if (this.incomingSignalLastAt.size > 512) {
      // Higiene simple: fuera las entradas ya fuera de ventana.
      for (const [k, t] of this.incomingSignalLastAt) {
        if (now - t >= incomingSignalWindowMs) this.incomingSignalLastAt.delete(k);
      }
    }
    try {
      this.onIncomingMessage?.(peerKey, type);
    } catch {
      /* el aviso nunca afecta a la recepción */
    }
  }

  /** Respaldo: si el frame v5 no llega a tiempo, la cola sale igual. */
  private holdTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private scheduleHoldFlush(key: string, session: P2PSession): void {
    if (this.holdTimers.has(key)) return;
    const t = setTimeout(() => {
      this.holdTimers.delete(key);
      if (this.destroyed) return;
      void this.flushOutbox(key).catch(() => {});
    }, session.holdForV5 ? session.v5HoldRemainingMs + 50 : 1000);
    if (typeof (t as unknown as { unref?: () => void }).unref === "function") {
      (t as unknown as { unref: () => void }).unref();
    }
    this.holdTimers.set(key, t);
  }

  /**
   * Manda el aviso de cambio de temporizador (tipo "settings"), como Signal
   * al cambiar el temporizador. Las versiones anteriores lo descartan.
   */
  private timerNoticeSent = new WeakSet<P2PSession>();
  private async sendPendingTimerNotice(key: string, session: P2PSession): Promise<void> {
    if (!this.myPk || this.timerNoticeSent.has(session)) return;
    try {
      const pending = await getPendingDisappear(key);
      if (!pending) return;
      const env = makeEnvelope("settings", newId(), this.myPk, key, {
        disappear: { sec: pending.sec, v: pending.v },
      });
      await this.transport.sendFrame(key, session.pack(env));
      // Una vez por sesión. El aviso NO se da por entregado aquí (no lleva
      // ACK): sigue pendiente hasta que un frame del contacto traiga ya esa
      // versión (ver adoptIncomingTimer), y se repite en cada sesión nueva.
      this.timerNoticeSent.add(session);
    } catch {
      /* queda pendiente: se reintenta en la próxima sesión */
    }
  }

  /* ---------- Mensajes de amigo en amigo (src/p2p/relay, docs/RELAY.md) ---------- */

  /**
   * Generación del relay ya sincronizada con cada sesión. Solo se vuelve a
   * mirar el estado del relay para una sesión cuando cambió algo (un sobre
   * nuevo, una clave de buzón, el ajuste): un frame normal no lo carga.
   */
  private relaySynced = new WeakMap<P2PSession, number>();

  private relayOn(): boolean {
    return isFeatureEnabled("p2p.relay");
  }

  /**
   * T-14 (m-51): ¿sello sobres con MIS mensajes para que los lleven los
   * contactos? Interruptor propio en la tarjeta del relevo, distinto del
   * maestro y del de llevar sobres de otros: apagado, un mensaje que no
   * sale en directo se queda en este teléfono y no viaja de mano en mano.
   */
  private relaySendOn(): boolean {
    return isFeatureEnabled("p2p.relaySend");
  }

  private async relayMe(): Promise<relay.Me | null> {
    if (!this.myPk) return null;
    const signing = await getSigningKeypair();
    const id = await getIdentity();
    if (!id || toHex(id.publicKey).toLowerCase() !== toHex(this.myPk).toLowerCase()) return null;
    return { pkHex: toHex(this.myPk).toLowerCase(), signSecretKey: signing.secretKey, idSecretKey: id.secretKey };
  }

  /**
   * Firma Ed25519 (del QR) de cada contacto vivo y no revocado, para
   * verificar sobres y claves de buzón. Un contacto revocado no puede
   * escribirme ni por amigos, ni darme sobres, ni recibir los míos.
   */
  private async relaySigBook(): Promise<(pk: string) => string | null> {
    const map = new Map<string, string>();
    for (const c of await listContacts()) {
      if (!c.sigPkHex || c.supersededBy !== null) continue;
      if (await this.isRevoked(c.pkHex)) continue;
      map.set(c.pkHex.toLowerCase(), c.sigPkHex.toLowerCase());
    }
    return (pk) => map.get(pk.toLowerCase()) ?? null;
  }

  /**
   * Sincroniza una sesión viva: mi saludo (si hace falta) y los sobres que
   * le tocan, en tandas. Solo se confirman (se borran o gastan copia) los
   * sobres que salieron de verdad; si el envío se corta, siguen aquí.
   */
  private async relaySync(key: string, session: P2PSession): Promise<void> {
    if (!this.relayOn() || !this.myPk) return;
    const gen = relay.relayGeneration();
    if (this.relaySynced.get(session) === gen) return;
    this.relaySynced.set(session, gen);
    try {
      const me = await this.relayMe();
      if (!me) return;
      const now = Date.now();
      const hello = await relay.helloFor(me, now, key);
      const plan = await relay.handoffFor(key, now);
      this.assertLive();
      if (!hello.needed && plan.envelopes.length === 0) return;
      const parts = relay.batches(plan.envelopes);
      if (parts.length === 0) parts.push([]);
      const deliveredSet = new Set(plan.delivered);
      for (let i = 0; i < parts.length; i++) {
        const put = parts[i];
        const payload: Record<string, unknown> = put.length ? { put } : {};
        if (i === 0 && hello.needed) Object.assign(payload, { prekey: hello.prekey, carries: hello.carries });
        if (Object.keys(payload).length === 0) continue;
        this.assertLive();
        if (this.sessions.get(key) !== session) throw new Error("sesión sustituida");
        const env = makeEnvelope("carry", newId(), this.myPk, key, payload);
        await this.transport.sendFrame(key, session.pack(env));
        if (i === 0 && hello.needed) await relay.markHelloSent(key, hello, now);
        const eids = put.map((e) => e.eid);
        await relay.confirmHandoff(
          key,
          eids.filter((e) => deliveredSet.has(e)),
          eids.filter((e) => !deliveredSet.has(e)),
        );
      }
    } catch {
      // Nunca afecta a la mensajería directa; se reintenta en el próximo frame.
      this.relaySynced.delete(session);
    }
  }

  /** Algo cambió en el relay: sincroniza todas las sesiones vivas. */
  private async relaySyncAll(): Promise<void> {
    for (const [key, session] of [...this.sessions.entries()]) {
      if (!session.isPeerLive || !this.transport.available) continue;
      // Un contacto bloqueado tampoco entra en la sincronización del relevo.
      if (await isContactBlocked(key)) continue;
      if (session.holdForV5) {
        // La sesión espera su primer frame v5: se sincroniza al vaciar la
        // cola cuando acabe la espera (flushOutbox → relaySync).
        this.scheduleHoldFlush(key, session);
        continue;
      }
      if (await this.classicRefused(key, session)) continue;
      await this.relaySync(key, session);
    }
  }

  /**
   * Retira los sobres propios de chat de una conversación: los mensajes de
   * esa conversación que siguen en la bandeja de salida sin entregarse
   * (en cola o enviados sin acuse). Los ya entregados no están en esas
   * listas, y los acuses no viven en el registro de sobres propios, así
   * que ninguno de los dos se toca. Best-effort, como el resto del relevo.
   */
  private async relayForgetSealedFor(peerPkHex: string): Promise<void> {
    if (!this.relayOn()) return;
    try {
      const peer = peerPkHex.toLowerCase();
      const pending = [...(await getOutbox()), ...(await getSentOutbox())];
      for (const m of pending) {
        if (m.type === "chat" && m.peerPk.toLowerCase() === peer) await relay.forgetOwn(m.id).catch(() => {});
      }
    } catch {
      /* best-effort: activar el temporizador nunca falla por el relevo */
    }
  }

  /** Sella un mensaje mío para que lo lleven mis contactos, y lo reparte a los conectados. */
  /** Última causa de que un mensaje propio no saliera en sobre (H-5). */
  private relaySealMiss: relay.SealOwnResult | null = null;

  /** La causa del último sobre propio que no se selló, si la hubo. */
  lastRelaySealMiss(): relay.SealOwnResult | null {
    return this.relaySealMiss;
  }

  private async relaySealOwn(to: string, id: string, kind: "chat" | "receipt", text: string): Promise<void> {
    if (!this.relayOn()) return;
    // T-14 (m-51): con el envío por relevo apagado no se sella nada nuevo.
    if (!this.relaySendOn()) return;
    try {
      const me = await this.relayMe();
      if (!me) return;
      const res = await relay.sealOwnDetailed(me, to, id, kind, text, Date.now());
      this.relaySealMiss = res === "sealed" ? null : res;
      // T-14 (m-49): la causa también a nivel de servicio, para que la
      // tarjeta del relevo la enseñe (este objeto no la alcanza).
      relay.noteSealMiss(res);
      if (res === "sealed") await this.relaySyncAll();
    } catch {
      /* best-effort */
    }
  }

  private async handleCarry(key: string, payload: unknown): Promise<void> {
    if (!this.relayOn()) return;
    let res: relay.CarryIncoming;
    try {
      const me = await this.relayMe();
      if (!me) return;
      res = await relay.receive(key, payload, me, await this.relaySigBook(), Date.now());
    } catch {
      return;
    }
    this.assertLive();
    for (const c of res.chats) {
      const from = c.from.toLowerCase();
      // Cierre Play (tanda 2): el relevo de amigos tampoco entrega nada
      // de un autor bloqueado (mismo descarte silencioso que el directo).
      if (await isContactBlocked(from)) continue;
      // T-12 (M-24 capas 2 y 3): lo traído por relay también es texto que
      // un par me hace persistir: mismo tope de texto y misma cuota de
      // volumen (clave: el autor, que es quien llena mi almacenamiento).
      // Si se descarta, no hay acuse: quien lo escribió lo seguirá
      // intentando, igual que cuando el guardado falla.
      if (c.text.length > inboundQuota.chatTextLimit) {
        inboundQuota.noteOversizedText();
        continue;
      }
      if (!inboundQuota.tryPersist(from, new TextEncoder().encode(c.text).length)) continue;
      try {
        // El mismo message_id que usaría el envío directo: si luego llega
        // también directo, se reconoce como repetido y solo se re-confirma.
        let isNew = false;
        if (!(await messageExists(c.id))) {
          isNew = await saveMessage({ id: c.id, dir: "in", peerPk: from, type: "chat", text: c.text, status: "delivered", ts: c.ts });
        }
        this.assertLive();
        if (isNew) {
          await relay.markArrivedViaFriends(c.id).catch(() => {});
          this.signalIncoming(from, "chat");
        }
      } catch {
        // No se pudo guardar: sin acuse (quien lo escribió lo seguirá intentando).
        continue;
      }
      // Acuse autenticado de vuelta, también de amigo en amigo (solo tras guardar).
      await this.relaySealOwn(from, newId(), "receipt", c.id);
    }
    for (const r of res.receipts) {
      try {
        const row = await getOutboundMessage(r.id);
        if (!row || row.peerPk.toLowerCase() !== r.from.toLowerCase() || row.type !== "chat") continue;
        if (row.status === "queued" || row.status === "sent" || (row.status === "failed" && row.failureReason === "timeout")) {
          await this.transitionToDelivered(row.id);
        } else {
          await relay.forgetOwn(row.id);
        }
      } catch {
        /* best-effort */
      }
    }
  }

  private async flushOutbox(peerPkHex: string): Promise<void> {
    const key = peerPkHex.toLowerCase();
    const session = this.sessions.get(key);
    // Solo se vacía hacia sesiones vivas: el peer demostró conocer la
    // clave de esta sesión. Sin liveness, un HELLO repetido podría
    // tragarse mensajes en una sesión que el peer real no comparte.
    if (!session || !session.isPeerLive || !this.transport.available) return;
    // Auditoría de Claude (cierre Play, tanda 2): un contacto bloqueado no
    // recibe la cola, ni el aviso de temporizador, ni la sincronización del
    // relevo de amigos (su clave de buzón y los sobres que le tocarían).
    if (await isContactBlocked(key)) return;
    if (session.holdForV5) {
      this.scheduleHoldFlush(key, session);
      return;
    }
    if (await this.classicRefused(key, session)) return;
    // 0.1.46: aviso de temporizador pendiente (el usuario lo cambió).
    await this.sendPendingTimerNotice(key, session);
    // De amigo en amigo: mi clave de buzón y los sobres que le tocan (solo si cambió algo).
    await this.relaySync(key, session);
    const outbox = await getOutbox();
    this.assertLive();
    if (!this.myPk) return;
    // N6: primero los 'queued' (primer intento), luego los 'sent' cuyo
    // timer expiró mientras no había sesión (el timer se pausó en la
    // desconexión — §4.3): reintentan aquí o agotan su presupuesto.
    for (const msg of outbox) {
      if (msg.peerPk.toLowerCase() !== key) continue;
      try {
        const ok = await this.attemptOutboundSend(msg.id);
        if (!ok) break; // se perdió el peer; el resto sigue en cola
      } catch {
        break;
      }
    }
    const now = Date.now();
    for (const msg of await getSentOutbox()) {
      if (msg.peerPk.toLowerCase() !== key) continue;
      const last = this.lastAttemptAt.get(msg.id);
      if (last !== undefined && now - last < ACK_TIMEOUT_MS) continue; // timer aún vivo
      this.cancelAckTimer(msg.id);
      const attempts = await incrementAckAttempts(msg.id);
      this.assertLive();
      if (attempts > ACK_MAX_ATTEMPTS) {
        await markOutboundFailed(msg.id, "timeout");
        continue;
      }
      try {
        const ok = await this.attemptOutboundSend(msg.id);
        if (!ok) break;
      } catch {
        break;
      }
    }
  }
}


/**
 * 0.1.46: temporizador que trae un payload de chat ({ttl, ttl_v}). null si
 * no trae (peer anterior) o si los valores no son válidos.
 */
function incomingTimer(payload: Record<string, unknown>): { sec: number; v: number } | null {
  const sec = payload.ttl;
  const v = payload.ttl_v ?? 0;
  if (typeof sec !== "number" || typeof v !== "number") return null;
  if (!Number.isInteger(v) || v < 0 || v > 1_000_000) return null;
  try {
    if (!isValidDisappearSec(sec)) return null;
  } catch {
    return null;
  }
  return { sec, v };
}
