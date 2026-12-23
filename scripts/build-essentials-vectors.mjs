#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Calcula los vectores de la enciclopedia que trae la app (assets/essentials),
// para que el teléfono no tenga que hacerlo (src/rag/essentials.ts). Mismos
// modelos, mismo prefijo, mismo recorte a la ventana (src/rag/embedWindow.ts) y
// mismo int8 que la app.
//
//   node scripts/build-essentials-vectors.mjs bge=ruta.gguf e5=ruta.gguf    calcula y escribe
//   node scripts/build-essentials-vectors.mjs --check bge=… e5=…            recalcula uno de cada 40 y compara
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EMBED_WINDOW, fitToWindow } from "../src/rag/embedWindow.ts";
import { embeddingInput, quantizeInt8 } from "./lib/knowledge-pack-lib.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIR = path.join(root, "assets", "essentials");
const OUT = path.join(DIR, "vectors");
const DIMS = 384;
/** bge solo sabe inglés: con él se buscan los textos en inglés y ninguno más. */
const MODELS = {
  bge: { sha256: "ec38e8da142596baa913124ae50550de284b6916bf59577ef2f0cb9660c2f514", passagePrefix: "", langs: ["en"] },
  e5: { sha256: "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde", passagePrefix: "passage: ", langs: ["es", "en", "pt"] },
};
const sha256 = (data) => createHash("sha256").update(data).digest("hex");

/** Los textos de cada idioma, en el orden en que los lee src/rag/seedCorpus.ts. */
export function essentials() {
  return Object.fromEntries(["es", "en", "pt"].map((l) => [l, JSON.parse(readFileSync(path.join(DIR, `${l}.json`), "utf8")).map((d) => ({ title: d.t, body: d.b, names: d.a }))]));
}

/** La huella de los textos: si cambia uno, hay que volver a calcular. */
export const textsDigest = (docs) => sha256(docs.map((d) => `${d.title}\n${d.body}\n${d.names.join("|")}`).join("\0"));

function cosine(a, b) {
  let ab = 0, aa = 0, bb = 0;
  for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; }
  return ab / Math.sqrt(aa * bb);
}

async function main(argv) {
  const check = argv.includes("--check");
  const paths = Object.fromEntries(argv.filter((a) => a.includes("=")).map((a) => [a.slice(0, a.indexOf("=")), a.slice(a.indexOf("=") + 1)]));
  const sets = essentials();
  const old = existsSync(path.join(OUT, "index.json")) ? JSON.parse(readFileSync(path.join(OUT, "index.json"), "utf8")) : null;
  const files = { ...old?.files };
  const { getLlama } = await import("node-llama-cpp");
  const llama = await getLlama({ gpu: false, logLevel: "error" });
  let bad = 0;
  for (const [key, model] of Object.entries(MODELS)) {
    if (!paths[key]) continue;
    const got = sha256(readFileSync(paths[key]));
    if (got !== model.sha256) throw new Error(`${key}: ${got} no es el modelo de la app`);
    const loaded = await llama.loadModel({ modelPath: paths[key] });
    const context = await loaded.createEmbeddingContext({ contextSize: EMBED_WINDOW });
    const embed = async (doc) => {
      const text = await fitToWindow(embeddingInput(model.passagePrefix, doc), async (t) => loaded.tokenize(t).length);
      const { vector } = await context.getEmbeddingFor(text);
      if (vector.length !== DIMS) throw new Error(`${key}: ${vector.length} dimensiones`);
      return quantizeInt8(Float32Array.from(vector), DIMS).data;
    };
    for (const lang of model.langs) {
      const docs = sets[lang];
      const name = `${lang}.${key}.i8`;
      if (check) {
        const stored = new Int8Array(readFileSync(path.join(OUT, name)));
        let worst = 1;
        for (let i = 0; i < docs.length; i += 40) worst = Math.min(worst, cosine(new Int8Array((await embed(docs[i])).buffer), stored.subarray(i * DIMS, (i + 1) * DIMS)));
        console.log(`${name}: ${docs.length} textos, el peor coseno ${worst.toFixed(6)}`);
        if (!(worst > 0.999)) bad++;
        continue;
      }
      const all = new Uint8Array(docs.length * DIMS);
      const start = Date.now();
      for (const [i, doc] of docs.entries()) all.set(new Uint8Array((await embed(doc)).buffer), i * DIMS);
      mkdirSync(OUT, { recursive: true });
      writeFileSync(path.join(OUT, name), all);
      files[name] = sha256(all);
      console.log(`${name}: ${docs.length} textos en ${Math.round((Date.now() - start) / 1000)} s`);
    }
    await context.dispose();
    await loaded.dispose();
  }
  if (check) process.exit(bad === 0 ? 0 : 1);
  const index = {
    // Cambia con los vectores y con los textos: los nombres también van a la base.
    id: sha256(JSON.stringify([Object.entries(files).sort(), Object.values(sets).map(textsDigest)])).slice(0, 12),
    dims: DIMS,
    models: Object.fromEntries(Object.entries(MODELS).map(([key, m]) => [m.sha256, key])),
    counts: Object.fromEntries(Object.entries(sets).map(([lang, docs]) => [lang, docs.length])),
    texts: Object.fromEntries(Object.entries(sets).map(([lang, docs]) => [lang, textsDigest(docs)])),
    files: Object.fromEntries(Object.entries(files).sort()),
  };
  writeFileSync(path.join(OUT, "index.json"), JSON.stringify(index, null, 2) + "\n");
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
