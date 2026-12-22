/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidop2p

/**
 * NidoPqSig — ML-DSA-65 (FIPS 204) nativo, de mldsa-native v2.1.0
 * (src/main/cpp/mldsa-native, vendorizado sin cambios).
 *
 * Por qué nativo: firmar en JS cuesta hasta décimas de segundo en un
 * teléfono, en el hilo que mueve la pantalla, y la versión JS no es de tiempo
 * constante. mldsa-native es la de AWS-LC y libOQS: su C tiene memoria y
 * desbordamientos verificados con CBMC, y en AArch64 su ensamblador está
 * verificado (corrección, memoria y tiempo constante) con HOL-Light.
 *
 * Solo entra y sale la semilla de 32 bytes: la clave secreta desplegada vive
 * y muere en C. Antes de usarlo, el lado TS (src/p2p/pqSig.ts) lo pasa por
 * respuestas conocidas; si algo no cuadra, sigue con la versión JS.
 */
object NidoPqSig {
  val available: Boolean = try {
    System.loadLibrary("nidomldsa")
    true
  } catch (t: Throwable) {
    false
  }

  @JvmStatic private external fun nativePublicKey(seed: ByteArray): ByteArray?
  @JvmStatic private external fun nativeSign(seed: ByteArray, ctx: ByteArray, msg: ByteArray, rnd: ByteArray): ByteArray?
  @JvmStatic private external fun nativeVerify(pk: ByteArray, ctx: ByteArray, msg: ByteArray, sig: ByteArray): Boolean

  /** Semilla (32 B en hex) → clave pública en hex, o null. */
  fun publicKey(seedHex: String): String? {
    if (!available) return null
    val seed = NidoPqcHex.fromHex(seedHex) ?: return null
    return try {
      nativePublicKey(seed)?.let(NidoPqcHex::toHex)
    } finally {
      seed.fill(0)
    }
  }

  /** Firma `msg` con `ctx` y 32 B al azar (todo en hex) → firma en hex, o null. */
  fun sign(seedHex: String, ctxHex: String, msgHex: String, rndHex: String): String? {
    if (!available) return null
    val seed = NidoPqcHex.fromHex(seedHex) ?: return null
    return try {
      val ctx = NidoPqcHex.fromHex(ctxHex) ?: return null
      val msg = NidoPqcHex.fromHex(msgHex) ?: return null
      val rnd = NidoPqcHex.fromHex(rndHex) ?: return null
      nativeSign(seed, ctx, msg, rnd)?.let(NidoPqcHex::toHex)
    } finally {
      seed.fill(0)
    }
  }

  /** ¿La firma vale para esta clave, contexto y mensaje? Ante la duda, no. */
  fun verify(pkHex: String, ctxHex: String, msgHex: String, sigHex: String): Boolean {
    if (!available) return false
    val pk = NidoPqcHex.fromHex(pkHex) ?: return false
    val ctx = NidoPqcHex.fromHex(ctxHex) ?: return false
    val msg = NidoPqcHex.fromHex(msgHex) ?: return false
    val sig = NidoPqcHex.fromHex(sigHex) ?: return false
    return nativeVerify(pk, ctx, msg, sig)
  }
}
