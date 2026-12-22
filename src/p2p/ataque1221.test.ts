/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría de ataque del 2026-12-21: lo que un contacto hostil, o alguien en
 * el aire, consiguió contra NIDO, y que ya no consigue.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.hoisted(() => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
});
vi.mock("../agent/memory/memoryStore", async () => {
  const { sqliteMemoryStoreModule } = await import("./sqliteTestBridge");
  return sqliteMemoryStoreModule();
});
vi.mock("expo-crypto", () => ({ CryptoDigestAlgorithm: { SHA256: "SHA256" }, digestStringAsync: async () => "0".repeat(64) }));
vi.mock("expo-sqlite", () => ({}));
vi.mock("react-native", () => ({ Platform: { OS: "android" } }));

import { resetSqliteBridge, useSqliteDevice, sqliteRaw } from "./sqliteTestBridge";
import { createMemorySecureBackend, setTestSecureBackend } from "../privacy/keyManager";
import { NidoMessenger } from "./messenger";
import { LoopbackTransport } from "./transport";
import { P2PSession, makeEnvelope, type P2PMessageType } from "./protocol";
import {
  generateEphemeral,
  generateIdentity,
  generateSigningKeypair,
  randomNonce,
  HANDSHAKE_NONCE_BYTES,
} from "./crypto";
import { encodePairingPayload } from "./pairing";
import { getContactDisappear, hasV5ChainAlert, loadV5Chains, setContactBlocked, setContactVerified } from "./store";
import { resetInboundQuotaForTests, setInboundQuotaLimitsForTests } from "./inboundQuota";
import { V5Ratchet, chainId } from "./ratchet";
import { resetFeatureFlagsForTests, setFeatureEnabled } from "../config/featureFlags";

beforeEach(() => {
  resetSqliteBridge();
  useSqliteDevice("a");
  setTestSecureBackend(createMemorySecureBackend());
  resetFeatureFlagsForTests();
});

const tick = () => new Promise((r) => setTimeout(r, 20));

/** Un messenger con un contacto y sesión viva contra un peer simulado. */
async function setup() {
  await setFeatureEnabled("p2p.ratchetV5", false);
  const tA = new LoopbackTransport();
  const tB = new LoopbackTransport();
  const m = new NidoMessenger(tA);
  const { pkHex: myPk } = await m.ensureIdentity();
  const peerId = generateIdentity();
  const peerSign = generateSigningKeypair();
  await m.pairWith(encodePairingPayload("Beto", peerId.publicKey, peerSign.publicKey));
  const contact = (await m.contacts())[0];
  const peerPk = contact.pkHex;
  tA.linkTo(
    tB,
    { pkHex: myPk, alias: "yo", transport: "bluetooth" },
    { pkHex: peerPk, alias: "beto", transport: "bluetooth" },
  );
  const wire: Uint8Array[] = [];
  await tB.startDiscovery({ onFrame: (_pk, frame) => wire.push(frame) });
  await tA.connect("beto");
  const myEph = m.newHandshakeEphemeral();
  const peerEph = generateEphemeral();
  const myNonce = randomNonce(HANDSHAKE_NONCE_BYTES);
  const peerNonce = randomNonce(HANDSHAKE_NONCE_BYTES);
  const peer = P2PSession.fromHandshakeV2(peerEph.secretKey, myEph.publicKey, myPk, peerNonce, myNonce);
  peer.expectRecipient(peerPk);
  await m.completeHandshake(peerPk, myEph.secretKey, peerEph.publicKey, myNonce, peerNonce);
  await tick();
  let n = 0;
  const fromPeer = (type: P2PMessageType, payload: Record<string, unknown>) =>
    makeEnvelope(type, `peer-${n++}`, peerId.publicKey, myPk, payload);
  return { m, myPk, peerPk, peer, wire, fromPeer };
}


const count = (sql: string) => (sqliteRaw().prepare(sql).get() as { n: number | null }).n ?? 0;

describe("un contacto emparejado no puede llenar el teléfono", () => {
  beforeEach(() => setInboundQuotaLimitsForTests({ maxPersistBytesPerPeer: 100_000 }));
  afterEach(() => resetInboundQuotaForTests());

  it("con tareas: la cuota ya no es solo del chat", async () => {
    const s = await setup();
    for (let i = 0; i < 40; i++) {
      await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("agent_task", { kind: "x", text: "z".repeat(i < 5 ? 200_000 : 8_000), message_id: `t${i}` })));
    }
    expect(count("SELECT sum(length(text)) n FROM p2p_messages")).toBeGreaterThan(0);
    expect(count("SELECT sum(length(text)) n FROM p2p_messages")).toBeLessThan(100_000);
    expect(count("SELECT max(length(text)) n FROM p2p_messages")).toBeLessThan(17_000);
  });

  it("con ids gigantes, en el sobre o en el mensaje", async () => {
    const s = await setup();
    await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("chat", { text: "a", message_id: "q".repeat(200_000) })));
    expect(() => s.peer.pack({ ...s.fromPeer("receipt", {}), id: "w".repeat(200_000) })).toThrow();
    expect(count("SELECT count(*) n FROM p2p_messages")).toBe(0);
  });

  it("con filas vacías", async () => {
    const s = await setup();
    for (let i = 0; i < 600; i++) await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("receipt", {})));
    expect(count("SELECT count(*) n FROM p2p_messages")).toBeLessThan(400);
  });

  it("ni con fechas imposibles", async () => {
    const s = await setup();
    expect(() => s.peer.pack({ ...s.fromPeer("chat", { text: "a" }), ts: -8.64e15 })).toThrow();
  });
});

describe("un contacto bloqueado no llega por ninguna puerta", () => {
  it("ni ajustes, ni negociación, ni paquetes, ni sobres", async () => {
    const s = await setup();
    await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("session_confirm", {})));
    const neg = vi.spyOn((await import("./negotiationService")).negotiationService, "handleEnvelope");
    const packs = vi.spyOn((await import("./packShareService")).packShareService, "handleEnvelope");
    const send = async () => {
      await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("settings", { disappear: { sec: 300, v: 9 } })));
      await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("negotiation", { action: "PROPOSE", negotiationId: "n", signed: {} })));
      await s.m.handleFrame(s.peerPk, s.peer.pack(s.fromPeer("pack_share", { action: "OFFER", sessionId: "p", data: {} })));
    };
    await setContactBlocked(s.peerPk, true);
    await send();
    expect(neg).not.toHaveBeenCalled();
    expect(packs).not.toHaveBeenCalled();
    expect((await getContactDisappear(s.peerPk)).sec).toBe(0);
    // Control: desbloqueado, las tres puertas vuelven.
    await setContactBlocked(s.peerPk, false);
    await send();
    expect(neg).toHaveBeenCalledTimes(1);
    expect(packs).toHaveBeenCalledTimes(1);
    expect((await getContactDisappear(s.peerPk)).sec).toBe(300);
    neg.mockRestore();
    packs.mockRestore();
  });
});

describe("cadena entre conexiones (resistencia cuántica de la autenticación)", () => {
  const LOW = "11".repeat(32);
  const HIGH = "22".repeat(32);
  const enc = (t: string) => new TextEncoder().encode(t);
  /** Una conexión v5 entera; `reply` = ¿le llega a H la respuesta de L? */
  function connect(lo: Uint8Array[], hi: Uint8Array[], reply = true) {
    const sk = randomNonce(32);
    const { ratchet: L, offer } = V5Ratchet.createOffer(sk, LOW, HIGH, lo);
    const H = V5Ratchet.acceptOffer(sk, LOW, HIGH, JSON.parse(JSON.stringify(offer)), hi)!;
    expect(new TextDecoder().decode(L.open(H.seal(enc("hola")))!)).toBe("hola");
    if (reply) expect(new TextDecoder().decode(H.open(L.seal(enc("qué tal")))!)).toBe("qué tal");
    return { L, H, offer, lo: L.takeNextChains(), hi: H.takeNextChains(), chain: [L.chain, H.chain] };
  }

  it("la primera deja la misma clave en los dos y la segunda la usa", () => {
    const a = connect([], []);
    expect(a.chain).toEqual(["none", "none"]);
    expect(a.offer.pc).toBeUndefined();
    expect(a.lo).toEqual(a.hi);
    const b = connect(a.lo!, a.hi!);
    expect(b.chain).toEqual(["matched", "matched"]);
    expect(b.lo![0]).not.toEqual(a.lo![0]);
    expect(b.offer.pc).toEqual([chainId(a.lo![0], LOW, HIGH)]);
  });

  it("un corte que solo dejó guardar a un lado no rompe la siguiente", () => {
    const a = connect([], []);
    const b = connect(a.lo!, a.hi!, false);
    expect(b.hi).toBeNull(); // H no oyó a L: conserva la anterior
    const c = connect(b.lo!, a.hi!);
    expect(c.chain).toEqual(["matched", "matched"]);
    const d = connect(c.lo!, c.hi!);
    expect(d.chain).toEqual(["matched", "matched"]);
  });

  it("quien rompió X25519 y Ed25519 no tiene la clave: se ve en los dos papeles", () => {
    const a = connect([], []);
    expect(connect(a.lo!, []).chain[0]).toBe("missing"); // el impostor hace de H
    expect(connect([], a.hi!).chain[1]).toBe("missing"); // el impostor hace de L
    // Copiar el id que se ve en la oferta no sirve sin la clave.
    const sk = randomNonce(32);
    const { ratchet: L, offer } = V5Ratchet.createOffer(sk, LOW, HIGH, [randomNonce(32)]);
    const H = V5Ratchet.acceptOffer(sk, LOW, HIGH, { ...offer, pc: [chainId(a.hi![0], LOW, HIGH)] }, a.hi!)!;
    expect(L.open(H.seal(enc("x")))).toBeNull();
  });

  it("se guarda en la base; si falta, el contacto deja de estar verificado hasta comparar", async () => {
    const s = await setup();
    const { saveV5Chains } = await import("./store");
    await setContactVerified(s.peerPk, true);
    const k = [randomNonce(32), randomNonce(32)];
    await saveV5Chains(s.peerPk, k, false);
    expect((await loadV5Chains()).get(s.peerPk)).toEqual(k);
    expect(await hasV5ChainAlert(s.peerPk)).toBe(false);
    await saveV5Chains(s.peerPk, k, true);
    expect(await s.m.chainAlert(s.peerPk)).toBe(true);
    expect((await s.m.contacts())[0].verified).toBe(false);
    await setContactVerified(s.peerPk, true);
    expect(await s.m.chainAlert(s.peerPk)).toBe(false);
  });
});
