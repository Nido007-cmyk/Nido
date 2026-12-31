/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * nativeTransport.ts — NIDO: transporte Bluetooth real sobre el módulo
 * nativo `nido-p2p` (Kotlin RFCOMM).
 *
 * El módulo nativo solo mueve bytes con framing [u32 BE][payload] y emite
 * frames completos en base64. Este adaptador implementa `P2PTransport`:
 * direcciona conexiones por MAC, hace el handshake de presentación
 * (HELLO v3 + CONFIRM v1) y entrega a `NidoMessenger` solo peers con
 * sesión válida.
 *
 * Handshake v3 autenticado con context binding (R4; ver
 * docs/HANDSHAKE_THREAT_MODEL.md y
 * ~/workspace/audits/r4-hello-v2-design-packet-2026-09-28.md):
 *  1. Al establecerse el socket (saliente o entrante), cada lado envía un
 *     frame HELLO en claro: {"t":"nido-hello","v":3,"pk","eph","nonce","ts","sig"}.
 *  2. `sig` es Ed25519 sobre ("nido-hello-v3"|pk|eph|nonce|ts) con la clave
 *     de firma entregada en el QR de emparejamiento. Sin firma válida no
 *     hay sesión: un MITM no puede sustituir el efímero ni "refrescar" el ts.
 *  3. Tras validar el HELLO del peer (incluido el INSERT atómico anti-replay
 *     en la cache persistente), cada lado envía CONFIRM v1:
 *     {"t":"nido-confirm","v":1,"pk","cn","pn","sig"}, firmando AMBOS nonces
 *     (el propio y el del peer) con su clave Ed25519. Esto liga la
 *     confirmación al transcript vivo de ESTA conexión: un HELLO capturado
 *     de otro contexto no puede producir el CONFIRM correspondiente.
 *  4. INVARIANTE CENTRAL (R4): un HELLO solo NUNCA modifica pkToMac/macToPk.
 *     La ruta y la sesión se establecen ÚNICAMENTE después de verificar un
 *     CONFIRM válido ligado a ambos nonces de esa conexión.
 *  5. Se notifica `onHandshakeComplete(pk, myEphSecret, theirEphPk,
 *     myNonce, theirNonce)` para que el messenger derive la sesión ligada
 *     a ambos nonces (un HELLO repetido no resucita sesiones).
 *  6. Cooldown por peer: un segundo handshake con ruta viva dentro de 10 s
 *     se rechaza (anti-spam de HELLO repetidos).
 */
import type {
  P2PTransport,
  P2PTransportEvents,
  P2PPeerInfo,
} from "./transport";
import { NativeP2PTransport } from "./transport";
import {
  buildHelloSignMessageV3,
  buildConfirmSignMessage,
  buildConfirmSignMessageV2,
  fromHex,
  generateEphemeral,
  HANDSHAKE_NONCE_BYTES,
  randomNonce,
  signDetached,
  toHex,
  verifyDetached,
} from "./crypto";
import { getIdentity, getSigningKeypair, findContactByPk, listContacts } from "./store";
import { openRevoked, sealRevoked } from "./revokedSeal";
import {
  PRIVATE_CHECK_FAILED,
  PRIVATE_ONLY_NO_TARGET,
  PRIVATE_ONLY_OLD_CONTACT,
  PRIVATE_ONLY_PLAIN_HELLO,
} from "./privateHello";
import {
  derivePairKey,
  isSealedFrame,
  openFromAnyContact,
  openWithPairKey,
  parseSealed,
  sealHandshakeFrame,
} from "./sealedHandshake";
import { defaultHelloNonceCache, type HelloNonceCache } from "./nonceCache";
import { globalRevocationRegistry } from "./replayProtection";
import {
  buildConfirmV1,
  CONFIRM_WAIT_MS,
  HELLO_TS_SKEW_S,
  HELLO_TYPE_V3,
  HELLO_VERSION,
  MAX_HANDSHAKE_BODY_BYTES,
  NONCE_CACHE_WINDOW_S,
  parseConfirm,
  tieBreakKey,
} from "./handshakeV3";
import { encodeBase64, decodeBase64 } from "./base64";
import { inboundQuota } from "./inboundQuota";
import { networkAudit } from "../privacy/networkAudit";
import { withPermissionRequest } from "./permissionGuard";
import { openAndExpectReturn } from "../utils/systemDialogs";

/** Subconjunto estructural de los bindings de `nido-p2p` (sin expo en tests). */
export interface NidoP2PBindings {
  isBluetoothEnabled(): boolean;
  requestPermissions(): Promise<boolean>;
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;
  requestDiscoverable?(): Promise<void>;
  startServer(): Promise<void>;
  stopServer(): Promise<void>;
  /** Textos del aviso persistente de Mensajes NIDO (opcional en binarios viejos). */
  setServiceTexts?(title: string, text: string, channel: string, description: string): void;
  /**
   * DIAG-2026-10-07: estado del servidor RFCOMM nativo. Síncrona.
   * { alive: el accept loop está vivo; acceptedCount: conexiones aceptadas;
   *   lastAcceptAt: epoch ms del último accept (0 si ninguno). }
   * Opcional: módulos viejos sin este diagnóstico devuelven undefined.
   */
  getServerStatus?(): { alive: boolean; acceptedCount: number; lastAcceptAt: number };
  connect(address: string): Promise<{ address: string; name: string | null }>;
  sendFrame(address: string, base64: string): Promise<void>;
  disconnect(address: string): Promise<void>;
  /**
   * Apagado nativo total (B/F4): detiene discovery/servidor y CIERRA los
   * sockets RFCOMM activos en el módulo Kotlin. Existe en
   * `modules/nido-p2p/src/index.ts`; este binding estructural lo expone
   * para que `NidoBluetoothTransport.shutdownNative()` pueda invocarlo
   * desde la destrucción terminal del messenger.
   */
  shutdown(): Promise<void>;
  /**
   * BUG-6-2026-10-07: dispositivos emparejados a nivel OS (no requieren
   * discovery). El barrido de handleConnectPaired solo probaba MACs
   * descubiertas; como la app nunca pide visibilidad Bluetooth, la tablet
   * peer jamás aparecía en "nearby" y el barrido probaba ~20 aparatos
   * ajenos sin llegar nunca a la receptora (que no mostraba nada).
   */
  getBondedDevices(): Promise<Array<{ address: string; name: string | null }>>;
  /**
   * Respaldo Wi-Fi local (TCP + mDNS, solo red local). Opcional: módulos
   * nativos anteriores no lo tienen y el transporte se comporta como antes.
   * Los peers llegan por onDeviceFound con dirección "LAN:ip:puerto".
   */
  startLan?(): Promise<void>;
  stopLan?(): Promise<void>;
  /**
   * T-12 (m-37): avisa al módulo LAN de que esta dirección ya autenticó
   * (ruta establecida tras verificar el CONFIRM firmado). Solo entonces
   * el lector nativo retira el timeout del socket; sin esta señal, una
   * conexión que saludó pero nunca autenticó muere al vencer la gracia
   * post-saludo. Opcional: módulos nativos anteriores no lo tienen.
   */
  markLanAuthenticated?(address: string): void;
  addListener(event: "onDeviceFound", fn: (d: { address: string; name: string | null }) => void): () => void;
  addListener(event: "onDiscoveryFinished", fn: () => void): () => void;
  addListener(
    event: "onConnected",
    fn: (e: { address: string; name: string | null; incoming: boolean }) => void,
  ): () => void;
  addListener(event: "onFrame", fn: (e: { address: string; base64: string }) => void): () => void;
  addListener(event: "onDisconnected", fn: (e: { address: string }) => void): () => void;
  addListener(event: "onError", fn: (e: { message: string }) => void): () => void;
}

let bindingsCache: NidoP2PBindings | null | undefined;

/** Carga perezosa de los bindings; null si el módulo nativo no está compilado. */
export function loadNidoP2PBindings(): NidoP2PBindings | null {
  if (bindingsCache !== undefined) return bindingsCache;
  try {
    // `require` perezoso: en tests/node (sin expo) esto lanza y se tolera.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    bindingsCache = require("nido-p2p") as NidoP2PBindings;
  } catch {
    bindingsCache = null;
  }
  return bindingsCache;
}

/** Mejor transporte disponible: Bluetooth real o stub que falla explícito. */
export function createPlatformTransport(): P2PTransport {
  const b = loadNidoP2PBindings();
  return b ? new NidoBluetoothTransport(b) : new NativeP2PTransport();
}

const MAC_RE = /([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}/;
/** Un saludo sellado para otra persona: se cuelga sin más, no es un fallo de quien lo recibe. */
class NotForMeError extends Error {}

/** Dirección Wi-Fi local que emite el módulo nativo: "LAN:<ipv4>:<puerto>". */
const LAN_RE = /LAN:(\d{1,3}(?:\.\d{1,3}){3}):(\d{1,5})/i;
const HELLO_TIMEOUT_MS = 15_000;
/** Esperas entre llamadas a un NIDO que se ve en la Wi-Fi y aún no contesta como contacto. */
/** Tras una caída, un respiro antes de llamar: la Wi-Fi que parpadeó aún está volviendo. */
const LAN_AFTER_DROP_MS = 3_000;
const LAN_REDIAL_MS = [8_000, 15_000, 30_000, 60_000, 120_000, 300_000];
/**
 * Cooldown anti-spam: si ya hay una ruta viva con el peer y su handshake
 * se completó hace menos de esto, un HELLO nuevo se rechaza. Un HELLO
 * repetido (replay) nunca puede sustituir una sesión en uso.
 */
const HANDSHAKE_COOLDOWN_MS = 10_000;

/**
 * R8: cuota de handshakes ENTRANTES por MAC (defensa pre-autenticación).
 * Sin esto, cualquier dispositivo cercano abre un socket RFCOMM, manda un
 * byte y nos fuerza a generar un efímero + firmar (Ed25519), repitiéndolo
 * sin cota: drenaje de batería/CPU, y cada socket vive hasta el timeout
 * de 15 s. 5 intentos por MAC cada 60 s es holgado para uso legítimo (un
 * handshake por conexión; reintentos con backoff) y convierte el abuso en
 * un goteo acotado.
 */
const INBOUND_HANDSHAKE_WINDOW_MS = 60_000;
const INBOUND_HANDSHAKE_MAX_PER_WINDOW = 5;

/**
 * Handshake pendiente por MAC (R4: máquina de estados de dos fases).
 * - "waiting-socket": connect() registrado, aún sin evento onConnected.
 * - "hello-starting": R7: slot reservado sincrónicamente por beginHello
 *   antes del primer await; nuestro HELLO aún no salió. Un frame que llegue
 *   en esta ventana espera a helloReady en vez de perderse (perder el HELLO
 *   del peer = deadlock: él esperaría nuestro CONFIRM eternamente).
 * - "hello-sent": nuestro HELLO v3 ya salió; esperamos el HELLO del peer.
 * - "confirm-sent": HELLO del peer validado y nuestro CONFIRM v1 enviado;
 *   esperamos el CONFIRM del peer. SOLO tras verificarlo se establece la
 *   ruta (invariante central R4).
 * - "awaiting-hello" (AUDIT-2026-10-11, solo Wi-Fi entrante): no revelamos
 *   nada hasta que el otro lado mande un HELLO válido de un contacto.
 * - "responding": validando ese HELLO (frames extra se descartan).
 */
interface PendingHello {
  stage:
    | "waiting-socket"
    | "hello-starting"
    | "hello-sent"
    | "confirm-sent"
    | "awaiting-hello"
    | "responding";
  /**
   * AUDIT-2026-10-11 (LAN-1): respondedor Wi-Fi. Nuestro CONFIRM ya firmado,
   * retenido hasta verificar el CONFIRM del iniciador (así el iniciador
   * procesa nuestro HELLO antes de recibir nuestro CONFIRM: sin carrera).
   */
  pendingConfirm?: Uint8Array;
  /**
   * P2P v4: contacto al que llamamos con saludo sellado (iniciador). Solo se
   * fija si el interruptor está activo y el contacto anunció soportarlo.
   */
  sealTargetPk?: string;
  /** P2P v4: clave de la pareja si ESTE saludo va sellado (ambos lados). */
  sealKey?: Uint8Array;
  /** P2P v4: el peer anunció que entiende el saludo sellado. */
  peerAdvertisesV4?: boolean;
  myEphSecret: Uint8Array;
  myNonce: Uint8Array;
  myNonceHex: string;
  /**
   * R7: promesa del beginHello en vuelo. onNativeFrame la espera cuando el
   * stage es "hello-starting", en vez de ignorar el frame o iniciar un
   * segundo handshake huérfano (carrera original: dos efímeros, uno huérfano
   * sin borrar, dos HELLOs enviados).
   */
  helloReady?: Promise<void>;
  /** Campos del peer (rellenados al validar su HELLO, fase confirm-sent). */
  peerPk?: string;
  peerEphPkHex?: string;
  peerNonceHex?: string;
  /** Clave de firma Ed25519 del contacto (capturada al validar su HELLO). */
  peerSigPkHex?: string;
  /** 0.1.48: mi identidad (hex), para verificar la firma v2 del CONFIRM del peer. */
  myPkHex?: string;
  /** 0.1.48: el CONFIRM del peer traía la firma v2 (con destinatario) y verificó. */
  peerConfirmV2?: boolean;
  // FIX 2026-10-09 (B2): multicast en vez de resolve/reject único. Antes un
  // segundo connect() SOBREESCRIBÍA estos y la primera promise quedaba
  // colgada para siempre (spinner "Connecting…" eterno).
  waiters: Set<{
    resolve: (info: P2PPeerInfo) => void;
    reject: (err: Error) => void;
  }>;
  timer: ReturnType<typeof setTimeout>;
}

export interface HelloPayload {
  pk: string;
  eph: string;
  nonce: string;
  /** Segundos Unix del reloj del remitente (firmado). */
  ts: number;
  sig: string;
  /**
   * P2P v4: el remitente entiende el saludo sellado. Pista NO firmada: un
   * atacante activo solo puede quitarla (el peer sigue en v3, como hoy).
   */
  c4?: boolean;
  /**
   * T-13 (M-22): el remitente sabe ABRIR una respuesta sellada aunque su
   * HELLO salga en claro. Pista NO firmada, misma doctrina que `c4`:
   * quitarla degrada a la respuesta en claro de siempre. Sin ella (un
   * iniciador 0.1.98) la respuesta NUNCA se sella: ese iniciador pone su
   * clave de pareja solo cuando él selló, y una respuesta sellada que no
   * espera le mataría la conexión en vez de protegerla.
   */
  rs?: boolean;
}

/**
 * Valida y parsea un frame HELLO v3 (cuerpo JSON en claro). Lanza si es
 * inválido. El hard cut (§7.1 del packet): v:2 se rechaza en parse con
 * mensaje accionable ("actualiza su app"); v:1 conserva su mensaje
 * heredado. La frescura del `ts` se chequea en handleHello (necesita "now").
 */
export function parseHello(body: Uint8Array): HelloPayload {
  if (body.length > MAX_HANDSHAKE_BODY_BYTES) throw new Error("HELLO demasiado grande.");
  let obj: Record<string, unknown>;
  try {
    // T-12 (m-40): decodificación ESTRICTA. Estos bytes aún no están
    // autenticados; un decodificador permisivo convertiría secuencias
    // UTF-8 inválidas en U+FFFD y el JSON «parsearía» igual, dejando que
    // dos cuerpos distintos colapsen en el mismo objeto. Con fatal:true,
    // lo malformado es simplemente «no es JSON».
    obj = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)) as Record<string, unknown>;
  } catch {
    throw new Error("HELLO no es JSON.");
  }
  // Fuzzing 0.1.46: `null`, un número o un array son JSON válido pero no un
  // objeto; sin esta guarda, leer obj.t lanzaba un TypeError crudo.
  if (typeof obj !== "object" || obj === null || Array.isArray(obj)) {
    throw new Error("HELLO no es un objeto.");
  }
  if (obj.t !== HELLO_TYPE_V3) throw new Error("HELLO de tipo desconocido.");
  if (obj.v === 1) {
    throw new Error(
      "El otro NIDO usa el handshake antiguo sin firma (v1): actualiza su app para conectar.",
    );
  }
  if (obj.v === 2) {
    throw new Error(
      "El otro NIDO usa el handshake v2 (sin confirmación anti-replay): actualiza su app para conectar.",
    );
  }
  if (obj.v !== HELLO_VERSION) throw new Error("HELLO de versión desconocida.");
  const pk = typeof obj.pk === "string" ? obj.pk : "";
  const eph = typeof obj.eph === "string" ? obj.eph : "";
  const nonce = typeof obj.nonce === "string" ? obj.nonce : "";
  const sig = typeof obj.sig === "string" ? obj.sig : "";
  const ts = obj.ts;
  if (!/^[0-9a-fA-F]{64}$/.test(pk)) throw new Error("HELLO sin pk válida.");
  if (!/^[0-9a-fA-F]{64}$/.test(eph)) throw new Error("HELLO sin efímera válida.");
  if (!/^[0-9a-fA-F]{32}$/.test(nonce)) throw new Error("HELLO sin nonce válido.");
  if (typeof ts !== "number" || !Number.isInteger(ts) || ts < 1 || ts >= 2 ** 40) {
    throw new Error("HELLO sin timestamp válido.");
  }
  if (!/^[0-9a-fA-F]{128}$/.test(sig)) throw new Error("HELLO sin firma válida.");
  return {
    pk: pk.toLowerCase(),
    eph: eph.toLowerCase(),
    nonce: nonce.toLowerCase(),
    ts,
    sig: sig.toLowerCase(),
    // Solo presente si el remitente lo anunció (los HELLO de versiones
    // anteriores quedan exactamente como antes).
    ...(obj.c4 === 1 ? { c4: true } : {}),
    ...(obj.rs === 1 ? { rs: true } : {}),
  };
}

/** Construye el cuerpo de un HELLO propio (v3, firmado). */
export function buildHello(
  myPkHex: string,
  myEphPkHex: string,
  nonceHex: string,
  tsSeconds: number,
  sigHex: string,
): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({
      t: HELLO_TYPE_V3,
      v: HELLO_VERSION,
      pk: myPkHex,
      eph: myEphPkHex,
      nonce: nonceHex,
      ts: tsSeconds,
      sig: sigHex,
      // P2P v4: «entiendo el saludo sellado». Las versiones anteriores
      // ignoran campos desconocidos del HELLO.
      c4: 1,
      // T-13 (M-22): «y sé abrir tu respuesta aunque la selles». Con la
      // misma doctrina: campo aditivo que las versiones anteriores
      // ignoran; quien no lo anuncia (0.1.98) recibe la respuesta en
      // claro de siempre, porque no sabría abrir otra cosa.
      rs: 1,
    }),
  );
}

export function extractMac(alias: string): string | null {
  return alias.match(MAC_RE)?.[0]?.toUpperCase() ?? null;
}

/**
 * Extrae una dirección Wi-Fi local ("LAN:ip:puerto") de un alias como
 * "NIDO Wi-Fi (LAN:192.168.1.5:41234)". Valida octetos y puerto.
 */
export function extractLanAddress(alias: string): string | null {
  const m = alias.match(LAN_RE);
  if (!m) return null;
  const ip = m[1]!;
  const port = Number(m[2]);
  if (ip.split(".").some((o) => Number(o) > 255)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return `LAN:${ip}:${port}`;
}

/** ¿La dirección nativa es de Wi-Fi local? */
export function isLanAddress(address: string): boolean {
  return /^LAN:/i.test(address);
}

/** Tipo de transporte para P2PPeerInfo según la dirección nativa. */
function transportOf(address: string): P2PPeerInfo["transport"] {
  return isLanAddress(address) ? "lan" : "bluetooth";
}

/**
 * Clave de la cuota de handshakes entrantes. En Bluetooth la MAC identifica
 * al dispositivo; en Wi-Fi local cada conexión entrante usa un puerto
 * efímero distinto, así que la cuota se aplica por IP (sin el puerto): si
 * no, abrir conexiones nuevas la saltaría.
 */
export function handshakeRateKey(address: string): string {
  return isLanAddress(address) ? address.replace(/:\d+$/, "") : address;
}

export interface NidoBluetoothTransportOpts {
  /**
   * Firma de identidad Ed25519 (HELLO y CONFIRM).
   * Inyectable en tests; por defecto usa la clave del Keystore.
   */
  signHello?: (message: Uint8Array) => Promise<Uint8Array>;
  /**
   * Backend de la cache anti-replay de nonces (R4). Por defecto el
   * persistente (SQLCipher); los tests inyectan uno en memoria.
   */
  nonceCache?: HelloNonceCache;
}

/**
 * Espeja la revocación del transporte (autoritativa, persistida) en el
 * registro en memoria que consultan las capas superiores (pack sharing,
 * grants). Nunca lanza: el espejo no puede romper el transporte.
 * Auditoría 2026-10-10, M3.
 */
function mirrorRevocation(pkLower: string, revoked: boolean): void {
  try {
    if (revoked) globalRevocationRegistry.revokePeer(pkLower, "transport-revoked");
    else globalRevocationRegistry.unrevokePeer(pkLower);
  } catch {
    /* best-effort */
  }
}

/**
 * RECONNECT-AFTER-CRASH 2026-10-10: presupuesto de reconexión automática tras
 * una desconexión no solicitada. Backoff 2s, 4s, 8s, 16s, 32s, 60s (~2 min en
 * total) para cubrir el tiempo que tarda un peer en reabrir la app tras un
 * cierre inesperado.
 */
export const RECONNECT_MAX_ATTEMPTS = 6;
export function reconnectDelayMs(attempt: number): number {
  return Math.min(2000 * 2 ** attempt, 60000);
}

export class NidoBluetoothTransport implements P2PTransport {
  readonly name = "nido-bluetooth";
  readonly available: boolean;

  private bindings: NidoP2PBindings | null;
  private events: P2PTransportEvents | null = null;
  private unsubs: Array<() => void> = [];
  // FIX 2026-10-08 (nav-drop): los listeners nativos se separan en dos
  // grupos. Los de ENLACE (onFrame/onConnected/onDisconnected/onError)
  // deben SOBREVIVIR a stopDiscovery(): si se desuscriben al salir de la
  // pantalla, el socket queda vivo pero sordo — los frames entrantes se
  // pierden y la comunicación se corta aunque las rutas estén intactas.
  // Solo los de DESCUBRIMIENTO (onDeviceFound/onDiscoveryFinished) se
  // limpian al detener el discovery.
  private linkUnsubs: Array<() => void> = [];
  private discoveryUnsubs: Array<() => void> = [];
  /**
   * Bluetooth listo (permisos concedidos y servidor RFCOMM arrancado). Puede
   * ser false con el enlace activo si Bluetooth está apagado o sin permisos
   * y el módulo nativo tiene respaldo Wi-Fi local (startLan).
   */
  private btReady = false;
  private myPkHex = "";
  private macToPk = new Map<string, string>();
  private pkToMac = new Map<string, string>();
  private pending = new Map<string, PendingHello>(); // MAC -> HELLO en curso
  /**
   * FIX 2026-10-09: pks revocados. Un contacto revocado no puede reconectar
   * aunque aparezca en discovery. Se limpia solo con re-pair explícito.
   */
  private readonly revokedPks = new Set<string>();
  // FIX 2026-10-09 (CR-4): persistencia de revocación. El Set en memoria se
  // pierde al reiniciar; el archivo sobrevive.
  private revokedPksLoaded = false;
  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): estado de salud del
   * almacenamiento de revocaciones.
   * - true: el archivo se cargó correctamente o no existía (instalación nueva).
   * - false: el archivo existe pero está corrupto o no se pudo leer.
   *   En este estado, TODAS las conexiones P2P nuevas se bloquean (fail-closed)
   *   hasta que el propietario resuelva explícitamente via resetRevocationStore().
   */
  private revocationStoreHealthy = true;
  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): promesa en curso de carga,
   * para serializar llamadas concurrentes a loadRevokedPks y evitar
   * condiciones de carrera.
   */
  private loadRevokedPksPromise: Promise<void> | null = null;

  /**
   * FIX 2026-10-09 (CR-4): carga la lista de revocados desde disco.
   * Debe llamarse al inicializar el transporte.
   *
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): distingue instalación nueva
   * (archivo inexistente → lista vacía, sano) de archivo corrupto
   * (existe pero no se puede leer/parsear → marca no-saludable, fail-closed).
   * Nunca sustituye silenciosamente una lista corrupta por una vacía.
   */
  async loadRevokedPks(): Promise<void> {
    if (this.revokedPksLoaded) return;
    // Serializar cargas concurrentes.
    if (this.loadRevokedPksPromise) {
      await this.loadRevokedPksPromise;
      return;
    }
    this.loadRevokedPksPromise = this.doLoadRevokedPks();
    try {
      await this.loadRevokedPksPromise;
    } finally {
      this.loadRevokedPksPromise = null;
    }
  }

  private async doLoadRevokedPks(): Promise<void> {
    if (this.revokedPksLoaded) return;
    let FS: typeof import("expo-file-system/legacy") | null = null;
    try {
      FS = await import("expo-file-system/legacy");
    } catch {
      // Módulo no disponible (p. ej. entorno de tests): sin persistencia,
      // pero no es corrupción. Operar solo en memoria, sano.
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      return;
    }
    // Verificar que el módulo es funcional (documentDirectory debe existir).
    if (!FS.documentDirectory) {
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      return;
    }
    let fileExists = false;
    try {
      const path = `${FS.documentDirectory}revoked-peers.json`;
      const info = await FS.getInfoAsync(path);
      fileExists = info.exists === true;
    } catch {
      // No se puede verificar existencia: asumir instalación nueva.
      // No bloquear por un error de infraestructura.
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      return;
    }
    if (!fileExists) {
      // Instalación nueva o nunca se revocó a nadie: lista vacía es correcta.
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      return;
    }
    // El archivo existe: debe ser legible y válido. Solo aquí el fallo
    // implica corrupción (fail-closed).
    try {
      const path = `${FS.documentDirectory}revoked-peers.json`;
      const raw = await FS.readAsStringAsync(path);
      // Auditoría 2026-12-15 (MS9): el archivo va cifrado con una llave
      // del Keystore. openRevoked lanza si no se puede leer con certeza
      // (estructura inválida, llave ausente, descifrado fallido).
      const { pks, legacyPlain } = await openRevoked(raw);
      for (const pk of pks) {
        this.revokedPks.add(pk.toLowerCase());
        mirrorRevocation(pk.toLowerCase(), true);
      }
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      // Un archivo antiguo en claro se reescribe cifrado ahora mismo. Si
      // el guardado falla, sigue en claro y el próximo guardado lo intenta.
      if (legacyPlain) await this.saveRevokedPks();
    } catch {
      // Archivo corrupto o ilegible: FAIL-CLOSED.
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = false;
    }
  }

  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): promesa en curso de guardado,
   * para serializar escrituras concurrentes y evitar que dos saveRevokedPks
   * interfieran via el archivo temporal compartido.
   */
  private saveRevokedPksPromise: Promise<boolean> | null = null;

  /**
   * FIX 2026-10-09 (CR-4): guarda la lista de revocados en disco.
   *
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): escritura atómica
   * (temp + rename) para que una escritura interrumpida no destruya el
   * estado válido anterior. Retorna true si persistió, false si falló.
   * Nunca lanza: el llamante decide cómo reportar el fallo.
   * Las escrituras concurrentes se serializan para evitar carreras en el
   * archivo temporal.
   */
  private async saveRevokedPks(): Promise<boolean> {
    if (this.saveRevokedPksPromise) {
      await this.saveRevokedPksPromise;
    }
    this.saveRevokedPksPromise = this.doSaveRevokedPks();
    try {
      return await this.saveRevokedPksPromise;
    } finally {
      this.saveRevokedPksPromise = null;
    }
  }

  private async doSaveRevokedPks(): Promise<boolean> {
    let FS: typeof import("expo-file-system/legacy") | null = null;
    try {
      FS = await import("expo-file-system/legacy");
    } catch {
      // Sin módulo FS: no hay persistencia posible, pero no es un fallo
      // de escritura. Retornar true para no bloquear revocación en memoria
      // en entornos sin filesystem (tests).
      return true;
    }
    try {
      const dir = FS.documentDirectory;
      const path = `${dir}revoked-peers.json`;
      const tmpPath = `${dir}revoked-peers.json.tmp`;
      // Auditoría 2026-12-15 (MS9): cifrado con la llave del Keystore.
      const payload = await sealRevoked([...this.revokedPks]);
      // 1. Escribir a archivo temporal.
      await FS.writeAsStringAsync(tmpPath, payload);
      // 2. Verificar lo escrito (detectar escritura parcial).
      const verify = await FS.readAsStringAsync(tmpPath);
      if (verify !== payload) {
        throw new Error("verificación de escritura falló");
      }
      // 3. Rename atómico: el archivo real solo se reemplaza si el tmp está completo.
      await FS.moveAsync({ from: tmpPath, to: path });
      return true;
    } catch {
      // Si falla el guardado, la revocación sigue en memoria para esta sesión,
      // pero el llamante debe reportar el fallo (no éxito silencioso).
      return false;
    }
  }

  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): estado de salud del
   * almacenamiento de revocaciones. La UI puede consultarlo para mostrar
   * advertencia y ofrecer recuperación.
   */
  getRevocationStoreStatus(): {
    loaded: boolean;
    healthy: boolean;
    revokedCount: number;
  } {
    return {
      loaded: this.revokedPksLoaded,
      healthy: this.revocationStoreHealthy,
      revokedCount: this.revokedPks.size,
    };
  }

  /**
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): recuperación explícita
   * cuando el almacenamiento está corrupto.
   *
   * Elimina el archivo corrupto y reinicia con lista vacía. Requiere
   * confirmación explícita del propietario (la UI debe pedirla): esto
   * NO restablece confianza automáticamente, solo permite que el
   * transporte vuelva a operar; el usuario debe revocar de nuevo a
   * quienes corresponda.
   *
   * Retorna true si la recuperación tuvo éxito.
   */
  async resetRevocationStore(): Promise<boolean> {
    let FS: typeof import("expo-file-system/legacy") | null = null;
    try {
      FS = await import("expo-file-system/legacy");
    } catch {
      // Sin módulo FS: solo limpiar memoria.
      for (const pk of this.revokedPks) mirrorRevocation(pk, false);
      this.revokedPks.clear();
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      return true;
    }
    try {
      const dir = FS.documentDirectory;
      const path = `${dir}revoked-peers.json`;
      const tmpPath = `${dir}revoked-peers.json.tmp`;
      await FS.deleteAsync(path, { idempotent: true });
      await FS.deleteAsync(tmpPath, { idempotent: true });
      for (const pk of this.revokedPks) mirrorRevocation(pk, false);
      this.revokedPks.clear();
      this.revokedPksLoaded = true;
      this.revocationStoreHealthy = true;
      return true;
    } catch {
      return false;
    }
  }
  // FIX 2026-10-09 (BlueLib): ReconnectManager con estado. El retry antes se
  // disparaba por onPeerLost (presencia), no por la transición a DISCONNECTED.
  // Si el peer queda "visible pero muerto", nunca se reintentaba. Ahora el
  // retry es dirigido por estado: onNativeDisconnected programa reconexión
  // con backoff para contactos emparejados.
  private reconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  /** AUDIT-2026-10-11: MACs con un CONFIRM en verificación (ver handleConfirm). */
  private establishing = new Map<string, Promise<void>>();
  private reconnectAttempts = new Map<string, number>();
  /** MACs con desconexión manual: no auto-reconectar. */
  private manualDisconnectMacs = new Set<string>();
  /**
   * FIX 2026-10-09 (B3/R1/H1): pkHex con desconexión manual durante un handshake
   * en curso, con timestamp. Si el handshake falla (timeout), el flag quedaría
   * stale y bloquearía una reconexión manual posterior (H1). Por eso se guarda
   * con timestamp y establishRoute ignora flags viejos (>30s).
   */
  private manualDisconnectPks = new Map<string, number>();
  /** R8: timestamps de inicios de handshake entrante por MAC (ventana deslizante). */
  private readonly inboundHandshakeAt = new Map<string, number[]>();
  // H3-2026-10-06: flag para detener los reinicios de discovery.
  private stopped = false;
  /**
   * B/F4: el apagado nativo es terminal y de un solo uso por instancia.
   * Una vez invocado, no se vuelve a tocar el bridge: si el primer intento
   * falló, la recuperación es una instancia fresca (post-wipe siempre se
   * crea una), no reintentar sobre la instancia muerta.
   */
  private nativeShutdownDone = false;
  /** Anti-spam de HELLO repetidos: pk -> timestamp del último handshake OK. */
  private lastHandshakeAt = new Map<string, number>();
  /**
   * R4: cache anti-replay persistente de (pk, nonce). El claim es UN INSERT
   * atómico: conflicto UNIQUE = replay -> reject. Sustituye al mapa en
   * memoria de B/F1 (que moría con el proceso y permitía el PoC
   * post-restart).
   */
  private nonceCache: HelloNonceCache;
  /**
   * Pares de nonces de las sesiones confirmadas, por MAC: necesarios para
   * el tie-break determinista de simultaneous dial (§4.5 del packet).
   * Solo vive en memoria: las sesiones no sobreviven a stopDiscovery().
   */
  private confirmedPair = new Map<string, { pkLower: string; nonceLocalHex: string; noncePeerHex: string }>();
  private signHello: (message: Uint8Array) => Promise<Uint8Array>;
  private linked = false;
  // F3-2026-10-06: memo de la promesa de enlace. Dos startDiscovery()
  // concurrentes pasaban el guard `if (this.linked)` antes de los awaits
  // y registraban listeners duplicados (el segundo sobrescribía unsubs,
  // fugando el primero). Ahora comparten la misma promesa en vuelo.
  private linkPromise: Promise<void> | null = null;

  /**
   * @param bindings Si se omite, se cargan de forma perezosa; pasa `null`
   * explícito para forzar no-disponible, o un doble para tests.
   * @param opts.signHello Firma de identidad (inyectable en tests).
   * @param opts.nonceCache Backend anti-replay (inyectable en tests).
   */
  constructor(bindings?: NidoP2PBindings | null, opts?: NidoBluetoothTransportOpts) {
    this.bindings = bindings === undefined ? loadNidoP2PBindings() : bindings;
    this.available = this.bindings !== null;
    this.signHello =
      opts?.signHello ??
      (async (message: Uint8Array) => {
        const kp = await getSigningKeypair();
        return signDetached(message, kp.secretKey);
      });
    this.nonceCache = opts?.nonceCache ?? defaultHelloNonceCache;
  }

  private bt(): NidoP2PBindings {
    if (!this.bindings) {
      throw new Error(
        "Transporte P2P nativo no disponible: compila el módulo nido-p2p " +
          "(Bluetooth RFCOMM) con un dispositivo Android real. Los mensajes quedan en la cola cifrada.",
      );
    }
    return this.bindings;
  }

  private async ensureMyPk(): Promise<string> {
    if (this.myPkHex) return this.myPkHex;
    const identity = await getIdentity();
    if (!identity) throw new Error("Primero crea tu identidad NIDO.");
    this.myPkHex = toHex(identity.publicKey).toLowerCase();
    return this.myPkHex;
  }

  /**
   * F-2: invalida la cache de identidad propia tras un recovery de pérdida
   * de claves de identidad. Las sesiones establecidas bajo la identidad
   * vieja están criptográficamente muertas; el próximo handshake deriva
   * todo de la identidad nueva. Las rutas por MAC son de peers y no se
   * tocan (nuestra identidad no las invalida).
   */
  resetMyIdentityCache(): void {
    this.pairKeys.clear();
    this.myPkHex = "";
    this.confirmedPair.clear();
    this.lastHandshakeAt.clear();
  }

  /** Conecta listeners nativos + servidor (sin discovery). Idempotente. */
  private async ensureLinked(): Promise<void> {
    if (this.linked) return;
    // F3-2026-10-06: si ya hay un enlace en curso, esperar esa promesa en
    // vez de registrar listeners duplicados.
    if (this.linkPromise) {
      await this.linkPromise;
      return;
    }
    this.linkPromise = this.doLink();
    try {
      await this.linkPromise;
    } finally {
      this.linkPromise = null;
    }
  }

  /** ¿El módulo nativo tiene respaldo por Wi-Fi local? */
  private lanCapable(): boolean {
    return typeof this.bindings?.startLan === "function";
  }

  /**
   * Fase 1 (antes de registrar listeners, como siempre): ¿Bluetooth está
   * encendido y con permisos? Sin respaldo Wi-Fi conserva el comportamiento
   * original y LANZA. Con respaldo Wi-Fi devuelve false y el enlace sigue
   * solo por Wi-Fi local (el motivo se informa por onError).
   */
  private async checkBluetoothUsable(): Promise<boolean> {
    const b = this.bt();
    const lan = this.lanCapable();
    if (!b.isBluetoothEnabled()) {
      if (!lan) throw new Error("El Bluetooth está apagado.");
      return false; // solo Wi-Fi local por ahora
    }
    // T-permiso-2026-10-06: el diálogo del sistema pausa la Activity; la
    // bandera evita que el gate de App.tsx re-bloquee por esa pausa
    // transitoria.
    const granted = await withPermissionRequest(() => b.requestPermissions());
    if (!granted) {
      if (!lan) throw new Error("NIDO necesita permisos de Bluetooth para hablar con otro NIDO.");
      this.info("Sin permisos de Bluetooth: se usará solo Wi-Fi local.");
      return false;
    }
    return true;
  }

  /**
   * Fase 2 (DESPUÉS de registrar listeners, como siempre): arranca el
   * servidor RFCOMM y verifica que quedó escuchando.
   */
  private async startBluetoothServer(): Promise<void> {
    const b = this.bt();
    await b.startServer();
    // DIAG-2026-10-07: verificar que el servidor quedó realmente escuchando.
    // La notificación del foreground service NO lo garantiza (el servicio
    // puede estar en primer plano sin hilo en accept()). Si el servidor no
    // está vivo, fallar con un error visible en vez de un "listo" mentiroso.
    const status = this.readServerStatus();
    if (status && !status.alive) {
      const msg =
        "El servidor Bluetooth no quedó escuchando (accept loop inactivo). Reabre la pantalla de enlace.";
      if (!this.lanCapable()) throw new Error(msg);
      this.info(`${msg} Se usará Wi-Fi local mientras tanto.`);
      return;
    }
    this.btReady = true;
  }

  /**
   * Re-intento en cada startDiscovery() (solo con respaldo Wi-Fi): si el
   * usuario encendió Bluetooth después de enlazar, se activa sin reiniciar.
   */
  private async ensureBluetoothReady(): Promise<void> {
    if (this.btReady) return;
    if (await this.checkBluetoothUsable()) await this.startBluetoothServer();
  }

  private async doLink(): Promise<void> {
    const b = this.bt();
    await this.ensureMyPk();
    const btUsable = await this.checkBluetoothUsable();
    // R4 §8.2: poda oportunista de la cache anti-replay al enlazar. Las
    // filas viejas corresponden a HELLOs que el chequeo de frescura
    // rechaza de todos modos (best-effort: nunca bloquea el enlace).
    this.nonceCache.prune(Math.floor(Date.now() / 1000) - NONCE_CACHE_WINDOW_S).catch(() => {});
    // FIX 2026-10-08 (nav-drop): listeners de ENLACE (sobreviven a
    // stopDiscovery) separados de los de DESCUBRIMIENTO.
    this.linkUnsubs = [
      b.addListener("onConnected", (e) => {
        // T-13 (M-30): TODA conexión queda registrada, también Bluetooth
        // (antes solo la de Wi-Fi local, y el registro mentía por omisión).
        if (isLanAddress(e.address)) this.auditLan(e.address, e.incoming);
        else this.auditBt(e.address, e.incoming);
        // AUDIT-2026-10-11 (LAN-1) + P3 Bluetooth (2026-10-21): quien
        // RECIBE una conexión no revela su identidad hasta que el otro
        // demuestre ser un contacto, por Wi-Fi Y por Bluetooth. El servidor
        // RFCOMM escucha en segundo plano: antes cualquier dispositivo
        // cercano que conectara con el UUID de NIDO recibía nuestro HELLO
        // firmado (identidad estable + prueba de presencia).
        // Excepción: si NOSOTROS también estamos conectando a esa dirección
        // (pendiente "waiting-socket", conexión cruzada), el socket nativo
        // es uno solo y seguimos como iniciador, igual que antes.
        if (e.incoming && this.shouldWaitSilently(e.address)) {
          this.awaitPeerHello(e.address);
          return;
        }
        void this.beginHello(e.address).catch((err: unknown) =>
          this.linkError(
            `No se pudo iniciar el handshake: ${err instanceof Error ? err.message : String(err)}`,
            e.address.toUpperCase(),
          ),
        );
      }),
      b.addListener("onFrame", (e) => {
        void this.onNativeFrame(e.address, e.base64).catch((err: unknown) =>
          this.linkError(
            `Frame de ${e.address}: ${err instanceof Error ? err.message : String(err)}`,
            e.address.toUpperCase(),
          ),
        );
      }),
      b.addListener("onDisconnected", (e) => this.onNativeDisconnected(e.address)),
      b.addListener("onError", (e) => this.events?.onError?.(e.message)),
    ];
    this.registerDiscoveryListeners();
    if (btUsable) await this.startBluetoothServer();
    this.linked = true;
  }

  /**
   * DIAG-2026-10-07: estado del servidor RFCOMM nativo, o null si el módulo
   * no expone el diagnóstico (build vieja).
   */
  readServerStatus(): { alive: boolean; acceptedCount: number; lastAcceptAt: number } | null {
    try {
      const b = this.bt();
      return b.getServerStatus ? b.getServerStatus() : null;
    } catch {
      return null;
    }
  }

  /**
   * FIX 2026-10-09: devuelve los pkHex con ruta establecida (handshake completo).
   * La UI lo usa para restaurar el estado "en línea" al remontar tras navegar.
   */
  connectedPeers(): string[] {
    return Array.from(this.macToPk.values());
  }

  /** DIAL-ROLE-2026-10-11: hay un handshake a medias (p. ej. el otro nos llama). */
  handshakeInProgress(): boolean {
    return this.pending.size > 0 || this.establishing.size > 0;
  }

  async startDiscovery(events: P2PTransportEvents): Promise<void> {
    this.events = events;
    this.stopped = false;
    this.discoveryRestartCount = 0;
    await this.ensureLinked();
    // FIX 2026-10-08: re-registrar listeners de discovery si se limpiaron.
    // Cuando linked=true (navegación), ensureLinked() retorna temprano y no
    // re-ejecuta doLink(), pero los discoveryUnsubs se vaciaron en
    // stopDiscovery(). Sin esto, onDeviceFound nunca se registra de nuevo
    // y el discovery no encuentra peers.
    if (this.discoveryUnsubs.length === 0) {
      this.registerDiscoveryListeners();
    }
    const b = this.bt();
    if (!this.lanCapable()) {
      // Módulo nativo sin Wi-Fi local: comportamiento original.
      await b.startDiscovery();
      this.auditDiscovery("bluetooth");
      return;
    }
    // Con respaldo Wi-Fi: Bluetooth y Wi-Fi local en paralelo. Basta con
    // que uno arranque; el fallo del otro se informa sin cortar el enlace.
    await this.ensureBluetoothReady().catch(() => {});
    let started = false;
    let btStarted = false;
    let lanStarted = false;
    let btError: unknown = null;
    if (this.btReady && b.isBluetoothEnabled()) {
      try {
        await b.startDiscovery();
        started = true;
        btStarted = true;
      } catch (e) {
        btError = e;
      }
    }
    try {
      await b.startLan!();
      started = true;
      lanStarted = true;
    } catch (e) {
      this.events?.onError?.(
        `Wi-Fi local no disponible: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
    if (!started) {
      throw btError instanceof Error
        ? btError
        : new Error("Ni Bluetooth ni Wi-Fi local están disponibles.");
    }
    // T-13 (M-30): el arranque del descubrimiento/anuncio también queda
    // registrado, una entrada por activación (los reinicios programados
    // llaman al nativo directamente y no pasan por aquí: sin inundar).
    this.auditDiscovery(
      btStarted && lanStarted ? "bluetooth + wifi-local" : btStarted ? "bluetooth" : "wifi-local",
    );
    if (btError) {
      this.info(
        `Bluetooth no disponible (${btError instanceof Error ? btError.message : String(btError)}): se usa Wi-Fi local.`,
      );
    }
  }

  /**
   * Registro de red (src/privacy/networkAudit.ts): toda conexión por Wi-Fi
   * local queda visible en Ajustes, aunque nunca salga de la red local.
   */
  private auditLan(address: string, incoming: boolean): void {
    try {
      networkAudit.log({
        kind: "lan_connect",
        endpoint: `${address.replace(/^LAN:/i, "")} (${incoming ? "entrante" : "saliente"})`,
        assetId: "",
        bytesExpected: 0,
        bytesReceived: 0,
      });
    } catch {
      /* el registro nunca rompe el transporte */
    }
  }

  /**
   * T-13 (M-30): la conexión Bluetooth también queda en el registro, con
   * el mismo criterio de datos que la de Wi-Fi local (dirección del
   * aparato y dirección de la conexión; el registro vive en la base
   * cifrada del propio aparato). Cubre también la reconexión automática
   * al abrir la pantalla (m-89): pasa por este mismo listener.
   */
  private auditBt(address: string, incoming: boolean): void {
    try {
      networkAudit.log({
        kind: "bt_connect",
        endpoint: `${address} (${incoming ? "entrante" : "saliente"})`,
        assetId: "",
        bytesExpected: 0,
        bytesReceived: 0,
      });
    } catch {
      /* el registro nunca rompe el transporte */
    }
  }

  /** T-13 (M-30): una entrada por activación del descubrimiento/anuncio. */
  private auditDiscovery(transports: string): void {
    try {
      networkAudit.log({
        kind: "discovery",
        endpoint: transports,
        assetId: "",
        bytesExpected: 0,
        bytesReceived: 0,
      });
    } catch {
      /* el registro nunca rompe el transporte */
    }
  }

  /** Registra solo los listeners de descubrimiento (re-utilizable). */
  private registerDiscoveryListeners(): void {
    const b = this.bt();
    this.discoveryUnsubs = [
      b.addListener("onDeviceFound", (d) => {
        this.events?.onPeerFound?.({
          pkHex: "",
          alias: d.name ? `${d.name} (${d.address})` : d.address,
          transport: transportOf(d.address),
        });
        if (isLanAddress(d.address)) this.queueLanRedial(d.address);
      }),
      b.addListener("onDiscoveryFinished", () => {
        this.scheduleDiscoveryRestart();
      }),
    ];
  }

  /** Direcciones que marcó este teléfono por su cuenta: si fallan, nadie pidió nada y no hay error que enseñar. */
  private selfDialed = new Set<string>();
  /** NIDO vistos en la Wi-Fi: cuántas veces se les ha llamado y cuándo toca otra vez. */
  private lanSeen = new Map<string, { tries: number; timer: ReturnType<typeof setTimeout> | null; at: number; hushed?: boolean }>();
  private lanRedialChain: Promise<void> = Promise.resolve();

  private linkError(message: string, mac: string): void {
    if (!this.selfDialed.has(mac)) this.events?.onError?.(message);
  }


  /**
   * 29 dic: por Wi-Fi nadie volvía a conectar. La reconexión por Bluetooth usa la
   * dirección guardada; la de la Wi-Fi cambia cada vez y no se guarda, así que al
   * cerrar y abrir NIDO en uno de los teléfonos lo que esperaba en cola no salía
   * hasta tocar «Conectar» a mano. Al aparecer un NIDO en la Wi-Fi se llama a los
   * contactos que faltan, con estas reglas:
   *   - solo contactos que ya abren el saludo sellado: a un extraño no le dice nada;
   *   - llama solo el que tiene ese papel (la clave menor): el otro escucha;
   *   - de uno en uno, y cada vez más espaciado (LAN_REDIAL_MS). El anuncio llega
   *     una sola vez, y a menudo antes de que los dos se hayan emparejado: con una
   *     sola llamada, el primer mensaje a quien estaba al lado se quedaba en cola.
   */
  private queueLanRedial(address: string, again = false): void {
    let seen = this.lanSeen.get(address);
    // Se anunció otra vez cuando ya se había dejado de llamar: volvió, y se le llama.
    const back = seen && !seen.hushed && !seen.timer && !this.macToPk.has(address) && Date.now() - seen.at >= LAN_REDIAL_MS[LAN_REDIAL_MS.length - 1]!;
    if (seen && !again && !back) return;
    if (seen?.timer) clearTimeout(seen.timer);
    seen = { tries: 0, timer: null, at: Date.now() };
    this.lanSeen.set(address, seen);
    this.runLanRedial(address, seen);
  }

  /**
   * Se cayó una conexión por la Wi-Fi que nadie cortó: se vuelve a llamar a los NIDO
   * que se veían, con la misma espera creciente. El otro teléfono no se anuncia otra
   * vez si su Wi-Fi solo parpadeó, y sin esto no se le llamaba nunca más.
   */
  private lanDropped(): void {
    for (const [address, old] of this.lanSeen) {
      if (this.macToPk.has(address) || old.hushed) continue;
      if (old.timer) clearTimeout(old.timer);
      const seen: typeof old = { tries: 0, timer: null, at: Date.now() };
      this.lanSeen.set(address, seen);
      seen.timer = setTimeout(() => {
        seen.timer = null;
        this.runLanRedial(address, seen);
      }, LAN_AFTER_DROP_MS);
    }
  }

  private runLanRedial(address: string, seen: { tries: number; timer: ReturnType<typeof setTimeout> | null; at: number }): void {
    seen.at = Date.now();
    this.lanRedialChain = this.lanRedialChain
      .then(() => this.redialLan(address))
      .catch(() => {
        /* sin poder leer los contactos queda el botón «Conectar» */
      })
      .then(() => {
        const wait = LAN_REDIAL_MS[seen.tries++];
        if (wait === undefined || this.stopped || this.lanSeen.get(address) !== seen || this.macToPk.has(address)) return;
        seen.timer = setTimeout(() => {
          seen.timer = null;
          this.runLanRedial(address, seen);
        }, wait);
      });
  }

  /** Hay un contacto nuevo: a los NIDO que ya se veían en la Wi-Fi se les llama otra vez. */
  contactsChanged(): void {
    for (const address of [...this.lanSeen.keys()]) this.queueLanRedial(address, true);
  }

  /** Sin más llamadas por su cuenta: la persona cortó, o el enlace se paró. */
  private hushLan(): void {
    for (const seen of this.lanSeen.values()) {
      if (seen.timer) clearTimeout(seen.timer);
      seen.timer = null;
      seen.tries = LAN_REDIAL_MS.length;
      seen.hushed = true;
    }
  }

  private async redialLan(address: string): Promise<void> {
    const { isContactV4Capable } = await import("./store");
    const identity = await getIdentity();
    if (!identity) return;
    const me = toHex(identity.publicKey).toLowerCase();
    for (const c of await listContacts()) {
      const pk = c.pkHex.toLowerCase();
      if (this.stopped || this.macToPk.has(address)) return;
      if (me >= pk || c.blockedAt || this.revokedPks.has(pk) || this.pkToMac.has(pk)) continue;
      if (!(await isContactV4Capable(pk)) || (await this.sealTargetFor(pk)) === undefined) continue;
      this.selfDialed.add(address);
      try {
        await this.connect(address, { targetPkHex: pk });
        return;
      } catch {
        /* no era este contacto, o ya no está */
      } finally {
        this.selfDialed.delete(address);
      }
    }
  }

  /**
   * Solicita que el dispositivo sea visible (discoverable) para otros
   * dispositivos Bluetooth. Muestra el diálogo del sistema.
   */
  async requestDiscoverable(): Promise<void> {
    const b = this.bindings;
    if (b?.requestDiscoverable) {
      // T-13 (m-35): aviso ANTES de activar: durante la ventana el sistema
      // enseña el nombre real del aparato a cualquier Bluetooth cercano.
      // Hoy ningún flujo de la UI llama a esto (la exposición es latente);
      // el aviso viaja por el canal de información del transporte para
      // que cualquier llamador futuro lo enseñe sin cablear nada más.
      this.info(
        "Ojo: durante 2 minutos tu teléfono será visible por Bluetooth con su nombre real para cualquier aparato cercano.",
      );
      const ask = b.requestDiscoverable.bind(b);
      await openAndExpectReturn(ask).catch(() => {});
    }
  }

  /**
   * H3-2026-10-06: reinicia el discovery tras cada ciclo (~12s) con backoff
   * exponencial (máx 30s) para no drenar la batería. Se detiene si el
   * usuario llamó a stopDiscovery() explícitamente.
   */
  private discoveryRestartCount = 0;
  private discoveryRestartTimer: ReturnType<typeof setTimeout> | null = null;

  private scheduleDiscoveryRestart(): void {
    if (this.stopped) return;
    this.discoveryRestartCount++;
    const delayMs = Math.min(2000 * Math.pow(1.5, this.discoveryRestartCount - 1), 30000);
    if (this.discoveryRestartTimer) clearTimeout(this.discoveryRestartTimer);
    this.discoveryRestartTimer = setTimeout(() => {
      this.discoveryRestartTimer = null;
      if (this.stopped) return;
      this.bt().startDiscovery().catch(() => {
        // Si falla, reintentar en el próximo ciclo.
      });
    }, delayMs);
  }

  async stopDiscovery(): Promise<void> {
    // H3: detener los reinicios programados.
    this.stopped = true;
    this.hushLan();
    this.lanSeen.clear();
    if (this.discoveryRestartTimer) {
      clearTimeout(this.discoveryRestartTimer);
      this.discoveryRestartTimer = null;
    }
    const b = this.bindings;
    // FIX 2026-10-08 (nav-drop): solo se desuscriben los listeners de
    // DESCUBRIMIENTO. Los de ENLACE (onFrame, onConnected, onDisconnected,
    // onError) se quedan activos para que la sesión viva siga recibiendo
    // datos aunque la UI salga de la pantalla de enlace.
    for (const unsub of this.discoveryUnsubs) {
      try {
        unsub();
      } catch {
        /* noop */
      }
    }
    this.discoveryUnsubs = [];
    // FIX 2026-10-08 (nav-drop): NO se pone linked=false. El enlace
    // (listeners + servidor) sigue vivo; solo se detuvo el discovery.
    // Si lo pusiéramos en false, el próximo startDiscovery() re-ejecutaría
    // doLink() y registraría listeners DUPLICADOS (los viejos sobrevivieron).
    // linked=false solo ocurre en shutdownNative() (destrucción terminal).
    for (const [, p] of this.pending) {
      // FIX 2026-10-09 (B4): borrar el secreto efímero (R7). Si beginHello
      // está suspendido en un await, su failHello no lo encontrará en el map.
      p.myEphSecret.fill(0);
      this.rejectPending(p, new Error("Discovery detenido."));
    }
    this.pending.clear();
    // FIX 2026-10-08: NO borrar macToPk/pkToMac/confirmedPair aquí.
    // Son estado de SESIÓN (rutas peer↔MAC de conexiones vivas), no de
    // discovery. Borrarlas al salir de la pantalla NIDO cortaba la
    // comunicación aunque el socket RFCOMM siguiera vivo: sendFrame()
    // lanzaba "Peer no conectado por Bluetooth" (pkToMac vacío) y los
    // frames entrantes se ignoraban (macToPk.get(mac) → undefined).
    // Las rutas solo se desmontan en forgetRoute() (desconexión real del
    // socket) o se reemplazan en establishRoute() (re-handshake con
    // tie-break). La anti-replay vive en la cache persistente de nonces
    // (base cifrada), no en estos mapas; y R4 establece que un HELLO
    // solo nunca los muta, así que conservarlos es seguro.
    if (b) {
      await b.stopDiscovery().catch(() => {});
      // Wi-Fi local: se apagan servidor, anuncio mDNS y búsqueda (privacidad:
      // no anunciarse en cada red a la que se una el teléfono). Las
      // conexiones Wi-Fi ya establecidas siguen vivas.
      if (b.stopLan) await b.stopLan().catch(() => {});
      // P2P-ALWAYS-ON 2026-10-07: NO detener el servidor aquí. El servidor
      // Bluetooth y su foreground service se mantienen corriendo todo el
      // tiempo que la app esté viva (como Briar), no solo mientras la
      // pantalla P2P está abierta. Esto permite recibir conexiones y
      // mensajes aunque el usuario esté en otra pantalla. El servidor solo
      // se detiene en shutdownNative() (destrucción terminal del messenger)
      // o cuando el proceso muere.
    }
  }

  /**
   * B/F4 — terminación nativa terminal.
   *
   * Invoca `bindings.shutdown()`: el módulo Kotlin detiene discovery y
   * servidor y CIERRA todos los sockets RFCOMM activos. Sin esto, destruir
   * el messenger solo borraba el estado JS (rutas/sesiones) y detenía el
   * discovery, pero los sockets nativos sobrevivían.
   *
   * Solo la llama la destrucción terminal (`NidoMessenger.destroy()`),
   * NUNCA `stopLink()` (apagado temporal de UI): la cache anti-replay
   * persistente (R4) vive en la base cifrada y sobrevive a `stopDiscovery()`
   * a propósito; el apagado temporal no debe tocar el lado nativo.
   *
   * Comportamiento definido:
   * - éxito: sockets cerrados, servidor detenido; resolver sin valor.
   * - segunda llamada (misma instancia): no-op, no toca el bridge.
   * - sin sockets activos / sin bindings: no-op exitoso.
   * - el nativo lanza: la promesa rechaza; el llamante (destroy) lo trata
   *   best-effort — la invalidación en memoria ya es efectiva y el estado
   *   TS queda destruido igual. La recuperación es una instancia fresca.
   */
  async shutdownNative(): Promise<void> {
    if (this.nativeShutdownDone) return;
    this.nativeShutdownDone = true;
    // FIX 2026-10-08 (nav-drop): en la destrucción terminal sí se limpian
    // los listeners de ENLACE (aquí no hay sesión que preservar).
    for (const unsub of this.linkUnsubs) {
      try {
        unsub();
      } catch {
        /* noop */
      }
    }
    this.linkUnsubs = [];
    for (const unsub of this.discoveryUnsubs) {
      try {
        unsub();
      } catch {
        /* noop */
      }
    }
    this.discoveryUnsubs = [];
    this.linked = false;
    // FIX 2026-10-09: limpiar reconnects pendientes en shutdown terminal.
    for (const [, t] of this.reconnectTimers) clearTimeout(t);
    this.reconnectTimers.clear();
    this.reconnectAttempts.clear();
    this.manualDisconnectMacs.clear();
    this.manualDisconnectPks.clear();
    const b = this.bindings;
    if (!b) return;
    await b.shutdown();
  }

  /**
   * Conecta por alias ("Nombre (AA:BB:CC:DD:EE:FF)") o MAC directa y hace el
   * handshake. Resuelve con la identidad verificada del peer.
   */
  async connect(alias: string, opts?: { targetPkHex?: string }): Promise<P2PPeerInfo> {
    const mac = extractMac(alias) ?? extractLanAddress(alias);
    if (!mac) throw new Error(`No encontré una dirección Bluetooth ni Wi-Fi local en «${alias}».`);
    const b = this.bt();
    await this.ensureLinked();
    const done = this.macToPk.get(mac);
    if (done) {
      const contact = await findContactByPk(done);
      return { pkHex: done, alias: contact?.name ?? mac, transport: transportOf(mac) };
    }
    const existing = this.pending.get(mac);
    if (existing) {
      // FIX 2026-10-09 (B2): multicast. Antes se SOBREESCRIBÍA resolve/reject
      // y la primera promise quedaba colgada. Ahora cada llamador se agrega
      // al set y todos reciben el resultado.
      return new Promise<P2PPeerInfo>((resolve, reject) => {
        existing.waiters.add({ resolve, reject });
      });
    }
    // P2P v4: ¿saludo sellado con este contacto? Se decide ANTES de abrir el
    // socket (no hay awaits entre esto y el registro del pendiente).
    const sealTargetPk = await this.sealTargetFor(opts?.targetPkHex);
    if (this.pending.has(mac) || this.macToPk.has(mac)) {
      // Mientras se decidía, otro camino abrió el handshake: sumarse a él.
      return this.connect(alias, opts);
    }
    return new Promise<P2PPeerInfo>((resolve, reject) => {
      const timer = this.armHelloTimeout(mac);
      const waiters = new Set<{
        resolve: (info: P2PPeerInfo) => void;
        reject: (err: Error) => void;
      }>();
      waiters.add({ resolve, reject });
      // Se registra ANTES de conectar: si onConnected llega primero,
      // beginHello reutiliza este pendiente en vez de crear otro.
      this.pending.set(mac, {
        stage: "waiting-socket",
        myEphSecret: new Uint8Array(0),
        myNonce: new Uint8Array(0), // se rellena en beginHello al enviar el HELLO
        myNonceHex: "", // se rellena en beginHello al enviar el HELLO
        waiters,
        timer,
        sealTargetPk,
      });
      // RETRY-2026-10-07: reintento con backoff exponencial. El error
      // "read failed, socket might closed" es ambiental (peer no escuchando,
      // canal RFCOMM ocupado por sesión caída, carrera SDP); un solo intento
      // no basta. Cada intento usa un socket fresco (el nativo cierra el
      // anterior); nunca se reusa un socket fallido (androidaps: 579 fallos
      // medidos por reusar sockets).
      void this.connectWithBackoff(b, mac, 0);
    });
  }

  /**
   * Intenta conectar con backoff exponencial (máx 3 intentos).
   * Cada intento crea un socket fresco en el lado nativo.
   */
  private async connectWithBackoff(
    b: NidoP2PBindings,
    mac: string,
    attempt: number,
  ): Promise<void> {
    // Wi-Fi local: TCP es fiable; un fallo (puerto cerrado, peer que ya no
    // anuncia) es real y reintentar solo alarga el barrido.
    const MAX_ATTEMPTS = isLanAddress(mac) ? 1 : 3;
    try {
      // FIX 2026-10-09 (BlueLib): detener el discovery antes de conectar.
      // El discovery activo contiende por la radio Bluetooth y causa fallos
      // de conexión intermitentes. Se reanuda solo vía scheduleDiscoveryRestart.
      // (No aplica a Wi-Fi local: no comparte radio con el discovery BT.)
      if (attempt === 0 && !isLanAddress(mac)) {
        try {
          await b.stopDiscovery();
        } catch {
          /* best-effort */
        }
      }
      await b.connect(mac);
    } catch (e: unknown) {
      const err = e instanceof Error ? e : new Error(String(e));
      if (attempt + 1 >= MAX_ATTEMPTS) {
        this.failHello(mac, err);
        return;
      }
      // Backoff: 1s, 2s, 4s... (el watchdog nativo ya falló a los 7s)
      const delayMs = 1000 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
      // Si el handshake ya se resolvió/canceló, no reintentar.
      if (!this.pending.has(mac)) return;
      await this.connectWithBackoff(b, mac, attempt + 1);
    }
  }

  async sendFrame(peerPkHex: string, frame: Uint8Array): Promise<void> {
    const mac = this.pkToMac.get(peerPkHex.toLowerCase());
    if (!mac) throw new Error("Peer no conectado por Bluetooth.");
    await this.bt().sendFrame(mac, encodeBase64(frame));
  }

  /**
   * BUG-6-2026-10-07: MACs de dispositivos emparejados a nivel OS.
   * Best-effort: si el binding falla, devuelve [] (el barrido sigue
   * funcionando solo con nearby). Normaliza a mayúsculas para deduplicar.
   */
  async getBondedMacs(): Promise<string[]> {
    try {
      const devices = await this.bt().getBondedDevices();
      const seen = new Set<string>();
      const out: string[] = [];
      for (const d of devices ?? []) {
        const mac = (d?.address ?? "").toUpperCase();
        if (/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac) && !seen.has(mac)) {
          seen.add(mac);
          out.push(mac);
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  async disconnect(peerPkHex: string): Promise<void> {
    const pkLower = peerPkHex.toLowerCase();
    const mac = this.pkToMac.get(pkLower);
    // FIX 2026-10-09 (B3/R1): solo marcar pkHex si NO hay MAC (handshake en
    // curso). Si hay MAC, el flag por MAC es suficiente. Marcar siempre
    // rompía reconexiones manuales (R1): el flag stale mataba el siguiente
    // handshake en establishRoute.
    if (!mac) {
      this.manualDisconnectPks.set(pkLower, Date.now());
    } else {
      this.manualDisconnectMacs.add(mac);
      this.cancelReconnect(mac);
      this.reconnectAttempts.delete(mac);
    }
    this.forgetRoute(peerPkHex);
    this.hushLan();
    if (mac) await this.bt().disconnect(mac).catch(() => {});
  }

  /**
   * FIX 2026-10-09: revoca un contacto. Desconecta si está conectado,
   * bloquea reconexiones futuras y limpia timers. El desbloqueo requiere
   * re-pair explícito (unrevokePeer).
   *
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): si la persistencia falla,
   * lanza un Error para que la UI NO reporte éxito silencioso. La revocación
   * queda activa en memoria para esta sesión (el peer sigue bloqueado ahora),
   * pero el llamante debe informar al usuario que no sobrevivirá reinicios.
   */
  async revokePeer(peerPkHex: string): Promise<void> {
    const pkLower = peerPkHex.toLowerCase();
    this.revokedPks.add(pkLower);
    mirrorRevocation(pkLower, true);
    // FIX 2026-10-09 (CR-4/SEC): persistir; fallar visiblemente si no se puede.
    const persisted = await this.saveRevokedPks();
    // Desconectar siempre, incluso si la persistencia falló: el bloqueo
    // en memoria protege esta sesión.
    await this.disconnect(peerPkHex);
    if (!persisted) {
      throw new Error(
        "Revocación aplicada en esta sesión, pero NO se pudo guardar de forma persistente. " +
          "Reiniciar el dispositivo podría permitir reconexión. Intente de nuevo."
      );
    }
  }

  /**
   * FIX 2026-10-09: levanta la revocación de un contacto.
   *
   * Solo debe llamarse como parte de un re-pair explícito (nuevo QR scan).
   * No reconecta automáticamente; el usuario debe iniciar el pairing de nuevo.
   * La persistencia se actualiza inmediatamente para que el desbloqueo
   * sobreviva reinicios.
   *
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): si la persistencia falla,
   * lanza para no reportar éxito silencioso.
   */
  async unrevokePeer(peerPkHex: string): Promise<void> {
    this.revokedPks.delete(peerPkHex.toLowerCase());
    mirrorRevocation(peerPkHex.toLowerCase(), false);
    // FIX 2026-10-09 (CR-4/SEC): persistir; fallar visiblemente si no se puede.
    const persisted = await this.saveRevokedPks();
    if (!persisted) {
      throw new Error(
        "No se pudo guardar el levantamiento de revocación. Intente de nuevo."
      );
    }
  }

  /**
   * FIX 2026-10-09: verifica si un pk está revocado.
   * FIX 2026-10-09 (CR-4): carga perezosa desde disco si aún no se hizo.
   *
   * FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): si el almacenamiento está
   * corrupto (no-saludable), retorna true (fail-closed: tratar como bloqueado)
   * para que ninguna ruta que consulte isRevoked permita el acceso.
   * La decisión de bloquear TODAS las conexiones nuevas se toma en
   * establishRoute; aquí se garantiza que un peer individual nunca se
   * considere "no revocado" cuando el estado es incierto.
   */
  async isRevoked(peerPkHex: string): Promise<boolean> {
    if (!this.revokedPksLoaded) {
      await this.loadRevokedPks();
    }
    if (!this.revocationStoreHealthy) {
      // Estado incierto: fail-closed.
      return true;
    }
    return this.revokedPks.has(peerPkHex.toLowerCase());
  }

  /**
   * UNIT B (R5): desmonta la ruta hacia una identidad SUPERSEDED del peer.
   * Implementado sobre el `disconnect` existente (forgetRoute + cierre del
   * socket RFCOMM); idempotente y best-effort (nunca lanza: el messenger
   * lo invoca post-commit en try/catch).
   */
  /**
   * 0.1.145 (conexión fantasma): el mensajero dejó de recibir el latido
   * del contacto. Se cierra el socket nativo sin las marcas de desconexión
   * manual, para que el evento nativo de cierre haga lo de una caída real:
   * olvida la ruta, avisa onPeerLost y deja que la reconexión actúe.
   */
  async dropDeadRoute(peerPkHex: string): Promise<void> {
    const mac = this.pkToMac.get(peerPkHex.toLowerCase());
    if (!mac) return;
    await this.bt().disconnect(mac).catch(() => {});
  }

  async teardownRouteForPeer(peerPkHex: string): Promise<void> {
    try {
      await this.disconnect(peerPkHex);
    } catch {
      /* post-commit: la muerte SQL ya es autoritativa; se registra en el llamador */
    }
  }

  // ------------------------------------------------------------ handshake

  /**
   * R8: cuota de handshakes entrantes por MAC (ventana deslizante).
   * Devuelve true si el MAC agotó su cuota → el llamador debe ignorar el
   * intento sin generar cripto ni estado. Los timestamps viejos se podan y
   * los MACs sin actividad reciente se eliminan: el mapa no crece sin cota.
   */
  private inboundHandshakeRateLimited(mac: string): boolean {
    const now = Date.now();
    const windowStart = now - INBOUND_HANDSHAKE_WINDOW_MS;
    let stamps = this.inboundHandshakeAt.get(mac);
    if (stamps) {
      while (stamps.length > 0 && stamps[0]! <= windowStart) stamps.shift();
      if (stamps.length === 0) {
        this.inboundHandshakeAt.delete(mac);
        stamps = undefined;
      }
    }
    if (stamps && stamps.length >= INBOUND_HANDSHAKE_MAX_PER_WINDOW) {
      return true;
    }
    const arr = stamps ?? [];
    arr.push(now);
    this.inboundHandshakeAt.set(mac, arr);
    return false;
  }

  private async beginHello(address: string): Promise<void> {
    const mac = address.toUpperCase();
    const existing = this.pending.get(mac);
    // Idempotente: si ya hay un handshake en curso (más allá del registro
    // de connect()) o la ruta ya existe, no se repite. Un pendiente
    // "waiting-socket" (connect() se adelantó al evento) sí se reutiliza.
    // Un "hello-starting" (beginHello en vuelo) también retorna: el frame
    // que lo disparó espera a helloReady en onNativeFrame.
    if (existing && existing.stage !== "waiting-socket") return;
    if (!existing && this.macToPk.has(mac)) return;
    if (!existing) {
      // R8: limitar handshakes entrantes por MAC ANTES de la cripto cara
      // (generar efímero + firmar). Solo el path entrante nuevo se limita;
      // nuestros reintentos salientes (waiting-socket) no se ven afectados.
      // Fail-closed: el peer legítimo reintenta con backoff y entra en la
      // siguiente ventana.
      if (this.inboundHandshakeRateLimited(handshakeRateKey(mac))) {
        // AUDIT-2026-10-11 (LAN-2): cerrar, no ignorar. Antes la conexión
        // quedaba abierta sin timeout y seguía mandando frames de hasta
        // 256 KB al hilo de JS; 8 así bloqueaban todo el Wi-Fi local.
        this.dropUnauthenticated(mac);
        return;
      }
    }
    // R7 FIX: reservar el slot del pendiente de forma SÍNCRONA antes del
    // primer await. Sin esto, dos onNativeFrame concurrentes veían `!pend`
    // y ambos generaban un efímero: uno quedaba huérfano (secreto sin
    // borrar, timer huérfano) y se enviaban dos HELLOs.
    const eph = generateEphemeral();
    let resolveReady!: () => void;
    const helloReady = new Promise<void>((res) => {
      resolveReady = res;
    });
    const pend: PendingHello = existing ?? {
      stage: "hello-starting",
      myEphSecret: eph.secretKey,
      myNonce: new Uint8Array(0),
      myNonceHex: "",
      timer: this.armHelloTimeout(mac),
      helloReady,
      waiters: new Set(), // entrante: sin llamadores connect()
    };
    if (existing) {
      // waiting-socket reutilizado: nace el secreto y se rearma el timeout.
      clearTimeout(existing.timer);
      existing.myEphSecret = eph.secretKey;
      existing.timer = this.armHelloTimeout(mac);
      existing.helloReady = helloReady;
    } else {
      this.pending.set(mac, pend);
    }
    try {
      const b = this.bt();
      const nonce = randomNonce(HANDSHAKE_NONCE_BYTES);
      const nonceHex = toHex(nonce);
      const ephPkHex = toHex(eph.publicKey);
      const myPkHex = await this.ensureMyPk();
      const ts = Math.floor(Date.now() / 1000);
      const sig = await this.signHello(
        buildHelloSignMessageV3(myPkHex, ephPkHex, nonceHex, ts)
      );
      const hello = buildHello(myPkHex, ephPkHex, nonceHex, ts, toHex(sig));
      // P2P v4: con un contacto que lo soporta, el HELLO viaja sellado con la
      // clave de la pareja: en el cable no aparece nuestra identidad.
      let frame = hello;
      if (pend.sealTargetPk) {
        pend.sealKey = await this.pairKeyFor(pend.sealTargetPk);
        frame = sealHandshakeFrame(pend.sealKey, "hello", hello);
      }
      pend.stage = "hello-sent";
      pend.myNonce = nonce;
      pend.myNonceHex = nonceHex;
      pend.helloReady = undefined; // listo: nadie necesita esperar más
      await b.sendFrame(mac, encodeBase64(frame));
    } catch (e) {
      this.failHello(mac, e instanceof Error ? e : new Error(String(e)));
      throw e;
    } finally {
      resolveReady();
    }
  }

  /**
   * P3 (2026-10-21): ¿una conexión entrante debe esperar en silencio el HELLO
   * del otro? Sí, salvo que ya haya ruta o un handshake nuestro en curso con
   * esa dirección (conexión cruzada por Bluetooth: un solo socket por MAC).
   */
  private shouldWaitSilently(address: string): boolean {
    const mac = address.toUpperCase();
    if (this.macToPk.has(mac)) return false;
    const existing = this.pending.get(mac);
    return !existing || existing.stage === "awaiting-hello";
  }

  /** P2P v4: claves de pareja ya calculadas (una X25519 por contacto). */
  private pairKeys = new Map<string, Uint8Array>();

  /** P2P v4: clave estática compartida con un contacto (con caché). */
  private async pairKeyFor(peerPkHex: string): Promise<Uint8Array> {
    const myPk = await this.ensureMyPk();
    const peer = peerPkHex.toLowerCase();
    const cacheKey = `${myPk}|${peer}`;
    const hit = this.pairKeys.get(cacheKey);
    if (hit) return hit;
    const identity = await getIdentity();
    if (!identity) throw new Error("Primero crea tu identidad NIDO.");
    const key = derivePairKey(identity.secretKey, myPk, peer);
    this.pairKeys.set(cacheKey, key);
    return key;
  }

  /**
   * P2P v4 (respondedor): identifica qué contacto envió un saludo sellado y
   * lo abre. Lanza si no es de ningún contacto (sin decir nada al otro).
   */
  private async openSealedHello(
    body: Uint8Array,
  ): Promise<{ pk: string; pairKey: Uint8Array; inner: Uint8Array }> {
    const sealed = parseSealed(body);
    const contacts = await listContacts();
    const candidates: Array<{ pk: string; pairKey: Uint8Array }> = [];
    for (const c of contacts) {
      if (!c.sigPkHex) continue;
      try {
        candidates.push({ pk: c.pkHex.toLowerCase(), pairKey: await this.pairKeyFor(c.pkHex) });
      } catch {
        /* clave de contacto inválida: no puede ser el remitente */
      }
    }
    const out = openFromAnyContact(sealed, candidates, "hello");
    if (!out) throw new NotForMeError("Saludo privado de un dispositivo que no es tu contacto.");
    return { pk: out.contact.pk, pairKey: out.contact.pairKey, inner: out.inner };
  }

  /**
   * P2P v4: ¿llamar con saludo sellado? Devuelve la pk del contacto si el
   * saludo va sellado, o undefined si va el de siempre (v3, identidad en
   * claro).
   *
   * 0.1.55 (P-04, cierre): falla CERRADO. Antes, cualquier error al leer la
   * marca del contacto caía al saludo en claro, también con un contacto que
   * ya había cerrado saludos sellados: justo lo que v4 promete evitar. Ahora,
   * si no se puede comprobar, no se llama (se lanza y la UI lo explica).
   * Con «Solo saludo privado» (p2p.privateHelloOnly) tampoco se llama a un
   * contacto sin la marca ni a un dispositivo sin contacto conocido.
   */
  private async sealTargetFor(targetPkHex: string | undefined): Promise<string | undefined> {
    const { isFeatureEnabled } = await import("../config/featureFlags");
    const privateOnly = isFeatureEnabled("p2p.privateHelloOnly");
    if (targetPkHex === undefined) {
      if (privateOnly) throw new Error(PRIVATE_ONLY_NO_TARGET);
      return undefined; // dispositivo sin contacto conocido: saludo de siempre
    }
    const pk = targetPkHex.toLowerCase();
    let capable: boolean;
    try {
      const { isContactV4Capable } = await import("./store");
      capable = await isContactV4Capable(pk);
    } catch {
      throw new Error(PRIVATE_CHECK_FAILED);
    }
    if (!capable) {
      if (privateOnly) throw new Error(PRIVATE_ONLY_OLD_CONTACT);
      return undefined; // NIDO anterior a la 0.1.49: solo entiende v3
    }
    // El interruptor de siempre (apagarlo es la salida de emergencia si el
    // saludo sellado fallara); «Solo saludo privado» lo implica.
    if (!isFeatureEnabled("p2p.sealedHandshake") && !privateOnly) return undefined;
    return pk;
  }

  /** WIFI-UX-2026-10-11: aviso informativo (no es un error). */
  private info(message: string): void {
    if (this.events?.onInfo) this.events.onInfo(message);
    else this.events?.onError?.(message);
  }

  /** AUDIT-2026-10-11 (LAN-2): cierra una conexión que no se autenticó. */
  private dropUnauthenticated(mac: string): void {
    try {
      this.bt().disconnect(mac).catch(() => {});
    } catch {
      /* sin enlace nativo: nada que cerrar */
    }
  }

  /**
   * AUDIT-2026-10-11 (LAN-1): conexión Wi-Fi entrante. Registra un pendiente
   * SILENCIOSO (con timeout) sin enviar nada: nuestro HELLO lleva la
   * identidad permanente firmada, y cualquiera en la misma red podía
   * conectarse solo para anotarla y rastrear el dispositivo. Devuelve el
   * pendiente, o null si ya había handshake/ruta o se agotó la cuota.
   */
  private awaitPeerHello(address: string): PendingHello | null {
    const mac = address.toUpperCase();
    if (this.pending.has(mac) || this.macToPk.has(mac)) return this.pending.get(mac) ?? null;
    if (this.inboundHandshakeRateLimited(handshakeRateKey(mac))) {
      this.dropUnauthenticated(mac);
      return null;
    }
    const pend: PendingHello = {
      stage: "awaiting-hello",
      myEphSecret: new Uint8Array(0),
      myNonce: new Uint8Array(0),
      myNonceHex: "",
      timer: this.armHelloTimeout(mac),
      waiters: new Set(),
    };
    this.pending.set(mac, pend);
    return pend;
  }

  /**
   * AUDIT-2026-10-11 (LAN-1): respondedor Wi-Fi. Valida por completo el
   * HELLO del iniciador (contacto emparejado, firma, anti-replay) y SOLO
   * entonces revela nuestra identidad enviando nuestro HELLO. Nuestro
   * CONFIRM se firma ya pero se retiene hasta verificar el del iniciador.
   *
   * Límites conocidos (paso intermedio, no la solución final):
   *  - El iniciador sigue mandando su HELLO en claro a quien llama, incluido
   *    un anuncio "NIDO" falso en la red.
   *  - El HELLO no nombra al destinatario: un HELLO de un contacto nuestro
   *    capturado así puede reenviarse a nosotros dentro de la ventana de
   *    ±10 min (si su nonce no lo vimos) y obtener nuestro HELLO.
   *    T-13 (M-22): si el HELLO capturado anuncia `rs`, ese HELLO nuestro
   *    sale SELLADO y quien replaya no lo puede abrir; la fuga queda solo
   *    para iniciadores anteriores a `rs` (0.1.98), que no sabrían abrir
   *    una respuesta sellada.
   * La solución completa es un protocolo v4 sin identidad en claro (como
   * las etiquetas pseudoaleatorias por contacto de Briar/BTP).
   */
  private async respondToHello(mac: string, pend: PendingHello, body: Uint8Array): Promise<void> {
    pend.stage = "responding";
    try {
      // P2P v4: si el saludo viene sellado, primero se identifica al contacto
      // por la etiqueta (sin ella no se descifra nada) y se abre el sobre.
      let inner = body;
      let sealedFromPk: string | undefined;
      if (isSealedFrame(body)) {
        const opened = await this.openSealedHello(body);
        inner = opened.inner;
        sealedFromPk = opened.pk;
        pend.sealKey = opened.pairKey;
      }
      // 0.1.55 (P-04): con «Solo saludo privado», un saludo en claro no se
      // contesta: nuestra respuesta iría también en claro y diría quiénes
      // somos a cualquiera que escuche (y un HELLO en claro capturado de un
      // contacto podía reenviarse para sacárnosla). Se comprueba ANTES de
      // validar nada y sin responder.
      if (sealedFromPk === undefined) {
        const { isFeatureExplicitlyEnabled } = await import("../config/featureFlags");
        // 0.1.99 (M-21): se lee el encendido EXPRESO del usuario, no el
        // valor efectivo. El defecto del ajuste pasó a encendido en la
        // 0.1.99 para endurecer la INICIACIÓN (al llamar nunca decimos
        // quiénes somos en claro), pero el lado respondedor no se
        // endurece por un volteo de defecto: los saludos en claro se
        // siguen contestando salvo que el usuario haya encendido el
        // ajuste él mismo en Ajustes.
        if (isFeatureExplicitlyEnabled("p2p.privateHelloOnly")) throw new Error(PRIVATE_ONLY_PLAIN_HELLO);
      }
      const { hello, contact, myPkHex, pkLower } = await this.validatePeerHello(inner);
      if (sealedFromPk !== undefined && pkLower !== sealedFromPk) {
        throw new Error("Saludo privado con identidad ajena: conexión rechazada.");
      }
      // T-13 (M-22): el HELLO vino en claro pero anuncia `rs`: el
      // iniciador sabe abrir una respuesta sellada, así que la nuestra
      // sale sellada con la clave de pareja de ESTE contacto. Un HELLO
      // capturado y replayado ante otro aparato del mismo contacto
      // obtiene así una respuesta que quien replaya no puede abrir: la
      // fuga de presencia queda cerrada para iniciadores que anuncian
      // `rs`. Sin `rs` (0.1.98) la respuesta sigue en claro a propósito:
      // ese iniciador solo pone su clave de pareja cuando él selló, y
      // una respuesta sellada inesperada le mataría la conexión.
      if (pend.sealKey === undefined && hello.rs === true) {
        pend.sealKey = await this.pairKeyFor(pkLower);
      }
      pend.peerAdvertisesV4 = hello.c4 === true || pend.sealKey !== undefined;
      const eph = generateEphemeral();
      const nonce = randomNonce(HANDSHAKE_NONCE_BYTES);
      const nonceHex = toHex(nonce);
      const ephPkHex = toHex(eph.publicKey);
      const ts = Math.floor(Date.now() / 1000);
      const sig = await this.signHello(buildHelloSignMessageV3(myPkHex, ephPkHex, nonceHex, ts));
      const helloPlain = buildHello(myPkHex, ephPkHex, nonceHex, ts, toHex(sig));
      const confirmPlain = await this.signOurConfirm(myPkHex, nonceHex, hello.nonce, pkLower);
      // P2P v4: si nos llamaron con saludo sellado, respondemos sellado.
      const ourHello = pend.sealKey ? sealHandshakeFrame(pend.sealKey, "hello", helloPlain) : helloPlain;
      const ourConfirm = pend.sealKey
        ? sealHandshakeFrame(pend.sealKey, "confirm", confirmPlain)
        : confirmPlain;
      if (this.pending.get(mac) !== pend) {
        // El handshake se canceló mientras validábamos (timeout/desconexión).
        eph.secretKey.fill(0);
        return;
      }
      clearTimeout(pend.timer);
      pend.myEphSecret = eph.secretKey;
      pend.myNonce = nonce;
      pend.myNonceHex = nonceHex;
      pend.peerPk = pkLower;
      pend.peerEphPkHex = hello.eph;
      pend.peerNonceHex = hello.nonce;
      pend.peerSigPkHex = contact.sigPkHex;
      pend.myPkHex = myPkHex;
      pend.pendingConfirm = ourConfirm;
      pend.stage = "confirm-sent";
      pend.timer = this.armConfirmTimeout(mac);
      await this.bt().sendFrame(mac, encodeBase64(ourHello));
    } catch (e) {
      this.failHello(mac, e instanceof Error ? e : new Error(String(e)));
    }
  }

  private armHelloTimeout(mac: string): ReturnType<typeof setTimeout> {
    return setTimeout(
      () =>
        this.failHello(
          mac,
          new Error("Handshake agotado (15 s): el otro lado no respondió como NIDO."),
        ),
      HELLO_TIMEOUT_MS,
    );
  }

  private armConfirmTimeout(mac: string): ReturnType<typeof setTimeout> {
    return setTimeout(
      () =>
        this.failHello(
          mac,
          new Error(
            "Handshake agotado esperando CONFIRM (10 s): el peer no demostró presencia viva en esta conexión.",
          ),
        ),
      CONFIRM_WAIT_MS,
    );
  }

  private failHello(mac: string, err: Error): void {
    const pend = this.pending.get(mac);
    if (!pend) return;
    clearTimeout(pend.timer);
    this.pending.delete(mac);
    // R7: borrar el secreto efímero en TODAS las salidas del handshake
    // (timeout, firma inválida, desconexión, fallo de envío), no solo en
    // la ruta de éxito donde deriveSessionKeyV2 lo borra al derivar.
    pend.myEphSecret.fill(0);
    this.rejectPending(pend, err);
    if (!(err instanceof NotForMeError)) this.linkError(`Handshake con ${mac}: ${err.message}`, mac);
    try {
      this.bt().disconnect(mac).catch(() => {});
    } catch {
      // Sin enlace nativo (beginHello puede fallar antes de bt()): nada
      // que desconectar.
    }
  }

  private async onNativeFrame(address: string, b64: string): Promise<void> {
    const mac = address.toUpperCase();
    let body: Uint8Array;
    try {
      body = decodeBase64(b64);
    } catch {
      return; // basura: se ignora
    }
    const settling = this.establishing.get(mac);
    if (settling) await settling;
    let pend = this.pending.get(mac);
    // R7: si beginHello está en vuelo (slot reservado sincrónicamente),
    // esperar a que complete en vez de ignorar el frame o iniciar un
    // segundo handshake huérfano. El frame no se puede procesar hasta que
    // nuestro efímero/nonce existan, pero perder el HELLO del peer sería
    // un deadlock (él esperaría nuestro CONFIRM eternamente).
    if (pend && pend.stage === "hello-starting" && pend.helloReady) {
      try {
        await pend.helloReady;
      } catch {
        // beginHello falló; failHello ya limpió el slot.
      }
      pend = this.pending.get(mac);
    }
    // RACE-FIX 2026-10-06: si el HELLO del peer llega ANTES de que
    // onConnected dispare beginHello (el evento nativo puede tardar),
    // el frame se ignoraba silenciosamente y el handshake moría por
    // timeout en ambos lados. Si no hay pend, iniciar el handshake
    // ahora (beginHello es idempotente) y reprocesar el frame.
    if (pend && pend.stage === "awaiting-hello") {
      await this.respondToHello(mac, pend, body);
      return;
    }
    if (pend && pend.stage === "responding") return; // ya validando un HELLO
    // AUDIT-2026-10-11 (LAN-1) + P3 Bluetooth: frame sin handshake ni ruta =
    // conexión entrante (las salientes SIEMPRE registran su pendiente en
    // connect() antes de abrir el socket). Se valida ANTES de revelar
    // nuestra identidad, también si el frame llega antes que onConnected.
    if (!pend && !this.macToPk.has(mac)) {
      const waiting = this.awaitPeerHello(mac);
      if (waiting) await this.respondToHello(mac, waiting, body);
      return;
    }
    if (!pend) {
      try {
        await this.beginHello(mac);
      } catch {
        return; // beginHello falló (ej. sin identidad); se ignora el frame
      }
      pend = this.pending.get(mac);
    }
    if (pend && !pend.sealKey && pend.stage === "hello-sent" && isSealedFrame(body)) {
      // T-13 (M-22): llamamos en claro (nuestra ficha del contacto no
      // tiene la marca v4) pero nuestro HELLO anuncia `rs`, y el
      // respondedor contestó sellado con la clave de pareja. Se abre
      // identificando al contacto por la etiqueta; solo se adopta la
      // clave si la pk de dentro ES ese contacto. Si no abre o no
      // coincide, no se adopta nada y el frame sigue el camino de
      // siempre (fallará cerrado en handleHello, como hasta hoy).
      let adopted = false;
      try {
        const opened = await this.openSealedHello(body);
        if (parseHello(opened.inner).pk === opened.pk) {
          pend.sealKey = opened.pairKey;
          body = opened.inner;
          adopted = true;
        }
      } catch {
        /* no es de un contacto: sin adopción */
      }
      if (adopted) {
        await this.handleHello(mac, pend, body);
        return;
      }
    }
    if (pend && pend.sealKey && (pend.stage === "hello-sent" || pend.stage === "confirm-sent")) {
      // P2P v4: en un saludo sellado, cada frame del otro también debe venir
      // sellado con la misma clave de pareja (sin vuelta atrás a v3).
      const kind = pend.stage === "hello-sent" ? "hello" : "confirm";
      let opened: Uint8Array | null = null;
      try {
        opened = isSealedFrame(body) ? openWithPairKey(parseSealed(body), pend.sealKey, kind) : null;
      } catch {
        opened = null;
      }
      if (!opened) {
        this.failHello(mac, new Error("Saludo privado inválido o no sellado: conexión rechazada."));
        return;
      }
      body = opened;
    }
    if (pend) {
      // El handshake se parsea por fase (§4.5 del packet): hello-sent
      // espera HELLO; confirm-sent espera CONFIRM; cualquier otra cosa
      // se rechaza fail-closed.
      if (pend.stage === "hello-sent") {
        await this.handleHello(mac, pend, body);
        return;
      }
      if (pend.stage === "confirm-sent") {
        await this.handleConfirm(mac, pend, body);
        return;
      }
      // waiting-socket: aún no salió nuestro HELLO; el frame se ignora
      // (el timeout de beginHello lo limpiará si nunca conecta).
      return;
    }
    const pk = this.macToPk.get(mac);
    if (pk) {
      // T-12 (M-24 capa 1): cubeta de frames por par en la ruta
      // establecida. Un par autenticado que inunda deja de entregar
      // frames a la capa de mensajería hasta que su ventana gira; los
      // descartes se cuentan en inboundQuota. La ruta NO se corta: solo
      // se deja de reenviar el exceso.
      if (!inboundQuota.tryFrame(pk)) return;
      this.events?.onFrame?.(pk, body);
      return;
    }
    // AUDIT-2026-10-11 (LAN-2): frame de una conexión sin handshake ni ruta
    // (p. ej. sin cuota): se cierra en vez de seguir aceptando basura.
    this.dropUnauthenticated(mac);
  }

  /**
   * Validación completa del HELLO v3 de un peer (§3.3): parse, versión,
   * no-self, frescura, contacto emparejado con clave de firma, firma,
   * claim anti-replay ATÓMICO del nonce y cooldown. Lanza si algo falla.
   * Compartida por handleHello (iniciador) y respondToHello (respondedor
   * Wi-Fi, que valida ANTES de revelar su identidad).
   */
  private async validatePeerHello(body: Uint8Array): Promise<{
    hello: HelloPayload;
    contact: { name: string; sigPkHex: string };
    myPkHex: string;
    pkLower: string;
  }> {
    const hello = parseHello(body);
    const myPkHex = await this.ensureMyPk();
    if (hello.pk === myPkHex) throw new Error("Es mi propio dispositivo.");
    // Frescura del timestamp (§3.3 paso 3): defensa secundaria que hace
    // la evicción de la cache segura por construcción.
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - hello.ts) > HELLO_TS_SKEW_S) {
      throw new Error(
        "Reloj del peer fuera del margen permitido (±10 min): revisa la hora de ambos dispositivos.",
      );
    }
    const contact = await findContactByPk(hello.pk);
    if (!contact) {
      throw new Error(
        "Dispositivo no emparejado: haz el intercambio de QR primero y reintenta.",
      );
    }
    if (!contact.sigPkHex) {
      throw new Error(
        `Contacto sin clave de firma (QR antiguo): pídele a ${contact.name} que te pase su QR de nuevo y re-escanea.`,
      );
    }
    // Autenticación del handshake: la firma liga el efímero y el ts a la
    // identidad verificada por QR. Un MITM no puede sustituir `eph` ni
    // "refrescar" `ts` sin la clave de firma del peer.
    const msg = buildHelloSignMessageV3(hello.pk, hello.eph, hello.nonce, hello.ts);
    const ok = verifyDetached(msg, fromHex(hello.sig), fromHex(contact.sigPkHex));
    if (!ok) {
      throw new Error(
        "Firma del handshake inválida: posible ataque de intermediario. Conexión rechazada.",
      );
    }
    // R4 §3.3 paso 7: decisión anti-replay ATÓMICA. Un solo INSERT:
    // conflicto UNIQUE = replay -> reject, fail-closed, antes de enviar
    // CONFIRM o mutar cualquier estado. Quemar el nonce al aceptar es
    // seguro: un reintento legítimo siempre usa un nonce fresco.
    const claimed = await this.nonceCache.claim(hello.pk, hello.nonce, nowSec);
    if (!claimed) {
      throw new Error(
        "HELLO repetido (nonce ya usado): posible re-inyección de un handshake capturado. Conexión rechazada.",
      );
    }
    // Anti-spam: si ya hay ruta viva y el handshake es muy reciente,
    // un HELLO nuevo no sustituye la sesión en uso.
    const pkLower = hello.pk.toLowerCase();
    const last = this.lastHandshakeAt.get(pkLower) ?? 0;
    if (this.pkToMac.has(pkLower) && Date.now() - last < HANDSHAKE_COOLDOWN_MS) {
      throw new Error("Handshake duplicado: ya hay una sesión activa con este contacto.");
    }
    return { hello, contact: { name: contact.name, sigPkHex: contact.sigPkHex }, myPkHex, pkLower };
  }

  /**
   * Fase 1 del handshake (R4): valida el HELLO v3 del peer según §3.3 del
   * packet (parse, versión, formas, frescura del ts, contacto, no-self,
   * firma, INSERT atómico anti-replay, cooldown) y, si todo pasa, envía
   * nuestro CONFIRM v1 y pasa a la fase "confirm-sent".
   *
   * CRÍTICO: esta función NO muta pkToMac/macToPk. La ruta solo se
   * establece en handleConfirm tras verificar el CONFIRM del peer.
   */
  private async handleHello(mac: string, pend: PendingHello, body: Uint8Array): Promise<void> {
    try {
      const { hello, contact, myPkHex, pkLower } = await this.validatePeerHello(body);
      // P2P v4: el saludo sellado se hizo para UN contacto; responder como
      // otro no se acepta.
      if (pend.sealTargetPk && pkLower !== pend.sealTargetPk) {
        throw new Error("Respondió otro contacto distinto al que se llamó con saludo privado.");
      }
      pend.peerAdvertisesV4 = hello.c4 === true || pend.sealKey !== undefined;
      // HELLO válido: enviamos nuestro CONFIRM (cn = nuestro nonce,
      // pn = el nonce del peer visto en ESTA conexión) y esperamos el suyo.
      // La RUTA SIGUE SIN TOCARSE (invariante central R4).
      const confirmPlain = await this.signOurConfirm(myPkHex, pend.myNonceHex, hello.nonce, pkLower);
      const confirm = pend.sealKey
        ? sealHandshakeFrame(pend.sealKey, "confirm", confirmPlain)
        : confirmPlain;
      clearTimeout(pend.timer);
      pend.stage = "confirm-sent";
      pend.peerPk = pkLower;
      pend.peerEphPkHex = hello.eph;
      pend.peerNonceHex = hello.nonce;
      pend.peerSigPkHex = contact.sigPkHex;
      pend.myPkHex = myPkHex;
      pend.timer = this.armConfirmTimeout(mac);
      try {
        await this.bt().sendFrame(mac, encodeBase64(confirm));
      } catch (e) {
        this.failHello(mac, e instanceof Error ? e : new Error(String(e)));
        throw e;
      }
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      this.linkError(`Handshake con ${mac}: ${err.message}`, mac);
      // failHello ya desconecta el socket; no hay ruta que limpiar porque
      // handleHello nunca muta pkToMac/macToPk.
      this.failHello(mac, err);
    }
  }

  /**
   * 0.1.48: nuestro CONFIRM con las dos firmas: la v1 (la que entiende un
   * NIDO viejo) y la v2 en el campo "s2", que nombra también al destinatario.
   */
  private async signOurConfirm(
    myPkHex: string,
    myNonceHex: string,
    peerNonceHex: string,
    peerPkHex: string,
  ): Promise<Uint8Array> {
    const sig = await this.signHello(buildConfirmSignMessage(myPkHex, myNonceHex, peerNonceHex));
    const s2 = await this.signHello(
      buildConfirmSignMessageV2(myPkHex, peerPkHex, myNonceHex, peerNonceHex),
    );
    return buildConfirmV1(myPkHex, myNonceHex, peerNonceHex, toHex(sig), toHex(s2));
  }

  /**
   * 0.1.48: ¿el contacto ya nos mandó un CONFIRM v2 válido? Entonces se exige.
   * Si la base de datos falla, el error sube y la conexión se rechaza
   * (fail-closed): no se acepta un CONFIRM sin v2 sin saber si se exigía.
   */
  private async contactRequiresConfirmV2(pkHex: string): Promise<boolean> {
    const store = await import("./store");
    let fn: ((pk: string) => Promise<boolean>) | undefined;
    try {
      // Solo puede fallar con un store simulado sin esta función (tests).
      fn = (store as { isContactConfirmV2?: (pk: string) => Promise<boolean> }).isContactConfirmV2;
    } catch {
      fn = undefined;
    }
    return typeof fn === "function" ? await fn(pkHex) : false;
  }

  /**
   * Fase 2 del handshake (R4): valida el CONFIRM v1 del peer según §4.4 del
   * packet y, SOLO si todo verifica, establece la ruta y deriva la sesión.
   *
   * Este es el ÚNICO punto del transporte donde pkToMac/macToPk se mutan
   * para un peer (además de su olvido en disconnect). Un HELLO solo —
   * por genuino que sea — jamás llega aquí.
   */
  private async handleConfirm(mac: string, pend: PendingHello, body: Uint8Array): Promise<void> {
    // AUDIT-2026-10-11: mientras se verifica el CONFIRM y se establece la
    // ruta, el pendiente ya no está en el mapa y la ruta aún no existe. Un
    // frame del peer que llegue en esa ventana (el peer pudo establecer su
    // ruta primero) esperaba a nada y se tomaba por un handshake nuevo. Ahora
    // onNativeFrame espera a que esto termine y lo entrega por la ruta.
    let done!: () => void;
    this.establishing.set(mac, new Promise<void>((r) => (done = r)));
    try {
      await this.handleConfirmInner(mac, pend, body);
    } finally {
      this.establishing.delete(mac);
      done();
    }
  }

  private async handleConfirmInner(mac: string, pend: PendingHello, body: Uint8Array): Promise<void> {
    clearTimeout(pend.timer);
    this.pending.delete(mac);
    try {
      const confirm = parseConfirm(body);
      // §4.4 regla 2: el CONFIRM debe venir de la identidad cuyo HELLO
      // abrió este pending (mata la reflexión: mi propio CONFIRM reflejado
      // nombra MI pk, que nunca coincide con peerPk).
      if (confirm.pk !== pend.peerPk) {
        throw new Error(
          "CONFIRM de identidad inesperada: no coincide con el HELLO de esta conexión. Conexión rechazada.",
        );
      }
      // §4.4 reglas 3-4: el peer cita su propio nonce y MI nonce fresco,
      // demostrando presencia viva en ESTA conexión.
      if (confirm.cn !== pend.peerNonceHex) {
        throw new Error(
          "CONFIRM con nonce propio inesperado: no coincide con el HELLO del peer en esta conexión.",
        );
      }
      if (confirm.pn !== pend.myNonceHex) {
        throw new Error(
          "CONFIRM con nonce ajeno inesperado: el peer no vio mi HELLO de esta conexión.",
        );
      }
      // §4.4 regla 5: firma Ed25519 sobre (pk, cn, pn) con la clave del contacto.
      const msg = buildConfirmSignMessage(confirm.pk, confirm.cn, confirm.pn);
      const ok = verifyDetached(msg, fromHex(confirm.sig), fromHex(pend.peerSigPkHex!));
      if (!ok) {
        throw new Error(
          "Firma del CONFIRM inválida: posible ataque de intermediario. Conexión rechazada.",
        );
      }
      // 0.1.48: firma v2, que nombra también al destinatario (yo). Cierra el
      // "unknown key share" que encontró la verificación formal: un CONFIRM
      // hecho para otro contacto no verifica aquí.
      if (confirm.s2 !== undefined) {
        if (!pend.myPkHex) throw new Error("CONFIRM v2 sin identidad propia: conexión rechazada.");
        const ok2 = verifyDetached(
          buildConfirmSignMessageV2(confirm.pk, pend.myPkHex, confirm.cn, confirm.pn),
          fromHex(confirm.s2),
          fromHex(pend.peerSigPkHex!),
        );
        if (!ok2) {
          throw new Error(
            "Firma v2 del CONFIRM inválida: la confirmación no iba dirigida a este teléfono. Conexión rechazada.",
          );
        }
        pend.peerConfirmV2 = true;
      } else {
        pend.peerConfirmV2 = false;
        // Un contacto que ya firmó v2 no vuelve a v1: si falta, alguien la quitó.
        if (await this.contactRequiresConfirmV2(confirm.pk)) {
          throw new Error(
            "CONFIRM sin la firma v2 de un contacto que ya la usa: posible intento de degradación. Conexión rechazada.",
          );
        }
      }
      // AUDIT-2026-10-11 (LAN-1): como respondedor Wi-Fi, nuestro CONFIRM
      // sale recién ahora, cuando el iniciador ya procesó nuestro HELLO.
      if (pend.pendingConfirm) {
        const ours = pend.pendingConfirm;
        pend.pendingConfirm = undefined;
        await this.bt().sendFrame(mac, encodeBase64(ours));
      }
      // CONFIRM válido: se establece la ruta (con tie-break si ya existe
      // otra sesión confirmada con el mismo peer) y se deriva la sesión.
      await this.establishRoute(mac, pend);
    } catch (e) {
      const err = e instanceof Error ? e : new Error(String(e));
      this.linkError(`Handshake con ${mac}: ${err.message}`, mac);
      // R7: el pending ya se eliminó del mapa arriba; borrar el secreto
      // efímero aquí (failHello no lo vería).
      pend.myEphSecret.fill(0);
      this.rejectPending(pend, err);
      await this.bt().disconnect(mac).catch(() => {});
    }
  }

  /**
   * Establece la ruta tras un CONFIRM válido (R4 §4.4 "route establishment
   * rule" + tie-break §4.5).
   *
   * Si ya existe una sesión confirmada con el mismo peer en otra MAC, ambas
   * partes calculan independientemente la clave canónica
   * K = min(nl,np)||max(nl,np) por sesión y conservan la de menor K: el
   * ganador es el mismo en ambos lados sin importar el orden local.
   */
  private async establishRoute(mac: string, pend: PendingHello): Promise<void> {
    const pkLower = pend.peerPk!;
    // FIX 2026-10-09: si el peer está revocado, NO establecer la ruta.
    // FIX 2026-10-09 (CR-4): asegurar que la lista está cargada desde disco.
    // FIX 2026-10-09 (SEC-REVOCATION-FAILCLOSED): si el almacenamiento de
    // revocaciones está corrupto, BLOQUEAR TODAS las conexiones nuevas
    // (fail-closed). No se puede distinguir un peer legítimo de uno revocado
    // con el estado corrupto, así que ninguna conexión nueva procede hasta
    // recuperación explícita via resetRevocationStore().
    if (!this.revokedPksLoaded) {
      await this.loadRevokedPks();
    }
    if (!this.revocationStoreHealthy) {
      this.rejectPending(
        pend,
        new Error(
          "Almacenamiento de revocaciones corrupto: conexiones P2P bloqueadas por seguridad. " +
            "Use la opción de recuperación en la configuración."
        )
      );
      await this.bt().disconnect(mac).catch(() => {});
      return;
    }
    if (this.revokedPks.has(pkLower)) {
      this.rejectPending(pend, new Error("Contacto revocado."));
      await this.bt().disconnect(mac).catch(() => {});
      return;
    }
    // FIX 2026-10-09 (B3/H1): si el usuario pidió desconectar durante el
    // handshake, NO establecer la ruta. Ignorar flags viejos (>30s) para no
    // bloquear reconexiones manuales tras un timeout (H1).
    const manualAt = this.manualDisconnectPks.get(pkLower);
    if (manualAt !== undefined) {
      this.manualDisconnectPks.delete(pkLower);
      if (Date.now() - manualAt < 30_000) {
        this.rejectPending(pend, new Error("Desconectado por el usuario durante el handshake."));
        await this.bt().disconnect(mac).catch(() => {});
        return;
      }
      // Flag stale: continuar con el handshake normal.
    }
    const myK = tieBreakKey(pend.myNonceHex, pend.peerNonceHex!);
    const existingMac = this.pkToMac.get(pkLower);
    if (existingMac && existingMac !== mac) {
      const existing = this.confirmedPair.get(existingMac);
      if (existing) {
        const existingK = tieBreakKey(existing.nonceLocalHex, existing.noncePeerHex);
        if (myK > existingK) {
          // Este socket pierde el tie-break: se cierra sin tocar la ruta.
          // (El connect() pendiente de este socket se rechaza; la sesión
          // ganadora sigue viva en existingMac.)
          this.rejectPending(
            pend,
            new Error("Handshake simultáneo: la otra conexión con este contacto ganó el desempate."),
          );
          await this.bt().disconnect(mac).catch(() => {});
          return;
        }
        // Ganamos: la sesión anterior se cierra con gracia.
        this.forgetRoute(pkLower);
        await this.bt().disconnect(existingMac).catch(() => {});
      }
    }
    this.macToPk.set(mac, pkLower);
    this.pkToMac.set(pkLower, mac);
    // T-12 (m-37): la ruta queda establecida y AUTENTICADA en este punto
    // (el CONFIRM verificó firma y nonces). Si la dirección es LAN, se
    // avisa al módulo nativo para que el lector retire el timeout del
    // socket; hasta este aviso solo corre la gracia post-saludo.
    if (isLanAddress(mac)) {
      try {
        this.bindings?.markLanAuthenticated?.(mac);
      } catch {
        /* best-effort: un módulo sin la señal conserva la gracia */
      }
    }
    this.lastHandshakeAt.set(pkLower, Date.now());
    this.confirmedPair.set(mac, {
      pkLower,
      nonceLocalHex: pend.myNonceHex,
      noncePeerHex: pend.peerNonceHex!,
    });
    // FIX 2026-10-09 (B5): resetear el contador de reintentos al conectar.
    // Si no, el próximo disconnect arranca con backoff inflado.
    this.reconnectAttempts.delete(mac);
    this.cancelReconnect(mac);
    const contact = await findContactByPk(pkLower);
    // BUG-6 Plan B: guardar la MAC conocida para el barrido futuro.
    // Si getBondedDevices() falla, el barrido prueba estas MACs primero.
    // Las direcciones Wi-Fi local cambian (DHCP, puertos efímeros): no se
    // guardan como "MAC conocida".
    if (!isLanAddress(mac)) {
      try {
        const { saveKnownMac } = await import("./store");
        await saveKnownMac(pkLower, mac);
      } catch { /* best-effort */ }
    }
    // P2P v4: recordar si este contacto entiende el saludo sellado. Solo se
    // marca, nunca se desmarca (0.1.52, revisión independiente): la pista
    // "c4" del HELLO no va firmada, así que un atacante podía quitarla y
    // borrar lo aprendido del QR, y este teléfono volvería a llamar con su
    // identidad en claro. Si el contacto vuelve a una app de antes de 0.1.45,
    // el dueño puede apagar "Saludo privado" en Ajustes.
    if (pend.peerAdvertisesV4 === true) {
      try {
        const { setContactV4Capable } = await import("./store");
        await setContactV4Capable(pkLower, true);
      } catch { /* best-effort */ }
    }
    // 0.1.48: desde ahora este contacto tiene que firmar siempre v2.
    if (pend.peerConfirmV2 === true) {
      try {
        const { setContactConfirmV2 } = await import("./store");
        await setContactConfirmV2(pkLower);
      } catch { /* best-effort: la sesión de abajo vuelve a avisarlo (cf2) */ }
    }
    const info: P2PPeerInfo = { pkHex: pkLower, alias: contact?.name ?? mac, transport: transportOf(mac) };
    // La sesión la deriva el messenger (ligada a ambos nonces).
    this.events?.onHandshakeComplete?.(
      pkLower,
      pend.myEphSecret,
      fromHex(pend.peerEphPkHex!),
      pend.myNonce,
      fromHex(pend.peerNonceHex!),
      pend.peerConfirmV2 === true,
    );
    this.events?.onPeerFound?.(info);
    this.resolvePending(pend, info);
  }

  /** FIX 2026-10-09 (B2): resuelve TODOS los waiters de un pendiente. */
  private resolvePending(pend: PendingHello, info: P2PPeerInfo): void {
    clearTimeout(pend.timer);
    for (const w of pend.waiters) {
      try { w.resolve(info); } catch { /* noop */ }
    }
    pend.waiters.clear();
  }

  /** FIX 2026-10-09 (B2): rechaza TODOS los waiters de un pendiente. */
  private rejectPending(pend: PendingHello, err: Error): void {
    clearTimeout(pend.timer);
    for (const w of pend.waiters) {
      try { w.reject(err); } catch { /* noop */ }
    }
    pend.waiters.clear();
  }

  private onNativeDisconnected(address: string): void {
    const mac = address.toUpperCase();
    const pend = this.pending.get(mac);
    if (pend) {
      clearTimeout(pend.timer);
      this.pending.delete(mac);
      // R7: borrar el secreto efímero también al desconectar a mitad del
      // handshake.
      pend.myEphSecret.fill(0);
      this.rejectPending(pend, new Error("Conexión cerrada durante el handshake."));
    }
    const pk = this.macToPk.get(mac);
    if (pk) {
      this.forgetRoute(pk);
      this.events?.onPeerLost?.(pk);
      // FIX 2026-10-09 (BlueLib): retry dirigido por ESTADO, no por presencia.
      // Antes solo se limpiaba; si el peer quedaba "visible pero muerto",
      // nunca se reintentaba. Ahora se programa reconexión con backoff para
      // contactos emparejados (salvo desconexión manual explícita).
      this.scheduleReconnect(mac, pk);
    } else {
      // FIX 2026-10-09 (B6): NO emitir onPeerLost con una MAC cruda. El
      // contrato dice pkHex (64 hex chars). Sin ruta, no hay peer que perder.
    }
  }

  /**
   * FIX 2026-10-09 (BlueLib): programa reconexión automática con backoff
   * exponencial tras una desconexión no solicitada. Solo para peers que
   * tenían ruta establecida (contactos emparejados con handshake completo).
   * Máximo 5 intentos; después se rinde hasta reconexión manual.
   */
  private scheduleReconnect(mac: string, pkHex: string): void {
    // Wi-Fi local: la dirección de una conexión entrante es un puerto
    // efímero y la del peer puede cambiar; reconectar a ella no sirve. La
    // reconexión llama a los NIDO que se ven en la red (lanDropped).
    if (isLanAddress(mac)) {
      const cut = this.manualDisconnectMacs.delete(mac);
      this.reconnectAttempts.delete(mac);
      if (!cut && !this.stopped) this.lanDropped();
      return;
    }
    if (this.manualDisconnectMacs.has(mac)) {
      this.manualDisconnectMacs.delete(mac);
      return;
    }
    if (this.stopped) return;
    const attempts = this.reconnectAttempts.get(mac) ?? 0;
    if (attempts >= RECONNECT_MAX_ATTEMPTS) {
      this.reconnectAttempts.delete(mac);
      return;
    }
    this.cancelReconnect(mac);
    const delayMs = reconnectDelayMs(attempts);
    this.reconnectAttempts.set(mac, attempts + 1);
    const timer = setTimeout(() => {
      this.reconnectTimers.delete(mac);
      // Solo reconectar si no hay ruta viva ni handshake en curso.
      if (this.macToPk.has(mac) || this.pending.has(mac)) {
        this.reconnectAttempts.delete(mac);
        return;
      }
      // FIX 2026-10-09 (B7): no gastar intentos si el Bluetooth está apagado.
      try {
        if (!this.bt().isBluetoothEnabled()) {
          return;
        }
      } catch {
        return;
      }
      // RECONNECT-AFTER-CRASH 2026-10-10: antes, si este connect() fallaba
      // (p. ej. el peer se cayó y tarda en reabrir la app), la cadena de
      // reintentos se detenía tras el PRIMER fallo: nadie volvía a programar.
      // Ahora un fallo reprograma el siguiente intento (acotado por
      // RECONNECT_MAX_ATTEMPTS). Un éxito borra reconnectAttempts en la
      // ruta de handshake completado.
      // 0.1.55 (P-04): la reconexión sabe a QUIÉN llama. Antes llamaba sin
      // contacto y salía el saludo en claro (identidad visible) aunque el
      // contacto admitiera el sellado.
      void this.connect(mac, { targetPkHex: pkHex }).catch(() => {
        if (this.stopped) return;
        if (this.macToPk.has(mac) || this.pending.has(mac)) return;
        this.scheduleReconnect(mac, pkHex);
      });
    }, delayMs);
    this.reconnectTimers.set(mac, timer);
  }

  /** Cancela un reconnect programado (p. ej. al conectar manualmente). */
  private cancelReconnect(mac: string): void {
    const t = this.reconnectTimers.get(mac);
    if (t) {
      clearTimeout(t);
      this.reconnectTimers.delete(mac);
    }
  }

  private forgetRoute(peerPkHex: string): void {
    const key = peerPkHex.toLowerCase();
    const mac = this.pkToMac.get(key);
    if (mac) {
      this.macToPk.delete(mac);
      this.confirmedPair.delete(mac);
    }
    this.pkToMac.delete(key);
  }
}
