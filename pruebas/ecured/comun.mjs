// Los trozos del pack, exactamente como los arma scripts/build-knowledge-pack.mjs.
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { chunkIntro, cleanIntro, embeddingInput, embeddingCacheName } from "../../scripts/lib/knowledge-pack-lib.mjs";
export const E5 = { path: "assets/models/embedding-multilingual.gguf", sha: "802c868f57ccddd2e0c80645c3db1cb96a1aa50986a057cbaee2526f6e474cde", url: "https://github.com/Nido007-cmyk/Nido/releases/download/knowledge-packs-v2/multilingual-e5-small-q8_0.gguf" };
export const DIMS = 384, TOTAL = 317426, HECHOS = 78656, NOMBRE = "embeddings-802c868f57cc-1e883d4f8cb25e69-317426.f32";
export const sha = (f) => createHash("sha256").update(readFileSync(f)).digest("hex");
export function trozos(dir) {
  const byId = new Map(), pedidos = new Set();
  for (const l of readFileSync(`${dir}/intros.jsonl`, "utf8").split("\n")) { if (!l) continue; const r = JSON.parse(l); for (const t of r.requested) pedidos.add(t); for (const p of r.pages) byId.set(p.pageid, p); }
  const faltan = JSON.parse(readFileSync(`${dir}/titles.json`, "utf8")).filter((t) => !pedidos.has(t));
  if (faltan.length) throw new Error(`el constructor bajaría ${faltan.length} títulos: parar`);
  const c = [];
  for (const p of [...byId.values()].sort((a, b) => a.pageid - b.pageid)) for (const body of chunkIntro(cleanIntro(p.extract), 600, 120)) c.push({ title: p.title, body, source: `Wikipedia — ${p.url}` });
  const entradas = c.map((x) => embeddingInput("passage: ", x)), n = embeddingCacheName(E5.sha, entradas);
  if (c.length !== TOTAL || n !== NOMBRE) throw new Error(`no son los mismos trozos: ${c.length} ${n}`);
  return entradas;
}
