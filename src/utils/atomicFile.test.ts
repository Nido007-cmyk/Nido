/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, string>();
let failMove = false;
let dieAfterTmpWrite = false;
let hasMove = true;

vi.mock("expo-file-system/legacy", () => ({
  writeAsStringAsync: async (path: string, data: string) => {
    // Como FileOutputStream(append=false): primero trunca, luego escribe.
    files.set(path, "");
    if (dieAfterTmpWrite && !path.endsWith(".tmp")) throw new Error("proceso muerto a mitad");
    files.set(path, data);
    if (dieAfterTmpWrite && path.endsWith(".tmp")) throw new Error("proceso muerto antes del renombrado");
  },
  get moveAsync() {
    if (!hasMove) return undefined;
    return async ({ from, to }: { from: string; to: string }) => {
      if (failMove) throw new Error("rename falló");
      files.set(to, files.get(from)!);
      files.delete(from);
    };
  },
  deleteAsync: async (path: string) => {
    files.delete(path);
  },
}));

import { writeFileAtomic } from "./atomicFile";

beforeEach(() => {
  files.clear();
  failMove = false;
  dieAfterTmpWrite = false;
  hasMove = true;
});

describe("writeFileAtomic (frente B, 0.1.141)", () => {
  it("escribe el contenido nuevo y no deja temporal", async () => {
    files.set("/d/x.json", '{"v":1}');
    await writeFileAtomic("/d/x.json", '{"v":2}');
    expect(files.get("/d/x.json")).toBe('{"v":2}');
    expect(files.has("/d/x.json.tmp")).toBe(false);
  });

  it("si el proceso muere antes del renombrado, el fichero bueno sigue intacto", async () => {
    files.set("/d/x.json", '{"v":1}');
    dieAfterTmpWrite = true;
    await expect(writeFileAtomic("/d/x.json", '{"v":2}')).rejects.toThrow();
    expect(JSON.parse(files.get("/d/x.json")!)).toEqual({ v: 1 });
  });

  it("si el renombrado falla, barre el temporal y propaga el error", async () => {
    files.set("/d/x.json", '{"v":1}');
    failMove = true;
    await expect(writeFileAtomic("/d/x.json", '{"v":2}')).rejects.toThrow("rename falló");
    expect(files.has("/d/x.json.tmp")).toBe(false);
    expect(files.get("/d/x.json")).toBe('{"v":1}');
  });

  it("sin moveAsync escribe en el sitio, como antes", async () => {
    hasMove = false;
    await writeFileAtomic("/d/x.json", "hola");
    expect(files.get("/d/x.json")).toBe("hola");
  });
});
