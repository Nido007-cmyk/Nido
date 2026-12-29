/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it, vi } from "vitest";
import { MODEL_CATALOG, type CatalogModel } from "./manifest";
import { parseUsbNote, pendingUsb, planUsb, runUsb, USB_NOTE, USB_SPACE_MARGIN, USB_STATUS, UsbNoSpace, type UsbDeps, type UsbNote, type UsbProgress } from "./usbImport";

const asset = (id: string) => MODEL_CATALOG.find((m) => m.id === id)!;
const name = (id: string) => asset(id).filename.split("/").pop()!;
const LLM = "qwen2.5-0.5b-instruct-q4km";
const E5 = "multilingual-e5-small-q8";
const VITAL = "wiki-vital5-e5";
const MAP = "map-tucson";
const note = (ids: string[], over: Partial<UsbNote> = {}): UsbNote => ({ transfer: "t1", language: "es", model: LLM, files: ids.map(name), from: "computer", ...over });
const pushed = (ids: string[]) => new Map(ids.map((id) => [name(id), asset(id).sizeBytes]));

describe("qué entra por el cable", () => {
  it("solo lo del catálogo firmado, por su nombre y su tamaño; el buscador y los paquetes primero", () => {
    const folder = pushed([LLM, MAP, VITAL, E5]);
    folder.set("mi-modelo.gguf", 10);
    const plan = planUsb(folder, note([LLM, MAP, VITAL, E5], { files: [LLM, MAP, VITAL, E5].map(name).concat("mi-modelo.gguf") }), MODEL_CATALOG, new Set());
    expect(plan.items.map((i) => i.asset.id)).toEqual([E5, VITAL, MAP, LLM]);
    expect(plan.leftOut).toEqual({ "mi-modelo.gguf": "unknown" });
  });

  it("lo que no llegó entero no entra, y lo que ya estaba puesto no se repite", () => {
    const folder = pushed([LLM, E5]);
    folder.set(name(LLM), 5);
    const plan = planUsb(folder, note([LLM, E5, VITAL, MAP]), MODEL_CATALOG, new Set([VITAL, E5]));
    expect(plan.items).toEqual([]);
    expect(plan.leftOut).toEqual({ [name(LLM)]: "size", [name(MAP)]: "missing" });
  });

  it("un fichero de otro envío, que este recado no nombra, no se toca", () => {
    expect(planUsb(pushed([LLM, E5]), note([E5]), MODEL_CATALOG, new Set())).toEqual({ items: [{ asset: asset(E5), name: name(E5) }], leftOut: {} });
  });
});

describe("el recado de la computadora", () => {
  it("lee lo que entiende y no se fía de lo demás", () => {
    expect(parseUsbNote(JSON.stringify({ transfer: "a", language: "pt", model: "x", files: ["f", 3] }))).toEqual({ transfer: "a", language: "pt", model: "x", files: ["f"], from: "computer" });
    expect(parseUsbNote(JSON.stringify({ transfer: "a", language: "fr", files: [] }))).toEqual({ transfer: "a", language: null, model: null, files: [], from: "computer" });
    expect(parseUsbNote(JSON.stringify({ transfer: "a", files: [], from: "phone" }))?.from).toBe("phone");
    for (const bad of [null, "", "{", "null", "[]", '"x"', JSON.stringify({ files: [] }), JSON.stringify({ transfer: "a" })]) expect(parseUsbNote(bad), String(bad)).toBeNull();
  });

  it("un envío que se dejó para luego no vuelve a salir; uno nuevo, sí", async () => {
    const folder = { read: async () => JSON.stringify(note([E5])) } as unknown as UsbDeps["folder"];
    expect(await pendingUsb(folder, null)).not.toBeNull();
    expect(await pendingUsb(folder, "t1")).toBeNull();
    expect(await pendingUsb(folder, "otro")).not.toBeNull();
  });
});

/** Un teléfono de mentira: la carpeta, lo instalado y lo que se va diciendo. */
function phone(ids: string[], over: Partial<UsbDeps> = {}) {
  const files = new Map<string, number>([...pushed(ids), [USB_NOTE, 100]]);
  const installed = new Set<string>();
  const statuses: Array<Record<string, unknown>> = [];
  const calls: string[] = [];
  const deps: UsbDeps = {
    folder: {
      list: async () => [...files].map(([n, size]) => ({ name: n, size })),
      read: async () => null,
      write: async (n, text) => {
        expect(n).toBe(USB_STATUS);
        statuses.push(JSON.parse(text));
      },
      remove: async (n) => files.delete(n),
    },
    catalog: MODEL_CATALOG,
    isInstalled: async (a) => installed.has(a.id),
    install: async (a: CatalogModel, _n, onBytes) => {
      onBytes(a.sizeBytes);
      installed.add(a.id);
      calls.push(a.id);
    },
    freeBytes: async () => 1e12,
    choose: async (n) => void calls.push(`idioma ${n.language}, modelo ${n.model}`),
    index: async () => void calls.push("biblioteca"),
    ...over,
  };
  return { deps, files, installed, statuses, calls };
}

describe("ponerlo todo en su sitio", () => {
  it("copia, elige el idioma y el modelo, prepara la biblioteca y lo cuenta a la computadora", async () => {
    const p = phone([LLM, E5]);
    const seen: UsbProgress[] = [];
    const r = await runUsb(note([LLM, E5]), p.deps, (x) => seen.push(x));
    expect(p.calls).toEqual([E5, LLM, `idioma es, modelo ${LLM}`, "biblioteca"]);
    expect(r.installed.map((a) => a.id)).toEqual([E5, LLM]);
    expect([...p.files]).toEqual([]);
    const total = asset(E5).sizeBytes + asset(LLM).sizeBytes;
    expect(seen.at(-1)).toEqual({ state: "done", asset: null, done: total, total });
    expect(seen.map((s) => s.done)).toEqual([...seen.map((s) => s.done)].sort((a, b) => a - b));
    expect(p.statuses.every((s) => s.transfer === "t1")).toBe(true);
    expect(p.statuses.map((s) => s.state)).toEqual(["copying", "copying", "copying", "copying", "indexing", "done"]);
  });

  it("uno dañado se borra y se dice; los demás entran", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const p = phone([LLM, E5]);
    const ok = p.deps.install;
    p.deps.install = async (a, n, b) => (a.id === E5 ? Promise.reject(new Error("e5 does not match its SHA-256")) : ok(a, n, b));
    const r = await runUsb(note([LLM, E5]), p.deps, () => {});
    expect(r).toEqual({ installed: [asset(LLM)], leftOut: { [name(E5)]: "damaged" } });
    expect(p.files.size).toBe(0);
    expect(p.statuses.at(-1)).toMatchObject({ state: "done", leftOut: { [name(E5)]: "damaged" } });
    warn.mockRestore();
  });

  it("sin sitio no toca nada, dice cuánto falta y el envío espera", async () => {
    const p = phone([LLM, E5], { freeBytes: async () => asset(LLM).sizeBytes });
    await expect(runUsb(note([LLM, E5]), p.deps, () => {})).rejects.toBeInstanceOf(UsbNoSpace);
    expect(p.statuses).toEqual([{ transfer: "t1", state: "failed", reason: "space", needed: asset(LLM).sizeBytes + USB_SPACE_MARGIN }]);
    expect(p.files.has(USB_NOTE) && p.files.has(name(LLM))).toBe(true);
    expect(p.calls).toEqual([]);
  });

  it("si el teléfono se apagó a mitad, al volver sigue: lo ya puesto no se copia otra vez", async () => {
    const p = phone([LLM]); // el buscador entró en el intento anterior y su copia ya no está
    p.installed.add(E5);
    const r = await runUsb(note([LLM, E5]), p.deps, () => {});
    expect(p.calls).toEqual([LLM, `idioma es, modelo ${LLM}`, "biblioteca"]);
    expect(r.leftOut).toEqual({});
    expect(new Set(r.installed.map((a) => a.id))).toEqual(new Set([E5, LLM]));
  });

  it("si algo falla después de copiar, el recado se queda para el próximo arranque", async () => {
    const p = phone([E5], { index: async () => Promise.reject(new Error("disk I/O error")) });
    await expect(runUsb(note([E5]), p.deps, () => {})).rejects.toThrow("disk I/O error");
    expect(p.files.has(USB_NOTE)).toBe(true);
    expect(p.statuses.at(-1)).toMatchObject({ state: "failed", reason: "disk I/O error" });
  });

  it("que no se pueda escribir el estado no detiene la instalación", async () => {
    const p = phone([E5]);
    p.deps.folder.write = async () => Promise.reject(new Error("EACCES"));
    expect((await runUsb(note([E5]), p.deps, () => {})).installed).toEqual([asset(E5)]);
  });
});
