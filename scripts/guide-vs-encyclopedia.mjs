#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Rehace src/rag/__fixtures__/guiasYArticulos.json: para cada pregunta que ya
// tiene, las tres guías de primeros auxilios, los dos artículos de la
// enciclopedia y las dos de las demás guías de NIDO que más se le parecen, y
// cuánto destaca el mejor de cada paquete, con el modelo multilingüe de la app.
// Lo lee src/rag/guideOverArticle.test.ts. Hay que correrlo si cambian las guías,
// la enciclopedia o el modelo.
//
//   node scripts/guide-vs-encyclopedia.mjs multilingual-e5-small-q8_0.gguf
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURE = path.join(root, "src", "rag", "__fixtures__", "guiasYArticulos.json");
const E5 = "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde";
const DIMS = 384;

const [modelPath] = process.argv.slice(2);
if (!modelPath || createHash("sha256").update(readFileSync(modelPath)).digest("hex") !== E5) {
  console.error("Uso: node scripts/guide-vs-encyclopedia.mjs <multilingual-e5-small-q8_0.gguf del catálogo>");
  process.exit(2);
}

/** Los fragmentos de un paquete, con una letra delante: la suya en guideOverArticle.test.ts. */
const pack = ([letter, id]) => {
  const db = new DatabaseSync(path.join(root, "assets", "bundled-packs", `${id}-e5.sqlite`), { readOnly: true });
  const rows = db.prepare("SELECT id, vec FROM chunks").all();
  db.close();
  return rows.map((r) => ({ id: `${letter}${r.id}`, vec: new Int8Array(r.vec.buffer, r.vec.byteOffset, DIMS) }));
};
const guides = [["e", "nido-esencial"], ["n", "nido-ninos"]].flatMap(pack);
const others = [["c", "nido-campo"], ["r", "nido-crisis"], ["d", "nido-desastres"], ["h", "nido-hogar"], ["l", "nido-local"], ["s", "nido-sin-servicios"], ["v", "nido-viaje"]].flatMap(pack);
const articles = Object.fromEntries(
  ["es", "en", "pt"].map((l) => {
    const docs = JSON.parse(readFileSync(path.join(root, "assets", "essentials", `${l}.json`), "utf8"));
    const all = new Int8Array(readFileSync(path.join(root, "assets", "essentials", "vectors", `${l}.e5.i8`)));
    return [l, docs.map((d, i) => ({ id: d.q, vec: all.subarray(i * DIMS, (i + 1) * DIMS) }))];
  }),
);
const cosine = (a, b) => {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < DIMS; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return ab / Math.sqrt(aa * bb);
};
/** Lo que mira el filtro de destacar (packs.ts): el mejor de cada paquete y la media de sus puestos 10 a 50, en diezmilésimas. */
const field = (query, letter) => {
  const all = [...guides, ...others].filter((x) => x.id[0] === letter).map((x) => [x.id, cosine(query, x.vec)]).sort((a, b) => b[1] - a[1]);
  return [all[0][0], Math.round(all[0][1] * 1e4), Math.round((all.slice(10, 50).reduce((sum, x) => sum + x[1], 0) / 40) * 1e4)];
};
const top = (query, list, n) => list.map((x) => [x.id, cosine(query, x.vec)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(([id, c]) => [id, Math.round(c * 1000)]);

const { getLlama } = await import("node-llama-cpp");
const llama = await getLlama({ gpu: false, logLevel: "error" });
const model = await llama.loadModel({ modelPath });
const context = await model.createEmbeddingContext({ contextSize: 512 });
const rows = [];
for (const [lang, kind, question] of JSON.parse(readFileSync(FIXTURE, "utf8"))) {
  const { vector } = await context.getEmbeddingFor(`query: ${question}`);
  const sisters = top(vector, others, 2);
  const letters = new Set(["e", "n", ...sisters.map(([id]) => id[0])]);
  rows.push(JSON.stringify([lang, kind, question, top(vector, guides, 3), top(vector, articles[lang], 2), sisters, [...letters].map((l) => field(vector, l))]));
}
writeFileSync(FIXTURE, `[\n${rows.join(",\n")}\n]\n`);
console.log(`${rows.length} preguntas`);
await context.dispose();
await model.dispose();
process.exit(0);
