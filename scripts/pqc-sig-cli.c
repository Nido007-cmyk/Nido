/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * pqc-sig-cli.c — CI: el ML-DSA-65 nativo de NIDO (mismo C y misma
 * configuración que el APK) compilado para el ordenador de CI. Recibe
 * seed(32), rnd(32), contexto y mensaje en hex; imprime pk, sk y la firma, y
 * comprueba por su cuenta que esa firma vale y que cambiar un solo bit de la
 * firma, del mensaje, del contexto o de la clave la invalida.
 * scripts/pqc-crosscheck.mjs lo compara con @noble/post-quantum.
 */
#include <stdio.h>
#include <string.h>
#include "nido_mldsa.h"

static uint8_t pk[NIDO_MLDSA_PK_BYTES], sk[NIDO_MLDSA_SK_BYTES], sig[NIDO_MLDSA_SIG_BYTES];
static uint8_t seed[32], rnd[32], ctx[256], msg[NIDO_MLDSA_MAX_MSG_BYTES];

static size_t unhex(const char *h, uint8_t *o, size_t max) {
  size_t n = strlen(h) / 2;
  if (n > max) n = max;
  for (size_t i = 0; i < n; i++) {
    unsigned v = 0;
    if (sscanf(h + 2 * i, "%2x", &v) != 1) return 0;
    o[i] = (uint8_t)v;
  }
  return n;
}

static void hex(const uint8_t *b, size_t n) {
  for (size_t i = 0; i < n; i++) printf("%02x", b[i]);
  printf("\n");
}

int main(int c, char **v) {
  if (c < 5) return 2;
  if (unhex(v[1], seed, 32) != 32 || unhex(v[2], rnd, 32) != 32) return 2;
  const size_t nc = unhex(v[3], ctx, 255), nm = unhex(v[4], msg, sizeof msg);
  if (nc == 0 || nm == 0) return 2;
  if (nido_mldsa_keypair(seed, pk, sk)) return 3;
  if (nido_mldsa_sign(sk, msg, nm, ctx, nc, rnd, sig)) return 4;
  if (nido_mldsa_verify(pk, msg, nm, ctx, nc, sig)) return 5;
  hex(pk, sizeof pk);
  hex(sk, sizeof sk);
  hex(sig, sizeof sig);
  uint8_t *parts[] = {sig, msg, ctx, pk};
  const size_t sizes[] = {sizeof sig, nm, nc, sizeof pk};
  for (int i = 0; i < 4; i++) {
    const size_t at = rnd[i] * sizes[i] / 256;
    parts[i][at] ^= (uint8_t)(1u << (rnd[i + 4] & 7));
    if (nido_mldsa_verify(pk, msg, nm, ctx, nc, sig) == 0) return 10 + i;
    parts[i][at] ^= (uint8_t)(1u << (rnd[i + 4] & 7));
  }
  if (nido_mldsa_verify(pk, msg, nm, ctx, nc, sig)) return 6;
  return 0;
}
