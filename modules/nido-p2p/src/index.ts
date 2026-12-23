/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * nido-p2p — bindings TypeScript del módulo nativo (Kotlin).
 *
 * API mínima y explícita: el módulo solo mueve bytes con framing
 * [u32 BE longitud][payload]. El handshake, el cifrado y el protocolo
 * de mensajes viven en la app (`src/p2p/`).
 *
 * Este archivo SOLO se carga en un build real con el módulo compilado;
 * `src/p2p/nativeTransport.ts` lo importa de forma perezosa y tolera
 * su ausencia (los mensajes quedan en la cola cifrada).
 */
import { requireNativeModule, EventEmitter } from "expo-modules-core";

export interface NidoP2PDeviceInfo {
  /** MAC Bluetooth ("A1:B2:C3:D4:E5:F6") o Wi-Fi local ("LAN:192.168.1.5:41234"). */
  address: string;
  name: string | null;
}

export interface NidoP2PEvents {
  onDeviceFound: (device: NidoP2PDeviceInfo) => void;
  onDiscoveryFinished: () => void;
  onConnected: (info: NidoP2PDeviceInfo & { incoming: boolean }) => void;
  onFrame: (event: { address: string; base64: string }) => void;
  onDisconnected: (event: { address: string }) => void;
  onError: (event: { message: string }) => void;
}

interface NidoP2PNativeModule {
  getServiceUuid(): string;
  isBluetoothEnabled(): boolean;
  requestPermissions(): Promise<boolean>;
  getBondedDevices(): Promise<NidoP2PDeviceInfo[]>;
  startDiscovery(): Promise<void>;
  stopDiscovery(): Promise<void>;
  startServer(): Promise<void>;
  stopServer(): Promise<void>;
  /** Textos del aviso persistente de Mensajes NIDO (opcional: binarios viejos no lo traen). */
  setServiceTexts?(title: string, text: string, channel: string, description: string): void;
  connect(address: string): Promise<NidoP2PDeviceInfo>;
  sendFrame(address: string, base64: string): Promise<void>;
  disconnect(address: string): Promise<void>;
  shutdown(): Promise<void>;
  /**
   * DIAG-2026-10-07: estado del servidor RFCOMM (acept loop vivo/muerto,
   * conexiones aceptadas). Síncrona en el lado nativo.
   */
  getServerStatus(): {
    alive: boolean;
    acceptedCount: number;
    lastAcceptAt: number;
  };
  /** Respaldo Wi-Fi local (TCP + mDNS, solo red local). */
  startLan(): Promise<void>;
  stopLan(): Promise<void>;
  getLanStatus(): { active: boolean; port: number; connections: number };
  /**
   * T-12 (m-37): marca una conexión LAN como autenticada (la ruta JS se
   * estableció tras verificar el CONFIRM). Solo entonces el lector
   * nativo retira el timeout del socket. Síncrona.
   */
  markLanAuthenticated(address: string): void;
  /** 0.1.15: true if Android's battery saver leaves NIDO alone in the background. */
  isIgnoringBatteryOptimizations(): boolean;
  /** Opens the system dialog (or NIDO's app info) to allow background running. */
  openBatterySettings(): boolean;
  /** 0.1.51: ML-KEM-768 nativo (mlkem-native). Hex en las dos direcciones; null si falla. */
  mlkemAvailable?(): boolean;
  mlkemKeypair?(coinsHex: string): string | null;
  mlkemEncaps?(pkHex: string, mHex: string): string | null;
  mlkemDecaps?(ctHex: string, skHex: string): string | null;
  /** ML-DSA-65 nativo (mldsa-native). Solo entra la semilla, nunca la clave desplegada. */
  mldsaAvailable?(): boolean;
  mldsaPublicKey?(seedHex: string): string | null;
  mldsaSign?(seedHex: string, ctxHex: string, msgHex: string, rndHex: string): string | null;
  mldsaVerify?(pkHex: string, ctxHex: string, msgHex: string, sigHex: string): boolean;
}

const native = requireNativeModule<NidoP2PNativeModule>("NidoP2P");
// Emisor sin tipar a propósito: este archivo es un puente fino y nunca se
// carga en tests; los tipos públicos están en NidoP2PEvents.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const emitter = new EventEmitter(native as any);

export const NIDO_SERVICE_UUID: string = native.getServiceUuid();

export function isBluetoothEnabled(): boolean {
  try {
    return native.isBluetoothEnabled();
  } catch {
    return false;
  }
}

export function requestPermissions(): Promise<boolean> {
  return native.requestPermissions();
}

export function getBondedDevices(): Promise<NidoP2PDeviceInfo[]> {
  return native.getBondedDevices();
}

export function startDiscovery(): Promise<void> {
  return native.startDiscovery();
}

export function stopDiscovery(): Promise<void> {
  return native.stopDiscovery();
}

export function startServer(): Promise<void> {
  return native.startServer();
}

export function stopServer(): Promise<void> {
  return native.stopServer();
}

/**
 * Textos del aviso persistente del servicio de Mensajes NIDO, en el
 * idioma de la app. No-op si el binario nativo no trae la función.
 */
export function setServiceTexts(title: string, text: string, channel: string, description: string): void {
  native.setServiceTexts?.(title, text, channel, description);
}

export function connect(address: string): Promise<NidoP2PDeviceInfo> {
  return native.connect(address);
}

export function sendFrame(address: string, base64: string): Promise<void> {
  return native.sendFrame(address, base64);
}

export function disconnect(address: string): Promise<void> {
  return native.disconnect(address);
}

export function shutdown(): Promise<void> {
  return native.shutdown();
}

/**
 * DIAG-2026-10-07: estado del servidor RFCOMM nativo (accept loop vivo/muerto,
 * conexiones aceptadas, última aceptación). El nativo la expone como función
 * síncrona; si algo falla del lado nativo, Kotlin devuelve {alive:false,...}.
 */
export function getServerStatus(): {
  alive: boolean;
  acceptedCount: number;
  lastAcceptAt: number;
} {
  return native.getServerStatus();
}

/**
 * Respaldo por Wi-Fi local: servidor TCP + anuncio mDNS con nombre aleatorio
 * + descubrimiento. Los peers llegan por onDeviceFound con "LAN:ip:puerto".
 * Solo red local (IPs privadas/link-local); nunca internet.
 */
export function startLan(): Promise<void> {
  return native.startLan();
}

/** Detiene servidor, anuncio y descubrimiento Wi-Fi; las conexiones vivas siguen. */
export function stopLan(): Promise<void> {
  return native.stopLan();
}

export function getLanStatus(): { active: boolean; port: number; connections: number } {
  return native.getLanStatus();
}

/**
 * T-12 (m-37): avisa al módulo LAN de que la ruta con esta dirección
 * quedó establecida y autenticada. Lo llama el transporte al mutar la
 * ruta, solo para direcciones "LAN:".
 */
export function markLanAuthenticated(address: string): void {
  native.markLanAuthenticated(address);
}

/** Suscribe un listener a un evento nativo; devuelve la función para desuscribir. */
export function addListener<K extends keyof NidoP2PEvents>(
  event: K,
  listener: NidoP2PEvents[K],
): () => void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sub = (emitter as any).addListener(event, listener);
  return () => sub.remove();
}

/** 0.1.15: true if NIDO is exempt from battery optimization (or unknown). */
export function isIgnoringBatteryOptimizations(): boolean {
  try {
    return native.isIgnoringBatteryOptimizations();
  } catch {
    return true;
  }
}

/** 0.1.15: opens the system "always run in background" dialog / app info. */
export function openBatterySettings(): boolean {
  try {
    return native.openBatterySettings();
  } catch {
    return false;
  }
}

/**
 * 0.1.51: ML-KEM-768 nativo. null si este build no lo trae. src/p2p/pq.ts lo
 * comprueba contra la versión JS antes de usarlo.
 */
export const mlkemNative: {
  keypair(coinsHex: string): string | null;
  encaps(pkHex: string, mHex: string): string | null;
  decaps(ctHex: string, skHex: string): string | null;
} | null = (() => {
  try {
    if (
      typeof native.mlkemAvailable !== "function" ||
      typeof native.mlkemKeypair !== "function" ||
      typeof native.mlkemEncaps !== "function" ||
      typeof native.mlkemDecaps !== "function" ||
      !native.mlkemAvailable()
    ) {
      return null;
    }
    return {
      keypair: (c: string) => native.mlkemKeypair!(c),
      encaps: (pk: string, m: string) => native.mlkemEncaps!(pk, m),
      decaps: (ct: string, sk: string) => native.mlkemDecaps!(ct, sk),
    };
  } catch {
    return null;
  }
})();

/**
 * ML-DSA-65 nativo. null si este build no lo trae. src/p2p/pqSig.ts lo pasa
 * por respuestas conocidas antes de usarlo.
 */
export const mldsaNative: {
  publicKey(seedHex: string): string | null;
  sign(seedHex: string, ctxHex: string, msgHex: string, rndHex: string): string | null;
  verify(pkHex: string, ctxHex: string, msgHex: string, sigHex: string): boolean;
} | null = (() => {
  try {
    if (
      typeof native.mldsaAvailable !== "function" ||
      typeof native.mldsaPublicKey !== "function" ||
      typeof native.mldsaSign !== "function" ||
      typeof native.mldsaVerify !== "function" ||
      !native.mldsaAvailable()
    ) {
      return null;
    }
    return {
      publicKey: (s: string) => native.mldsaPublicKey!(s),
      sign: (s: string, c: string, m: string, r: string) => native.mldsaSign!(s, c, m, r),
      verify: (pk: string, c: string, m: string, sig: string) => native.mldsaVerify!(pk, c, m, sig),
    };
  } catch {
    return null;
  }
})();
