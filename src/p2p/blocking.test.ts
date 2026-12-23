/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cierre Play (tanda 2): bloquear y denunciar en el relevo entre amigos
 * (política de contenido entre usuarios de Play para comunicación 1:1).
 *
 * Se prueba el comportamiento completo, no solo el almacén:
 * - bloquear marca al contacto (blockedAt) y desbloquear lo limpia;
 * - un chat entrante de un contacto bloqueado se descarta en silencio:
 *   handleFrame devuelve null y NADA llega a la bandeja;
 * - el mismo chat, sin bloquear, sí llega (control);
 * - tras desbloquear, los mensajes vuelven a llegar;
 * - sendChat a un contacto bloqueado falla con su mensaje localizado;
 * - la denuncia se guarda en el dispositivo (hasPeerReport) y borrar
 *   el contacto borra también sus denuncias.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { setFeatureOverrideForTests } from "../config/featureFlags";
import { createMemorySecureBackend, setTestSecureBackend } from "../privacy/keyManager";
import { resetP2PMem, type P2PMem } from "./p2pMemoryMock";

const mem: P2PMem = vi.hoisted(() => ({
  identity: [],
  contacts: [],
  messages: [],
  ackLog: [],
  lateAck: [],
  nonceCache: [],
  identityArchive: [],
  repairIntents: [],
  bootRepairLog: [],
}));

vi.mock("../agent/memory/memoryStore", async () => {
  const { p2pMemoryStoreModule } = await import("./p2pMemoryMock");
  return p2pMemoryStoreModule(mem);
});

import { NidoMessenger } from "./messenger";
import { LoopbackTransport } from "./transport";
import { P2PSession, makeEnvelope } from "./protocol";
import {
  generateEphemeral,
  generateIdentity,
  generateSigningKeypair,
  randomNonce,
  toHex,
  HANDSHAKE_NONCE_BYTES,
} from "./crypto";
import { encodePairingPayload } from "./pairing";
import {
  deleteContact,
  hasPeerReport,
  isContactBlocked,
  savePeerReport,
  setContactBlocked,
} from "./store";

function freshNonces(): [Uint8Array, Uint8Array] {
  return [randomNonce(HANDSHAKE_NONCE_BYTES), randomNonce(HANDSHAKE_NONCE_BYTES)];
}

beforeEach(() => {
  setFeatureOverrideForTests("p2p.ratchetV5", false);
  setFeatureOverrideForTests("p2p.relay", false);
  resetP2PMem(mem);
  setTestSecureBackend(createMemorySecureBackend());
});

/** Mensajero emparejado con «Beto» y sesión viva; devuelve lo necesario para recibir frames suyos. */
async function pairedMessenger() {
  const m = new NidoMessenger();
  const { pkHex: myPk } = await m.ensureIdentity();
  const peerId = generateIdentity();
  const peerSign = generateSigningKeypair();
  await m.pairWith(encodePairingPayload("Beto", peerId.publicKey, peerSign.publicKey));
  const myEph = m.newHandshakeEphemeral();
  const peerEph = generateEphemeral();
  const [myNonce, peerNonce] = freshNonces();
  await m.completeHandshake(toHex(peerId.publicKey), myEph.secretKey, peerEph.publicKey, myNonce, peerNonce);
  const peerSession = P2PSession.fromHandshakeV2(peerEph.secretKey, myEph.publicKey, myPk, peerNonce, myNonce);
  return { m, myPk, peerId, peerSession, peerPk: toHex(peerId.publicKey) };
}

describe("bloquear en el relevo (cierre Play, tanda 2)", () => {
  it("bloquear y desbloquear marcan y limpian blockedAt", async () => {
    const { m, peerPk } = await pairedMessenger();
    expect(await isContactBlocked(peerPk)).toBe(false);
    expect((await m.contacts())[0].blockedAt).toBeNull();

    expect(await setContactBlocked(peerPk, true)).toBe(true);
    expect(await isContactBlocked(peerPk)).toBe(true);
    expect((await m.contacts())[0].blockedAt).not.toBeNull();

    expect(await setContactBlocked(peerPk, false)).toBe(true);
    expect(await isContactBlocked(peerPk)).toBe(false);
    expect((await m.contacts())[0].blockedAt).toBeNull();
  });

  it("un contacto que no existe no se bloquea", async () => {
    await pairedMessenger();
    expect(await setContactBlocked("ab".repeat(32), true)).toBe(false);
    expect(await isContactBlocked("ab".repeat(32))).toBe(false);
  });

  it("el chat de un contacto bloqueado se descarta en silencio y no llega a la bandeja", async () => {
    const { m, myPk, peerId, peerSession, peerPk } = await pairedMessenger();
    await setContactBlocked(peerPk, true);
    const env = makeEnvelope("chat", "msg-blocked-1", peerId.publicKey, myPk, { text: "no debes verme" });
    const out = await m.handleFrame(peerPk, peerSession.pack(env));
    expect(out).toBeNull();
    expect(await m.readInbox()).toHaveLength(0);
    expect(mem.messages.filter((x) => x.dir === "in")).toHaveLength(0);
  });

  it("control: el mismo chat sin bloquear sí llega; al desbloquear vuelve a llegar", async () => {
    const { m, myPk, peerId, peerSession, peerPk } = await pairedMessenger();
    const env1 = makeEnvelope("chat", "msg-ok-1", peerId.publicKey, myPk, { text: "hola" });
    const out1 = await m.handleFrame(peerPk, peerSession.pack(env1));
    expect(out1?.type).toBe("chat");
    expect(await m.readInbox()).toHaveLength(1);

    await setContactBlocked(peerPk, true);
    const env2 = makeEnvelope("chat", "msg-blocked-2", peerId.publicKey, myPk, { text: "bloqueado" });
    expect(await m.handleFrame(peerPk, peerSession.pack(env2))).toBeNull();

    await setContactBlocked(peerPk, false);
    const env3 = makeEnvelope("chat", "msg-ok-3", peerId.publicKey, myPk, { text: "de vuelta" });
    const out3 = await m.handleFrame(peerPk, peerSession.pack(env3));
    expect(out3?.type).toBe("chat");
    const inbox = await m.readInbox();
    expect(inbox).toHaveLength(1);
    expect(inbox[0].text).toBe("de vuelta");
  });

  it("sendChat a un contacto bloqueado falla y no encola nada", async () => {
    const { m, peerPk } = await pairedMessenger();
    await setContactBlocked(peerPk, true);
    // Sin i18n inicializado, p2pT usa su respaldo en inglés (mismo patrón
    // que «Pair first» en messenger.test.ts); el texto es/en/pt vive en
    // los locales con la clave p2p.sendChatBlocked.
    await expect(m.sendChat("beto", "hola")).rejects.toThrow(/You blocked Beto/);
    expect(await m.pendingOutbox()).toHaveLength(0);
  });

  it("la denuncia se guarda en el dispositivo y se borra con el contacto", async () => {
    const { peerPk } = await pairedMessenger();
    expect(await hasPeerReport(peerPk)).toBe(false);
    await savePeerReport(peerPk);
    expect(await hasPeerReport(peerPk)).toBe(true);
    await deleteContact(peerPk);
    expect(await hasPeerReport(peerPk)).toBe(false);
  });
});

// Auditoría de Claude sobre el cierre Play (tanda 2): el bloqueo cortaba la
// llegada y sendChat, pero lo que YA estaba en la bandeja de salida salía
// igual al reconectar (flushOutbox no miraba el bloqueo), junto con el
// aviso de temporizador y la sincronización del relevo.
describe("bloquear también corta lo que ya estaba en cola", () => {
  it("un mensaje en cola no sale hacia un contacto bloqueado; al desbloquear, sí", async () => {
    const tA = new LoopbackTransport();
    const tB = new LoopbackTransport();
    const m = new NidoMessenger(tA);
    const { pkHex: myPk } = await m.ensureIdentity();
    const peerId = generateIdentity();
    const peerSign = generateSigningKeypair();
    await m.pairWith(encodePairingPayload("Beto", peerId.publicKey, peerSign.publicKey));
    const peerPk = toHex(peerId.publicKey);

    // Sin conexión: el mensaje queda en cola. Luego el usuario bloquea.
    const { queued } = await m.sendChat("beto", "escrito antes de bloquear");
    expect(queued).toBe(true);
    await setContactBlocked(peerPk, true);

    tA.linkTo(tB, { pkHex: myPk, alias: "yo", transport: "bluetooth" }, { pkHex: peerPk, alias: "beto", transport: "bluetooth" });
    const received: Uint8Array[] = [];
    await tB.startDiscovery({ onFrame: (_pk, frame) => received.push(frame) });
    await tA.connect("beto");
    const myEph = m.newHandshakeEphemeral();
    const peerEph = generateEphemeral();
    const [myNonce, peerNonce] = freshNonces();
    await m.completeHandshake(peerPk, myEph.secretKey, peerEph.publicKey, myNonce, peerNonce);
    const peerSession = P2PSession.fromHandshakeV2(peerEph.secretKey, myEph.publicKey, myPk, peerNonce, myNonce);
    // La confirmación de sesión del par dispara el vaciado de la cola.
    await m.handleFrame(peerPk, peerSession.pack(makeEnvelope("session_confirm", "confirm-1", peerId.publicKey, myPk, {})));
    await new Promise((r) => setTimeout(r, 30));
    const types = received.map((f) => peerSession.unpack(f)?.type);
    expect(types).not.toContain("chat");
    expect(await m.pendingOutbox()).toHaveLength(1);

    // Desbloqueado: la siguiente confirmación vacía la cola.
    await setContactBlocked(peerPk, false);
    await m.handleFrame(peerPk, peerSession.pack(makeEnvelope("session_confirm", "confirm-2", peerId.publicKey, myPk, {})));
    await new Promise((r) => setTimeout(r, 30));
    expect(received.map((f) => peerSession.unpack(f)?.type)).toContain("chat");
  });
});
