/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * nido_mldsa.c — build monolítico de mldsa-native (ver nido_mldsa_config.h)
 * y las tres funciones que usa NIDO.
 */
#include "nido_mldsa.h"

#include "mldsa-native/mldsa_native.c"
#include "mldsa-native/mldsa_native.h"

int nido_mldsa_keypair(const uint8_t seed[32], uint8_t pk[NIDO_MLDSA_PK_BYTES],
                       uint8_t sk[NIDO_MLDSA_SK_BYTES]) {
  return nido_mldsa65_keypair_internal(pk, sk, seed);
}

int nido_mldsa_sign(const uint8_t sk[NIDO_MLDSA_SK_BYTES], const uint8_t *msg, size_t msg_len,
                    const uint8_t *ctx, size_t ctx_len, const uint8_t rnd[32],
                    uint8_t sig[NIDO_MLDSA_SIG_BYTES]) {
  uint8_t prefix[MLD_DOMAIN_SEPARATION_MAX_BYTES];
  const size_t n = nido_mldsa65_prepare_domain_separation_prefix(prefix, NULL, 0, ctx, ctx_len, MLD_PREHASH_NONE);
  if (n == 0) return -1;
  return nido_mldsa65_signature_internal(sig, msg, msg_len, prefix, n, rnd, sk, 0);
}

int nido_mldsa_verify(const uint8_t pk[NIDO_MLDSA_PK_BYTES], const uint8_t *msg, size_t msg_len,
                      const uint8_t *ctx, size_t ctx_len, const uint8_t sig[NIDO_MLDSA_SIG_BYTES]) {
  return nido_mldsa65_verify(sig, msg, msg_len, ctx, ctx_len, pk);
}
