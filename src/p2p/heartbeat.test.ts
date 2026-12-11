/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.145: latido de la sesión contra la conexión fantasma.
 *
 * Mismo arnés que e2eTwoPhones.test.ts (dos teléfonos completos, solo el
 * módulo nativo es falso). Un teléfono puede quedar «cortado»: sigue
 * conectado para el otro, pero nada de lo que se manda llega, como cuando
 * alguien sale de la cobertura Wi-Fi sin que el socket se cierre.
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
import { HEARTBEAT_DEAD_MS } from "./messenger";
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
  /** Fuera de la red sin cerrar el socket (conexión fantasma). */
  cut?: boolean;
  run<T>(fn: () => Promise<T>): Promise<T>;
}

function emit(p: Phone, event: string, payload: unknown): void {
  als.run(p.ctx, () => {
    for (const fn of p.listeners.get(event) ?? []) fn(payload as never);
  });
}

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
      // Teléfono «fuera de la red» sin cerrar el socket: lo que manda y lo
      // que le mandan se pierde, y nadie se entera.
      if (phone.cut || phone.partner!.cut) return;
      const other = phone.partner!;
      later(() => emit(other, "onFrame", { address: phone.mac, base64 }));
    },
    disconnect: async (address: string) => {
      // Como el módulo nativo: el cierre avisa a los dos lados.
      const other = phone.partner!;
      later(() => emit(other, "onDisconnected", { address: phone.mac }));
      later(() => emit(phone, "onDisconnected", { address }));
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

async function pairAndConnect(): Promise<{ ana: Phone; beto: Phone }> {
  const ana = makePhone("Ana", "AA:AA:AA:AA:AA:01");
  const beto = makePhone("Beto", "BB:BB:BB:BB:BB:02");
  ana.partner = beto;
  beto.partner = ana;
  ana.pk = (await ana.run(() => ana.m.ensureIdentity("Ana"))).pkHex;
  beto.pk = (await beto.run(() => beto.m.ensureIdentity("Beto"))).pkHex;
  const codeAna = await ana.run(() => ana.m.myPairingCode());
  const codeBeto = await beto.run(() => beto.m.myPairingCode());
  expect(await ana.run(() => ana.m.pairWith(codeBeto))).not.toBeNull();
  expect(await beto.run(() => beto.m.pairWith(codeAna))).not.toBeNull();
  await ana.run(() => ana.m.startLink());
  await beto.run(() => beto.m.startLink());
  await ana.run(() => ana.m.connectPeer(beto.mac, { targetPkHex: beto.pk }));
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

afterEach(() => {
  setP2PMemResolver(null);
  setTestSecureBackend(null);
});

/** Espera a que los dos lados tengan la sesión confirmada (el latido solo va a sesiones vivas). */
async function liveBoth(ana: Phone, beto: Phone): Promise<void> {
  const live = (p: Phone, peer: string) =>
    (p.m as unknown as { sessions: Map<string, { isPeerLive: boolean }> }).sessions.get(peer)?.isPeerLive === true;
  await until(() => live(ana, beto.pk) && live(beto, ana.pk), "sesión confirmada en los dos lados");
}

const pongTypes = async (p: Phone) => (await p.run(() => p.m.readInbox())).map((m) => m.type);

describe("latido de la sesión (conexión fantasma)", () => {
  it("un contacto que manda latidos y se calla de golpe pierde la ruta como en una caída normal", async () => {
    const { ana, beto } = await pairAndConnect();
    await liveBoth(ana, beto);
    // Beto manda su latido: Ana aprende que Beto los manda.
    await beto.run(() => beto.m.heartbeatTick());
    await new Promise((r) => setTimeout(r, 50));
    // Beto sale de la red sin cerrar el socket.
    beto.cut = true;
    // Antes del plazo, Ana no corta nada.
    await ana.run(() => ana.m.heartbeatTick(Date.now() + HEARTBEAT_DEAD_MS - 5_000));
    await new Promise((r) => setTimeout(r, 50));
    expect(await ana.run(async () => ana.m.connectedPeers().includes(beto.pk))).toBe(true);
    // Pasado el plazo sin señales, Ana cierra la ruta.
    await ana.run(() => ana.m.heartbeatTick(Date.now() + HEARTBEAT_DEAD_MS + 5_000));
    await until(
      async () => !(await ana.run(async () => ana.m.connectedPeers().includes(beto.pk))),
      "Ana deja de ver a Beto conectado",
    );
    // No es una desconexión manual: el transporte programa la reconexión.
    const t = ana.transport as unknown as { manualDisconnectMacs: Set<string>; reconnectTimers: Map<string, unknown> };
    expect(t.manualDisconnectMacs.has(beto.mac)).toBe(false);
    expect(t.reconnectTimers.has(beto.mac)).toBe(true);
  }, 30000);

  it("un contacto que nunca mandó latidos (versión anterior) no pierde la ruta por estar callado", async () => {
    const { ana, beto } = await pairAndConnect();
    await liveBoth(ana, beto);
    beto.cut = true;
    await ana.run(() => ana.m.heartbeatTick(Date.now() + 10 * HEARTBEAT_DEAD_MS));
    await new Promise((r) => setTimeout(r, 50));
    expect(await ana.run(async () => ana.m.connectedPeers().includes(beto.pk))).toBe(true);
  }, 30000);

  it("el latido no aparece en la bandeja y el chat sigue igual después", async () => {
    const { ana, beto } = await pairAndConnect();
    await liveBoth(ana, beto);
    for (let i = 0; i < 3; i++) {
      await ana.run(() => ana.m.heartbeatTick());
      await beto.run(() => beto.m.heartbeatTick());
    }
    await new Promise((r) => setTimeout(r, 50));
    expect(await pongTypes(beto)).not.toContain("ping");
    expect(await pongTypes(ana)).not.toContain("ping");
    await ana.run(() => ana.m.sendChat("Beto", "sigo aquí"));
    await until(async () => (await inboxTexts(beto)).includes("sigo aquí"), "Beto recibe tras los latidos");
    await beto.run(() => beto.m.sendChat("Ana", "y yo"));
    await until(async () => (await inboxTexts(ana)).includes("y yo"), "Ana recibe tras los latidos");
  }, 30000);

  it("cualquier frame del contacto cuenta como señal, no solo el latido", async () => {
    const { ana, beto } = await pairAndConnect();
    await liveBoth(ana, beto);
    await beto.run(() => beto.m.heartbeatTick());
    await new Promise((r) => setTimeout(r, 50));
    await beto.run(() => beto.m.sendChat("Ana", "hola"));
    await until(async () => (await inboxTexts(ana)).includes("hola"), "Ana recibe");
    await ana.run(() => ana.m.heartbeatTick(Date.now() + HEARTBEAT_DEAD_MS - 5_000));
    await new Promise((r) => setTimeout(r, 50));
    expect(await ana.run(async () => ana.m.connectedPeers().includes(beto.pk))).toBe(true);
  }, 30000);

  it("al parar el enlace el latido se detiene", async () => {
    const { ana, beto } = await pairAndConnect();
    await liveBoth(ana, beto);
    await ana.run(() => ana.m.stopLink());
    const m = ana.m as unknown as { heartbeatTimer: unknown };
    expect(m.heartbeatTimer).toBeNull();
  }, 30000);
});
