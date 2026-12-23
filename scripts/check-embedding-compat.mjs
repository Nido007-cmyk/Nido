#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * check-embedding-compat.mjs — la puerta de compatibilidad de
 * embeddings, ejecutable (auditoría de la 0.1.143: la puerta existía
 * como módulo puro sin que nada la llamara).
 *
 * Uso:
 *   node scripts/check-embedding-compat.mjs <vectores-base.json> <vectores-candidato.json> [--floor 0.99988]
 *
 * Cada fichero es la salida de scripts/embed-probes-device.mjs (el
 * teléfono, llama.rn) o de scripts/embed-probes.mjs (escritorio,
 * node-llama-cpp) — un objeto { model, prefix, engine, vectors } — o,
 * en su forma simple, un array JSON con un vector por texto sonda, en
 * el mismo orden en los dos ficheros. Si los dos ficheros declaran
 * modelo, prefijo o motor y no coinciden, la puerta no pasa: comparar
 * peras con manzanas no es pasar la puerta.
 *
 * Sale con 0 solo si TODAS las sondas superan el suelo (por defecto
 * el EMBEDDING_COMPAT_FLOOR de src/rag/embeddingCompat.ts, 0.99988);
 * con 1 si la puerta no pasa — incluida cualquier entrada que la
 * comprobación pura rechace (listas vacías, recuentos o dimensiones
 * distintos, valores no finitos): la puerta es fail-closed también
 * en este script. Con 2 si falta un argumento o un fichero no se
 * puede leer o parsear. Es paso obligado antes de publicar una
 * versión que cambie el pin de llama.rn o el de node-llama-cpp
 * (AGENTS.md, punto 10).
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(path.join(root, "package.json"));

const args = process.argv.slice(2);
let floor;
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--floor") {
    floor = Number(args[++i]);
  } else {
    positional.push(args[i]);
  }
}
const [basePath, candidatePath] = positional;
if (!basePath || !candidatePath || (floor !== undefined && !Number.isFinite(floor))) {
  console.error(
    "Uso: node scripts/check-embedding-compat.mjs <vectores-base.json> <vectores-candidato.json> [--floor 0.99988]"
  );
  process.exit(2);
}

function readVectors(file) {
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  if (Array.isArray(parsed)) return { meta: {}, vectors: parsed };
  if (parsed && Array.isArray(parsed.vectors)) {
    return { meta: { model: parsed.model, prefix: parsed.prefix, engine: parsed.engine }, vectors: parsed.vectors };
  }
  throw new Error(`${file}: ni un array de vectores ni un objeto { vectors }`);
}

let base, candidate;
try {
  base = readVectors(basePath);
  candidate = readVectors(candidatePath);
} catch (err) {
  console.error(`check-embedding-compat: ${err.message}`);
  process.exit(2);
}

// El motor tiene que ser el mismo en las dos capturas (llama.rn contra
// llama.rn para una subida del teléfono; node-llama-cpp contra
// node-llama-cpp para una del constructor de paquetes): comparar el
// motor de escritorio con el del teléfono no mide la subida de ninguno.
for (const key of ["model", "prefix", "engine"]) {
  const a = base.meta[key];
  const b = candidate.meta[key];
  if (a !== undefined && b !== undefined && a !== b) {
    console.error(
      `check-embedding-compat: PUERTA NO SUPERADA — los ficheros no declaran el mismo ${key} («${a}» contra «${b}»); hay que capturar los dos con el mismo modelo, prefijo y motor.`
    );
    process.exit(1);
  }
}

// La comprobación pura vive en src/rag/embeddingCompat.ts; se
// empaqueta con esbuild como hacen los demás scripts que consumen
// código de src (hermes-router-cost.mjs).
const out = mkdtempSync(path.join(tmpdir(), "embedding-compat-"));
const bundle = path.join(out, "embeddingCompat.mjs");
const esbuild = require("esbuild");
esbuild.buildSync({
  entryPoints: [path.join(root, "src", "rag", "embeddingCompat.ts")],
  bundle: true,
  format: "esm",
  platform: "node",
  outfile: bundle,
  logLevel: "error",
});
const { embeddingCompatibility, EMBEDDING_COMPAT_FLOOR } = await import(pathToFileURL(bundle).href);

const usedFloor = floor ?? EMBEDDING_COMPAT_FLOOR;
const result = embeddingCompatibility(base.vectors, candidate.vectors, usedFloor);
console.log(
  `check-embedding-compat: ${result.probes} sondas, coseno mínimo ${result.minCosine.toFixed(6)}, ` +
    `medio ${result.meanCosine.toFixed(6)}, peor sonda #${result.worstProbe}, suelo ${usedFloor}`
);
if (!result.ok) {
  console.error(
    "check-embedding-compat: PUERTA NO SUPERADA — el motor nuevo no puede publicar, o los paquetes se re-incrustan primero."
  );
  process.exit(1);
}
console.log("check-embedding-compat: puerta superada.");
