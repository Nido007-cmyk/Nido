// 0.1.92: borrar la parte descargada de un modelo en rojo (ya no ofrece descargar).
import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("download-wake-lock", () => ({
  acquireDownloadWakeLock: () => true,
  releaseDownloadWakeLock: () => {},
}));

const calls: string[] = [];
const ctl = vi.hoisted(() => ({ pending: null as null | ((e: unknown) => void) }));
vi.mock("../models/ModelManager", () => ({
  ModelManager: class {
    downloadCatalogModel() {
      calls.push("download");
      if (ctl.pending === null) return Promise.resolve();
      return new Promise<void>((_res, rej) => {
        ctl.pending = rej;
      });
    }
    async signalCancelDownload() {
      calls.push("cancel");
    }
    async deletePartialDownload() {
      calls.push("deletePartial");
    }
  },
}));

const records = new Map<string, { status: string }>();
vi.mock("../models/installState", () => ({
  getInstallRecord: async (id: string) => records.get(id) ?? null,
  clearInstallRecord: async (id: string) => {
    calls.push("clearRecord");
    records.delete(id);
  },
}));

import { discardPartialDownload, getDownloadState, resetDownloadState, startDownload } from "./downloadManager";
import { DownloadFailure } from "../models/downloadErrors";

const asset = (id: string) => ({ id, sizeBytes: 100 }) as never;

beforeEach(() => {
  ctl.pending = null;
  resetDownloadState();
  calls.length = 0;
  records.clear();
});

describe("discardPartialDownload", () => {
  it("cancela, borra la parte y limpia el asiento «en pausa»; no arranca otra descarga", async () => {
    records.set("pesado", { status: "paused" });
    await discardPartialDownload(asset("pesado"));
    expect(calls).toEqual(["cancel", "deletePartial", "clearRecord"]);
    expect(records.has("pesado")).toBe(false);
    expect(getDownloadState("pesado")).toBeUndefined();
  });

  it("nunca borra el asiento de un modelo instalado", async () => {
    records.set("instalado", { status: "installed" });
    await discardPartialDownload(asset("instalado"));
    expect(calls).toEqual(["cancel", "deletePartial"]);
    expect(records.get("instalado")?.status).toBe("installed");
  });
});

describe("auditoría 2026-12-15 (MF10): descartar no resucita la descarga", () => {
  it("el intento cancelado que falla como pasajero no deja un reintento automático", async () => {
    vi.useFakeTimers();
    try {
      ctl.pending = () => {};
      const running = startDownload(asset("pausa"));
      await Promise.resolve();
      const rejectStale = ctl.pending!;
      ctl.pending = null;
      const discarding = discardPartialDownload(asset("pausa"));
      rejectStale(
        new DownloadFailure({ code: "cancelled", kind: "transient", canResume: true, assetId: "pausa", bytesReceived: 10, bytesExpected: 100 }),
      );
      await running.catch(() => {});
      await discarding;
      calls.length = 0;
      await vi.advanceTimersByTimeAsync(10 * 60_000);
      expect(calls).not.toContain("download");
      expect(getDownloadState("pausa")).toBeUndefined();
    } finally {
      vi.useRealTimers();
    }
  });
});
