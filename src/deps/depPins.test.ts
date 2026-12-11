/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// F-8 build gate, wired into the unit suite.
//
// Runs scripts/verify-dep-pins.mjs against the REAL repo package.json +
// package-lock.json and asserts PASS. This makes the "no floating native /
// security-sensitive dependency ranges" invariant part of the full test
// suite: any future `^`/`~` reintroduction or manifest↔lock divergence
// turns the suite red. Negative proof (the gate catching a floater) is
// exercised ad-hoc via /tmp fixtures, not committed here.

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";

// src/deps/depPins.test.ts -> repo ROOT is three levels up.
const ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const GATE = join(ROOT, "scripts", "verify-dep-pins.mjs");

describe("F-8 dependency pins", () => {
  it("gate passes on the repo manifest + lockfile", () => {
    const out = execFileSync(process.execPath, [GATE], {
      encoding: "utf8",
      timeout: 30_000,
      cwd: ROOT,
    });
    expect(out).toMatch(/^PASS:/m);
  });

  it("security-sensitive native deps are pinned to exact reviewed versions", () => {
    // Guard the freeze targets explicitly: a future author must consciously
    // update BOTH this list and the gate's classification comment.
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const deps = pkg.dependencies;
    expect(deps["llama.rn"]).toBe("0.13.0-rc.13"); // native .so binary — revisada 2026-12-11 contra el tarball de npm y el binario de la release (sha256 61d870fc… igual al de native-artifacts.json). Trae llama.cpp b12910 (la nota de la release dice b12887) y los arreglos #439 (bucle infinito con UTF-8 incompleto en el borde de un stop; no_gpu_devices excluye de verdad la GPU; modo de carga AUTO si faltan use_mmap y use_mlock) y #442 (la gramática del chat template empieza tras el prompt de generación). Censo binario idéntico a rc.12 (7 variantes arm64, incluida v8_2_dotprod para el Snapdragon 695 de la Tab A9+). JSISession.h byte a byte igual (loadSession/saveSession); en rn-completion, rn-llama, rn-slot, rn-slot-manager y rn-decision no cambia nada de find_common_prefix_length, llama_memory_seq_rm, n_keep, ctx_shift, state_cache_budget_mb ni bench, así que M-38 sigue descartada. Cambios que tocan a NIDO: (1) sin use_mmap el modo pasaría de NONE a AUTO (mmap); LlamaEngine y EmbeddingEngine pasan use_mmap: false y la ruta de carga NO cambia; (2) la gramática de response_format json_schema pasa de tipo OUTPUT_FORMAT a USER (sin prefill del prompt de generación): el validador de toolCallJson sigue siendo la puerta. Pendiente antes de publicar: la puerta de embeddings en teléfono (AGENTS.md, punto 10) y una prueba de la llamada a herramientas con json_schema en aparato.
    expect(deps["expo-secure-store"]).toBe("57.0.4"); // Keystore DEK wrapper
    expect(deps["expo-sqlite"]).toBe("57.0.7"); // SQLCipher storage (fix concurrencia #49796; 57.0.5 revisada en REV-SQLITE-5705: motor SQLCipher/SQLite byte-idéntico a 57.0.4, el parche solo resetea el statement tras SQLITE_BUSY, PRs #51413/#53339; 57.0.7 revisada el 2026-12-06 contra los tarballs de npm: fuentes nativas y Kotlin idénticas a 57.0.5, classes.jar y libexpo-sqlite.so arm64-v8a del AAR precompilado idénticos byte a byte; solo cambian la versión y que el AAR trae además armeabi-v7a/x86/x86_64)
    expect(deps["expo-crypto"]).toBe("57.0.4"); // RNG/hash
    expect(deps["expo-local-authentication"]).toBe("57.0.3"); // biometric gate
    expect(deps["tweetnacl"]).toBe("1.0.3"); // P2P crypto primitives
    expect(deps["react-native"]).toBe("0.86.3"); // native framework
    expect(deps["react"]).toBe("19.2.3"); // bundler framework
  });
});
