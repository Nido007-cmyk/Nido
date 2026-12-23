/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tests de integración para PackShareService.
 *
 * Simula el flujo completo sender → receiver:
 * OFFER → ACCEPT → CHUNK → CHUNK_ACK → COMPLETE → verificación SHA-256 → import
 *
 * También cubre casos adversariales:
 * - Advertisement malformado
 * - Sender ID no coincide
 * - Chunk con packId incorrecto
 * - Hash mismatch en verificación final
 * - Peer revocado
 * - Sesión duplicada
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHash } from "crypto";

vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA256" },
  digestStringAsync: async (algorithm: string, data: string) => {
    return createHash("sha256").update(data, "utf8").digest("hex");
  },
}));

import { packShareService, RECEIVE_IDLE_TTL_MS } from "./packShareService";
import type { P2PEnvelope } from "./protocol";
import type { PackAdvertisement } from "./packSharing";
import { PACK_CHUNK_SIZE } from "./packSharing";

// Mock del revocation registry
vi.mock("./replayProtection", () => ({
  globalRevocationRegistry: {
    isPeerRevoked: vi.fn(() => false),
  },
  globalReplayProtection: {
    checkAndRecord: vi.fn(() => true),
  },
}));

const SENDER_PK = "a".repeat(64);
const RECEIVER_PK = "b".repeat(64);

function makeEnvelope(
  from: string,
  action: string,
  sessionId: string,
  data: Record<string, unknown>
): P2PEnvelope {
  return {
    v: 2,
    type: "pack_share",
    id: `env-${Math.random()}`,
    from,
    to: RECEIVER_PK,
    ts: Date.now(),
    payload: { action, sessionId, data },
  } as P2PEnvelope;
}

function makeValidAdvertisement(): PackAdvertisement {
  const testData = Buffer.from("test pack content").toString("base64");
  const hash = createHash("sha256").update(testData, "utf8").digest("hex");
  return {
    id: "pack1",
    name: "Test Pack",
    description: "A test pack",
    sizeBytes: 100,
    hash,
    chunkCount: 1,
    senderId: SENDER_PK,
  };
}

describe("PackShareService: flujo completo", () => {
  beforeEach(() => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
  });

  it("OFFER válido → evento offer_received", async () => {
    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));

    const adv = makeValidAdvertisement();
    // Ajustar chunkCount para que sea válido (sizeBytes=100 → 1 chunk)
    adv.chunkCount = 1;

    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-1", { advertisement: adv })
    );

    expect(events.some((e) => e.type === "offer_received")).toBe(true);
    const session = packShareService._getReceiveSession("sess-1");
    expect(session).toBeDefined();
    expect(session!.packId).toBe("pack1");
  });

  it("OFFER con advertisement inválido → ignorado", async () => {
    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));

    const badAdv = { id: "", name: "" }; // Malformado
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-2", { advertisement: badAdv })
    );

    expect(events.length).toBe(0);
    expect(packShareService._getReceiveSession("sess-2")).toBeUndefined();
  });

  it("OFFER con senderId que no coincide → ignorado", async () => {
    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));

    const adv = makeValidAdvertisement();
    adv.senderId = "c".repeat(64); // No coincide con SENDER_PK

    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-3", { advertisement: adv })
    );

    expect(events.length).toBe(0);
  });

  it("OFFER duplicado → ignorado (no duplica sesión)", async () => {
    const adv = makeValidAdvertisement();
    const env = makeEnvelope(SENDER_PK, "OFFER", "sess-4", { advertisement: adv });

    await packShareService.handleEnvelope(env);
    await packShareService.handleEnvelope(env); // Duplicado

    // Solo una sesión debe existir
    const transfers = packShareService.listTransfers();
    const matching = transfers.filter((t) => t.sessionId === "sess-4");
    expect(matching).toHaveLength(1);
  });

  it("CHUNK con packId incorrecto → ignorado", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);

    const sentMessages: any[] = [];
    packShareService.setSendFunction(async (peer, action, sessionId, data) => {
      sentMessages.push({ peer, action, sessionId, data });
    });

    const adv = makeValidAdvertisement();
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-5", { advertisement: adv })
    );

    // Enviar chunk con packId incorrecto
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "CHUNK", "sess-5", {
        chunk: { packId: "wrong", index: 0, total: 1, data: "abc", hash: "h" },
      })
    );

    // No debe haber enviado ACK
    expect(sentMessages.filter((m) => m.action === "CHUNK_ACK")).toHaveLength(0);
  });

  it("flujo completo: OFFER → ACCEPT → CHUNK → COMPLETE → import", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);

    const sentMessages: any[] = [];
    packShareService.setSendFunction(async (peer, action, sessionId, data) => {
      sentMessages.push({ peer, action, sessionId, data });
    });

    let importedPack: any = null;
    packShareService.setImporter(async (packId, name, data) => {
      importedPack = { packId, name, data };
      return true;
    });

    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));

    // 1. OFFER
    const testContent = "Hello, this is a test pack!";
    const base64Data = Buffer.from(testContent).toString("base64");
    const hash = createHash("sha256").update(base64Data, "utf8").digest("hex");
    const adv: PackAdvertisement = {
      id: "pack1",
      name: "Test Pack",
      description: "Test",
      sizeBytes: Math.ceil((base64Data.length * 3) / 4),
      hash,
      chunkCount: 1,
      senderId: SENDER_PK,
    };

    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-full", { advertisement: adv })
    );
    expect(events.some((e) => e.type === "offer_received")).toBe(true);

    // 2. ACCEPT (simula que el usuario acepta)
    const accepted = await packShareService.acceptOffer("sess-full");
    expect(accepted).toBe(true);
    expect(sentMessages.some((m) => m.action === "ACCEPT")).toBe(true);

    // 3. CHUNK
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "CHUNK", "sess-full", {
        chunk: { packId: "pack1", index: 0, total: 1, data: base64Data, hash: "" },
      })
    );
    // Debe haber enviado CHUNK_ACK
    expect(sentMessages.some((m) => m.action === "CHUNK_ACK")).toBe(true);

    // 4. COMPLETE → verifica hash e importa
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "COMPLETE", "sess-full", {})
    );

    expect(importedPack).not.toBeNull();
    expect(importedPack.packId).toBe("pack1");
    expect(importedPack.data).toBe(base64Data);
    expect(events.some((e) => e.type === "transfer_complete")).toBe(true);
  });

  it("COMPLETE con hash mismatch → failed, NO importa", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    packShareService.setSendFunction(async () => {});

    let importCalled = false;
    packShareService.setImporter(async () => {
      importCalled = true;
      return true;
    });

    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));

    // Advertisement con hash correcto
    const realData = Buffer.from("real content").toString("base64");
    const realHash = createHash("sha256").update(realData, "utf8").digest("hex");
    const adv: PackAdvertisement = {
      id: "pack1",
      name: "Test",
      description: "Test",
      sizeBytes: Buffer.from("real content").length,
      hash: realHash,
      chunkCount: 1,
      senderId: SENDER_PK,
    };

    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-hash", { advertisement: adv })
    );
    await packShareService.acceptOffer("sess-hash");

    // Enviar chunk con CONTENIDO DIFERENTE y la misma longitud (hash no coincidirá)
    const fakeData = Buffer.from("fake content").toString("base64");
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "CHUNK", "sess-hash", {
        chunk: { packId: "pack1", index: 0, total: 1, data: fakeData, hash: "" },
      })
    );

    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "COMPLETE", "sess-hash", {})
    );

    // NO debe importar
    expect(importCalled).toBe(false);
    expect(events.some((e) => e.type === "transfer_failed")).toBe(true);
    const failedEvent = events.find((e) => e.type === "transfer_failed");
    expect(failedEvent.error).toContain("Hash mismatch");
  });

  it("DECLINE limpia la sesión del receiver", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    packShareService.setSendFunction(async () => {});

    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));

    const adv = makeValidAdvertisement();
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-decline", { advertisement: adv })
    );
    expect(packShareService._getReceiveSession("sess-decline")).toBeDefined();

    await packShareService.declineOffer("sess-decline");
    expect(packShareService._getReceiveSession("sess-decline")).toBeUndefined();
    expect(events.some((e) => e.type === "offer_declined")).toBe(true);
  });

  it("CANCEL del sender cancela la transferencia", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);

    const adv = makeValidAdvertisement();
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-cancel", { advertisement: adv })
    );

    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "CANCEL", "sess-cancel", {})
    );

    expect(packShareService._getReceiveSession("sess-cancel")).toBeUndefined();
  });
});

describe("PACKS-2026-10-10: isReady refleja si el servicio está conectado", () => {
  it("false sin identidad/envío/proveedor; true con los tres", () => {
    packShareService._reset();
    expect(packShareService.isReady()).toBe(false);
    packShareService.setLocalIdentity("a".repeat(64));
    packShareService.setSendFunction(async () => {});
    expect(packShareService.isReady()).toBe(false);
    packShareService.setDataProvider(async () => null);
    expect(packShareService.isReady()).toBe(true);
  });
});

describe("0.1.55: compartir packs de verdad", () => {
  beforeEach(() => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    packShareService.setSendFunction(async () => {});
  });

  async function runToComplete(sessionId: string): Promise<any[]> {
    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));
    const base64Data = Buffer.from("contenido del pack").toString("base64");
    const adv: PackAdvertisement = {
      id: "pack1",
      name: "Test Pack",
      description: "Test",
      sizeBytes: Math.ceil((base64Data.length * 3) / 4),
      hash: createHash("sha256").update(base64Data, "utf8").digest("hex"),
      chunkCount: 1,
      senderId: SENDER_PK,
    };
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", sessionId, { advertisement: adv }));
    await packShareService.acceptOffer(sessionId);
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "CHUNK", sessionId, {
        chunk: { packId: "pack1", index: 0, total: 1, data: base64Data, hash: "" },
      })
    );
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "COMPLETE", sessionId, {}));
    return events;
  }

  it("sin importador NO dice «completado» (antes anunciaba un pack que no se guardaba)", async () => {
    const events = await runToComplete("sess-noimp");
    expect(events.some((e) => e.type === "transfer_complete")).toBe(false);
    expect(events.some((e) => e.type === "transfer_failed")).toBe(true);
  });

  it("si el importador lanza, la transferencia falla sin romper el servicio", async () => {
    packShareService.setImporter(async () => {
      throw new Error("disco lleno");
    });
    const events = await runToComplete("sess-throw");
    expect(events.some((e) => e.type === "transfer_complete")).toBe(false);
    expect(events.some((e) => e.type === "transfer_failed")).toBe(true);
  });

  it("el filtro de ofertas esconde las de packs que la app no instalaría", async () => {
    const events: any[] = [];
    packShareService.subscribe((e) => events.push(e));
    packShareService.setOfferFilter((adv) => adv.id === "nido-esencial");
    const adv = makeValidAdvertisement(); // id "pack1"
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "sess-filt", { advertisement: adv }));
    expect(events.some((e) => e.type === "offer_received")).toBe(false);
    expect(packShareService._getReceiveSession("sess-filt")).toBeUndefined();
  });

  it("si la oferta no sale, no queda una sesión colgada y offerPack devuelve null", async () => {
    packShareService.setSendFunction(async () => {
      throw new Error("Sin conexión con el contacto");
    });
    packShareService.setDataProvider(async () => ({
      base64Data: Buffer.from("x").toString("base64"),
      name: "P",
      description: "",
    }));
    const id = await packShareService.offerPack("pack1", SENDER_PK);
    expect(id).toBeNull();
    expect(packShareService.listTransfers()).toHaveLength(0);
  });
});

describe("PackShareService: auditoría 2026-10-29", () => {
  it("un contacto no puede empujar trozos de un pack que no se aceptó", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    const sent: string[] = [];
    packShareService.setSendFunction(async (_peer, action) => {
      sent.push(action);
    });
    let imported = false;
    packShareService.setImporter(async () => {
      imported = true;
      return true;
    });

    const base64Data = Buffer.from("contenido empujado").toString("base64");
    const adv: PackAdvertisement = {
      id: "pushed",
      name: "Empujado",
      description: "",
      sizeBytes: Math.ceil((base64Data.length * 3) / 4),
      hash: createHash("sha256").update(base64Data, "utf8").digest("hex"),
      chunkCount: 1,
      senderId: SENDER_PK,
    };
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "sess-push", { advertisement: adv }));

    // Sin aceptar: trozo y COMPLETE se ignoran.
    const chunk = { packId: "pushed", index: 0, total: 1, data: base64Data, hash: "" };
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "sess-push", { chunk }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "COMPLETE", "sess-push", {}));
    expect(packShareService._getReceiveSession("sess-push")?.received.size ?? 0).toBe(0);
    expect(sent).not.toContain("CHUNK_ACK");
    expect(imported).toBe(false);

    // Tras aceptar, el mismo trozo sí entra.
    await packShareService.acceptOffer("sess-push");
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "sess-push", { chunk }));
    expect(sent).toContain("CHUNK_ACK");
  });

  it("rechazar la oferta olvida la aceptación", async () => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    packShareService.setSendFunction(async () => {});
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "sess-dec", { advertisement: makeValidAdvertisement() }),
    );
    await packShareService.declineOffer("sess-dec");
    expect(packShareService._getReceiveSession("sess-dec")).toBeUndefined();
  });
});

describe("PackShareService: cuota de ofertas por contacto", () => {
  it("un contacto no puede tener más de 3 ofertas sin aceptar; caducan a los 30 minutos", async () => {
    const { MAX_PENDING_OFFERS_PER_PEER, OFFER_TTL_MS } = await import("./packShareService");
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    packShareService.setSendFunction(async () => {});
    const offers: string[] = [];
    packShareService.subscribe((e) => {
      if (e.type === "offer_received") offers.push(e.info.sessionId);
    });
    for (let i = 0; i < MAX_PENDING_OFFERS_PER_PEER + 2; i++) {
      await packShareService.handleEnvelope(
        makeEnvelope(SENDER_PK, "OFFER", `flood-${i}`, { advertisement: makeValidAdvertisement() }),
      );
    }
    expect(offers).toHaveLength(MAX_PENDING_OFFERS_PER_PEER);

    // Otro contacto no queda bloqueado por el primero.
    const OTHER = "c".repeat(64);
    await packShareService.handleEnvelope(
      makeEnvelope(OTHER, "OFFER", "other-1", { advertisement: { ...makeValidAdvertisement(), senderId: OTHER } }),
    );
    expect(offers).toContain("other-1");

    // Pasados 30 minutos sin aceptar, las ofertas viejas se olvidan.
    const realNow = Date.now;
    try {
      Date.now = () => realNow() + OFFER_TTL_MS + 1000;
      await packShareService.handleEnvelope(
        makeEnvelope(SENDER_PK, "OFFER", "flood-late", { advertisement: makeValidAdvertisement() }),
      );
    } finally {
      Date.now = realNow;
    }
    expect(offers).toContain("flood-late");
    expect(packShareService._getReceiveSession("flood-0")).toBeUndefined();
  });
});

describe("VA-02 · recepciones aceptadas: caducidad por inactividad y limpieza terminal", () => {
  const sent: Array<{ action: string; sessionId: string; index?: unknown }> = [];
  let events: any[] = [];

  // Pack de N trozos válidos contra el anuncio (la geometría de
  // packSharing.test.ts): trozos llenos de PACK_CHUNK_SIZE y uno
  // final de 4 caracteres.
  function advMulti(chunkCount: number): PackAdvertisement {
    const totalB64 = (chunkCount - 1) * PACK_CHUNK_SIZE + 4;
    return {
      id: "pack1",
      name: "Test Pack",
      description: "A test pack",
      sizeBytes: (totalB64 * 3) / 4,
      hash: "a".repeat(64),
      chunkCount,
      senderId: SENDER_PK,
    };
  }
  function chunk(index: number, total: number) {
    return {
      packId: "pack1",
      index,
      total,
      data: index === total - 1 ? "cccc" : "a".repeat(PACK_CHUNK_SIZE),
      hash: "",
    };
  }
  // Trozos distintos confirmados: el receptor repite su último acuse cuando el
  // emisor se calla, y esa repetición no es un trozo nuevo.
  const acksFor = (sessionId: string) =>
    new Set(sent.filter((m) => m.action === "CHUNK_ACK" && m.sessionId === sessionId).map((m) => m.index)).size;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-19T12:00:00.000Z"));
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    sent.length = 0;
    events = [];
    packShareService.setSendFunction(async (_peer: string, action: string, sessionId: string, data?: Record<string, unknown>) => {
      sent.push({ action, sessionId, index: data?.index });
    });
    packShareService.subscribe((e) => events.push(e));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("aceptada con trozos y muda más del TTL: el barrido la falla por tiempo y no retiene nada", async () => {
    const adv = advMulti(2);
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-muda", { advertisement: adv }));
    await packShareService.acceptOffer("va-muda");
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-muda", { chunk: chunk(0, 2) }));
    expect(packShareService._getReceiveSession("va-muda")?.received.size).toBe(1);

    await vi.advanceTimersByTimeAsync(RECEIVE_IDLE_TTL_MS + 60_000);

    expect(packShareService._getReceiveSession("va-muda")).toBeUndefined();
    const failed = events.find((e) => e.type === "transfer_failed" && e.info.sessionId === "va-muda");
    expect(failed?.error).toContain("Timeout");
  });

  it("lenta pero activa: trozos nuevos espaciados menos del TTL durante más de 2×TTL y sigue viva", async () => {
    const adv = advMulti(3);
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-lenta", { advertisement: adv }));
    await packShareService.acceptOffer("va-lenta");
    const paso = (RECEIVE_IDLE_TTL_MS * 3) / 4;
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-lenta", { chunk: chunk(0, 3) }));
    await vi.advanceTimersByTimeAsync(paso);
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-lenta", { chunk: chunk(1, 3) }));
    await vi.advanceTimersByTimeAsync(paso);
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-lenta", { chunk: chunk(2, 3) }));
    await vi.advanceTimersByTimeAsync(paso); // total: 2,25 × TTL desde la aceptación

    const session = packShareService._getReceiveSession("va-lenta");
    expect(session).toBeDefined();
    expect(session?.received.size).toBe(3);
    expect(events.some((e) => e.type === "transfer_failed")).toBe(false);
    expect(sent.some((m) => m.action === "CHUNK_ACK" && m.sessionId === "va-lenta")).toBe(true);
    expect(acksFor("va-lenta")).toBe(3);
  });

  it("solo duplicados tras la aceptación: no refrescan y la sesión caduca igual", async () => {
    const adv = advMulti(2);
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-dup", { advertisement: adv }));
    await packShareService.acceptOffer("va-dup");
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-dup", { chunk: chunk(0, 2) }));
    for (let i = 0; i < 5; i++) {
      await vi.advanceTimersByTimeAsync(RECEIVE_IDLE_TTL_MS / 2);
      await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-dup", { chunk: chunk(0, 2) }));
    }
    expect(packShareService._getReceiveSession("va-dup")).toBeUndefined();
    expect(
      events.some((e) => e.type === "transfer_failed" && e.info.sessionId === "va-dup")
    ).toBe(true);
  });

  it("tras COMPLETAR, el mismo emisor re-oferta con el mismo id: sin aceptación nueva el trozo no entra", async () => {
    let imports = 0;
    packShareService.setImporter(async () => {
      imports++;
      return true;
    });
    const adv = makeValidAdvertisement();
    adv.sizeBytes = Buffer.from("test pack content").length;
    const data = Buffer.from("test pack content").toString("base64");
    const unChunk = { packId: "pack1", index: 0, total: 1, data, hash: "" };

    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-reuso", { advertisement: adv }));
    await packShareService.acceptOffer("va-reuso");
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-reuso", { chunk: unChunk }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "COMPLETE", "va-reuso", {}));
    expect(imports).toBe(1);
    expect(packShareService._getReceiveSession("va-reuso")).toBeUndefined();
    const acksTrasCompletar = acksFor("va-reuso");

    // Re-oferta con EL MISMO id y empuja sin que nadie acepte de nuevo.
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-reuso", { advertisement: adv }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-reuso", { chunk: unChunk }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "COMPLETE", "va-reuso", {}));

    expect(packShareService._getReceiveSession("va-reuso")?.received.size).toBe(0);
    expect(acksFor("va-reuso")).toBe(acksTrasCompletar);
    expect(imports).toBe(1);
  });

  it("tras CANCELAR, el mismo id tampoco hereda la aceptación", async () => {
    const adv = advMulti(2);
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-reuso-cancel", { advertisement: adv }));
    await packShareService.acceptOffer("va-reuso-cancel");
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-reuso-cancel", { chunk: chunk(0, 2) }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CANCEL", "va-reuso-cancel", {}));
    expect(packShareService._getReceiveSession("va-reuso-cancel")).toBeUndefined();
    const acksTrasCancelar = acksFor("va-reuso-cancel");

    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-reuso-cancel", { advertisement: adv }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-reuso-cancel", { chunk: chunk(0, 2) }));

    expect(packShareService._getReceiveSession("va-reuso-cancel")?.received.size).toBe(0);
    expect(acksFor("va-reuso-cancel")).toBe(acksTrasCancelar);
  });

  it("tras FALLAR (hash que no casa), el mismo id tampoco hereda la aceptación", async () => {
    const realData = Buffer.from("real content").toString("base64");
    const adv: PackAdvertisement = {
      id: "pack1",
      name: "Test",
      description: "Test",
      sizeBytes: Buffer.from("real content").length,
      hash: createHash("sha256").update(realData, "utf8").digest("hex"),
      chunkCount: 1,
      senderId: SENDER_PK,
    };
    const fakeChunk = {
      packId: "pack1",
      index: 0,
      total: 1,
      data: Buffer.from("fake content").toString("base64"),
      hash: "",
    };
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-reuso-fallo", { advertisement: adv }));
    await packShareService.acceptOffer("va-reuso-fallo");
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-reuso-fallo", { chunk: fakeChunk }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "COMPLETE", "va-reuso-fallo", {}));
    expect(packShareService._getReceiveSession("va-reuso-fallo")).toBeUndefined();
    const acksTrasFallar = acksFor("va-reuso-fallo");

    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "OFFER", "va-reuso-fallo", { advertisement: adv }));
    await packShareService.handleEnvelope(makeEnvelope(SENDER_PK, "CHUNK", "va-reuso-fallo", { chunk: fakeChunk }));

    expect(packShareService._getReceiveSession("va-reuso-fallo")?.received.size).toBe(0);
    expect(acksFor("va-reuso-fallo")).toBe(acksTrasFallar);
  });
});

describe("VA-03 · la pantalla de decisión enseña la etiqueta del catálogo", () => {
  let events: any[] = [];

  beforeEach(() => {
    packShareService._reset();
    packShareService.setLocalIdentity(RECEIVER_PK);
    packShareService.setSendFunction(async () => {});
    events = [];
    packShareService.subscribe((e) => events.push(e));
  });

  it("nombre mentiroso con resolvedor puesto: el evento y el info llevan la etiqueta del catálogo", async () => {
    packShareService.setOfferLabelResolver((adv) =>
      adv.id === "pack1" ? "NIDO Essentials" : null
    );
    const adv = makeValidAdvertisement();
    adv.name = "Actualización urgente de seguridad";
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "va03-mentira", { advertisement: adv })
    );
    const ev = events.find((e) => e.type === "offer_received");
    expect(ev).toBeDefined();
    expect(ev.advertisement.name).toBe("NIDO Essentials");
    expect(ev.info.packName).toBe("NIDO Essentials");
    expect(packShareService._getReceiveSession("va03-mentira")?.advertisement.name).toBe(
      "NIDO Essentials"
    );
  });

  it("pack fuera de catálogo con resolvedor puesto (devuelve null): la oferta se ignora entera", async () => {
    packShareService.setOfferLabelResolver(() => null);
    const adv = makeValidAdvertisement();
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "va03-fuera", { advertisement: adv })
    );
    expect(events.some((e) => e.type === "offer_received")).toBe(false);
    expect(packShareService._getReceiveSession("va03-fuera")).toBeUndefined();
  });

  it("sin resolvedor, la forma manda: un nombre de un megabyte no crea sesión ni evento", async () => {
    const adv = makeValidAdvertisement();
    adv.name = "x".repeat(1024 * 1024);
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "va03-mega", { advertisement: adv })
    );
    expect(events.length).toBe(0);
    expect(packShareService._getReceiveSession("va03-mega")).toBeUndefined();
  });

  it("gemelo honesto: el nombre que ya es la etiqueta entra idéntico", async () => {
    packShareService.setOfferLabelResolver((adv) =>
      adv.id === "pack1" ? "NIDO Essentials" : null
    );
    const adv = makeValidAdvertisement();
    adv.name = "NIDO Essentials";
    await packShareService.handleEnvelope(
      makeEnvelope(SENDER_PK, "OFFER", "va03-honesta", { advertisement: adv })
    );
    const ev = events.find((e) => e.type === "offer_received");
    expect(ev?.advertisement.name).toBe("NIDO Essentials");
    expect(ev?.info.packName).toBe("NIDO Essentials");
  });
});
