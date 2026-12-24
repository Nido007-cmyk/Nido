/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * DN-1 (auditoría 2026-12-23): el puente al recorte nativo. Con la función
 * nativa, recorta; un build sin ella (o un doble del módulo que no la trae)
 * dice que no puede, y quien llama vuelve a la vía de la copia si cabe.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const native = vi.hoisted(() => ({ has: true, calls: [] as Array<[string, number]> }));
vi.mock("download-wake-lock", () => ({
  canTruncateNatively: () => native.has,
  truncateFileNative: async (uri: string, size: number) => {
    native.calls.push([uri, size]);
    return size;
  },
}));

import { canTruncateFiles, truncateFileTo } from "./fileTruncate";

beforeEach(() => {
  native.has = true;
  native.calls.length = 0;
});

describe("fileTruncate (DN-1)", () => {
  it("con la parte nativa, recorta y devuelve el tamaño final", async () => {
    expect(await canTruncateFiles()).toBe(true);
    expect(await truncateFileTo("file:///docs/models/x.gguf.partial", 6144)).toBe(6144);
    expect(native.calls).toEqual([["file:///docs/models/x.gguf.partial", 6144]]);
  });

  it("un build sin la función nativa no recorta: null, sin llamar a nada", async () => {
    native.has = false;
    expect(await canTruncateFiles()).toBe(false);
    expect(await truncateFileTo("file:///docs/models/x.gguf.partial", 6144)).toBeNull();
    expect(native.calls).toEqual([]);
  });
});
