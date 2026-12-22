// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// CI: el camino entero de la criptografía poscuántica nativa, como en el
// teléfono: Kotlin → JNI → C, comparado con @noble/post-quantum.
// Compila las dos librerías para esta máquina (en arm64, con el ensamblador
// verificado) y corre modules/nido-p2p/jvm-check/NidoPqNativeCheck.kt.
// Uso: KOTLINC=<ruta> node scripts/pqc-jni-check.mjs [n] [--github]
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, realpathSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const N = Number(process.argv[2]) || 60;
const github = process.argv.includes("--github");
const P2P = "modules/nido-p2p";
const CPP = `${P2P}/android/src/main/cpp`;
const KT = `${P2P}/android/src/main/java/expo/modules/nidop2p`;
const work = mkdtempSync(join(tmpdir(), "pqc-jni-"));
const run = (cmd, args, input) => execFileSync(cmd, args, { encoding: "utf8", input, maxBuffer: 1 << 28, stdio: ["pipe", "pipe", "inherit"] });

const java = realpathSync(run("sh", ["-c", "command -v java"]).trim());
const jdk = join(dirname(java), "..", "include");
const arm = process.arch === "arm64";
for (const [lib, name, prefix] of [
  ["nidomlkem", "mlkem", "MLK"],
  ["nidomldsa", "mldsa", "MLD"],
]) {
  run("gcc", [
    "-O2", "-std=c99", "-Wall", "-Wextra", "-Werror", "-fPIC", "-shared", "-fvisibility=hidden",
    ...(arm ? [] : [`-DNIDO_${name.toUpperCase()}_PORTABLE`]),
    `-D${prefix}_CONFIG_FILE="nido_${name}_config.h"`,
    `-I${CPP}`, `-I${jdk}`, `-I${join(jdk, "linux")}`,
    "-o", join(work, `lib${lib}.so`),
    `${CPP}/nido_${name}.c`, `${CPP}/nido_${name}_jni.c`,
    ...(arm ? [`${CPP}/${name}-native/${name}_native_asm.S`] : []),
  ]);
}
const jar = join(work, "check.jar");
run(process.env.KOTLINC || "kotlinc", [
  `${KT}/NidoPqcHex.kt`, `${KT}/NidoPqc.kt`, `${KT}/NidoPqSig.kt`, `${P2P}/jvm-check/NidoPqNativeCheck.kt`,
  "-include-runtime", "-nowarn", "-d", jar,
]);

const hex = (b) => Buffer.from(b).toString("hex");
const u8 = (b) => new Uint8Array(b);
const lines = [];
const expected = [];
for (let i = 0; i < N; i++) {
  const [seed, rnd, ctx, msg] = [32, 32, 1 + (randomBytes(1)[0] % 255), 1 + (randomBytes(2).readUInt16LE() % 6000)].map((n) => randomBytes(n));
  const kp = ml_dsa65.keygen(u8(seed));
  lines.push(`S ${hex(seed)} ${hex(ctx)} ${hex(msg)} ${hex(rnd)}`);
  expected.push(`${hex(kp.publicKey)} ${hex(ml_dsa65.sign(u8(msg), kp.secretKey, { context: u8(ctx), extraEntropy: u8(rnd) }))}`);
  const [coins, m] = [randomBytes(64), randomBytes(32)];
  const k = ml_kem768.keygen(u8(coins));
  const e = ml_kem768.encapsulate(k.publicKey, u8(m));
  lines.push(`K ${hex(coins)} ${hex(m)}`);
  expected.push(`${hex(k.publicKey)}${hex(k.secretKey)} ${hex(e.cipherText)}${hex(e.sharedSecret)}`);
}
// -Xcheck:jni avisa de cualquier uso indebido de JNI.
const got = run("java", ["-Xcheck:jni", `-Djava.library.path=${work}`, "-cp", jar, "expo.modules.nidop2p.NidoPqNativeCheckKt"], lines.join("\n") + "\n").trim().split("\n");
const different = expected.findIndex((e, i) => e !== got[i]);
const title = `Puente JNI poscuántico (${process.arch})`;
if (got.length !== expected.length || different >= 0) {
  const msg = got.length !== expected.length ? `salieron ${got.length} líneas de ${expected.length}: ${got.at(-1).slice(0, 200)}` : `DISTINTOS en la operación ${different}`;
  console.log(github ? `::error title=${title}::${msg}` : msg);
  process.exit(1);
}
const msg = `IGUALES: ${N} firmas ML-DSA-65 y ${N} secretos ML-KEM-768 por Kotlin y JNI, y los tamaños malos se rechazan`;
console.log(github ? `::notice title=${title}::${msg}` : msg);
