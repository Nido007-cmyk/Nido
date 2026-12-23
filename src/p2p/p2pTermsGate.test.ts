/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría de Claude sobre el cierre Play (tanda 2): la puerta de
 * términos del relevo vivía solo en la tarjeta de la pantalla NIDO, y el
 * asistente podía emparejar (nido_pair) y enviar (nido_send_message)
 * desde el chat sin haberla aceptado. La exige ahora el mensajero en
 * startLink, connectPeer, pairWith y sendChat. Aquí se quita la
 * respuesta fija de vitest.setup.mts y se prueba la puerta real contra
 * los ajustes; y se prueba que el punto de inyección no actúa fuera de
 * NODE_ENV === "test".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
const terms = vi.hoisted(() => ({ accepted: false as boolean | "throws" }));

vi.mock("../agent/memory/memoryStore", async () => {
  const { p2pMemoryStoreModule } = await import("./p2pMemoryMock");
  return p2pMemoryStoreModule(mem);
});
vi.mock("../models/settings", async (importOriginal) => {
  const real = await importOriginal<typeof import("../models/settings")>();
  return {
    ...real,
    getP2pTermsAccepted: async () => {
      if (terms.accepted === "throws") throw new Error("ajustes ilegibles");
      return terms.accepted;
    },
  };
});

import { NidoMessenger } from "./messenger";
import { setP2pTermsGateForTests } from "./termsGate";
import { generateIdentity, generateSigningKeypair } from "./crypto";
import { encodePairingPayload } from "./pairing";


beforeEach(() => {
  setFeatureOverrideForTests("p2p.ratchetV5", false);
  setFeatureOverrideForTests("p2p.relay", false);
  resetP2PMem(mem);
  setTestSecureBackend(createMemorySecureBackend());
  setP2pTermsGateForTests(null);
  terms.accepted = false;
});
afterEach(() => {
  setP2pTermsGateForTests(async () => true);
});

const code = () => {
  const id = generateIdentity();
  const sign = generateSigningKeypair();
  return encodePairingPayload("Beto", id.publicKey, sign.publicKey);
};

describe("puerta de términos del relevo, en el mensajero", () => {
  it("sin aceptar: no se empareja, no se conecta, no arranca el enlace y no se envía", async () => {
    const m = new NidoMessenger();
    await m.ensureIdentity();
    await expect(m.pairWith(code())).rejects.toThrow(/accept its terms/);
    expect(await m.contacts()).toHaveLength(0);
    await expect(m.connectPeer("beto")).rejects.toThrow(/accept its terms/);
    await expect(m.startLink()).rejects.toThrow(/accept its terms/);
    await expect(m.sendChat("beto", "hola")).rejects.toThrow(/accept its terms/);
    expect(await m.pendingOutbox()).toHaveLength(0);
  });

  it("una lectura de ajustes que falla cuenta como NO aceptada", async () => {
    terms.accepted = "throws";
    const m = new NidoMessenger();
    await m.ensureIdentity();
    await expect(m.pairWith(code())).rejects.toThrow(/accept its terms/);
  });

  it("aceptados: se empareja y el mensaje queda en cola como siempre", async () => {
    terms.accepted = true;
    const m = new NidoMessenger();
    await m.ensureIdentity();
    await m.pairWith(code());
    expect(await m.contacts()).toHaveLength(1);
    const { queued } = await m.sendChat("beto", "hola");
    expect(queued).toBe(true);
  });
});

describe("el punto de inyección no actúa fuera de pruebas (verificación de la casa, B-2)", () => {
  it("con NODE_ENV distinto de test, fijar la puerta no cambia nada", async () => {
    const { p2pTermsAccepted } = await import("./termsGate");
    const prev = process.env.NODE_ENV;
    try {
      process.env.NODE_ENV = "production";
      setP2pTermsGateForTests(async () => true);
      terms.accepted = false;
      expect(await p2pTermsAccepted()).toBe(false);
    } finally {
      process.env.NODE_ENV = prev;
    }
    // En test sí actúa, y beforeEach lo dejó en null: manda el ajuste.
    terms.accepted = true;
    expect(await p2pTermsAccepted()).toBe(true);
  });
});
