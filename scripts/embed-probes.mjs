#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * embed-probes.mjs — captura los vectores del conjunto sonda fijo
 * (src/rag/embeddingProbes.json) con node-llama-cpp, el motor de
 * ESCRITORIO que construye los paquetes, para la puerta de
 * compatibilidad de embeddings (src/rag/embeddingCompat.ts,
 * scripts/check-embedding-compat.mjs).
 *
 * Sirve para la subida de node-llama-cpp (captura con la versión vieja y
 * con la nueva). NO sirve para la subida de llama.rn, el motor del
 * teléfono: para esa, las dos capturas se hacen en el teléfono con
 * scripts/embed-probes-device.mjs (auditoría de la 0.1.143: con este
 * script la puerta comparaba node-llama-cpp consigo mismo y pasaba
 * siempre).
 *
 * Uso:
 *   node scripts/embed-probes.mjs <modelo.gguf> <salida.json> [--prefix "passage: "]
 *
 * Incrusta las sondas con node-llama-cpp (la misma vía de escritorio
 * que scripts/build-knowledge-pack.mjs usa para los paquetes) y
 * escribe un JSON { model, prefix, engine, vectors } con un vector por
 * sonda, en el orden del fichero de sondas. La captura de la línea
 * base se hace con el motor vigente y la de la candidata con el
 * motor nuevo, con el MISMO fichero de modelo y el mismo prefijo;
 * después la puerta compara los dos ficheros.
 *
 * El prefijo por defecto es "" (el perfil bge-small); para el modelo
 * multilingüe (e5) pásese --prefix "passage: ", el prefijo con el
 * que se incrustaron los paquetes (src/rag/embeddingProfile.ts).
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
let prefix = "";
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--prefix") {
    prefix = args[++i] ?? "";
  } else {
    positional.push(args[i]);
  }
}
const [modelPath, outPath] = positional;
if (!modelPath || !outPath) {
  console.error('Uso: node scripts/embed-probes.mjs <modelo.gguf> <salida.json> [--prefix "passage: "]');
  process.exit(2);
}

const probes = JSON.parse(readFileSync(path.join(here, "..", "src", "rag", "embeddingProbes.json"), "utf8"));
if (!Array.isArray(probes) || probes.length === 0 || probes.some((p) => typeof p !== "string")) {
  console.error("src/rag/embeddingProbes.json no es una lista de textos válida.");
  process.exit(2);
}

const { getLlama } = await import("node-llama-cpp");
const llama = await getLlama({ gpu: false });
const model = await llama.loadModel({ modelPath });
const ctx = await model.createEmbeddingContext({ contextSize: 512, threads: 2 });
const vectors = [];
for (const probe of probes) {
  const { vector } = await ctx.getEmbeddingFor(prefix + probe);
  vectors.push(Array.from(vector));
}
await ctx.dispose();
await model.dispose();

writeFileSync(
  outPath,
  JSON.stringify({ model: path.basename(modelPath), prefix, engine: "node-llama-cpp", vectors }, null, 1) + "\n"
);
console.log(`embed-probes: ${vectors.length} sondas × ${vectors[0]?.length ?? 0} dimensiones → ${outPath}`);
