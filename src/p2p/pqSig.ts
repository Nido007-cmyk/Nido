/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * pqSig.ts — ML-DSA-65 (FIPS 204), la firma de la identidad poscuántica.
 *
 * En el teléfono firma mldsa-native (C nativo, el de AWS-LC y libOQS: memoria
 * verificada con CBMC; en AArch64, ensamblador verificado con HOL-Light,
 * también de tiempo constante). @noble/post-quantum (JS puro) queda de
 * respaldo: en tests y si el build no trae la parte nativa. En JS una firma
 * llega a costar décimas de segundo en el hilo que mueve la pantalla.
 *
 * Antes de usar la nativa se le hace UNA vez una prueba con respuestas
 * conocidas: la clave y la firma de unos valores fijos, y que rechace una
 * firma y un mensaje cambiados. Si algo no cuadra, se usa la JS. Que las dos
 * den los mismos bytes con cualquier valor lo comprueba la CI (pqc.yml).
 *
 * De la clave secreta solo circula la semilla de 32 bytes. La aleatoriedad la
 * pone NIDO, como en pq.ts.
 */
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { fromHex, sha512, toHex, utf8Encode } from "./crypto";

export const SIG_SEED_BYTES = 32;
export const SIG_PUBLIC_KEY_BYTES = 1952;
export const SIG_BYTES = 3309;

/** ML-DSA-65 con contexto (1 a 255 bytes) y aleatoriedad externa (32 bytes). */
export interface SigImpl {
  publicKey(seed: Uint8Array): Uint8Array;
  sign(seed: Uint8Array, message: Uint8Array, context: Uint8Array, rnd: Uint8Array): Uint8Array;
  verify(publicKey: Uint8Array, message: Uint8Array, context: Uint8Array, signature: Uint8Array): boolean;
}

const jsImpl: SigImpl = {
  publicKey: (seed) => {
    const kp = ml_dsa65.keygen(seed);
    kp.secretKey.fill(0);
    return kp.publicKey;
  },
  sign: (seed, message, context, rnd) => {
    const { secretKey } = ml_dsa65.keygen(seed);
    try {
      return ml_dsa65.sign(message, secretKey, { context, extraEntropy: rnd });
    } finally {
      secretKey.fill(0);
    }
  },
  verify: (publicKey, message, context, signature) => ml_dsa65.verify(signature, message, publicKey, { context }),
};

interface NativeMldsa {
  publicKey(seedHex: string): string | null;
  sign(seedHex: string, ctxHex: string, msgHex: string, rndHex: string): string | null;
  verify(pkHex: string, ctxHex: string, msgHex: string, sigHex: string): boolean;
}

/** Envuelve el módulo nativo con la misma forma que la JS (lanza si falla). */
export function nativeSigImpl(n: NativeMldsa): SigImpl {
  const need = (h: string | null, bytes: number): Uint8Array => {
    if (typeof h !== "string" || h.length !== bytes * 2) throw new Error("ML-DSA nativo: respuesta inválida.");
    return fromHex(h);
  };
  return {
    publicKey: (seed) => need(n.publicKey(toHex(seed)), SIG_PUBLIC_KEY_BYTES),
    sign: (seed, message, context, rnd) => need(n.sign(toHex(seed), toHex(context), toHex(message), toHex(rnd)), SIG_BYTES),
    verify: (publicKey, message, context, signature) =>
      n.verify(toHex(publicKey), toHex(context), toHex(message), toHex(signature)) === true,
  };
}

/** Los valores fijos de la prueba, y lo que tienen que dar. */
export const SIG_KNOWN = {
  seed: new Uint8Array(32).map((_, i) => (i * 7 + 1) & 0xff),
  rnd: new Uint8Array(32).map((_, i) => (i * 13 + 5) & 0xff),
  message: new Uint8Array(200).map((_, i) => (i * 11 + 3) & 0xff),
  context: utf8Encode("nido-mldsa-kat"),
  publicKeySha512: "7b8fae138b971692db2b0026b7c1f65a8772331a7693045bd6c76ce679612a09794ea82cc6d58d4459fd8728126d1ffc62cb2aff4ab66b28582727deac5c9647",
  signatureSha512: "aa1de2414ede947edff5599167ba2580cd73610a878ad788173c6db7bdd5dc392d7a299030bb8f00bfe9385512e1b58c4a89e73fa41f079c8432b6aade811836",
} as const;

/** ¿`candidate` da las respuestas conocidas y rechaza lo que debe? Nunca lanza. */
export function sigImplWorks(candidate: SigImpl): boolean {
  try {
    const k = SIG_KNOWN;
    const pk = candidate.publicKey(k.seed);
    if (toHex(sha512(pk)) !== k.publicKeySha512) return false;
    const sig = candidate.sign(k.seed, k.message, k.context, k.rnd);
    if (toHex(sha512(sig)) !== k.signatureSha512) return false;
    if (!candidate.verify(pk, k.message, k.context, sig)) return false;
    const other = (b: Uint8Array): Uint8Array => b.map((x, i) => (i === b.length >> 1 ? x ^ 1 : x));
    return (
      !candidate.verify(pk, k.message, k.context, other(sig)) &&
      !candidate.verify(pk, other(k.message), k.context, sig) &&
      !candidate.verify(pk, k.message, other(k.context), sig) &&
      !candidate.verify(other(pk), k.message, k.context, sig)
    );
  } catch {
    return false;
  }
}

type Backend = "mldsa-native" | "noble";
let chosen: { impl: SigImpl; name: Backend } | null = null;

/** Solo tests: fuerza una implementación (null = volver a elegir). */
export function setSigImplForTests(impl: SigImpl | null, name: Backend = "noble"): void {
  chosen = impl ? { impl, name } : null;
}

function impl(): SigImpl {
  if (chosen) return chosen.impl;
  let picked: { impl: SigImpl; name: Backend } = { impl: jsImpl, name: "noble" };
  try {
    // require perezoso: en Node/tests el módulo nativo no existe.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const m = require("nido-p2p") as { mldsaNative?: NativeMldsa | null };
    if (m?.mldsaNative) {
      const n = nativeSigImpl(m.mldsaNative);
      if (sigImplWorks(n)) picked = { impl: n, name: "mldsa-native" };
    }
  } catch {
    /* sin módulo nativo: JS */
  }
  chosen = picked;
  return picked.impl;
}

/** Qué implementación de ML-DSA está en uso (para diagnóstico). */
export function sigBackend(): Backend {
  impl();
  return chosen!.name;
}

export function sigPublicKey(seed: Uint8Array): Uint8Array {
  if (seed.length !== SIG_SEED_BYTES) throw new Error("ML-DSA: semilla inválida.");
  return impl().publicKey(seed);
}

export function sigSign(seed: Uint8Array, message: Uint8Array, context: Uint8Array, rnd: Uint8Array): Uint8Array {
  if (seed.length !== SIG_SEED_BYTES || rnd.length !== 32) throw new Error("ML-DSA: semilla inválida.");
  return impl().sign(seed, message, context, rnd);
}

/** Nunca lanza: lo que no se puede comprobar no vale. */
export function sigVerify(publicKey: Uint8Array, message: Uint8Array, context: Uint8Array, signature: Uint8Array): boolean {
  if (publicKey.length !== SIG_PUBLIC_KEY_BYTES || signature.length !== SIG_BYTES) return false;
  try {
    return impl().verify(publicKey, message, context, signature);
  } catch {
    return false;
  }
}
