/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import {
  DownloadFailure,
  classifyHttpStatus,
  downloadFailureUserMessage,
  formatBytes,
  isSuccessfulDownloadStatus,
} from "./downloadErrors";

const base = {
  assetId: "qwen",
  bytesReceived: 1234567,
  bytesExpected: 2500000000,
};

describe("classifyHttpStatus", () => {
  it("404 → notFound / permanent", () => {
    expect(classifyHttpStatus(404)).toEqual({ code: "notFound", kind: "permanent" });
  });
  it("429 and 5xx → httpError / transient", () => {
    for (const s of [429, 500, 502, 503]) {
      expect(classifyHttpStatus(s)).toEqual({ code: "httpError", kind: "transient" });
    }
  });
  it("408 → httpError / transient", () => {
    expect(classifyHttpStatus(408)).toEqual({ code: "httpError", kind: "transient" });
  });
  it("other 4xx → httpError / permanent", () => {
    for (const s of [400, 401, 403]) {
      expect(classifyHttpStatus(s)).toEqual({ code: "httpError", kind: "permanent" });
    }
  });
  it("416 (Range Not Satisfiable) → httpError / permanent: the server cannot honor the range, so the same resume request cannot succeed", () => {
    expect(classifyHttpStatus(416)).toEqual({ code: "httpError", kind: "permanent" });
  });
});

describe("isSuccessfulDownloadStatus (C/F1)", () => {
  it("200 and 206 are success — 206 must never be classified as a failure", () => {
    expect(isSuccessfulDownloadStatus(200)).toBe(true);
    expect(isSuccessfulDownloadStatus(206)).toBe(true); // honored byte-range resume
  });
  it("every other status is a genuine failure, including other 2xx", () => {
    for (const s of [201, 204, 301, 302, 400, 404, 416, 429, 500, 503]) {
      expect(isSuccessfulDownloadStatus(s)).toBe(false);
    }
  });
});

describe("DownloadFailure honesty contract", () => {
  it("stalled keeps canResume=true (partial file + resume token are kept)", () => {
    const f = new DownloadFailure({
      ...base,
      code: "stalled",
      kind: "transient",
      canResume: true,
      extraVars: { seconds: 60 },
    });
    expect(f.canResume).toBe(true);
    expect(f.kind).toBe("transient");
    expect(f.messageKey()).toBe("downloadErrors.stalled");
  });

  it("interrupted has canResume=false (partial file is deleted, retry restarts at 0)", () => {
    const f = new DownloadFailure({
      ...base,
      code: "interrupted",
      kind: "transient",
      canResume: false,
    });
    expect(f.canResume).toBe(false);
    // …and the user message must SAY it restarts from the beginning.
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/starts from the beginning/i);
    expect(msg).not.toMatch(/resume/i);
  });

  it("stalled user message DOES promise resume (because it really does)", () => {
    const f = new DownloadFailure({
      ...base,
      code: "stalled",
      kind: "transient",
      canResume: true,
      extraVars: { seconds: 60 },
    });
    expect(downloadFailureUserMessage(f)).toMatch(/resumes where it stopped/i);
  });

  it("checksumMismatch is permanent and never resumable", () => {
    const f = new DownloadFailure({
      ...base,
      code: "checksumMismatch",
      kind: "permanent",
      canResume: false,
    });
    expect(f.kind).toBe("permanent");
    expect(f.canResume).toBe(false);
  });

  it("sizeMismatch with MORE bytes than expected says it is another version, not an incomplete file (0.1.58)", () => {
    // Seen on a tablet: NIDO 0.1.57 expected the 23-country NIDO Local (237,568 bytes)
    // and the server already had the 32-country one (253,952 bytes).
    const bigger = new DownloadFailure({ ...base, code: "sizeMismatch", kind: "permanent", canResume: false, bytesReceived: 253952, bytesExpected: 237568 });
    expect(bigger.messageKey()).toBe("downloadErrors.sizeMismatchOtherVersion");
    const msg = downloadFailureUserMessage(bigger);
    expect(msg).toMatch(/different version/i);
    expect(msg).toMatch(/Update NIDO/);
    expect(msg).toContain("248 KiB");
    expect(msg).not.toMatch(/incomplete/i);
    // Fewer bytes is still an incomplete download.
    const smaller = new DownloadFailure({ ...base, code: "sizeMismatch", kind: "permanent", canResume: false, bytesReceived: 1000, bytesExpected: 237568 });
    expect(smaller.messageKey()).toBe("downloadErrors.sizeMismatch");
    expect(downloadFailureUserMessage(smaller)).toMatch(/incomplete/i);
  });

  it("httpError message key splits by kind", () => {
    const t = new DownloadFailure({ ...base, code: "httpError", kind: "transient", canResume: false, httpStatus: 503 });
    const p = new DownloadFailure({ ...base, code: "httpError", kind: "permanent", canResume: false, httpStatus: 403 });
    expect(t.messageKey()).toBe("downloadErrors.httpErrorTransient");
    expect(p.messageKey()).toBe("downloadErrors.httpErrorPermanent");
    expect(downloadFailureUserMessage(t)).toMatch(/may succeed later/i);
    expect(downloadFailureUserMessage(p)).toMatch(/won't help/i);
  });

  it("unpinnedSource is permanent with canResume=false — no network request was ever made", () => {
    const f = new DownloadFailure({
      ...base,
      code: "unpinnedSource",
      kind: "permanent",
      canResume: false,
    });
    expect(f.kind).toBe("permanent");
    expect(f.canResume).toBe(false);
    expect(f.messageKey()).toBe("downloadErrors.unpinnedSource");
    const msg = downloadFailureUserMessage(f);
    expect(msg).toMatch(/no network request was made/i);
    expect(msg).not.toMatch(/resume/i);
  });

  it("messageVars formats bytes readably", () => {
    const f = new DownloadFailure({ ...base, code: "stalled", kind: "transient", canResume: true });
    expect(f.messageVars()).toMatchObject({ received: "1.2 MiB", expected: "2.3 GiB" });
    // MA13: en español, coma decimal.
    expect(f.messageVars("es")).toMatchObject({ received: "1,2 MiB", expected: "2,3 GiB" });
  });
});

describe("formatBytes", () => {
  it("formats across units", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("2 KiB");
    expect(formatBytes(5 * 1024 * 1024)).toBe("5 MiB");
    expect(formatBytes(1.5 * 1024 * 1024 * 1024, "pt")).toBe("1,5 GiB");
  });
  it("handles garbage gracefully", () => {
    expect(formatBytes(NaN)).toBe("?");
    expect(formatBytes(-1)).toBe("?");
  });
  it("L-32: every rung keeps its digits and names the binary unit it divides by", () => {
    // La escalera divide por 1024 en cada peldaño: las cifras
    // son las de siempre; lo que cambia es solo el token.
    expect(formatBytes(1024)).toBe("1 KiB");
    expect(formatBytes(1024 ** 2)).toBe("1 MiB");
    expect(formatBytes(1024 ** 3)).toBe("1 GiB");
    expect(formatBytes(3.25 * 1024 ** 3)).toBe("3.3 GiB");
  });
});
