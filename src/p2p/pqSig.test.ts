/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Elección de la implementación de ML-DSA-65: la nativa solo si pasa las
 * respuestas conocidas; si no (o si no está), la JS. Aquí se prueba con
 * módulos nativos simulados. Que el C de verdad y la JS den los mismos bytes,
 * y que el puente de Android funcione, lo comprueba la CI (pqc.yml).
 */
import { afterEach, describe, expect, it } from "vitest";
import { ml_dsa65 } from "@noble/post-quantum/ml-dsa.js";
import { fromHex, sha512, toHex, utf8Encode } from "./crypto";
import {
  nativeSigImpl,
  setSigImplForTests,
  SIG_KNOWN,
  sigBackend,
  sigImplWorks,
  sigPublicKey,
  sigSign,
  sigVerify,
} from "./pqSig";

/** "Nativo" simulado que en realidad llama a la JS (debe pasar el control). */
const honest = {
  publicKey: (s: string): string | null => toHex(ml_dsa65.keygen(fromHex(s)).publicKey),
  sign: (s: string, c: string, m: string, r: string): string | null =>
    toHex(ml_dsa65.sign(fromHex(m), ml_dsa65.keygen(fromHex(s)).secretKey, { context: fromHex(c), extraEntropy: fromHex(r) })),
  verify: (pk: string, c: string, m: string, sig: string): boolean =>
    ml_dsa65.verify(fromHex(sig), fromHex(m), fromHex(pk), { context: fromHex(c) }),
};
const flipLast = (h: string | null) => (h ? h.slice(0, -2) + (h.endsWith("00") ? "01" : "00") : h);

afterEach(() => setSigImplForTests(null));

describe("ML-DSA-65 nativo con control de respuestas conocidas", () => {
  it("en Node (sin módulo nativo) se usa la JS, y da las respuestas conocidas", () => {
    expect(sigBackend()).toBe("noble");
    const k = SIG_KNOWN;
    expect(toHex(sha512(sigPublicKey(k.seed)))).toBe(k.publicKeySha512);
    expect(toHex(sha512(sigSign(k.seed, k.message, k.context, k.rnd)))).toBe(k.signatureSha512);
  });

  it("un nativo correcto pasa el control", () => {
    expect(sigImplWorks(nativeSigImpl(honest))).toBe(true);
  });

  it("uno que falla en un byte, que lo da todo por bueno o que devuelve basura NO pasa, y no lanza", () => {
    const bad: Array<Partial<typeof honest>> = [
      { publicKey: (s) => flipLast(honest.publicKey(s)) },
      { sign: (s, c, m, r) => flipLast(honest.sign(s, c, m, r)) },
      // Ignora la aleatoriedad que le pasamos: firmaría siempre igual.
      { sign: (s, c, m) => honest.sign(s, c, m, "00".repeat(32)) },
      { verify: () => true },
      { verify: () => false },
      // Verifica sin mirar el contexto, el mensaje o la clave.
      { verify: (pk, _c, m, sig) => honest.verify(pk, toHex(SIG_KNOWN.context), m, sig) },
      { verify: (pk, c, _m, sig) => honest.verify(pk, c, toHex(SIG_KNOWN.message), sig) },
      { verify: (_pk, c, m, sig) => honest.verify(honest.publicKey(toHex(SIG_KNOWN.seed))!, c, m, sig) },
      { publicKey: () => "zz" },
      { publicKey: () => null },
      { sign: () => null },
      {
        sign: () => {
          throw new Error("JNI");
        },
      },
    ];
    for (const [i, b] of bad.entries()) expect(sigImplWorks(nativeSigImpl({ ...honest, ...b })), `caso ${i}`).toBe(false);
  });

  it("con el nativo elegido, lo que firma uno lo comprueba el otro", () => {
    const seed = new Uint8Array(32).fill(9);
    const rnd = new Uint8Array(32).fill(4);
    const msg = utf8Encode("hola");
    const ctx = utf8Encode("c");
    const js = { pk: sigPublicKey(seed), sig: sigSign(seed, msg, ctx, rnd) };
    setSigImplForTests(nativeSigImpl(honest), "mldsa-native");
    expect(sigBackend()).toBe("mldsa-native");
    expect(sigVerify(js.pk, msg, ctx, js.sig)).toBe(true);
    expect(toHex(sigSign(seed, msg, ctx, rnd))).toBe(toHex(js.sig));
    expect(sigVerify(js.pk, utf8Encode("adiós"), ctx, js.sig)).toBe(false);
  });

  it("comprobar no lanza nunca: tamaños raros o un nativo roto son un no", () => {
    const pk = sigPublicKey(new Uint8Array(32));
    const ctx = utf8Encode("c");
    expect(sigVerify(pk.slice(1), ctx, ctx, new Uint8Array(3309))).toBe(false);
    expect(sigVerify(pk, ctx, ctx, new Uint8Array(3308))).toBe(false);
    setSigImplForTests({
      publicKey: () => pk,
      sign: () => pk,
      verify: () => {
        throw new Error("JNI");
      },
    });
    expect(sigVerify(pk, ctx, ctx, new Uint8Array(3309))).toBe(false);
    expect(() => sigPublicKey(new Uint8Array(31))).toThrow();
    expect(() => sigSign(new Uint8Array(32), ctx, ctx, new Uint8Array(31))).toThrow();
  });
});
