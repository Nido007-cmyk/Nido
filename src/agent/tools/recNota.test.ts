/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";

// __DEV__ es un global de React Native: se define para el entorno de test.
vi.hoisted(() => {
  (globalThis as unknown as { __DEV__: boolean }).__DEV__ = false;
});

vi.mock("expo-calendar", () => ({}));
vi.mock("expo-contacts", () => ({}));
vi.mock("expo-document-picker", () => ({}));
vi.mock("expo-file-system", () => ({ File: class {} }));
vi.mock("expo-sqlite", () => ({}));
vi.mock("react-native", () => ({ Linking: { openURL: vi.fn() }, Platform: { OS: "android" } }));

// El messenger compartido se sustituye por un doble cuya ensureIdentity
// falla como se le pida: con el error tipado de pérdida de identidad
// (con su mensaje crudo real) o con un error genérico de control.
const identityState = vi.hoisted(() => ({ mode: "lost" as "lost" | "generic" }));
vi.mock("../../services/nidoMessenger", () => ({
  getSharedNidoMessenger: () => ({
    ensureIdentity: async () => {
      if (identityState.mode === "lost") {
        const { P2PIdentityKeyLossError } = await import("../../p2p/store");
        throw new P2PIdentityKeyLossError(
          "nido_p2p_sk",
          "ab".repeat(32),
          "P2P identity key lost: durable identity abababababababab… exists but Keystore secret \"nido_p2p_sk\" is missing. This is key loss, not a first run — refusing to silently generate a new identity.",
        );
      }
      throw new Error("fallo crudo de control");
    },
    contacts: async () => [],
  }),
}));

import { generateIdentity } from "../../p2p/crypto";
import { encodePairingPayload } from "../../p2p/pairing";
import { buildToolHandlers } from "./handlers";

function makeHandlers() {
  return buildToolHandlers({ requestConfirm: async () => true });
}

function makeCode(name: string) {
  const id = generateIdentity();
  const sign = generateIdentity();
  return encodePairingPayload(name, id.publicKey, sign.publicKey);
}

const HONEST = /necesita atención|needs attention|precisa de atenção/;
const RAW = /P2P identity key|refusing to silently generate/i;

beforeEach(() => {
  identityState.mode = "lost";
});

describe("REC-NOTA: la pérdida de identidad no devuelve el mensaje crudo", () => {
  it("nido_send_message: frase honesta con su prefijo, sin el crudo", async () => {
    const out = await makeHandlers()["nido_send_message"]({ to: "Beto", text: "hola" });
    expect(out).toMatch(/No pude enviar el mensaje NIDO|I couldn't send the NIDO message|Não consegui enviar a mensagem NIDO/);
    expect(out).toMatch(HONEST);
    expect(out).not.toMatch(RAW);
  });

  it("nido_read_inbox: frase honesta con su prefijo, sin el crudo", async () => {
    const out = await makeHandlers()["nido_read_inbox"]({});
    expect(out).toMatch(/No pude leer la bandeja NIDO|I couldn't read the NIDO inbox|Não consegui ler a caixa do NIDO/);
    expect(out).toMatch(HONEST);
    expect(out).not.toMatch(RAW);
  });

  it("nido_my_code: frase honesta con su prefijo, sin el crudo", async () => {
    const out = await makeHandlers()["nido_my_code"]({});
    expect(out).toMatch(/No pude generar tu código|I couldn't generate your code|Não consegui gerar seu código/);
    expect(out).toMatch(HONEST);
    expect(out).not.toMatch(RAW);
  });

  it("nido_pair: frase honesta con su prefijo, sin el crudo", async () => {
    const out = await makeHandlers()["nido_pair"]({ code: makeCode("Beto") });
    expect(out).toMatch(/No pude emparejar|I couldn't pair|Não consegui emparelhar/);
    expect(out).toMatch(HONEST);
    expect(out).not.toMatch(RAW);
  });

  it("control: un error genérico sigue devolviendo su mensaje, como hoy", async () => {
    identityState.mode = "generic";
    const out = await makeHandlers()["nido_send_message"]({ to: "Beto", text: "hola" });
    expect(out).toContain("fallo crudo de control");
    expect(out).not.toMatch(HONEST);
  });
});
