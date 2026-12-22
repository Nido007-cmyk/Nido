// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// CI: compara la criptografía poscuántica nativa de NIDO con
// @noble/post-quantum, byte a byte.
//   ML-KEM-768 (scripts/pqc-cli.c): pk, sk, ct, ss y rechazo implícito.
//   ML-DSA-65 (scripts/pqc-sig-cli.c): pk, sk y firma; el propio programa
//   comprueba además que un solo bit cambiado invalida la firma.
// Uso: node scripts/pqc-crosscheck.mjs <cli> <n> [--sig] [--github]
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const [cli, nArg] = process.argv.slice(2);
const github = process.argv.includes("--github");
const N = Number(nArg || 200);
const hex = (b) => Buffer.from(b).toString("hex");
/** Además de valores al azar, los extremos: todo ceros y todo 0xff. */
const bytes = (i, n) => (i === 0 ? Buffer.alloc(n) : i === 1 ? Buffer.alloc(n, 0xff) : randomBytes(n));

function kem(i) {
  const coins = bytes(i, 64);
  const m = bytes(i, 32);
  const kp = ml_kem768.keygen(new Uint8Array(coins));
  const e = ml_kem768.encapsulate(kp.publicKey, new Uint8Array(m));
  const bad = new Uint8Array(e.cipherText);
  bad[0] ^= 1;
  return {
    args: [hex(coins), hex(m)],
    expected: [kp.publicKey, kp.secretKey, e.cipherText, e.sharedSecret, ml_kem768.decapsulate(bad, kp.secretKey)],
  };
}

function sig(i) {
  const seed = bytes(i, 32);
  const rnd = bytes(i, 32);
  // Contextos y mensajes de todos los tamaños, también los límites.
  const ctx = bytes(i, i === 0 ? 1 : i === 1 ? 255 : 1 + (randomBytes(1)[0] % 255));
  const msg = bytes(i, i === 0 ? 1 : i === 1 ? 16384 : 1 + (randomBytes(2).readUInt16LE() % 4000));
  const kp = ml_dsa65.keygen(new Uint8Array(seed));
  const s = ml_dsa65.sign(new Uint8Array(msg), kp.secretKey, { context: new Uint8Array(ctx), extraEntropy: new Uint8Array(rnd) });
  return { args: [hex(seed), hex(rnd), hex(ctx), hex(msg)], expected: [kp.publicKey, kp.secretKey, s] };
}

const [title, names, make, lib] = process.argv.includes("--sig")
  ? ["ML-DSA nativo", ["pk", "sk", "firma"], sig, "mldsa-native"]
  : ["ML-KEM nativo", ["pk", "sk", "ct", "ss", "rechazo implícito"], kem, "mlkem-native"];

for (let i = 0; i < N; i++) {
  const { args, expected } = make(i);
  const out = execFileSync(cli, args).toString().trim().split("\n");
  for (let j = 0; j < expected.length; j++) {
    if (hex(expected[j]) !== out[j]) {
      const msg = `DISTINTOS en la prueba ${i}: ${names[j]}`;
      console.log(github ? `::error title=${title}::${msg}` : msg);
      process.exit(1);
    }
  }
}
const msg = `IGUALES: ${N}/${N} pruebas (${names.join(", ")}) entre ${lib} y @noble/post-quantum`;
console.log(github ? `::notice title=${title} (${process.arch})::${msg}` : msg);
