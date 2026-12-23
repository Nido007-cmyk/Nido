#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Rehace los vectores de src/rag/__fixtures__/auxilioEnIngles.json: preguntas en
// inglés, de primeros auxilios y de otras cosas, con el buscador inglés de la app
// (bge), que es el que lleva quien usa NIDO en inglés. Lo lee
// src/rag/firstAidEnglish.test.ts, que con ellos busca de verdad en los paquetes
// que viajan en la app. Hay que correrlo si se añaden preguntas o cambia el modelo.
//
//   node scripts/first-aid-english.mjs bge-small-en-v1.5-q8_0.gguf
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FIXTURE = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "rag", "__fixtures__", "auxilioEnIngles.json");
const BGE = "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514";
const [modelPath] = process.argv.slice(2);
if (!modelPath || createHash("sha256").update(readFileSync(modelPath)).digest("hex") !== BGE) {
  console.error("Uso: node scripts/first-aid-english.mjs <bge-small-en-v1.5-q8_0.gguf del catálogo>");
  process.exit(2);
}
const { getLlama } = await import("node-llama-cpp");
const llama = await getLlama({ gpu: false, logLevel: "error" });
const model = await llama.loadModel({ modelPath });
const context = await model.createEmbeddingContext({ contextSize: 512 });
const rows = [];
for (const [kind, question] of JSON.parse(readFileSync(FIXTURE, "utf8"))) {
  const { vector } = await context.getEmbeddingFor(question);
  const top = Math.max(...vector.map(Math.abs));
  rows.push(JSON.stringify([kind, question, Buffer.from(Int8Array.from(vector, (x) => Math.round((x / top) * 127)).buffer).toString("base64")]).replaceAll('","', '", "'));
}
writeFileSync(FIXTURE, `[\n${rows.join(",\n")}\n]\n`);
console.log(`${rows.length} preguntas`);
await context.dispose();
await model.dispose();
process.exit(0);
