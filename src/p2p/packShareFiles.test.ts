/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Mapas y paquetes grandes entre dos NIDO, con ficheros de verdad en disco:
 * llega idéntico, sigue tras un corte (también tras cerrar la app), no instala
 * nada alterado y no deja que un tercero se meta en la transferencia.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash, randomBytes } from "crypto";
import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import type { CatalogModel } from "../models/manifest";
import type { P2PEnvelope } from "./protocol";
import { FILE_CHUNK_BYTES, isValidAdvertisement, type PackAdvertisement } from "./packSharing";
import {
  FREE_SPACE_MARGIN_BYTES,
  PART_MAX_AGE_MS,
  fileShareable,
  makePackFileStore,
  matchFileOffer,
  partPath,
  sweepStaleParts,
  type PackFileDeps,
} from "./packShareFiles";

vi.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA256" },
  digestStringAsync: async (_a: string, d: string) => createHash("sha256").update(d, "utf8").digest("hex"),
}));

const A = "a".repeat(64);
const B = "b".repeat(64);
const C = "c".repeat(64);
const BYTES = randomBytes(FILE_CHUNK_BYTES * 5 + 1234);
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const MAP = {
  id: "map-test",
  kind: "map",
  format: "mbtiles-raster",
  label: "Mapa de prueba",
  description: "prueba",
  filename: "maps/test.mbtiles",
  sizeBytes: BYTES.length,
  sha256: sha(BYTES),
} as unknown as CatalogModel;

type Service = (typeof import("./packShareService"))["packShareService"];
type PackShareEvent = import("./packShareService").PackShareEvent;

let root: string;

function phone(name: string, over: Partial<PackFileDeps> = {}) {
  const dir = path.join(root, name);
  fs.mkdirSync(path.join(dir, "maps"), { recursive: true });
  const deps: PackFileDeps = {
    listEntries: async () => [MAP],
    partsDir: `${dir}/p2p-parts/`,
    pathOf: (e) => `${dir}/${e.filename}`,
    isCurrent: async (e) => fs.existsSync(`${dir}/${e.filename}`) && sha(fs.readFileSync(`${dir}/${e.filename}`)) === e.sha256,
    sizeOf: async (p) => (fs.existsSync(p) ? fs.statSync(p).size : null),
    modifiedAt: async (p) => (fs.existsSync(p) ? fs.statSync(p).mtimeMs : null),
    readAt: async (p, offset, length) => fs.readFileSync(p).subarray(offset, offset + length).toString("base64"),
    writeAt: async (p, offset, b64) => {
      const fd = fs.openSync(p, fs.existsSync(p) ? "r+" : "w+");
      const buf = Buffer.from(b64, "base64");
      fs.writeSync(fd, buf, 0, buf.length, offset);
      fs.closeSync(fd);
    },
    ensureDir: async (p) => void fs.mkdirSync(p, { recursive: true }),
    listDir: async (p) => (fs.existsSync(p) ? fs.readdirSync(p) : []),
    remove: async (p) => fs.rmSync(p, { force: true }),
    freeBytes: async () => 10 * 1024 ** 3,
    sha256: async (p) => sha(fs.readFileSync(p)),
    install: async (e, v) => fs.renameSync(v, `${dir}/${e.filename}`),
    ...over,
  };
  return { deps, installed: `${dir}/${MAP.filename}`, part: partPath(deps.partsDir, MAP) };
}

/** Cada teléfono es su propia copia del módulo (el servicio es único por app). */
async function service(pk: string, deps: PackFileDeps): Promise<{ svc: Service; events: PackShareEvent[] }> {
  vi.resetModules();
  const { packShareService: svc } = await import("./packShareService");
  svc.setLocalIdentity(pk);
  svc.setDataProvider(async () => null);
  svc.setFileStore(makePackFileStore(deps));
  svc.setOfferFilter((adv) => matchFileOffer([MAP], adv) !== null);
  const events: PackShareEvent[] = [];
  svc.subscribe((e) => events.push(e));
  return { svc, events };
}

interface Frame { from: string; action: string; sessionId: string; data: Record<string, unknown> }
const env = (f: Frame): P2PEnvelope =>
  ({ type: "pack_share", from: f.from, payload: { action: f.action, sessionId: f.sessionId, data: f.data } }) as unknown as P2PEnvelope;

/** Cable entre los dos; `drop` decide qué se pierde y `alter` qué se cambia. */
function wire(a: Service, b: Service, opt: { drop?: (f: Frame) => boolean; alter?: (f: Frame) => Frame } = {}) {
  const log: Frame[] = [];
  const link = (from: string, to: Service) =>
    async (_peer: string, action: string, sessionId: string, data: Record<string, unknown>) => {
      const f = { from, action, sessionId, data };
      log.push(f);
      if (opt.drop?.(f)) return;
      setTimeout(() => void to.handleEnvelope(env(opt.alter ? opt.alter(f) : f)), 1);
    };
  a.setSendFunction(link(A, b));
  b.setSendFunction(link(B, a));
  return log;
}

/** Avanza el reloj dejando que el disco (de verdad) y las promesas terminen. */
async function run(ms: number) {
  for (let t = 0; t < ms; t += 50) await vi.advanceTimersByTimeAsync(50);
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "nido-files-"));
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  fs.rmSync(root, { recursive: true, force: true });
});

async function pair(opt: Parameters<typeof wire>[2] = {}, over: Partial<PackFileDeps> = {}) {
  const pa = phone("a");
  const pb = phone("b", over);
  fs.writeFileSync(pa.installed, BYTES);
  const a = await service(A, pa.deps);
  const b = await service(B, pb.deps);
  const log = wire(a.svc, b.svc, opt);
  const id = (await a.svc.offerPack(MAP.id, B)) as string;
  await run(50);
  return { pa, pb, a, b, log, id };
}

describe("mapas entre teléfonos", () => {
  it("llega idéntico, se instala y ninguno guarda el mapa en memoria", async () => {
    const { a, b, pb, id, log } = await pair();
    expect(b.svc.listTransfers()[0]).toMatchObject({ state: "offered", packName: MAP.label, sizeBytes: MAP.sizeBytes });
    expect(await b.svc.acceptOffer(id)).toBe(true);
    expect(a.svc._getSendSession(id)?.chunks).toHaveLength(0);
    await run(2000);
    expect(fs.readFileSync(pb.installed).equals(BYTES)).toBe(true);
    expect(fs.existsSync(pb.part)).toBe(false);
    expect(b.events.at(-1)?.type).toBe("transfer_complete");
    expect(a.svc.listTransfers()[0].state).toBe("complete");
    expect(log.filter((f) => f.action === "CHUNK")).toHaveLength(6);
  });

  it("un trozo o un acuse perdido no la deja parada", async () => {
    const lost = new Set(["CHUNK:2", "CHUNK_ACK:3"]);
    const { b, pb, id } = await pair({
      drop: (f) => lost.delete(`${f.action}:${(f.data.chunk as { index: number } | undefined)?.index ?? f.data.index}`),
    });
    await b.svc.acceptOffer(id);
    await run(100_000);
    expect(lost.size).toBe(0);
    expect(fs.readFileSync(pb.installed).equals(BYTES)).toBe(true);
  });

  it("cerrar la app a mitad: la nueva oferta sigue desde el último trozo entero", async () => {
    let cut = false;
    const first = await pair({ drop: (f) => (cut ||= f.action === "CHUNK" && (f.data.chunk as { index: number }).index === 3) });
    await first.b.svc.acceptOffer(first.id);
    await run(1000);
    expect(fs.statSync(first.pb.part).size).toBe(FILE_CHUNK_BYTES * 3);
    // La app murió escribiendo: queda un trozo a medias con basura.
    fs.appendFileSync(first.pb.part, randomBytes(777));
    const b2 = await service(B, first.pb.deps);
    const log = wire(first.a.svc, b2.svc);
    const id = (await first.a.svc.offerPack(MAP.id, B)) as string;
    await run(50);
    await b2.svc.acceptOffer(id);
    await run(2000);
    const sent = log.filter((f) => f.action === "CHUNK").map((f) => (f.data.chunk as { index: number }).index);
    expect(sent).toEqual([3, 4, 5]);
    expect(fs.readFileSync(first.pb.installed).equals(BYTES)).toBe(true);
  });

  it("un solo byte alterado: no se instala, se borra y el mapa anterior sigue", async () => {
    const { b, pb, id } = await pair({
      alter: (f) => {
        const c = f.data.chunk as { index: number; data: string } | undefined;
        if (c?.index !== 1) return f;
        return { ...f, data: { chunk: { ...c, data: (c.data[0] === "A" ? "B" : "A") + c.data.slice(1) } } };
      },
    });
    fs.writeFileSync(pb.installed, "mapa anterior");
    await b.svc.acceptOffer(id);
    await run(2000);
    expect(b.events.at(-1)).toMatchObject({ type: "transfer_failed", info: { errorCode: "integrity" } });
    expect(fs.readFileSync(pb.installed, "utf8")).toBe("mapa anterior");
    expect(fs.existsSync(pb.part)).toBe(false);
  });

  it("cancelar a mitad avisa al que envía y libera el espacio", async () => {
    const { a, b, pb, id } = await pair({ drop: (f) => f.action === "CHUNK" && (f.data.chunk as { index: number }).index === 2 });
    await b.svc.acceptOffer(id);
    await run(1000);
    await b.svc.declineOffer(id);
    await run(50);
    expect(a.svc.listTransfers()[0].state).toBe("cancelled");
    expect(fs.existsSync(pb.part)).toBe(false);
  });

  it("un tercero no puede aceptar, confirmar ni meter trozos", async () => {
    const { a, b, pb, id } = await pair({ drop: (f) => f.action === "ACCEPT" });
    await a.svc.handleEnvelope(env({ from: C, action: "ACCEPT", sessionId: id, data: { fromIndex: 6 } }));
    expect(a.svc._getSendSession(id)?.state).toBe("OFFERED");
    await b.svc.acceptOffer(id);
    const chunk = { packId: MAP.id, index: 0, total: 6, data: BYTES.subarray(0, FILE_CHUNK_BYTES).toString("base64"), hash: "" };
    await b.svc.handleEnvelope(env({ from: C, action: "CHUNK", sessionId: id, data: { chunk } }));
    expect(fs.existsSync(pb.part)).toBe(false);
    await a.svc.handleEnvelope(env({ from: B, action: "ACCEPT", sessionId: id, data: { fromIndex: 0 } }));
    await a.svc.handleEnvelope(env({ from: C, action: "CHUNK_ACK", sessionId: id, data: { index: 0 } }));
    expect(a.svc._getSendSession(id)?.file?.next).toBe(0);
  });

  it("un fromIndex absurdo no mueve al emisor", async () => {
    const { a, id } = await pair({ drop: (f) => f.action === "ACCEPT" });
    for (const fromIndex of [-1, 1.5, 7, Number.NaN, "0", undefined]) {
      await a.svc.handleEnvelope(env({ from: B, action: "ACCEPT", sessionId: id, data: { fromIndex } }));
      expect(a.svc._getSendSession(id)?.state).toBe("OFFERED");
    }
  });

  it("sin espacio, ya instalado o disco lleno: lo dice y no se queda colgado", async () => {
    const full = await pair({}, { freeBytes: async () => FREE_SPACE_MARGIN_BYTES });
    expect(await full.b.svc.acceptOffer(full.id)).toBe(false);
    expect(full.b.events.at(-1)).toMatchObject({ info: { errorCode: "no-space" } });
    const same = await pair({}, { isCurrent: async () => true });
    await same.b.svc.acceptOffer(same.id);
    expect(same.b.events.at(-1)).toMatchObject({ info: { errorCode: "already" } });
    const broken = await pair({}, { writeAt: async () => { throw new Error("ENOSPC"); } });
    await broken.b.svc.acceptOffer(broken.id);
    await run(500);
    expect(broken.b.events.at(-1)).toMatchObject({ info: { errorCode: "storage" } });
    expect(broken.a.svc.listTransfers()[0].state).toBe("cancelled");
  });

  it("el emisor no ofrece un mapa cambiado", async () => {
    const pa = phone("a");
    fs.writeFileSync(pa.installed, Buffer.concat([BYTES.subarray(1), Buffer.from([0])]));
    const a = await service(A, pa.deps);
    a.svc.setSendFunction(async () => {});
    expect(await a.svc.offerPack(MAP.id, B)).toBeNull();
  });
});

describe("qué puede viajar como fichero", () => {
  const adv = (over: Partial<PackAdvertisement> = {}): PackAdvertisement => ({
    id: MAP.id, name: "x", description: "", sizeBytes: MAP.sizeBytes, hash: MAP.sha256, chunkCount: 6, senderId: A, transfer: "file", ...over,
  });
  it("solo la entrada exacta del catálogo", () => {
    expect(matchFileOffer([MAP], adv())).toBe(MAP);
    expect(matchFileOffer([MAP], adv({ hash: "0".repeat(64) }))).toBeNull();
    expect(matchFileOffer([MAP], adv({ sizeBytes: MAP.sizeBytes + 1 }))).toBeNull();
    expect(matchFileOffer([MAP], adv({ transfer: undefined }))).toBeNull();
    expect(matchFileOffer([], adv())).toBeNull();
    expect(fileShareable([{ ...MAP, id: "local-x" }], "local-x")).toBeNull();
  });
  it("el tope de 100 MB en memoria sigue para quien no pide el modo fichero", () => {
    const sizeBytes = 200 * 1024 * 1024;
    const chunkCount = Math.ceil((4 * Math.ceil(sizeBytes / 3)) / 65536);
    expect(isValidAdvertisement(adv({ sizeBytes, chunkCount }))).toBe(true);
    expect(isValidAdvertisement(adv({ sizeBytes, chunkCount, transfer: undefined }))).toBe(false);
    expect(isValidAdvertisement(adv({ transfer: "otro" as never }))).toBe(false);
  });
  it("la limpieza borra lo viejo y lo que ya no está en el catálogo", async () => {
    const p = phone("a");
    fs.mkdirSync(p.deps.partsDir, { recursive: true });
    fs.writeFileSync(p.part, "x");
    fs.writeFileSync(`${p.deps.partsDir}otro.part`, "x");
    expect(await sweepStaleParts(p.deps, Date.now())).toBe(1);
    expect(fs.existsSync(p.part)).toBe(true);
    expect(await sweepStaleParts(p.deps, fs.statSync(p.part).mtimeMs + PART_MAX_AGE_MS + 1)).toBe(1);
  });
});
