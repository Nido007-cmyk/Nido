/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  files: new Map<string, string>(),
  served: [] as unknown[][],
  stopped: 0,
  installed: new Set<string>(),
  index: "",
  fail: null as string | null,
  failOn: "",
  asked: [] as unknown[][],
  log: [] as string[],
  starting: undefined as Promise<void> | undefined,
}));
const err = (code: string) => Object.assign(new Error(code), { code });
vi.mock("expo-file-system/legacy", () => ({ getFreeDiskStorageAsync: async () => 9e9, documentDirectory: "file:///doc/" }));
vi.mock("../../modules/bundled-assets/usbImport", () => ({
  usbFolder: {
    uri: async () => "file:///ext/usb-import",
    list: async () => [...h.files].map(([name, t]) => ({ name, size: t.length })),
    read: async (n: string) => h.files.get(n) ?? null,
    write: async (n: string, t: string) => (h.files.set(n, t), true),
    remove: async (n: string) => h.files.delete(n),
  },
}));
vi.mock("../../modules/nido-p2p/src/handoff", () => ({
  handoffNative: {
    appSize: () => 100,
    openHotspot: async () => {
      if (h.fail) throw err(h.fail);
      await h.starting;
      return { name: "AndroidShare_1", password: "abcd1234", address: "192.168.49.1" };
    },
    wifiAddress: async () => null,
    serve: async (...a: unknown[]) => (h.served.push(a), 8765),
    stop: async () => void h.stopped++,
    find: async (a: string | null) => {
      if (h.fail) throw err(h.fail);
      return { address: a ?? "192.168.49.1", port: 8765, index: h.index };
    },
    receive: async (...a: unknown[]) => {
      h.asked.push(a);
      if (a[2] === h.failOn) throw err(h.fail!);
      h.files.set(a[2] as string, "x");
      return true;
    },
    stopReceiving: () => undefined,
    addListener: () => ({ remove: () => undefined }),
  },
}));
vi.mock("./ModelManager", async () => {
  const { MODEL_CATALOG } = await import("./manifest");
  return { ModelManager: class { statusAll = async () => MODEL_CATALOG.map((asset) => ({ asset, present: h.installed.has(asset.id) })); } };
});
vi.mock("./modelTrust", () => ({ assetPath: (a: { filename: string }) => `file:///doc/${a.filename}` }));
vi.mock("../privacy/networkAudit", () => ({ networkAudit: { log: (e: { kind: string; endpoint: string }) => h.log.push(`${e.kind} ${e.endpoint}`) } }));

import { buildIndex } from "./handoff";
import { findGiver, forgetOldHandoff, HANDOFF_MARK, receive, startGiving, stopGiving, whatToGive } from "./handoffSession";
import { MODEL_CATALOG } from "./manifest";
import { parseUsbNote, USB_NOTE } from "./usbImport";

const LIGHT = "qwen2.5-0.5b-instruct-q4km";
const E5 = "multilingual-e5-small-q8";
const asset = (id: string) => MODEL_CATALOG.find((m) => m.id === id)!;
const name = (id: string) => asset(id).filename.split("/").pop()!;
const text = { title: "", intro: "", download: "", noApp: "", steps: [], trouble: "" };

beforeEach(() => {
  h.files.clear();
  h.served = [];
  h.stopped = 0;
  h.installed = new Set([LIGHT, E5]);
  h.fail = null;
  h.failOn = "";
  h.asked = [];
  h.log = [];
  h.index = JSON.stringify(buildIndex("1", 0, [asset(LIGHT), asset(E5)]));
});

describe("dar", () => {
  it("solo se sirve la app y lo instalado del catálogo, en la red que se creó, y queda en el registro de red", async () => {
    const offering = await startGiving(await whatToGive(), true, { es: text });
    expect(offering.url).toBe("http://192.168.49.1:8765/");
    const [address, , , files, app] = h.served[0]!;
    expect(address).toBe("192.168.49.1");
    expect(Object.keys(files as object).sort()).toEqual([name(LIGHT), name(E5)].sort());
    expect(app).toMatch(/^NIDO-.*\.apk$/);
    expect(h.log).toEqual(["lan_connect 192.168.49.1:8765 (entrante)"]);
  });

  it("dice por qué no se pudo, y no deja la red encendida", async () => {
    h.fail = "location-off";
    await expect(startGiving(await whatToGive(), true, { es: text })).rejects.toMatchObject({ why: "location-off" });
    h.fail = "E_RARO";
    await expect(startGiving(await whatToGive(), true, { es: text })).rejects.toMatchObject({ why: "failed" });
    h.fail = null;
    await expect(startGiving(await whatToGive(), false, { es: text })).rejects.toMatchObject({ why: "no-wifi" });
    expect(h.stopped).toBe(3);
    expect(h.served).toEqual([]);
  });
});

describe("recibir", () => {
  it("lo que llega queda con su recado, para que NIDO lo compruebe como lo del cable", async () => {
    h.installed = new Set();
    const found = await findGiver(null);
    expect(found.hasLlm).toBe(false);
    await receive(found, found.assets, LIGHT, () => undefined);
    // El tamaño que se pide es el del catálogo de aquí.
    expect(h.asked[0]).toEqual(["192.168.49.1", 8765, name(LIGHT), asset(LIGHT).sizeBytes, "file:///ext/usb-import"]);
    expect(parseUsbNote(h.files.get(USB_NOTE)!)).toMatchObject({ files: [name(LIGHT), name(E5)], model: LIGHT, language: null, from: "phone" });
    expect(h.files.has(HANDOFF_MARK)).toBe(false);
  });

  it("si se corta no hay recado, y lo que llegó se queda para seguir", async () => {
    h.installed = new Set();
    const found = await findGiver(null);
    h.fail = "cut";
    h.failOn = name(E5);
    await expect(receive(found, found.assets, LIGHT, () => undefined)).rejects.toMatchObject({ why: "cut" });
    expect(h.files.has(USB_NOTE)).toBe(false);
    expect(h.files.has(name(LIGHT))).toBe(true);
    // Un día después nadie lo siguió: no se queda ocupando sitio.
    await forgetOldHandoff(Date.now() + 60_000);
    expect(h.files.has(name(LIGHT))).toBe(true);
    await forgetOldHandoff(Date.now() + 25 * 60 * 60 * 1000);
    expect([...h.files.keys()]).toEqual([]);
  });

  it("quien contesta otra cosa no es un NIDO", async () => {
    h.index = "<html>router</html>";
    await expect(findGiver("192.168.1.1")).rejects.toMatchObject({ why: "not-found" });
    h.fail = "no-wifi";
    await expect(findGiver(null)).rejects.toMatchObject({ why: "no-wifi" });
  });

  it("lo que manda la computadora no se toca", async () => {
    h.files.set(name(LIGHT), "x");
    await forgetOldHandoff(Date.now() + 1e12);
    expect(h.files.has(name(LIGHT))).toBe(true);
  });
});

describe("salir mientras la Wi-Fi enciende", () => {
  it("no sirve nada ni deja un error, y la vuelta siguiente funciona", async () => {
    let on = () => {};
    h.starting = new Promise<void>((r) => (on = r));
    const giving = await whatToGive();
    const first = startGiving(giving, true, { es: text });
    const left = expect(first).rejects.toMatchObject({ why: "stopped" });
    await stopGiving();
    const stopped = h.stopped;
    on();
    await left;
    expect(h.served).toHaveLength(0);
    // Lo que ya apagó la persona no se vuelve a apagar: podría ser de otra vuelta.
    expect(h.stopped).toBe(stopped);
    h.starting = undefined;
    await startGiving(giving, true, { es: text });
    expect(h.served).toHaveLength(1);
  });
});
