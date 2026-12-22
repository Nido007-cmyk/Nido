/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * nido_mldsa.h — ML-DSA-65 (FIPS 204) de mldsa-native, con aleatoriedad
 * externa. Todas devuelven 0 si va bien.
 */
#ifndef NIDO_MLDSA_H
#define NIDO_MLDSA_H

#include <stddef.h>
#include <stdint.h>

#define NIDO_MLDSA_PK_BYTES 1952
#define NIDO_MLDSA_SK_BYTES 4032
#define NIDO_MLDSA_SIG_BYTES 3309
/* Lo más largo que se firma: de sobra para un arranque de conexión. */
#define NIDO_MLDSA_MAX_MSG_BYTES 16384

/* seed (32 B) como ML-DSA.KeyGen_internal de FIPS 204. */
int nido_mldsa_keypair(const uint8_t seed[32], uint8_t pk[NIDO_MLDSA_PK_BYTES],
                       uint8_t sk[NIDO_MLDSA_SK_BYTES]);
/* ML-DSA.Sign con contexto (hasta 255 B) y `rnd` de 32 B puesto por quien llama. */
int nido_mldsa_sign(const uint8_t sk[NIDO_MLDSA_SK_BYTES], const uint8_t *msg, size_t msg_len,
                    const uint8_t *ctx, size_t ctx_len, const uint8_t rnd[32],
                    uint8_t sig[NIDO_MLDSA_SIG_BYTES]);
/* ML-DSA.Verify: 0 solo si la firma es válida. */
int nido_mldsa_verify(const uint8_t pk[NIDO_MLDSA_PK_BYTES], const uint8_t *msg, size_t msg_len,
                      const uint8_t *ctx, size_t ctx_len, const uint8_t sig[NIDO_MLDSA_SIG_BYTES]);

#endif
