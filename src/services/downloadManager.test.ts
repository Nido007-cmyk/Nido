/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const acquireMock = vi.fn(() => true);
const releaseMock = vi.fn();
vi.mock("download-wake-lock", () => ({
  acquireDownloadWakeLock: () => acquireMock(),
  releaseDownloadWakeLock: () => releaseMock(),
}));

type Deferred = { resolve: () => void; reject: (e: unknown) => void };
const pending = new Map<string, Deferred>();
const progressCallbacks = new Map<string, (p: any) => void>();
const downloadMock = vi.fn(
  (asset: { id: string }, onProgress?: (p: any) => void) =>
    new Promise<void>((resolve, reject) => {
      if (onProgress) progressCallbacks.set(asset.id, onProgress);
      pending.set(asset.id, { resolve, reject });
    })
);
const signalCancelMock = vi.fn(async (asset: { id: string }) => {
  pending.get(asset.id)?.reject(new Error("Download paused"));
});
const deleteModelMock = vi.fn(async (_asset: { id: string }) => {});

vi.mock("../models/ModelManager", () => ({
  ModelManager: class {
    downloadCatalogModel(asset: any, onProgress?: (p: any) => void) {
      return downloadMock(asset, onProgress);
    }
    signalCancelDownload(asset: any) {
      return signalCancelMock(asset);
    }
    deleteModel(asset: any) {
      return deleteModelMock(asset);
    }
    async deletePartialDownload() {}
  },
}));

import { deleteDownloadedModel, discardPartialDownload, getDownloadState, resetDownloadState, restartDownload, startDownload } from "./downloadManager";
// downloadErrors.ts is pure (no native imports), so a static import is safe
// in tests — unlike the i18n chain, which must stay lazy (see notifications.ts).
import { DownloadFailure } from "../models/downloadErrors";

const asset = (id: string) => ({ id, sizeBytes: 100 }) as any;
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  resetDownloadState();
  pending.clear();
  progressCallbacks.clear();
  acquireMock.mockClear();
  releaseMock.mockClear();
  downloadMock.mockClear();
});

describe("download wake lock", () => {
  it("is acquired when a download starts, and released when it succeeds", async () => {
    const p = startDownload(asset("a"));
    expect(acquireMock).toHaveBeenCalledTimes(1);
    expect(releaseMock).not.toHaveBeenCalled();
    pending.get("a")!.resolve();
    await p;
    expect(releaseMock).toHaveBeenCalledTimes(1);
    expect(getDownloadState("a")?.error).toBeNull();
  });

  it("is released when the download fails", async () => {
    const p = startDownload(asset("a"));
    pending.get("a")!.reject(new Error("failed verification — got 0 bytes"));
    await p;
    expect(releaseMock).toHaveBeenCalledTimes(1);
    expect(getDownloadState("a")?.error).toMatch(/verification/);
  });

  it("is released on an unexpected exception inside the download", async () => {
    downloadMock.mockImplementationOnce(async () => {
      throw new TypeError("boom");
    });
    await startDownload(asset("a"));
    expect(acquireMock).toHaveBeenCalledTimes(1);
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it("is released when a download is cancelled, and re-acquired for its restart", async () => {
    const first = startDownload(asset("a"));
    const restart = restartDownload(asset("a"));
    await first;
    await settle();
    expect(releaseMock).toHaveBeenCalledTimes(1);
    expect(acquireMock).toHaveBeenCalledTimes(2);
    pending.get("a")!.resolve();
    await restart;
    expect(releaseMock).toHaveBeenCalledTimes(2);
  });

  it("does not take a second lock when the same download is started twice", async () => {
    const p1 = startDownload(asset("a"));
    const p2 = startDownload(asset("a"));
    expect(p2).toBe(p1);
    expect(acquireMock).toHaveBeenCalledTimes(1);
    pending.get("a")!.resolve();
    await p1;
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it("shares one lock between concurrent downloads, released after the last one", async () => {
    const a = startDownload(asset("a"));
    const b = startDownload(asset("b"));
    expect(acquireMock).toHaveBeenCalledTimes(1);
    pending.get("a")!.resolve();
    await a;
    expect(releaseMock).not.toHaveBeenCalled();
    pending.get("b")!.reject(new Error("network"));
    await b;
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it("never lets a wake lock error break the download", async () => {
    acquireMock.mockImplementationOnce(() => {
      throw new Error("no permission");
    });
    const p = startDownload(asset("a"));
    pending.get("a")!.resolve();
    await expect(p).resolves.toBeUndefined();
    expect(getDownloadState("a")?.progress).toBe(1);
  });
});

describe("honest download failures", () => {
  // Meta #3: transient failures now auto-retry (bounded) before surfacing.
  // These tests exhaust the retry chain with fake timers, then assert the
  // final error is still honest.
  it("surfaces a DownloadFailure with its code, canResume flag, and honest byte count", async () => {
    vi.useFakeTimers();
    try {
      downloadMock.mockImplementation(async () => {
        throw new DownloadFailure({
          code: "interrupted",
          kind: "transient",
          canResume: false, // partial was deleted — retry restarts at zero
          assetId: "a",
          bytesReceived: 1234567,
          bytesExpected: 100,
        });
      });
      startDownload(asset("a"));
      for (let i = 0; i < 4; i++) {
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(120_000);
      }
      await vi.advanceTimersByTimeAsync(0);
      const s = getDownloadState("a");
      expect(s?.errorCode).toBe("interrupted");
      expect(s?.canResume).toBe(false);
      expect(s?.bytesWritten).toBe(1234567);
      expect(s?.bytesExpected).toBe(100);
      // User message is English (i18n unavailable in tests → EN fallback)
      // and must say the retry starts from the beginning, never "resume".
      expect(s?.error).toMatch(/starts from the beginning/i);
      expect(s?.error).not.toMatch(/resume/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks a stalled failure as resumable", async () => {
    vi.useFakeTimers();
    try {
      downloadMock.mockImplementation(async () => {
        throw new DownloadFailure({
          code: "stalled",
          kind: "transient",
          canResume: true, // partial + resume token kept
          assetId: "a",
          bytesReceived: 50,
          bytesExpected: 100,
          extraVars: { seconds: 60 },
        });
      });
      startDownload(asset("a"));
      for (let i = 0; i < 4; i++) {
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(120_000);
      }
      await vi.advanceTimersByTimeAsync(0);
      const s = getDownloadState("a");
      expect(s?.errorCode).toBe("stalled");
      expect(s?.canResume).toBe(true);
      expect(s?.bytesWritten).toBe(50);
      expect(s?.error).toMatch(/resumes where it stopped/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps plain Error messages untouched (non-taxonomy path)", async () => {
    downloadMock.mockImplementationOnce(async () => {
      throw new Error("custom boom");
    });
    await startDownload(asset("a"));
    const s = getDownloadState("a");
    expect(s?.error).toBe("custom boom");
    expect(s?.errorCode).toBeUndefined();
    expect(s?.canResume).toBe(false);
  });
});

describe("automatic retry with backoff (Meta #3)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const transient = (id: string) =>
    new DownloadFailure({
      code: "stalled",
      kind: "transient",
      canResume: true,
      assetId: id,
      bytesReceived: 10,
      bytesExpected: 100,
      extraVars: { seconds: 60 },
    });
  const permanent = (id: string) =>
    new DownloadFailure({
      code: "checksumMismatch",
      kind: "permanent",
      canResume: false,
      assetId: id,
      bytesReceived: 100,
      bytesExpected: 100,
    });

  it("retries a transient failure automatically with backoff, then succeeds", async () => {
    downloadMock
      .mockImplementationOnce(async () => {
        throw transient("a");
      })
      .mockImplementationOnce(async () => {});
    const p = startDownload(asset("a"));
    await vi.advanceTimersByTimeAsync(0);
    // First failure -> waiting for auto-retry, not a final error.
    let s = getDownloadState("a");
    expect(s?.autoRetrying).toBe(true);
    expect(s?.retryAttempt).toBe(1);
    expect(s?.error).toBeNull();
    expect(s?.nextRetryInSeconds).toBeGreaterThan(0);
    // Fire the retry timer -> second attempt succeeds.
    await vi.advanceTimersByTimeAsync(60_000);
    await p.catch(() => {});
    await vi.advanceTimersByTimeAsync(0);
    s = getDownloadState("a");
    expect(s?.autoRetrying).toBe(false);
    expect(s?.error).toBeNull();
    expect(downloadMock).toHaveBeenCalledTimes(2);
  });

  it("gives up after MAX_AUTO_RETRIES and surfaces the final error", async () => {
    downloadMock.mockImplementation(async () => {
      throw transient("a");
    });
    startDownload(asset("a"));
    // Exhaust all retries: each cycle needs the failure + the backoff wait.
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(120_000);
    }
    await vi.advanceTimersByTimeAsync(0);
    const s = getDownloadState("a");
    expect(s?.autoRetrying).toBe(false);
    expect(s?.errorCode).toBe("stalled");
    expect(s?.error).toMatch(/resumes where it stopped/i);
    // 1 initial + 3 auto-retries, never more.
    expect(downloadMock).toHaveBeenCalledTimes(4);
  });

  it("never auto-retries permanent failures", async () => {
    downloadMock.mockImplementationOnce(async () => {
      throw permanent("a");
    });
    await startDownload(asset("a"));
    await vi.advanceTimersByTimeAsync(120_000);
    const s = getDownloadState("a");
    expect(s?.autoRetrying).toBe(false);
    expect(s?.errorCode).toBe("checksumMismatch");
    expect(downloadMock).toHaveBeenCalledTimes(1);
  });

  it("a manual startDownload resets the retry chain", async () => {
    downloadMock.mockImplementation(async () => {
      throw transient("a");
    });
    startDownload(asset("a"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getDownloadState("a")?.retryAttempt).toBe(1);
    // User taps retry manually: counter resets, next failure is attempt 1 again.
    startDownload(asset("a"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getDownloadState("a")?.retryAttempt).toBe(1);
    expect(downloadMock).toHaveBeenCalledTimes(2);
  });

  it("retryDelayMs grows exponentially with jitter bounds", async () => {
    const { retryDelayMs } = await import("./downloadManager");
    const d1 = retryDelayMs(1);
    const d2 = retryDelayMs(2);
    const d3 = retryDelayMs(3);
    // base 2000 * 4^(n-1), ±25% jitter
    expect(d1).toBeGreaterThanOrEqual(1500);
    expect(d1).toBeLessThanOrEqual(2500);
    expect(d2).toBeGreaterThanOrEqual(6000);
    expect(d2).toBeLessThanOrEqual(10000);
    expect(d3).toBeGreaterThanOrEqual(24000);
    expect(d3).toBeLessThanOrEqual(40000);
  });
});

describe("downloadUntilSettled — waits through automatic retries", () => {
  const transient = () =>
    new DownloadFailure({
      code: "interrupted",
      kind: "transient",
      canResume: false,
      assetId: "a",
      bytesReceived: 1,
      bytesExpected: 100,
    });

  it("a transient failure followed by success resolves null only after the retry finished", async () => {
    vi.useFakeTimers();
    try {
      const { downloadUntilSettled } = await import("./downloadManager");
      let calls = 0;
      downloadMock.mockImplementation(async () => {
        calls += 1;
        if (calls === 1) throw transient();
      });
      let result: string | null | undefined;
      void downloadUntilSettled(asset("a")).then((r) => (result = r));
      await vi.advanceTimersByTimeAsync(0);
      // First attempt failed, retry scheduled: NOT settled yet.
      expect(result).toBeUndefined();
      expect(getDownloadState("a")?.autoRetrying).toBe(true);
      await vi.advanceTimersByTimeAsync(120_000);
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toBe(2);
      expect(result).toBeNull();
    } finally {
      downloadMock.mockReset();
      downloadMock.mockImplementation(
        (a: { id: string }) => new Promise<void>((resolve, reject) => pending.set(a.id, { resolve, reject }))
      );
      vi.useRealTimers();
    }
  });

  it("retries exhausted → resolves with the final error", async () => {
    vi.useFakeTimers();
    try {
      const { downloadUntilSettled } = await import("./downloadManager");
      downloadMock.mockImplementation(async () => {
        throw transient();
      });
      let result: string | null | undefined;
      void downloadUntilSettled(asset("a")).then((r) => (result = r));
      for (let i = 0; i < 5; i++) {
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(120_000);
      }
      await vi.advanceTimersByTimeAsync(0);
      expect(typeof result).toBe("string");
      expect(result).toMatch(/starts from the beginning/i);
    } finally {
      downloadMock.mockReset();
      downloadMock.mockImplementation(
        (a: { id: string }) => new Promise<void>((resolve, reject) => pending.set(a.id, { resolve, reject }))
      );
      vi.useRealTimers();
    }
  });

  it("plain success resolves null after the attempt is no longer in flight", async () => {
    const { downloadUntilSettled, isDownloading } = await import("./downloadManager");
    const p = downloadUntilSettled(asset("b"));
    pending.get("b")!.resolve();
    expect(await p).toBeNull();
    expect(isDownloading("b")).toBe(false);
  });
});

describe("wake lock across the auto-retry chain (D-09)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const transient = (id: string) =>
    new DownloadFailure({
      code: "stalled",
      kind: "transient",
      canResume: true,
      assetId: id,
      bytesReceived: 10,
      bytesExpected: 100,
      extraVars: { seconds: 60 },
    });

  it("the lock is held during the backoff wait and released exactly once, when the chain ends", async () => {
    downloadMock
      .mockImplementationOnce(async () => {
        throw transient("a");
      })
      .mockImplementationOnce(async () => {
        throw transient("a");
      });
    startDownload(asset("a"));
    await vi.advanceTimersByTimeAsync(0); // attempt 1 fails; retry scheduled
    expect(getDownloadState("a")?.autoRetrying).toBe(true);
    expect(acquireMock).toHaveBeenCalledTimes(1);
    // D-09: the old per-attempt hold was released in that attempt's
    // finally, so during the backoff the count hit 0 and the
    // keep-alive service stopped — the chain must hold it through
    // the wait.
    expect(releaseMock).not.toHaveBeenCalled();
    // Past the first backoff (≤2.5 s) but well inside the second
    // (≥6 s): attempt 2 has run and failed, retry 2 is pending.
    await vi.advanceTimersByTimeAsync(3_000);
    await vi.advanceTimersByTimeAsync(0);
    expect(getDownloadState("a")?.autoRetrying).toBe(true);
    expect(releaseMock).not.toHaveBeenCalled();
    expect(acquireMock).toHaveBeenCalledTimes(1); // never dropped, never re-taken
    await vi.advanceTimersByTimeAsync(12_000); // attempt 3 starts (deferred)
    await vi.advanceTimersByTimeAsync(0);
    expect(pending.has("a")).toBe(true);
    pending.get("a")!.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(releaseMock).toHaveBeenCalledTimes(1); // exactly once, at the end
    expect(getDownloadState("a")?.progress).toBe(1);
  });

  it("exhausting the retries releases the lock together with the final failure", async () => {
    downloadMock.mockImplementation(async () => {
      throw transient("a");
    });
    startDownload(asset("a"));
    for (let i = 0; i < 4; i++) {
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(120_000);
    }
    await vi.advanceTimersByTimeAsync(0);
    expect(getDownloadState("a")?.errorCode).toBe("stalled");
    expect(releaseMock).toHaveBeenCalledTimes(1);
  });

  it("discarding a download mid-backoff releases the chain's lock and the retry never fires", async () => {
    downloadMock.mockImplementationOnce(async () => {
      throw transient("a");
    });
    startDownload(asset("a"));
    await vi.advanceTimersByTimeAsync(0);
    expect(getDownloadState("a")?.autoRetrying).toBe(true);
    expect(releaseMock).not.toHaveBeenCalled();
    await discardPartialDownload(asset("a"));
    expect(releaseMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(downloadMock).toHaveBeenCalledTimes(1);
  });
});

describe("download phase (D-14)", () => {
  beforeEach(() => {
    // Earlier suites reset/re-implement downloadMock for their own
    // scenarios; this block needs the progress-capturing form.
    downloadMock.mockImplementation(
      (a: { id: string }, cb?: (p: any) => void) =>
        new Promise<void>((resolve, reject) => {
          if (cb) progressCallbacks.set(a.id, cb);
          pending.set(a.id, { resolve, reject });
        })
    );
  });

  it("marks network progress with the downloading phase", async () => {
    const p = startDownload(asset("a"));
    progressCallbacks.get("a")!({ totalBytesWritten: 40, totalBytesExpectedToWrite: 100 });
    const s = getDownloadState("a")!;
    expect(s.phase).toBe("downloading");
    expect(s.bytesWritten).toBe(40);
    expect(s.progress).toBeCloseTo(0.4);
    pending.get("a")!.resolve();
    await p;
  });

  it("keeps the completed byte count during verification and carries verifyProgress", async () => {
    const p = startDownload(asset("a"));
    const cb = progressCallbacks.get("a")!;
    cb({ totalBytesWritten: 100, totalBytesExpectedToWrite: 100 });
    cb({ totalBytesWritten: 25, totalBytesExpectedToWrite: 100, phase: "verifying" });
    const s = getDownloadState("a")!;
    expect(s.phase).toBe("verifying");
    // Hashed bytes are not downloaded bytes: the count must not restart.
    expect(s.bytesWritten).toBe(100);
    expect(s.progress).toBe(1);
    expect(s.verifyProgress).toBeCloseTo(0.25);
    expect(s.speedBytesPerSec).toBe(0);
    pending.get("a")!.resolve();
    await p;
  });

  it("verification as the first event (staged file) does not report hashed bytes as downloaded", async () => {
    const p = startDownload(asset("a"));
    progressCallbacks.get("a")!({ totalBytesWritten: 10, totalBytesExpectedToWrite: 100, phase: "verifying" });
    const s = getDownloadState("a")!;
    expect(s.phase).toBe("verifying");
    expect(s.bytesWritten).toBe(100);
    expect(s.verifyProgress).toBeCloseTo(0.1);
    pending.get("a")!.resolve();
    await p;
  });
});

describe("deleteDownloadedModel (D-08)", () => {
  beforeEach(() => {
    deleteModelMock.mockClear();
    signalCancelMock.mockClear();
    downloadMock.mockImplementation(
      (a: { id: string }) =>
        new Promise<void>((resolve, reject) => {
          pending.set(a.id, { resolve, reject });
        })
    );
  });

  it("cancels an in-flight download, waits for it, then deletes the model and its state", async () => {
    const p = startDownload(asset("a"));
    await deleteDownloadedModel(asset("a"));
    await p.catch(() => {});
    expect(signalCancelMock).toHaveBeenCalledTimes(1);
    expect(deleteModelMock).toHaveBeenCalledTimes(1);
    expect(deleteModelMock.mock.calls[0][0].id).toBe("a");
    expect(getDownloadState("a")).toBeUndefined();
  });

  it("deletes an idle model and leaves no download state", async () => {
    await deleteDownloadedModel(asset("b"));
    expect(deleteModelMock).toHaveBeenCalledTimes(1);
    expect(getDownloadState("b")).toBeUndefined();
  });

  it("a transient failure's auto-retry does not resurrect a deleted download", async () => {
    vi.useFakeTimers();
    try {
      const { downloadUntilSettled } = await import("./downloadManager");
      downloadMock.mockImplementation(async () => {
        throw new DownloadFailure({
          code: "network",
          kind: "transient",
          canResume: true,
          bytesReceived: 10,
          message: "boom",
        } as any);
      });
      const settled = downloadUntilSettled(asset("c"));
      await vi.advanceTimersByTimeAsync(0);
      // The first attempt failed and an auto-retry is counting down.
      expect(getDownloadState("c")?.autoRetrying).toBe(true);
      await deleteDownloadedModel(asset("c"));
      expect(deleteModelMock).toHaveBeenCalledTimes(1);
      const callsAfterDelete = downloadMock.mock.calls.length;
      await vi.advanceTimersByTimeAsync(120_000);
      expect(downloadMock.mock.calls.length).toBe(callsAfterDelete);
      expect(getDownloadState("c")).toBeUndefined();
      await settled.catch(() => {});
    } finally {
      vi.useRealTimers();
    }
  });
});
