/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import {
  pinnedSourceUrl,
  sourceContractOf,
  MODEL_CATALOG,
  type CatalogModel,
} from "./manifest";

const base: CatalogModel = {
  id: "qwen-test",
  kind: "llm",
  label: "Test",
  filename: "test.gguf",
  sizeBytes: 1000,
  sha256: "abc",
  sourceUrl:
    "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf",
  license: "test",
  description: "test",
  required: false,
};

describe("pinnedSourceUrl — failure paths", () => {
  it("pins /resolve/main/ to the recorded revision commit", () => {
    const url = pinnedSourceUrl({ ...base, revision: "deadbeef1234" });
    expect(url).toBe(
      "https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF/resolve/deadbeef1234/Qwen2.5-1.5B-Instruct-Q4_K_M.gguf"
    );
    expect(url).not.toContain("/resolve/main/");
  });

  it("returns the source URL unchanged when no revision is recorded", () => {
    expect(pinnedSourceUrl(base)).toBe(base.sourceUrl);
  });

  it("leaves URLs without a /resolve/main/ segment unchanged even with a revision", () => {
    const asset = {
      ...base,
      revision: "deadbeef",
      sourceUrl: "https://example.com/files/model.gguf",
    };
    expect(pinnedSourceUrl(asset)).toBe("https://example.com/files/model.gguf");
  });

  it("pins raw.githubusercontent.com /main/ corpus URLs to the recorded revision", () => {
    // Q-2: corpus packs live at raw.githubusercontent.com/.../main/... with no
    // /resolve/ segment. pinnedSourceUrl() now rewrites the /main/ branch
    // pointer to the pinned commit, so the manifest's documented guarantee
    // ("a release always fetches the exact bytes the sha256 was computed
    // against") holds for corpus assets too. Defense in depth remains: corpus
    // files are small (<= 256MB) so ModelManager auto-verifies sha256 after
    // download — a changed upstream fails LOUD (deleted + error).
    const asset = {
      ...base,
      revision: "9898b35e92bf42984a62c62a1d5f4b5895372b27",
      sourceUrl:
        "https://raw.githubusercontent.com/rferrari/boar-app/main/assets/corpus/corpus-standard.json",
    };
    expect(pinnedSourceUrl(asset)).toBe(
      "https://raw.githubusercontent.com/rferrari/boar-app/9898b35e92bf42984a62c62a1d5f4b5895372b27/assets/corpus/corpus-standard.json"
    );
    expect(pinnedSourceUrl(asset)).not.toContain("/main/");
  });

  it("does not silently rewrite a URL that already points at a pinned commit", () => {
    const asset = {
      ...base,
      revision: "aaaa",
      sourceUrl: "https://huggingface.co/x/y/resolve/bbbb/model.gguf",
    };
    // replace() only targets "/resolve/main/": an already-pinned URL is untouched,
    // so a stale revision can never silently redirect an already-exact URL.
    expect(pinnedSourceUrl(asset)).toBe(asset.sourceUrl);
  });
});

describe("catalog GGUF pinning (C/F2)", () => {
  // Every downloadable GGUF in the catalog must resolve to an immutable,
  // revision-pinned URL — a mutable /resolve/main/ branch pointer must
  // never reach the downloader.
  //
  // T-09 (audit 2026-11-14, F-08): the set is DERIVED from the catalog
  // (every llm/embedding entry is a GGUF file), not a hand-kept literal
  // list — the old literal list named 6 of the 10 GGUFs, so the four
  // newest models were silently outside this pinning net. The census
  // below still names today's ten explicitly, so adding or dropping a
  // GGUF is a deliberate, visible change to this expectation.
  const GGUF_ASSETS = MODEL_CATALOG.filter(
    (a) => a.kind === "llm" || a.kind === "embedding" || a.kind === "translator"
  );
  const EXPECTED_GGUF_IDS = [
    "phi-3.5-mini-instruct-q4km",
    "bge-small-en-v1.5-q8",
    "multilingual-e5-small-q8",
    "qwen2.5-1.5b-instruct-q4km",
    "qwen2.5-0.5b-instruct-q4km",
    "qwen2.5-0.5b-instruct-q5km",
    "qwen3-0.6b-q4km",
    "qwen2.5-7b-instruct-q4km",
    "lfm2.5-8b-a1b-q4km",
    "gemma-4-e4b-it-q4_0",
    // 2026-12-16: Gemma 4 E2B para teléfonos medios.
    "gemma-4-e2b-it-q4_0",
    // 0.1.159: el LFM3 para portugués de Brasil (sin firmar hasta la casa).
    "lfm3-1.7b-br-q4km",
    // 2026-12-29: el LFM3 en todos sus idiomas (sin firmar hasta la casa).
    "lfm3-1.7b-q4km",
    // 2026-12-29: el modelo del traductor (sin firmar hasta la casa).
    "hy-mt3-1.8b-q4km",
  ];

  it("census: the derived GGUF set is exactly today's fourteen models", () => {
    expect(GGUF_ASSETS.map((a) => a.id).sort()).toEqual([...EXPECTED_GGUF_IDS].sort());
    for (const asset of GGUF_ASSETS) {
      expect(asset.filename.endsWith(".gguf"), `${asset.id}: not a GGUF file`).toBe(true);
    }
  });

  it("every branch-served GGUF pins a 40-hex commit revision", () => {
    for (const asset of GGUF_ASSETS) {
      if (sourceContractOf(asset.sourceUrl) === "github-release-asset") continue;
      expect(asset.revision, `${asset.id}: missing revision`).toMatch(/^[0-9a-f]{40}$/);
    }
  });

  it("every effective GGUF download URL is immutable — no /resolve/main/ survives", () => {
    for (const asset of GGUF_ASSETS) {
      const url = pinnedSourceUrl(asset);
      if (sourceContractOf(asset.sourceUrl) === "github-release-asset") {
        // The e5 embedding ships as a GitHub release asset: no revision
        // applies; its integrity pin is the catalog sha256.
        expect(asset.id).toBe("multilingual-e5-small-q8");
        expect(url).toBe(asset.sourceUrl);
        continue;
      }
      expect(url, `${asset.id}: URL not pinned to its revision`).toContain(
        `/resolve/${asset.revision}/`
      );
      expect(url).not.toContain("/resolve/main/");
    }
  });
});
