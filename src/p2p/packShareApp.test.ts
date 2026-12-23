/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría completa 2026-10-31 (F6-09): el pegamento con la app
// real no tenía prueba (la lógica, en packShareWiring, sí). Aquí
// se fija lo que wirePackShare registra en el servicio: la
// identidad, el envoltorio de envío (una OFERTA que no sale se
// dice en voz alta; el resto lo cubren los tiempos de espera),
// el proveedor de datos, el importador y el filtro de ofertas
// alimentado por la foto del catálogo leída al cablear.

import { describe, it, expect, vi, beforeEach } from "vitest";

const registered = vi.hoisted(() => ({
  identity: null as string | null,
  send: null as null | ((peer: string, action: string, session: string, data: Record<string, unknown>) => Promise<void>),
  provider: null as unknown,
  importer: null as unknown,
  fileStore: null as unknown,
  filter: null as null | ((adv: unknown) => boolean),
  gate: null as null | ((senderPkHex: string) => Promise<boolean>),
  labelResolver: null as null | ((adv: { id: string }) => string | null),
}));
const knowledgePacksMock = vi.hoisted(() => vi.fn(async () => [
  { id: "nido-esencial", filename: "nido-esencial.sqlite", sha256: "ab".repeat(32), sizeBytes: 10, format: "sqlite-pack", label: "Esencial" },
]));

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  EncodingType: { Base64: "base64", UTF8: "utf8" },
  readAsStringAsync: vi.fn(async () => ""),
  writeAsStringAsync: vi.fn(async () => {}),
  makeDirectoryAsync: vi.fn(async () => {}),
  moveAsync: vi.fn(async () => {}),
  deleteAsync: vi.fn(async () => {}),
  getInfoAsync: vi.fn(async () => ({ exists: false })),
}));
// packSharing importa expo-crypto, que arrastra react-native
// (mismo apaño que packShareWiring.test.ts).
vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA256" },
  digestStringAsync: async () => "0".repeat(64),
}));
vi.mock("./packShareService", () => ({
  packShareService: {
    setLocalIdentity: (pk: string) => { registered.identity = pk; },
    setSendFunction: (fn: typeof registered.send) => { registered.send = fn; },
    setDataProvider: (p: unknown) => { registered.provider = p; },
    setImporter: (i: unknown) => { registered.importer = i; },
    setFileStore: (f: unknown) => { registered.fileStore = f; },
    setOfferFilter: (f: typeof registered.filter) => { registered.filter = f; },
    setOfferGate: (g: typeof registered.gate) => { registered.gate = g; },
    setOfferLabelResolver: (r: typeof registered.labelResolver) => { registered.labelResolver = r; },
  },
}));
vi.mock("../rag/packs", () => ({
  knowledgePacks: knowledgePacksMock,
  closePack: vi.fn(async () => {}),
  prepareVectorIndexes: vi.fn(),
}));

const active = vi.hoisted(() => ({ id: "multilingual-e5-small-q8" }));
vi.mock("../rag/embeddingSwitch", () => ({ activeEmbeddingModel: async () => active }));

import * as FileSystem from "expo-file-system/legacy";
import { oneVariantEach } from "../rag/packVariants";
import { packsToShare, wirePackShare, type PackShareMessenger } from "./packShareApp";

describe("wirePackShare (F6-09)", () => {
  beforeEach(() => {
    registered.identity = null;
    registered.send = null;
    registered.provider = null;
    registered.importer = null;
    registered.fileStore = null;
    registered.filter = null;
    registered.gate = null;
    registered.labelResolver = null;
  });

  it("registra identidad, envío, proveedor, importador y filtro", async () => {
    const messenger: PackShareMessenger = { sendPackShare: vi.fn(async () => true) };
    await wirePackShare(messenger, "pk-mia");
    expect(registered.identity).toBe("pk-mia");
    expect(registered.send).toBeTypeOf("function");
    expect(registered.provider).toBeTruthy();
    expect(registered.importer).toBeTruthy();
    // Mapas y paquetes grandes, del disco al disco.
    expect(registered.fileStore).toBeTruthy();
    const { mapPacks } = await import("../maps/mapPacks");
    const { chunkCountFor } = await import("./packSharing");
    const map = mapPacks()[0];
    const offer = { id: map.id, name: "Mentira", description: "", sizeBytes: map.sizeBytes, hash: map.sha256, chunkCount: chunkCountFor(map.sizeBytes), senderId: "p", transfer: "file" };
    expect(registered.filter!(offer)).toBe(true);
    expect(registered.filter!({ ...offer, hash: "0".repeat(64) })).toBe(false);
    expect(registered.labelResolver!(offer)).toBe(map.label);
    expect(registered.filter).toBeTypeOf("function");
    // T-13 (M-23): también la puerta de cotejo de huella de las ofertas.
    expect(registered.gate).toBeTypeOf("function");
    // VA-03: también el resolvedor de etiquetas, alimentado por la
    // misma foto del catálogo: pack del catálogo → su etiqueta;
    // desconocido → null (la oferta se ignora).
    expect(registered.labelResolver).toBeTypeOf("function");
    expect(registered.labelResolver!({ id: "nido-esencial" })).toBe("Esencial");
    expect(registered.labelResolver!({ id: "otro" })).toBeNull();
    expect(knowledgePacksMock).toHaveBeenCalled();
  });

  it("una OFERTA que no sale lanza; un CHUNK que no sale, no", async () => {
    const messenger: PackShareMessenger = { sendPackShare: vi.fn(async () => false) };
    await wirePackShare(messenger, "pk-mia");
    await expect(registered.send!("peer", "OFFER", "s1", {})).rejects.toThrow("Sin conexión con el contacto");
    await expect(registered.send!("peer", "CHUNK", "s1", {})).resolves.toBeUndefined();
  });
});

describe("lo que este teléfono puede compartir", () => {
  const pack = (id: string, sizeBytes = 10) => ({ id, filename: `corpus/${id}.sqlite`, sha256: "ab".repeat(32), sizeBytes, format: "sqlite-pack", label: id });

  it("solo lo que tiene, y cada colección una vez: la del modelo de búsqueda en uso", async () => {
    // Los dos ficheros de NIDO Esencial, uno de NIDO Niños, uno a medias, uno que no está y uno hecho a mano.
    const here: Record<string, number> = { "nido-esencial": 10, "nido-esencial-e5": 10, "nido-ninos": 10, "nido-hogar": 4, "local-mio": 10 };
    knowledgePacksMock.mockResolvedValue(["nido-esencial", "nido-esencial-e5", "nido-ninos", "nido-ninos-e5", "nido-hogar", "nido-viaje", "local-mio"].map((id) => pack(id)));
    vi.mocked(FileSystem.getInfoAsync).mockImplementation(async (path) => {
      const size = here[String(path).split("/").pop()!.replace(".sqlite", "")];
      return (size === undefined ? { exists: false } : { exists: true, isDirectory: false, size }) as never;
    });
    active.id = "multilingual-e5-small-q8";
    expect((await packsToShare()).map((p) => p.id)).toEqual(["nido-esencial-e5", "nido-ninos"]);
    active.id = "bge-small-en-v1.5-q8";
    expect((await packsToShare()).map((p) => p.id)).toEqual(["nido-esencial", "nido-ninos"]);
  });

  it("un pack sin dos ficheros se queda como está", () => {
    expect(oneVariantEach([{ id: "map-san-diego" }, { id: "wiki-vital5" }], "multilingual-e5-small-q8").map((p) => p.id)).toEqual(["map-san-diego", "wiki-vital5"]);
  });
});
