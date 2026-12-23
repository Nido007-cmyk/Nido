/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.140 (frente A): vigía de la exclusión del Adreno 730.
 *
 * accelGate.ts deja fuera de la GPU al Adreno 730 porque el backend
 * OpenCL del motor compila el kernel q3_K dp4a sin mirar si el driver
 * tiene `cl_khr_integer_dot_product`, y si no compila llama a `exit(1)`
 * (PocketPal #1049 lo comprobó en aparato). Esta prueba lee el fuente del
 * motor instalado: mientras el bloque siga sin la guarda, la exclusión
 * debe seguir. Cuando una versión de llama.rn traiga la guarda, la prueba
 * falla para que alguien mida en un Adreno 730 y levante la exclusión a
 * propósito.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";

// accelGate → ramBudget importa el módulo nativo (mismo doble que accelGate.test.ts).
vi.mock("ram-monitor", () => ({
  getDeviceTotalRamBytes: () => 0,
  getMemoryInfo: () => ({ rssBytes: 0 }),
  getProcessorCount: () => null,
  getAvailableMemory: () => null,
}));

import { ADRENO_OPENCL_EXCLUDED } from "./accelGate";

const OPENCL = path.resolve(
  __dirname,
  "..",
  "..",
  "node_modules",
  "llama.rn",
  "vendor",
  "llama.cpp",
  "ggml",
  "src",
  "ggml-opencl",
  "ggml-opencl.cpp",
);

describe("vigía: el motor sigue sin guardar el kernel q3_K dp4a", () => {
  it("el bloque del kernel no mira has_integer_dot, y el Adreno 730 sigue excluido", () => {
    const src = fs.readFileSync(OPENCL, "utf-8");
    const at = src.indexOf("// gemm_noshuffle_q3_k_q8_1_dp4a");
    expect(at, "no se encontró el bloque del kernel en el motor instalado").toBeGreaterThan(0);
    const head = src.slice(at, at + 120);
    const guarded = /\n\s*if\s*\(\s*backend_ctx->has_integer_dot\s*\)/.test(head);
    expect(
      guarded,
      "El motor ya guarda el kernel dp4a con has_integer_dot: mide en un Adreno 730 y, si carga, quita 730 de ADRENO_OPENCL_EXCLUDED.",
    ).toBe(false);
    // Un fallo de compilación sigue siendo fatal (exit) en el motor.
    expect(src).toMatch(/if \(fatal\) exit\(1\);/);
    expect(ADRENO_OPENCL_EXCLUDED).toContain(730);
  });
});
