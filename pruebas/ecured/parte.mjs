// Una parte de los vectores que faltan, y 100 ya calculados por la casa para comprobar que salen iguales.
import { appendFileSync, openSync, readSync, writeFileSync } from "node:fs";
import { getLlama } from "node-llama-cpp";
import { DIMS, E5, HECHOS, NOMBRE, TOTAL, sha, trozos } from "./comun.mjs";
const [dir, i, n] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
if (sha(E5.path) !== E5.sha) throw new Error("modelo e5 distinto");
const T = trozos(dir), a = HECHOS + Math.floor(((TOTAL - HECHOS) * i) / n), b = HECHOS + Math.floor(((TOTAL - HECHOS) * (i + 1)) / n), H = 4;
const m = await (await getLlama({ gpu: false })).loadModel({ modelPath: E5.path });
const ctx = await Promise.all(Array.from({ length: H }, () => m.createEmbeddingContext({ contextSize: 512, threads: 2 })));
const calcula = async (g) => { const v = new Array(g.length); await Promise.all(ctx.map(async (c, w) => { for (let j = w; j < g.length; j += H) v[j] = (await c.getEmbeddingFor(g[j])).vector; })); return v; };
const fd = openSync(`${dir}/${NOMBRE}`, "r"), idx = Array.from({ length: 100 }, (_, k) => (i * 997 + k * 771) % HECHOS), v = await calcula(idx.map((k) => T[k]));
let peor = 1; idx.forEach((k, j) => { const bf = Buffer.alloc(DIMS * 4); readSync(fd, bf, 0, bf.length, k * DIMS * 4); let d = 0, x = 0, y = 0; for (let q = 0; q < DIMS; q++) { const s = bf.readFloatLE(q * 4), t = v[j][q]; d += s * t; x += s * s; y += t * t; } peor = Math.min(peor, d / Math.sqrt(x * y)); });
console.log(`::notice::parte ${i}: 100 vectores de la casa repetidos, parecido mínimo ${peor.toFixed(6)}`); if (peor < 0.999) throw new Error("los vectores no coinciden con los de la casa");
const out = `parte-${String(i).padStart(2, "0")}.f32`; writeFileSync(out, ""); const t0 = Date.now();
for (let s = a; s < b; s += 128) { const g = await calcula(T.slice(s, Math.min(b, s + 128))); const bf = Buffer.alloc(g.length * DIMS * 4); g.forEach((x, j) => { if (x.length !== DIMS) throw new Error("dimensiones"); x.forEach((z, q) => bf.writeFloatLE(z, (j * DIMS + q) * 4)); }); appendFileSync(out, bf); if (((s - a) / 128) % 20 === 0) console.log(s - a, "/", b - a, ((s - a) / ((Date.now() - t0) / 1000)).toFixed(1), "por segundo"); }
console.log(`::notice::parte ${i}: ${b - a} vectores en ${Math.round((Date.now() - t0) / 60000)} min`); process.exit(0);
