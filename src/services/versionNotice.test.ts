/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const W = vi.hoisted(() => ({ store: {} as { latest?: { latestAppVersion: string; tag: string }; dismissed?: string }, serves: null as { latestAppVersion: string; tag: string } | null, status: 200, size: 200, throws: false, requests: [] as unknown[][], log: [] as Array<{ kind: string; endpoint: string }>, deleted: [] as string[] }));
vi.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///cache/",
  createDownloadResumable: (...a: unknown[]) => {
    W.requests.push(a);
    return { downloadAsync: async () => { if (W.throws) throw new Error("Unable to resolve host"); return { status: W.status }; }, cancelAsync: async () => {} };
  },
  getInfoAsync: async () => ({ exists: true, size: W.size }),
  readAsStringAsync: async () => "el fichero",
  deleteAsync: async (f: string) => void W.deleted.push(f),
}));
vi.mock("../models/latestVersion", async (original) => ({ ...(await original<typeof import("../models/latestVersion")>()), readLatestVersion: () => W.serves }));
vi.mock("../models/settings", () => ({
  getVersionNotice: async () => ({ latest: W.store.latest ?? null, dismissed: W.store.dismissed ?? null }),
  setVersionNotice: async (p: object) => void Object.assign(W.store, p),
}));
vi.mock("../privacy/networkAudit", async (original) => ({ ...(await original<typeof import("../privacy/networkAudit")>()), networkAudit: { log: (e: { kind: string; endpoint: string }) => W.log.push(e) } }));
vi.mock("../security/backup", () => ({ APP_VERSION: "0.1.164" }));

import { checkLatestVersion, dismissVersionNotice, pendingVersionNotice, subscribeVersionNotice } from "./versionNotice";

const v = (n: string) => ({ latestAppVersion: n, tag: `v${n}-alpha` });
beforeEach(() => Object.assign(W, { store: {}, serves: null, status: 200, size: 200, throws: false, requests: [], log: [], deleted: [] }));

describe("aviso de versión nueva", () => {
  it("sale si la publicada es más nueva, y avisa a la pantalla", async () => {
    const told = vi.fn();
    const off = subscribeVersionNotice(told);
    W.serves = v("0.1.165");
    expect(await checkLatestVersion()).toBe("newer");
    expect(await pendingVersionNotice()).toEqual(v("0.1.165"));
    expect(told).toHaveBeenCalledTimes(1);
    off();
  });
  it("no sale con la versión al día, ni con una más nueva que la publicada", async () => {
    for (const n of ["0.1.164", "0.1.163"]) {
      W.serves = v(n);
      expect(await checkLatestVersion()).toBe("current");
      expect(await pendingVersionNotice()).toBeNull();
    }
  });
  it("sin el campo, sin firma, sin red, con un 404 o un fichero enorme, no se enseña nada", async () => {
    expect(await checkLatestVersion()).toBe("failed");
    W.serves = v("0.1.165");
    for (const over of [{ throws: true }, { throws: false, status: 404 }, { status: 200, size: 5000 }, { size: 0 }]) {
      Object.assign(W, over);
      expect(await checkLatestVersion(), JSON.stringify(over)).toBe("failed");
    }
    expect(await pendingVersionNotice()).toBeNull();
  });
  it("descartada, no se repite para esa versión; vuelve con otra más nueva", async () => {
    W.serves = v("0.1.165");
    await checkLatestVersion();
    await dismissVersionNotice("0.1.165");
    await checkLatestVersion();
    expect(await pendingVersionNotice()).toBeNull();
    W.serves = v("0.1.166");
    await checkLatestVersion();
    expect(await pendingVersionNotice()).toEqual(v("0.1.166"));
  });
  it("al actualizar, el aviso guardado desaparece solo", async () => {
    W.store.latest = v("0.1.165");
    expect(await pendingVersionNotice("0.1.165")).toBeNull();
  });
  it("mirar si hay aviso no usa la red, y preguntar no cuenta nada del teléfono", async () => {
    W.store.latest = v("0.1.165");
    await pendingVersionNotice();
    await dismissVersionNotice("0.1.165");
    expect(W.requests).toEqual([]);
    W.serves = v("0.1.165");
    await Promise.all([checkLatestVersion(), checkLatestVersion()]);
    expect(W.requests).toHaveLength(1);
    expect(W.requests[0].slice(0, 3)).toEqual(["https://raw.githubusercontent.com/Nido007-cmyk/Nido/main/latest-version.json", expect.stringMatching(/^file:\/\/\/cache\//), {}]);
  });
  it("queda en el registro de red y no deja el fichero", async () => {
    W.serves = v("0.1.165");
    await checkLatestVersion();
    W.throws = true;
    await checkLatestVersion();
    expect(W.log.map((e) => e.kind)).toEqual(["download_start", "download_complete", "download_start", "download_failed"]);
    expect(W.log[0].endpoint).toBe("raw.githubusercontent.com/Nido007-cmyk/Nido/main/latest-version.json");
    expect(W.deleted).toHaveLength(2);
  });
});
