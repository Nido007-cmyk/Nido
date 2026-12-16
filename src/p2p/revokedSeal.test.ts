/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MS9): la lista de revocados ya no queda en claro
 * en disco, un archivo antiguo se migra, y perder la llave no devuelve la
 * confianza a nadie (fail-closed).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NidoBluetoothTransport } from "./nativeTransport";
import { createMemorySecureBackend, setTestSecureBackend, type SecureBackend } from "../privacy/keyManager";
import { REVOKED_KEY_NAME, isSealedRevoked, openRevoked, sealRevoked, type RevokedKeyStore } from "./revokedSeal";

const memFs = vi.hoisted(() => ({ files: new Map<string, string>() }));

vi.mock("expo-file-system/legacy", () => ({
  get documentDirectory() {
    return "/mem/";
  },
  async getInfoAsync(path: string) {
    return { exists: memFs.files.has(path) };
  },
  async readAsStringAsync(path: string) {
    const c = memFs.files.get(path);
    if (c === undefined) throw new Error("file not found");
    return c;
  },
  async writeAsStringAsync(path: string, content: string) {
    memFs.files.set(path, content);
  },
  async deleteAsync(path: string) {
    memFs.files.delete(path);
  },
  async moveAsync({ from, to }: { from: string; to: string }) {
    const c = memFs.files.get(from);
    if (c === undefined) throw new Error("tmp not found");
    memFs.files.set(to, c);
    memFs.files.delete(from);
  },
}));

const PATH = "/mem/revoked-peers.json";
const PEER_A = "aa".repeat(32);
const PEER_B = "bb".repeat(32);
let backend: SecureBackend;

beforeEach(() => {
  memFs.files.clear();
  backend = createMemorySecureBackend();
  setTestSecureBackend(backend);
});
afterEach(() => setTestSecureBackend(null));

describe("MS9: lista de revocados cifrada", () => {
  it("revokePeer escribe el archivo cifrado: la clave pública no aparece en disco", async () => {
    const t = new NidoBluetoothTransport(null);
    await t.loadRevokedPks();
    await t.revokePeer(PEER_A);
    const raw = memFs.files.get(PATH)!;
    expect(isSealedRevoked(raw)).toBe(true);
    expect(raw).not.toContain(PEER_A);
    expect(await backend.getItemAsync(REVOKED_KEY_NAME)).toMatch(/^[0-9a-f]{64}$/);
    const t2 = new NidoBluetoothTransport(null);
    await t2.loadRevokedPks();
    expect(t2.getRevocationStoreStatus().healthy).toBe(true);
    expect(await t2.isRevoked(PEER_A)).toBe(true);
    expect(await t2.isRevoked(PEER_B)).toBe(false);
  });

  it("un archivo antiguo en claro se lee y se reescribe cifrado", async () => {
    memFs.files.set(PATH, JSON.stringify([PEER_A]));
    const t = new NidoBluetoothTransport(null);
    await t.loadRevokedPks();
    expect(t.getRevocationStoreStatus().healthy).toBe(true);
    expect(await t.isRevoked(PEER_A)).toBe(true);
    const raw = memFs.files.get(PATH)!;
    expect(isSealedRevoked(raw)).toBe(true);
    expect(raw).not.toContain(PEER_A);
  });

  it("archivo cifrado sin su llave: almacén dañado, nadie recupera la confianza", async () => {
    const t = new NidoBluetoothTransport(null);
    await t.loadRevokedPks();
    await t.revokePeer(PEER_A);
    await backend.deleteItemAsync(REVOKED_KEY_NAME);
    const t2 = new NidoBluetoothTransport(null);
    await t2.loadRevokedPks();
    expect(t2.getRevocationStoreStatus().healthy).toBe(false);
    expect(await t2.isRevoked(PEER_A)).toBe(true);
    expect(await t2.isRevoked(PEER_B)).toBe(true);
  });

  it("archivo cifrado manipulado: almacén dañado", async () => {
    const t = new NidoBluetoothTransport(null);
    await t.loadRevokedPks();
    await t.revokePeer(PEER_A);
    const o = JSON.parse(memFs.files.get(PATH)!);
    o.c = (o.c[0] === "0" ? "1" : "0") + o.c.slice(1);
    memFs.files.set(PATH, JSON.stringify(o));
    const t2 = new NidoBluetoothTransport(null);
    await t2.loadRevokedPks();
    expect(t2.getRevocationStoreStatus().healthy).toBe(false);
  });

  it("si SecureStore no guarda la llave, no se escribe nada que luego no se pueda abrir", async () => {
    const broken: RevokedKeyStore = { get: async () => null, set: async () => false };
    await expect(sealRevoked([PEER_A], broken)).rejects.toThrow();
  });

  it("sin SecureStore se sigue guardando (en claro) y se lee igual", async () => {
    const none: RevokedKeyStore = { get: async () => undefined, set: async () => false };
    const raw = await sealRevoked([PEER_A], none);
    expect(JSON.parse(raw)).toEqual([PEER_A]);
    expect((await openRevoked(raw, none)).pks).toEqual([PEER_A]);
  });
});
