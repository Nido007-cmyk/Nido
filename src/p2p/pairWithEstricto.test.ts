/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * pairWithEstricto.test.ts: la vía de escritura del emparejamiento contra
 * el mensajero real, el mismo en móvil y en PC (allí se llegó a esta batería
 * con los hallazgos F-PC69, F-PC70, F-PC71 y F-PC73 de su auditoría; el
 * código es compartido, así que el endurecimiento y sus pruebas viven en
 * los dos lados).
 *
 * - F-PC69: el propio QR no se empareja, tampoco recodificado con otro
 *   nombre ni con la clave en mayúsculas.
 * - F-PC70: la elección y el nombre nuevo se validan enteros antes de
 *   escribir; nada se recorta en silencio y una elección desconocida falla
 *   cerrada.
 * - F-PC71: el reemplazo retira exactamente las identidades confirmadas, y
 *   un objetivo que ya no está vivo cierra la operación sin escribir.
 * - F-PC73: otra clave de firma para una identidad conocida falla cerrada.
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

import { NidoMessenger, PairingDisambiguationRequiredError, PairingKeyChangedError } from "./messenger";
import { StaleReplaceConflictError, findContactByPk, findContactRowAny, saveContact } from "./store";
import { generateIdentity, generateSigningKeypair, toHex } from "./crypto";
import { decodePairingPayload, encodePairingPayload } from "./pairing";

beforeEach(() => {
  resetP2PMem(mem);
  setTestSecureBackend(createMemorySecureBackend());
  setFeatureOverrideForTests("p2p.ratchetV5", false);
  setFeatureOverrideForTests("p2p.relay", false);
});

async function freshMessenger(): Promise<NidoMessenger> {
  const m = new NidoMessenger();
  await m.ensureIdentity("Yo");
  return m;
}

function codeV2(name: string, id = generateIdentity(), sign = generateSigningKeypair()): string {
  return encodePairingPayload(name, id.publicKey, sign.publicKey);
}

function codeV1(name: string, id = generateIdentity()): string {
  return "NIDO1:" + JSON.stringify({ v: 1, app: "nido", name, pk: toHex(id.publicKey) });
}

function pkOf(code: string): string {
  return decodePairingPayload(code).pk;
}

async function names(m: NidoMessenger): Promise<string[]> {
  return (await m.contacts()).map((c) => c.name).sort();
}

describe("F-PC69 · pairWith rechaza el propio QR", () => {
  it("el propio código se rechaza y no escribe", async () => {
    const m = await freshMessenger();
    await expect(m.pairWith(await m.myPairingCode())).rejects.toThrow("propio");
    expect(await m.contacts()).toEqual([]);
  });

  it("el propio QR recodificado con otro nombre y la clave en mayúsculas también se rechaza", async () => {
    const m = await freshMessenger();
    const own = decodePairingPayload(await m.myPairingCode());
    const recoded = "NIDO1:" + JSON.stringify({ v: 1, app: "nido", name: "Otro", pk: own.pk.toUpperCase() });
    await expect(m.pairWith(recoded)).rejects.toThrow("propio");
    expect(await m.contacts()).toEqual([]);
  });

  it("control: el código de otro empareja y devuelve su nombre", async () => {
    const m = await freshMessenger();
    const c = await m.pairWith(codeV2("Ana"));
    expect(c?.name).toBe("Ana");
  });
});

describe("F-PC70 · la elección y el nombre nuevo se validan antes de escribir", () => {
  async function withCollision(): Promise<{ m: NidoMessenger; code: string }> {
    const m = await freshMessenger();
    await m.pairWith(codeV2("Beto"));
    return { m, code: codeV2("Beto") };
  }

  it("sin elección, con colisión: pide desambiguar y no escribe", async () => {
    const { m, code } = await withCollision();
    await expect(m.pairWith(code)).rejects.toBeInstanceOf(PairingDisambiguationRequiredError);
    expect(await findContactByPk(pkOf(code))).toBeNull();
  });

  it("cancel, con colisión: devuelve null y no escribe", async () => {
    const { m, code } = await withCollision();
    expect(await m.pairWith(code, { disambiguation: "cancel" })).toBeNull();
    expect(await names(m)).toEqual(["Beto"]);
  });

  it("una elección desconocida falla cerrada, nunca cuenta como persona distinta", async () => {
    const { m, code } = await withCollision();
    await expect(
      m.pairWith(code, { disambiguation: "otra_cosa" as never, newName: "Beto Dos" }),
    ).rejects.toThrow("Elección de emparejamiento no válida");
    expect(await names(m)).toEqual(["Beto"]);
  });

  it("persona distinta sin nombre nuevo, o con solo caracteres de ancho cero: se rechaza", async () => {
    const { m, code } = await withCollision();
    await expect(m.pairWith(code, { disambiguation: "different_person" })).rejects.toThrow("nombre único");
    await expect(
      m.pairWith(code, { disambiguation: "different_person", newName: "​​" }),
    ).rejects.toThrow("nombre único");
    expect(await names(m)).toEqual(["Beto"]);
  });

  it("un nombre nuevo de 200 caracteres se rechaza entero: nada se recorta en silencio", async () => {
    const { m, code } = await withCollision();
    await expect(
      m.pairWith(code, { disambiguation: "different_person", newName: "a".repeat(200) }),
    ).rejects.toThrow("demasiado largo");
    expect(await names(m)).toEqual(["Beto"]);
  });

  it("un nombre nuevo con U+202E se rechaza y nada se guarda con ese carácter", async () => {
    const { m, code } = await withCollision();
    await expect(
      m.pairWith(code, { disambiguation: "different_person", newName: "Beto‮owT" }),
    ).rejects.toThrow("caracteres no permitidos");
    expect((await m.contacts()).some((c) => c.name.includes("‮"))).toBe(false);
  });

  it("un nombre nuevo que normaliza al de la colisión o al de un tercero se rechaza", async () => {
    const { m, code } = await withCollision();
    await m.pairWith(codeV2("Carla"));
    await expect(m.pairWith(code, { disambiguation: "different_person", newName: " beto " })).rejects.toThrow(
      "Ya tienes un contacto vivo",
    );
    await expect(m.pairWith(code, { disambiguation: "different_person", newName: "CARLA" })).rejects.toThrow(
      "Ya tienes un contacto vivo",
    );
    expect(await names(m)).toEqual(["Beto", "Carla"]);
  });

  it("control: persona distinta con un nombre seguro y único guarda con ese nombre", async () => {
    const { m, code } = await withCollision();
    const c = await m.pairWith(code, { disambiguation: "different_person", newName: "Beto del trabajo" });
    expect(c?.name).toBe("Beto del trabajo");
    expect(await names(m)).toEqual(["Beto", "Beto del trabajo"]);
  });
});

describe("F-PC71 · el reemplazo retira exactamente lo confirmado", () => {
  it("con objetivos fijados retira solo esos: otra identidad con el mismo nombre que nunca se mostró queda intacta", async () => {
    const m = await freshMessenger();
    const a = codeV2("Beto");
    await m.pairWith(a);
    // Una identidad B con el mismo nombre colocada después de la ceremonia.
    const bId = generateIdentity();
    await saveContact(toHex(bId.publicKey), "Beto", toHex(generateSigningKeypair().publicKey));
    const nuevo = codeV2("Beto");
    await m.pairWith(nuevo, { disambiguation: "replace", replaceTargets: [pkOf(a)] });
    expect((await findContactRowAny(pkOf(a)))?.supersededBy).toBeTruthy();
    expect(await findContactByPk(toHex(bId.publicKey))).not.toBeNull();
    expect(await findContactByPk(pkOf(nuevo))).not.toBeNull();
  });

  it("un objetivo que ya no está vivo cierra la operación y no escribe nada", async () => {
    const m = await freshMessenger();
    const a = codeV2("Beto");
    await m.pairWith(a);
    const ganador = codeV2("Beto");
    await m.pairWith(ganador, { disambiguation: "replace", replaceTargets: [pkOf(a)] });
    const tarde = codeV2("Beto");
    await expect(
      m.pairWith(tarde, { disambiguation: "replace", replaceTargets: [pkOf(a)] }),
    ).rejects.toBeInstanceOf(StaleReplaceConflictError);
    expect(await findContactByPk(pkOf(tarde))).toBeNull();
    expect(await findContactByPk(pkOf(ganador))).not.toBeNull();
  });

  it("control: reemplazo con el conjunto confirmado retira ese y empareja el nuevo", async () => {
    const m = await freshMessenger();
    const a = codeV2("Beto");
    await m.pairWith(a);
    const nuevo = codeV2("Beto");
    const c = await m.pairWith(nuevo, { disambiguation: "replace", replaceTargets: [pkOf(a)] });
    expect(c?.pkHex.toLowerCase()).toBe(pkOf(nuevo).toLowerCase());
    expect(await findContactByPk(pkOf(a))).toBeNull();
    expect(await names(m)).toEqual(["Beto"]);
  });
});

describe("F-PC73 · otra clave de firma para una identidad conocida falla cerrada", () => {
  it("misma clave pública, otra clave de firma: se rechaza y el registro queda igual", async () => {
    const m = await freshMessenger();
    const id = generateIdentity();
    const sign = generateSigningKeypair();
    await m.pairWith(codeV2("Beto", id, sign));
    await expect(m.pairWith(codeV2("Beto", id))).rejects.toBeInstanceOf(PairingKeyChangedError);
    expect((await findContactByPk(toHex(id.publicKey)))?.sigPkHex?.toLowerCase()).toBe(
      toHex(sign.publicKey).toLowerCase(),
    );
  });

  it("guardado con firma y presentado sin ella: la clave de firma guardada no se pierde", async () => {
    const m = await freshMessenger();
    const id = generateIdentity();
    const sign = generateSigningKeypair();
    await m.pairWith(codeV2("Beto", id, sign));
    await m.pairWith(codeV1("Beto", id));
    expect((await findContactByPk(toHex(id.publicKey)))?.sigPkHex?.toLowerCase()).toBe(
      toHex(sign.publicKey).toLowerCase(),
    );
  });

  it("control: re-presentar el mismo código con otro nombre lo renombra", async () => {
    const m = await freshMessenger();
    const id = generateIdentity();
    const sign = generateSigningKeypair();
    await m.pairWith(codeV2("Beto", id, sign));
    const c = await m.pairWith(codeV2("Roberto", id, sign));
    expect(c?.name).toBe("Roberto");
    expect(await names(m)).toEqual(["Roberto"]);
  });
});
