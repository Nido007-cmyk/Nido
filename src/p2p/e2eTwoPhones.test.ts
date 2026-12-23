/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Dos teléfonos NIDO completos, de punta a punta, en el mismo proceso.
 *
 * Cada "teléfono" tiene su propio messenger, su propio transporte real
 * (NidoBluetoothTransport) y su propia base de datos (memoria simulada). Solo
 * el módulo nativo de Bluetooth es falso: un "cable" que lleva cada frame al
 * otro teléfono. Es lo más parecido a la prueba con dos tablets:
 *   emparejar por QR → conectar → saludo (sellado) → CONFIRM v2 →
 *   session_confirm (cf2, oferta v5 con cabeceras cifradas) → chats en los
 *   dos sentidos.
 *
 * Qué comprueba además del "llega el mensaje":
 *   - Ningún byte que pasa por el cable contiene la identidad de ninguno.
 *   - Los dos contactos quedan marcados con CONFIRM v2.
 *   - Los chats viajan en v5 con la cabecera cifrada (0x06).
 *
 * Cada teléfono corre dentro de su propio AsyncLocalStorage, así la base de
 * datos y las claves que ve cada uno son las suyas aunque los dos trabajen a
 * la vez.
 */
import { AsyncLocalStorage } from "node:async_hooks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../agent/memory/memoryStore", async () => {
  const { p2pMemoryStoreModuleRouted } = await import("./p2pMemoryMock");
  return p2pMemoryStoreModuleRouted();
});
vi.mock("expo-sqlite", () => ({}));
vi.mock("react-native", () => ({ Platform: { OS: "android" }, AppState: { currentState: "active" } }));

import { makeP2PMem, setP2PMemResolver, type P2PMem } from "./p2pMemoryMock";
import { createMemorySecureBackend, setTestSecureBackend, type SecureBackend } from "../privacy/keyManager";
import { resetFeatureFlagsForTests, setFeatureOverrideForTests } from "../config/featureFlags";
import { NidoMessenger } from "./messenger";
import { NidoBluetoothTransport, type NidoP2PBindings } from "./nativeTransport";
import { makeMemoryHelloNonceCache } from "./nonceCache";
import { decodeBase64 } from "./base64";
import { toHex } from "./crypto";
import { V5_HE_MARKER } from "./ratchet";
import type { P2PTransport } from "./transport";

interface PhoneCtx {
  name: string;
  mem: P2PMem;
  backend: SecureBackend;
}

const als = new AsyncLocalStorage<PhoneCtx>();

type Listener = (payload: never) => void;

interface Phone {
  ctx: PhoneCtx;
  /** Dirección con la que el OTRO teléfono ve a este. */
  mac: string;
  listeners: Map<string, Listener[]>;
  partner: Phone | null;
  bindings: NidoP2PBindings;
  transport: NidoBluetoothTransport;
  m: NidoMessenger;
  pk: string;
  /** Todo lo que este teléfono puso en el cable (base64). */
  wire: string[];
  run<T>(fn: () => Promise<T>): Promise<T>;
}

function emit(p: Phone, event: string, payload: unknown): void {
  als.run(p.ctx, () => {
    for (const fn of p.listeners.get(event) ?? []) fn(payload as never);
  });
}

/** Teléfonos de la prueba en curso: se apagan al acabar, o seguirían reconectando. */
let alive: Phone[] = [];

function makePhone(name: string, mac: string): Phone {
  const ctx: PhoneCtx = { name, mem: makeP2PMem(), backend: createMemorySecureBackend() };
  const listeners = new Map<string, Listener[]>();
  const phone = { ctx, mac, listeners, partner: null, wire: [] } as unknown as Phone;
  const later = (fn: () => void) => setTimeout(fn, 0);
  phone.bindings = {
    isBluetoothEnabled: () => true,
    requestPermissions: async () => true,
    startDiscovery: async () => {},
    stopDiscovery: async () => {},
    startServer: async () => {},
    stopServer: async () => {},
    connect: async (address: string) => {
      const other = phone.partner!;
      // Primero acepta el servidor del otro, luego se entera quien llama.
      later(() => emit(other, "onConnected", { address: phone.mac, name, incoming: true }));
      later(() => emit(phone, "onConnected", { address, name: other.ctx.name, incoming: false }));
      return { address, name: other.ctx.name };
    },
    sendFrame: async (_address: string, base64: string) => {
      phone.wire.push(base64);
      const other = phone.partner!;
      later(() => emit(other, "onFrame", { address: phone.mac, base64 }));
    },
    disconnect: async () => {
      const other = phone.partner!;
      later(() => emit(other, "onDisconnected", { address: phone.mac }));
    },
    shutdown: async () => {},
    getBondedDevices: async () => [],
    addListener: ((event: string, fn: Listener) => {
      const arr = listeners.get(event) ?? [];
      arr.push(fn);
      listeners.set(event, arr);
      return () => listeners.set(event, (listeners.get(event) ?? []).filter((f) => f !== fn));
    }) as NidoP2PBindings["addListener"],
  } as NidoP2PBindings;
  phone.run = <T,>(fn: () => Promise<T>) => als.run(ctx, fn);
  phone.transport = new NidoBluetoothTransport(phone.bindings, { nonceCache: makeMemoryHelloNonceCache() });
  phone.m = new NidoMessenger(phone.transport as unknown as P2PTransport);
  alive.push(phone);
  return phone;
}

async function until(cond: () => Promise<boolean> | boolean, what: string, ms = 8000): Promise<void> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await cond()) return;
    await new Promise((r) => setTimeout(r, 25));
  }
  throw new Error(`Se agotó la espera: ${what}`);
}

/** Bytes de un frame del cable (base64 → bytes). */
const bytes = (b64: string) => decodeBase64(b64);

/** El QR de una versión anterior: el mismo, sin la huella poscuántica. */
const oldQr = (code: string) => {
  const p = JSON.parse(code.slice("NIDO1:".length)) as Record<string, unknown>;
  delete p.pq;
  return "NIDO1:" + JSON.stringify(p);
};

type PairOpts = {
  /** Contacto de antes: su código no traía la huella poscuántica. */
  anaScansOld?: boolean;
  betoScansOld?: boolean;
  /** Quién es L (la clave menor). Sin decirlo, lo que toque. */
  low?: "ana" | "beto";
  /** Se ejecuta después de emparejar y antes de conectar. */
  before?: (ana: Phone, beto: Phone) => Promise<void>;
  /** No esperar a que se conecten. */
  noWait?: boolean;
};

async function pairAndConnect(o: PairOpts = {}): Promise<{ ana: Phone; beto: Phone }> {
  const ana = makePhone("Ana", "AA:AA:AA:AA:AA:01");
  const beto = makePhone("Beto", "BB:BB:BB:BB:BB:02");
  ana.partner = beto;
  beto.partner = ana;
  ana.pk = (await ana.run(() => ana.m.ensureIdentity("Ana"))).pkHex;
  beto.pk = (await beto.run(() => beto.m.ensureIdentity("Beto"))).pkHex;
  if (o.low && ana.pk < beto.pk !== (o.low === "ana")) return pairAndConnect(o);
  const codeAna = await ana.run(() => ana.m.myPairingCode());
  const codeBeto = await beto.run(() => beto.m.myPairingCode());
  expect(await ana.run(() => ana.m.pairWith(o.anaScansOld ? oldQr(codeBeto) : codeBeto))).not.toBeNull();
  expect(await beto.run(() => beto.m.pairWith(o.betoScansOld ? oldQr(codeAna) : codeAna))).not.toBeNull();
  await o.before?.(ana, beto);
  await ana.run(() => ana.m.startLink());
  await beto.run(() => beto.m.startLink());
  await ana.run(() => ana.m.connectPeer(beto.mac, { targetPkHex: beto.pk }));
  if (o.noWait) return { ana, beto };
  await until(
    async () =>
      (await ana.run(async () => ana.m.connectedPeers().includes(beto.pk))) &&
      (await beto.run(async () => beto.m.connectedPeers().includes(ana.pk))),
    "los dos teléfonos conectados",
  );
  return { ana, beto };
}

async function inboxTexts(p: Phone): Promise<string[]> {
  const msgs = await p.run(() => p.m.readInbox());
  return msgs.filter((m) => m.dir === "in").map((m) => m.text);
}

beforeEach(() => {
  resetFeatureFlagsForTests();
  setP2PMemResolver(() => als.getStore()?.mem ?? null);
  // La "caja fuerte" del sistema, también por teléfono.
  const routed: SecureBackend = {
    getItemAsync: (k) => als.getStore()!.backend.getItemAsync(k),
    setItemAsync: (k, v) => als.getStore()!.backend.setItemAsync(k, v),
    deleteItemAsync: (k) => als.getStore()!.backend.deleteItemAsync(k),
  };
  setTestSecureBackend(routed);
});

afterEach(async () => {
  for (const p of alive) await p.run(async () => p.m.destroy()).catch(() => {});
  alive = [];
  setP2PMemResolver(null);
  setTestSecureBackend(null);
});

describe("dos teléfonos NIDO de punta a punta", () => {
  it("emparejar, conectar y chatear en los dos sentidos con todo activado (valores de fábrica)", async () => {
    const { ana, beto } = await pairAndConnect();

    await ana.run(() => ana.m.sendChat("Beto", "hola Beto"));
    await until(async () => (await inboxTexts(beto)).includes("hola Beto"), "Beto recibe");
    await beto.run(() => beto.m.sendChat("Ana", "hola Ana"));
    await until(async () => (await inboxTexts(ana)).includes("hola Ana"), "Ana recibe");
    for (let i = 0; i < 5; i++) {
      await ana.run(() => ana.m.sendChat("Beto", `a${i}`));
      await beto.run(() => beto.m.sendChat("Ana", `b${i}`));
    }
    await until(async () => (await inboxTexts(beto)).includes("a4"), "ráfaga a Beto");
    await until(async () => (await inboxTexts(ana)).includes("b4"), "ráfaga a Ana");

    // CONFIRM v2 verificado en los dos sentidos (marcado por el QR y por el saludo).
    const confirmV2 = (p: Phone, peer: string) =>
      (p.ctx.mem.contacts.find((c) => c.pk_hex === peer) as unknown as { confirm_v2?: number })?.confirm_v2;
    expect(confirmV2(ana, beto.pk)).toBe(1);
    expect(confirmV2(beto, ana.pk)).toBe(1);

    // v5 en uso en los dos lados.
    expect(await ana.run(async () => ana.m.sessionUsesV5(beto.pk))).toBe(true);
    expect(await beto.run(async () => beto.m.sessionUsesV5(ana.pk))).toBe(true);

    // Nada del cable contiene la identidad de ninguno (saludo sellado desde la
    // primera conexión gracias al QR), ni en hex ni en base64.
    const all = [...ana.wire, ...beto.wire];
    for (const b64 of all) {
      const asText = new TextDecoder().decode(bytes(b64));
      for (const pk of [ana.pk, beto.pk]) {
        expect(asText.includes(pk)).toBe(false);
        expect(toHex(bytes(b64)).includes(pk)).toBe(false);
      }
    }

    // Los últimos frames de chat van con la cabecera cifrada (0x06 tras el u32).
    const lastAna = bytes(ana.wire[ana.wire.length - 1]);
    const lastBeto = bytes(beto.wire[beto.wire.length - 1]);
    expect(lastAna[4]).toBe(V5_HE_MARKER);
    expect(lastBeto[4]).toBe(V5_HE_MARKER);
  }, 30000);

  it("al volver a conectar, los dos usan la clave de la conexión anterior y nadie pierde la verificación", async () => {
    const { ana, beto } = await pairAndConnect();
    const chainOf = (p: Phone, peer: string) =>
      (p.ctx.mem.contacts.find((c) => c.pk_hex === peer) as unknown as { v5_chain?: string })?.v5_chain;
    const talk = async (n: number) => {
      await ana.run(() => ana.m.sendChat("Beto", `a-${n}`));
      await until(async () => (await inboxTexts(beto)).includes(`a-${n}`), "Beto recibe");
      await beto.run(() => beto.m.sendChat("Ana", `b-${n}`));
      await until(async () => (await inboxTexts(ana)).includes(`b-${n}`), "Ana recibe");
      await until(() => !!chainOf(ana, beto.pk) && chainOf(ana, beto.pk)!.slice(0, 64) === chainOf(beto, ana.pk)?.slice(0, 64), "la misma clave en los dos");
    };
    await talk(1);
    const first = chainOf(ana, beto.pk)!;
    await ana.run(() => ana.m.disconnectPeer(beto.pk));
    await until(async () => (await beto.run(async () => beto.m.connectedPeers())).length === 0, "desconectados");
    await ana.run(() => ana.m.connectPeer(beto.mac, { targetPkHex: beto.pk }));
    await until(async () => (await beto.run(async () => beto.m.connectedPeers())).includes(ana.pk), "reconectados");
    await talk(2);
    const second = chainOf(ana, beto.pk)!;
    expect(second.slice(0, 64)).not.toBe(first.slice(0, 64));
    expect(second.slice(65)).toBe(first.slice(0, 64)); // la que valió queda de reserva
    expect(await ana.run(() => ana.m.chainAlert(beto.pk))).toBe(false);
    expect(await beto.run(() => beto.m.chainAlert(ana.pk))).toBe(false);
  }, 40000);

  it("con v5 apagado por el usuario: sigue conectando y chateando (modo clásico)", async () => {
    setFeatureOverrideForTests("p2p.ratchetV5", false);
    const { ana, beto } = await pairAndConnect({ anaScansOld: true, betoScansOld: true });
    await ana.run(() => ana.m.sendChat("Beto", "clásico"));
    await until(async () => (await inboxTexts(beto)).includes("clásico"), "Beto recibe en clásico");
    await beto.run(() => beto.m.sendChat("Ana", "también"));
    await until(async () => (await inboxTexts(ana)).includes("también"), "Ana recibe en clásico");
    expect(await ana.run(async () => ana.m.sessionUsesV5(beto.pk))).toBe(false);
  }, 30000);

  it("con el saludo privado apagado por el usuario: sigue conectando", async () => {
    // Nota T-14 (M-21): «apagado» aquí es el interruptor del saludo
    // SELLADO. Desde la 0.1.99, «Solo saludo privado» viene encendido por
    // defecto y lo implica, así que esta conexión sale sellada igualmente
    // (y el mundo de los dos interruptores apagados lo cubre
    // t14PrivateHello.test.ts). Lo que esta prueba garantiza no cambia:
    // con el interruptor del sellado apagado, conectar y chatear funciona.
    setFeatureOverrideForTests("p2p.sealedHandshake", false);
    const { ana, beto } = await pairAndConnect();
    await ana.run(() => ana.m.sendChat("Beto", "sin sellar"));
    await until(async () => (await inboxTexts(beto)).includes("sin sellar"), "Beto recibe");
  }, 30000);
});

/* ---------- identidad poscuántica en el QR ---------- */

const pqOf = (p: Phone, peer: string) => p.run(async () => p.m.pqStatus(peer));

/**
 * Beto deja de ser Beto: conserva sus claves X25519 y Ed25519 (lo que tendría
 * quien las rompa con un ordenador cuántico) pero no la semilla ML-DSA. Se
 * crea otra, como haría el atacante.
 */
async function becomeQuantumImpostor(p: Phone): Promise<void> {
  await p.run(async () => {
    await p.ctx.backend.deleteItemAsync("nido_p2p_pq_seed");
    p.ctx.mem.identity[0].pq_pin = null;
    (p.m as unknown as { pqSelf: unknown }).pqSelf = null;
  });
}

describe("huella poscuántica en el QR", () => {
  for (const low of ["ana", "beto"] as const) {
    it(`primera conexión: los dos comprueban la firma del otro (menor: ${low})`, async () => {
      const { ana, beto } = await pairAndConnect({ low });
      await ana.run(() => ana.m.sendChat("Beto", "hola"));
      await until(async () => (await inboxTexts(beto)).includes("hola"), "Beto recibe");
      await beto.run(() => beto.m.sendChat("Ana", "qué tal"));
      await until(async () => (await inboxTexts(ana)).includes("qué tal"), "Ana recibe");
      expect(await pqOf(ana, beto.pk)).toBe("verified");
      expect(await pqOf(beto, ana.pk)).toBe("verified");
    }, 30000);

    it(`quien rompió X25519 y Ed25519 de Beto no puede ser Beto (menor: ${low})`, async () => {
      const { ana, beto } = await pairAndConnect({ low, noWait: true, before: (_a, b) => becomeQuantumImpostor(b) });
      await ana.run(() => ana.m.sendChat("Beto", "secreto para Beto"));
      await until(async () => (await pqOf(ana, beto.pk)) === "failed", "Ana detecta que no es Beto");
      // El atacante también intenta escribirle.
      await beto.run(() => beto.m.sendChat("Ana", "soy Beto, de verdad"));
      await new Promise((r) => setTimeout(r, 1500));
      expect(await inboxTexts(beto)).toEqual([]);
      expect(await inboxTexts(ana)).toEqual([]);
      expect(await ana.run(async () => ana.m.sessionUsesV5(beto.pk))).toBe(false);
      expect((await ana.run(() => ana.m.pendingOutbox())).map((m) => m.text)).toContain("secreto para Beto");
    }, 30000);

    it(`control: con el QR de antes, ese mismo atacante SÍ entraba (menor: ${low})`, async () => {
      const { ana, beto } = await pairAndConnect({ low, anaScansOld: true, before: (_a, b) => becomeQuantumImpostor(b) });
      await ana.run(() => ana.m.sendChat("Beto", "secreto"));
      await until(async () => (await inboxTexts(beto)).includes("secreto"), "el atacante lee");
      expect(await pqOf(ana, beto.pk)).toBe("none");
    }, 30000);

    it(`contactos de antes (sin huella en ninguno) siguen igual (menor: ${low})`, async () => {
      const { ana, beto } = await pairAndConnect({ low, anaScansOld: true, betoScansOld: true });
      await ana.run(() => ana.m.sendChat("Beto", "uno"));
      await until(async () => (await inboxTexts(beto)).includes("uno"), "Beto recibe");
      await beto.run(() => beto.m.sendChat("Ana", "dos"));
      await until(async () => (await inboxTexts(ana)).includes("dos"), "Ana recibe");
      expect(await ana.run(async () => ana.m.sessionUsesV5(beto.pk))).toBe(true);
      expect(await pqOf(ana, beto.pk)).toBe("none");
    }, 30000);

    it(`solo uno escaneó el código nuevo: él comprueba y los dos hablan (menor: ${low})`, async () => {
      const { ana, beto } = await pairAndConnect({ low, betoScansOld: true });
      await ana.run(() => ana.m.sendChat("Beto", "uno"));
      await until(async () => (await inboxTexts(beto)).includes("uno"), "Beto recibe");
      await beto.run(() => beto.m.sendChat("Ana", "dos"));
      await until(async () => (await inboxTexts(ana)).includes("dos"), "Ana recibe");
      expect(await pqOf(ana, beto.pk)).toBe("verified");
      expect(await pqOf(beto, ana.pk)).toBe("none");
    }, 30000);
  }

  it("volver a escanear el código nuevo sube a un contacto de antes, y la conexión siguiente ya comprueba", async () => {
    const { ana, beto } = await pairAndConnect({ anaScansOld: true, betoScansOld: true });
    const [codeAna, codeBeto] = [await ana.run(() => ana.m.myPairingCode()), await beto.run(() => beto.m.myPairingCode())];
    await ana.run(() => ana.m.pairWith(codeBeto));
    await beto.run(() => beto.m.pairWith(codeAna));
    expect(ana.ctx.mem.contacts[0].pq_pin).toMatch(/^mldsa65:[0-9a-f]{64}$/);
    await until(async () => (await ana.run(async () => ana.m.connectedPeers())).length === 0, "se cortó la conexión sin comprobar");
    // El corte de Beto puede caer en mitad del saludo: se reintenta, como hace la app.
    await until(async () => {
      try {
        await ana.run(() => ana.m.connectPeer(beto.mac, { targetPkHex: beto.pk }));
      } catch {
        return false;
      }
      return true;
    }, "volver a conectar");
    await ana.run(() => ana.m.sendChat("Beto", "ya"));
    await until(async () => (await inboxTexts(beto)).includes("ya"), "Beto recibe");
    await until(async () => (await pqOf(ana, beto.pk)) === "verified", "Ana comprobó");
    await until(async () => (await pqOf(beto, ana.pk)) === "verified", "Beto comprobó");
    // Un código de antes, escaneado después, no quita la protección.
    await ana.run(() => ana.m.pairWith(oldQr(codeBeto)));
    expect(ana.ctx.mem.contacts[0].pq_pin).toMatch(/^mldsa65:/);
  }, 40000);

  it("el mismo contacto con OTRA huella no se acepta en silencio", async () => {
    const { ana, beto } = await pairAndConnect();
    const code = await beto.run(() => beto.m.myPairingCode());
    const p = JSON.parse(code.slice(6)) as { pq: string };
    const forged = "NIDO1:" + JSON.stringify({ ...p, pq: "mldsa65:" + "ab".repeat(32) });
    await expect(ana.run(() => ana.m.pairWith(forged))).rejects.toMatchObject({ code: "NIDO_PAIR_KEY_CHANGED" });
    expect(ana.ctx.mem.contacts[0].pq_pin).toBe(p.pq);
  }, 30000);

  it("con v5 apagado en los dos, un contacto de código nuevo sigue protegido y sigue hablando", async () => {
    setFeatureOverrideForTests("p2p.ratchetV5", false);
    const { ana, beto } = await pairAndConnect();
    await ana.run(() => ana.m.sendChat("Beto", "hola"));
    await until(async () => (await inboxTexts(beto)).includes("hola"), "Beto recibe");
    expect(await pqOf(ana, beto.pk)).toBe("verified");
  }, 30000);

  it("«no tengo v5» no abre la puerta al modo clásico: el mensaje espera y se avisa", async () => {
    setFeatureOverrideForTests("p2p.ratchetV5", false);
    // Beto escaneó un código de antes y tiene v5 apagado: contesta en clásico.
    const { ana, beto } = await pairAndConnect({ betoScansOld: true });
    await until(async () => (await pqOf(ana, beto.pk)) === "waiting", "Ana lo sabe");
    await ana.run(() => ana.m.sendChat("Beto", "no en clásico"));
    await beto.run(() => beto.m.sendChat("Ana", "tampoco"));
    await new Promise((r) => setTimeout(r, 1200));
    expect(await inboxTexts(beto)).toEqual([]);
    expect(await inboxTexts(ana)).toEqual([]);
    expect((await ana.run(() => ana.m.pendingOutbox())).map((m) => m.text)).toContain("no en clásico");
  }, 30000);
});
