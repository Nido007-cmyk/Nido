/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Por la Wi-Fi la dirección cambia cada vez, y nadie volvía a llamar: con un
 * teléfono cerrado y vuelto a abrir, lo que esperaba en cola no salía hasta
 * tocar «Conectar». Visto con dos teléfonos emulados el 29 de diciembre.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import nacl from "tweetnacl";
import {
  buildHelloSignMessageV3,
  generateEphemeral,
  generateSigningKeypair,
  randomNonce,
  signDetached,
  toHex,
  HANDSHAKE_NONCE_BYTES,
} from "./crypto";
import { decodeBase64, encodeBase64 } from "./base64";
import { NidoBluetoothTransport, buildHello, parseHello, type NidoP2PBindings } from "./nativeTransport";
import { sealHandshakeFrame } from "./sealedHandshake";
import { makeMemoryHelloNonceCache } from "./nonceCache";
import type { P2PTransportEvents } from "./transport";
import { PRIVATE_ONLY_NO_TARGET, PRIVATE_ONLY_OLD_CONTACT } from "./privateHello";
import {
  resetFeatureFlagsForTests,
  setFeatureOverrideForTests,
} from "../config/featureFlags";

type KP = { publicKey: Uint8Array; secretKey: Uint8Array };
const keys = vi.hoisted(() => ({
  me: null as unknown as KP,
  meSign: null as unknown as KP,
  peer: null as unknown as KP,
  peerSign: null as unknown as KP,
  state: { capable: true, blocked: false },
}));
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
const par = [nacl.box.keyPair(), nacl.box.keyPair()].sort((x, y) => (hex(x.publicKey) < hex(y.publicKey) ? -1 : 1));
keys.me = par[0];
keys.meSign = nacl.sign.keyPair();
keys.peer = par[1];
keys.peerSign = nacl.sign.keyPair();
const ME = hex(keys.me.publicKey);
const PEER = hex(keys.peer.publicKey);
const MAC = "AA:BB:CC:DD:EE:FF";
const STRANGER_MAC = "11:22:33:44:55:66";

vi.mock("./store", () => {
  const h = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  const peerContact = () => ({
    pkHex: h(keys.peer.publicKey),
    name: "Beto",
    verified: true,
    sigPkHex: h(keys.peerSign.publicKey),
    supersededBy: null,
    supersededAt: null,
    blockedAt: keys.state.blocked ? 1 : null,
  });
  return {
    getIdentity: async () => ({ publicKey: keys.me.publicKey, secretKey: keys.me.secretKey, name: "Yo" }),
    getSigningKeypair: async () => keys.meSign,
    findContactByPk: async (pk: string) => (pk.toLowerCase() === peerContact().pkHex ? peerContact() : null),
    listContacts: async () => [peerContact()],
    isContactV4Capable: async () => keys.state.capable,
    setContactV4Capable: async () => {},
    saveKnownMac: async () => {},
  };
});

vi.mock("../agent/memory/memoryStore", () => {
  const db = {
    execAsync: async () => undefined,
    getFirstAsync: async () => null,
    getAllAsync: async () => [],
    runAsync: async () => ({ changes: 0 }),
  };
  return {
    getMemoryDb: async () => db,
    getMemoryDbEpoch: () => 0,
    writeMemoryTransaction: async (work: (d: typeof db) => Promise<void>) => {
      await work(db);
    },
  };
});

type Listener = (...args: never[]) => void;

function makeFake() {
  const listeners = new Map<string, Listener[]>();
  const sent: Array<{ address: string; base64: string }> = [];
  const emit = (event: string, payload: never) => {
    for (const fn of listeners.get(event) ?? []) fn(payload);
  };
  const fake: NidoP2PBindings = {
    isBluetoothEnabled: () => true,
    requestPermissions: async () => true,
    startDiscovery: async () => {},
    stopDiscovery: async () => {},
    startServer: async () => {},
    stopServer: async () => {},
    connect: async (address: string) => {
      emit("onConnected", { address, name: "Peer", incoming: false } as never);
      return { address, name: "Peer" };
    },
    sendFrame: async (address: string, base64: string) => {
      sent.push({ address, base64 });
    },
    disconnect: async () => {},
    shutdown: async () => {},
    getBondedDevices: async () => [],
    addListener: ((event: string, fn: Listener) => {
      const arr = listeners.get(event) ?? [];
      arr.push(fn);
      listeners.set(event, arr);
      return () => {
        listeners.set(event, (listeners.get(event) ?? []).filter((f) => f !== fn));
      };
    }) as NidoP2PBindings["addListener"],
  };
  return { fake, sent, emit };
}

function makeEvents() {
  const errors: string[] = [];
  const events: P2PTransportEvents = {
    onPeerFound: () => {},
    onPeerLost: () => {},
    onFrame: () => {},
    onError: (m) => errors.push(m),
  };
  return { events, errors };
}

const tick = (ms = 30) => new Promise((r) => setTimeout(r, ms));
const nowSec = () => Math.floor(Date.now() / 1000);
const wire = (b64: string) => new TextDecoder().decode(decodeBase64(b64));

describe("un NIDO que aparece en la Wi-Fi", () => {
  const LAN = "LAN:192.168.1.20:41495";
  let f: ReturnType<typeof makeFake>;
  let ev: ReturnType<typeof makeEvents>;
  let t: NidoBluetoothTransport;
  const aparece = async (address: string) => {
    f.emit("onDeviceFound", { address, name: "NIDO Wi-Fi" } as never);
    await tick();
  };

  beforeEach(async () => {
    resetFeatureFlagsForTests();
    keys.state.capable = true;
    keys.state.blocked = false;
    f = makeFake();
    ev = makeEvents();
    t = new NidoBluetoothTransport(f.fake, { nonceCache: makeMemoryHelloNonceCache() });
    await t.startDiscovery(ev.events);
  });

  it("se llama al contacto que falta, con saludo sellado y sin decir quiénes somos", async () => {
    await aparece(LAN);
    expect(f.sent).toHaveLength(1);
    expect(wire(f.sent[0].base64)).not.toContain(ME);
  });

  it("el mismo anuncio no llama dos veces seguidas; si vuelve con otro puerto, otra", async () => {
    await aparece(LAN);
    f.emit("onDisconnected", { address: LAN } as never);
    await aparece(LAN);
    expect(f.sent).toHaveLength(1);
    await aparece("LAN:192.168.1.20:50000");
    expect(f.sent).toHaveLength(2);
  });

  it("si el otro aún no nos tenía de contacto, se le vuelve a llamar, cada vez más espaciado", async () => {
    vi.useFakeTimers();
    try {
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      const cuelga = async (ms: number) => {
        await vi.advanceTimersByTimeAsync(ms);
        f.emit("onDisconnected", { address: LAN } as never);
        await vi.advanceTimersByTimeAsync(0);
      };
      await cuelga(100);
      expect(f.sent).toHaveLength(1);
      await cuelga(9_000);
      expect(f.sent).toHaveLength(2);
      await cuelga(9_000);
      expect(f.sent).toHaveLength(2);
      await cuelga(9_000);
      expect(f.sent).toHaveLength(3);
      await cuelga(3_600_000);
      expect(f.sent.length).toBeLessThanOrEqual(7);
      expect(ev.errors).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("al emparejar se llama a quien ya se veía, sin esperar otro anuncio", async () => {
    keys.state.capable = false; // todavía no es contacto
    await aparece(LAN);
    expect(f.sent).toHaveLength(0);
    keys.state.capable = true;
    t.contactsChanged();
    await tick();
    expect(f.sent).toHaveLength(1);
  });

  it("si la persona corta la conexión, NIDO no insiste por su cuenta", async () => {
    vi.useFakeTimers();
    try {
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      await vi.advanceTimersByTimeAsync(100);
      f.emit("onDisconnected", { address: LAN } as never);
      await vi.advanceTimersByTimeAsync(0);
      await t.disconnect(PEER);
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(f.sent).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("si no era ese contacto, no se enseña ningún error: nadie había pedido conectar", async () => {
    await aparece(LAN);
    f.emit("onDisconnected", { address: LAN } as never);
    await tick();
    expect(ev.errors).toEqual([]);
  });

  it("no se llama a un NIDO antiguo, a un contacto bloqueado ni por Bluetooth", async () => {
    keys.state.capable = false;
    await aparece(LAN);
    keys.state.capable = true;
    keys.state.blocked = true;
    await aparece("LAN:192.168.1.21:41495");
    keys.state.blocked = false;
    await aparece(MAC);
    expect(f.sent).toHaveLength(0);
  });

  it("un saludo sellado que no es para nosotros se cuelga sin enseñar un error", async () => {
    const ajeno = sealHandshakeFrame(new Uint8Array(32).fill(9), "hello", new TextEncoder().encode("{}"));
    f.emit("onConnected", { address: "LAN:192.168.1.30:5000", name: null, incoming: true } as never);
    await tick();
    f.emit("onFrame", { address: "LAN:192.168.1.30:5000", base64: encodeBase64(ajeno) } as never);
    await tick();
    expect(f.sent).toHaveLength(0);
    expect(ev.errors).toEqual([]);
  });

  /** Una ruta ya hecha con el contacto; el saludo entero se prueba en nativeTransport.lan.test.ts. */
  const conectado = () => {
    const x = t as unknown as { macToPk: Map<string, string>; pkToMac: Map<string, string> };
    x.macToPk.set(LAN, PEER);
    x.pkToMac.set(PEER, LAN);
  };

  it("si la Wi-Fi parpadea y la conexión se cae, se vuelve a llamar", async () => {
    vi.useFakeTimers();
    try {
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      await vi.advanceTimersByTimeAsync(100);
      expect(f.sent).toHaveLength(1);
      conectado();
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(f.sent).toHaveLength(1);
      f.emit("onDisconnected", { address: LAN } as never);
      await vi.advanceTimersByTimeAsync(4_000);
      expect(f.sent).toHaveLength(2);
      f.emit("onDisconnected", { address: LAN } as never);
      await vi.advanceTimersByTimeAsync(7_200_000);
      // Insiste cada vez más espaciado, y no para siempre.
      expect(f.sent.length).toBeGreaterThan(2);
      expect(f.sent.length).toBeLessThanOrEqual(9);
      expect(ev.errors).toEqual([]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("si la conexión la cortó la persona, la caída no vuelve a llamar", async () => {
    vi.useFakeTimers();
    try {
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      await vi.advanceTimersByTimeAsync(100);
      conectado();
      await t.disconnect(PEER);
      f.emit("onDisconnected", { address: LAN } as never);
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      await vi.advanceTimersByTimeAsync(3_600_000);
      expect(f.sent).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("quien vuelve a anunciarse cuando ya no se le llamaba recibe otra llamada", async () => {
    vi.useFakeTimers();
    try {
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      for (let i = 0; i < 20; i++) {
        await vi.advanceTimersByTimeAsync(360_000);
        f.emit("onDisconnected", { address: LAN } as never);
      }
      const before = f.sent.length;
      f.emit("onDeviceFound", { address: LAN, name: "NIDO Wi-Fi" } as never);
      await vi.advanceTimersByTimeAsync(100);
      expect(f.sent).toHaveLength(before + 1);
    } finally {
      vi.useRealTimers();
    }
  });
});
