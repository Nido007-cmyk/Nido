/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/// <reference types="node" />
/**
 * llama.rn escribe en el registro del sistema las fichas de todo lo que lee
 * (visto en una tablet emulada, 2026-12-22). El filtro de nido-p2p las descarta
 * por su etiqueta: si una versión nueva la cambia o añade otra, aquí se nota.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const LLAMA = "node_modules/llama.rn/cpp";
const NATIVE = "modules/nido-p2p/android/src/main";
const read = (...p: string[]) => readFileSync(join(...p), "utf8");
const sources = (readdirSync(LLAMA, { recursive: true }) as string[]).filter((f) => /\.(cpp|hpp|h)$/.test(f)).map((f) => read(LLAMA, f));

describe("lo que se le escribe a NIDO no va al registro del sistema", () => {
  it("el motor escribe con una sola etiqueta que lleve texto, y es la que se filtra", () => {
    const tags = new Set(sources.flatMap((s) => [...s.matchAll(/__android_log_\w*print\([^,]+,\s*"([^"]+)"/g)].map((m) => m[1])));
    // RNWhisperJSI solo avisa de tareas y contextos: ni una ficha.
    expect([...tags].sort()).toEqual(["RNLlama", "RNWhisperJSI"]);
    expect(read(NATIVE, "cpp/nido_log_jni.c")).toContain('strcmp(m->tag, "RNLlama")');
  });

  it("las fichas del texto solo salen con INFO, o en el fallo que se descarta por «embd: »", () => {
    const lines = sources.flatMap((s) => [...s.matchAll(/LOG_(INFO|WARNING|ERROR)\(("(?:[^"\\]|\\.)*")([^;]*);/g)]);
    const withTokens = lines.filter((m) => /tokens_to_str|ss\.str\(\)|params\.prompt\b/.test(m[3]));
    expect(withTokens.length).toBeGreaterThan(0);
    for (const [, level, format] of withTokens) if (level !== "INFO") expect(format).toContain("embd: ");
  });

  it("el filtro se pone al arrancar la app", () => {
    expect(read(NATIVE, "java/expo/modules/nidop2p/NidoP2PModule.kt")).toContain("OnCreate { NidoLog.install() }");
    expect(read(NATIVE, "cpp/CMakeLists.txt")).toContain("add_library(nidolog SHARED nido_log_jni.c)");
  });
});
