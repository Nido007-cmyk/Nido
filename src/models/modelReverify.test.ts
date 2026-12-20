/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Re-verificación rotatoria (mejora de la auditoría 0.1.146): elige el
 * archivo con el re-hash completo más antiguo, solo corre cargando y sin
 * respuesta en curso, y falla cerrado si los bytes ya no son los del
 * catálogo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  records: {} as Record<string, any>,
  digests: {} as Record<string, string | Error>,
  deleted: [] as string[],
  cleared: [] as string[],
  recorded: [] as Array<{ id: string; patch: any }>,
  // VA-01: el mtime pasa a ser una secuencia (antes/después del hash) y
  // el hash gana un gancho que se ejecuta a mitad de recorrido.
  mtimes: [] as number[],
  onHash: null as null | (() => void),
}));

vi.mock("expo-file-system/legacy", () => ({
  deleteAsync: async (p: string) => {
    h.deleted.push(p);
  },
}));
vi.mock("./installState", () => ({
  loadInstallState: async () => ({ records: h.records }),
  clearInstallRecord: async (id: string) => {
    h.cleared.push(id);
  },
  recordInstall: async (id: string, patch: any) => {
    h.recorded.push({ id, patch });
  },
}));
vi.mock("./modelTrust", () => ({
  assetPath: (a: { filename: string }) => `/m/${a.filename}`,
  currentMtimeMs: async () => (h.mtimes.length > 1 ? h.mtimes.shift()! : h.mtimes[0] ?? 4242),
  sameSha: (a?: string | null, b?: string | null) => !!a && !!b && a.toLowerCase() === b.toLowerCase(),
  sha256OfFile: async (p: string) => {
    h.onHash?.();
    const d = h.digests[p];
    if (d instanceof Error) throw d;
    return d;
  },
}));

import { pickNextForReverify, reverifyOneInstalled, REVERIFY_MIN_AGE_MS } from "./modelReverify";

const A = (id: string) => ({ id, filename: `${id}.gguf`, sizeBytes: 10, sha256: `sha-${id}` }) as any;
const catalog = [A("a"), A("b"), A("c")];
const NOW = 10 * REVERIFY_MIN_AGE_MS;
const inst = (id: string, at?: number): any => ({ assetId: id, status: "installed", sizeBytes: 10, sha256: `sha-${id}`, lastFullVerifyAt: at, updatedAt: 0 });

beforeEach(() => {
  h.records = {};
  h.digests = {};
  h.deleted = [];
  h.cleared = [];
  h.recorded = [];
  h.mtimes = [];
  h.onHash = null;
});

describe("pickNextForReverify", () => {
  it("elige el de re-hash más antiguo; los nunca re-hasheados primero", () => {
    const r = { a: inst("a", NOW - 2 * REVERIFY_MIN_AGE_MS), b: inst("b"), c: inst("c", NOW - 3 * REVERIFY_MIN_AGE_MS) };
    expect(pickNextForReverify(catalog, r, NOW)?.id).toBe("b");
  });
  it("no repite uno re-hasheado hace menos de una semana, ni toca los no instalados o de otro catálogo", () => {
    const r: any = {
      a: inst("a", NOW - 1000),
      b: { ...inst("b"), status: "failed" },
      c: { ...inst("c"), sha256: "sha-viejo" },
    };
    expect(pickNextForReverify(catalog, r, NOW)).toBeNull();
  });
});

describe("reverifyOneInstalled", () => {
  const deps = (o: Partial<{ charging: boolean; busy: boolean }> = {}) => ({
    catalog,
    charging: () => o.charging ?? true,
    busy: () => o.busy ?? false,
    now: () => NOW,
  });

  it("sin cargar o con una respuesta en curso, no hace nada", async () => {
    h.records = { a: inst("a") };
    expect(await reverifyOneInstalled(deps({ charging: false }))).toEqual({ kind: "skipped", reason: "not-charging" });
    expect(await reverifyOneInstalled(deps({ busy: true }))).toEqual({ kind: "skipped", reason: "busy" });
    expect(h.recorded).toEqual([]);
  });

  it("bytes buenos: anota la fecha del re-hash completo", async () => {
    h.records = { a: inst("a") };
    h.digests["/m/a.gguf"] = "SHA-A";
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "ok", assetId: "a" });
    expect(h.recorded).toEqual([{ id: "a", patch: expect.objectContaining({ status: "installed", lastFullVerifyAt: NOW, mtimeMs: 4242 }) }]);
  });

  it("bytes dañados: borra el archivo y su registro (falla cerrado)", async () => {
    h.records = { a: inst("a") };
    h.digests["/m/a.gguf"] = "otra-cosa";
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "corrupt", assetId: "a" });
    expect(h.deleted).toEqual(["/m/a.gguf"]);
    expect(h.cleared).toEqual(["a"]);
  });

  it("no se pudo leer: no se borra nada (no es prueba de daño)", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a") };
    h.digests["/m/a.gguf"] = new Error("EIO");
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.deleted).toEqual([]);
    expect(h.cleared).toEqual([]);
  });

  it("VA-01 · sustitución por re-descarga a mitad de hash: el registro cambia y NO se borra el modelo nuevo", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a", NOW - 2 * REVERIFY_MIN_AGE_MS) };
    const nuevo = inst("a"); // la re-descarga escribe su registro: sin lastFullVerifyAt
    h.onHash = () => {
      h.records = { a: nuevo };
    };
    h.digests["/m/a.gguf"] = "otra-cosa";
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.deleted).toEqual([]);
    expect(h.cleared).toEqual([]);
    expect(h.records.a).toBe(nuevo);
  });

  it("D-15 × VA-01 · borrado a mitad de hash: la lectura falla y NO se resucita el registro", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a", NOW - 2 * REVERIFY_MIN_AGE_MS) };
    h.onHash = () => {
      h.records = {}; // la persona borra el modelo mientras se hashea
    };
    h.digests["/m/a.gguf"] = new Error("ENOENT");
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.recorded).toEqual([]);
  });

  it("D-15 × VA-01 · re-descarga a mitad de hash y lectura fallida: no se pisa el registro nuevo", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a", NOW - 2 * REVERIFY_MIN_AGE_MS) };
    const nuevo = inst("a");
    h.onHash = () => {
      h.records = { a: nuevo };
    };
    h.digests["/m/a.gguf"] = new Error("EIO");
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.recorded).toEqual([]);
  });

  it("VA-01 · el mtime cambia a mitad de hash sin tocar el registro: tampoco se borra", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a") };
    h.mtimes = [4242, 9999];
    h.digests["/m/a.gguf"] = "otra-cosa";
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.deleted).toEqual([]);
    expect(h.cleared).toEqual([]);
  });

  it("VA-01 · el registro cambia a mitad de hash y el digest SÍ casa: no se anota sobre el registro nuevo", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a", NOW - 2 * REVERIFY_MIN_AGE_MS) };
    h.onHash = () => {
      h.records = { a: inst("a") };
    };
    h.digests["/m/a.gguf"] = "SHA-A";
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.recorded).toEqual([]);
    expect(h.deleted).toEqual([]);
  });
});

describe("D-15: un fichero ilegible no bloquea la rotación", () => {
  const deps = () => ({ catalog, charging: () => true, busy: () => false, now: () => NOW });

  it("pickNext salta un fichero intentado hace poco aunque su última verificación buena sea vieja", () => {
    const r: any = {
      a: { ...inst("a", NOW - 3 * REVERIFY_MIN_AGE_MS), lastReverifyAttemptAt: NOW - 1000 },
      b: inst("b", NOW - 2 * REVERIFY_MIN_AGE_MS),
    };
    expect(pickNextForReverify(catalog, r, NOW)?.id).toBe("b");
  });

  it("lo ilegible anota el intento sin tocar lastFullVerifyAt, y la rotación avanza al siguiente", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    h.records = { a: inst("a"), b: inst("b", NOW - 2 * REVERIFY_MIN_AGE_MS) };
    h.digests["/m/a.gguf"] = new Error("EIO");
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "unreadable", assetId: "a" });
    expect(h.recorded).toEqual([
      { id: "a", patch: expect.objectContaining({ status: "installed", lastReverifyAttemptAt: NOW }) },
    ]);
    expect(h.recorded[0].patch.lastFullVerifyAt).toBeUndefined();
    // Con el intento aplicado al registro, la siguiente pasada elige b.
    h.records = {
      a: { ...inst("a"), lastReverifyAttemptAt: NOW },
      b: inst("b", NOW - 2 * REVERIFY_MIN_AGE_MS),
    };
    expect(pickNextForReverify(catalog, h.records, NOW)?.id).toBe("b");
  });

  it("el éxito también anota el intento", async () => {
    h.records = { a: inst("a") };
    h.digests["/m/a.gguf"] = "SHA-A";
    expect(await reverifyOneInstalled(deps())).toEqual({ kind: "ok", assetId: "a" });
    expect(h.recorded).toEqual([
      { id: "a", patch: expect.objectContaining({ lastFullVerifyAt: NOW, lastReverifyAttemptAt: NOW }) },
    ]);
  });
});
