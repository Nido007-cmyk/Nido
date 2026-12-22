/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * nido_mldsa_jni.c — puente JNI de ML-DSA-65 (mldsa-native) para
 * expo.modules.nidop2p.NidoPqSig. La clave secreta desplegada (4 KB) se
 * calcula aquí de la semilla, se usa y se borra: nunca sale a Java ni a JS.
 * Devuelve null (o false) ante cualquier error: tamaños incorrectos, sin
 * memoria o firma que no vale.
 */
#include <jni.h>
#include <stdlib.h>

#include "nido_mldsa.h"

#define SEED_BYTES 32
#define MAX_CTX_BYTES 255

static void nido_zero(void *p, size_t n) {
  volatile unsigned char *v = (volatile unsigned char *)p;
  while (n--) *v++ = 0;
}

/* Copia un byte[] de Java de tamaño exacto `want` a `out`. 0 si va bien. */
static int nido_take(JNIEnv *env, jbyteArray arr, uint8_t *out, jsize want) {
  if (arr == NULL || (*env)->GetArrayLength(env, arr) != want) return -1;
  (*env)->GetByteArrayRegion(env, arr, 0, want, (jbyte *)out);
  return (*env)->ExceptionCheck(env) ? -1 : 0;
}

/* Como nido_take, con tope y tamaño libre (el tamaño sale en `len`). */
static int nido_take_upto(JNIEnv *env, jbyteArray arr, uint8_t *out, jsize max, size_t *len) {
  const jsize n = arr == NULL ? -1 : (*env)->GetArrayLength(env, arr);
  if (n < 1 || n > max) return -1;
  *len = (size_t)n;
  return nido_take(env, arr, out, n);
}

static jbyteArray nido_give(JNIEnv *env, const uint8_t *a, jsize n) {
  jbyteArray out = (*env)->NewByteArray(env, n);
  if (out != NULL) (*env)->SetByteArrayRegion(env, out, 0, n, (const jbyte *)a);
  return out;
}

/* Todo lo que ocupa una operación, junto: se reserva y se borra de una vez. */
typedef struct {
  uint8_t seed[SEED_BYTES], rnd[SEED_BYTES], ctx[MAX_CTX_BYTES];
  uint8_t pk[NIDO_MLDSA_PK_BYTES], sk[NIDO_MLDSA_SK_BYTES], sig[NIDO_MLDSA_SIG_BYTES];
  uint8_t msg[NIDO_MLDSA_MAX_MSG_BYTES];
  size_t ctx_len, msg_len;
} nido_sig_work;

static void nido_release(nido_sig_work *w) {
  if (w == NULL) return;
  nido_zero(w, sizeof *w);
  free(w);
}

/* seed(32) → pk(1952) */
JNIEXPORT jbyteArray JNICALL
Java_expo_modules_nidop2p_NidoPqSig_nativePublicKey(JNIEnv *env, jclass clazz, jbyteArray seedArr) {
  (void)clazz;
  jbyteArray out = NULL;
  nido_sig_work *w = calloc(1, sizeof *w);
  if (w != NULL && nido_take(env, seedArr, w->seed, SEED_BYTES) == 0 && nido_mldsa_keypair(w->seed, w->pk, w->sk) == 0) {
    out = nido_give(env, w->pk, NIDO_MLDSA_PK_BYTES);
  }
  nido_release(w);
  return out;
}

/* seed(32), ctx(1..255), msg, rnd(32) → sig(3309) */
JNIEXPORT jbyteArray JNICALL
Java_expo_modules_nidop2p_NidoPqSig_nativeSign(JNIEnv *env, jclass clazz, jbyteArray seedArr, jbyteArray ctxArr,
                                               jbyteArray msgArr, jbyteArray rndArr) {
  (void)clazz;
  jbyteArray out = NULL;
  nido_sig_work *w = calloc(1, sizeof *w);
  if (w != NULL && nido_take(env, seedArr, w->seed, SEED_BYTES) == 0 && nido_take(env, rndArr, w->rnd, SEED_BYTES) == 0 &&
      nido_take_upto(env, ctxArr, w->ctx, MAX_CTX_BYTES, &w->ctx_len) == 0 &&
      nido_take_upto(env, msgArr, w->msg, NIDO_MLDSA_MAX_MSG_BYTES, &w->msg_len) == 0 &&
      nido_mldsa_keypair(w->seed, w->pk, w->sk) == 0 &&
      nido_mldsa_sign(w->sk, w->msg, w->msg_len, w->ctx, w->ctx_len, w->rnd, w->sig) == 0) {
    out = nido_give(env, w->sig, NIDO_MLDSA_SIG_BYTES);
  }
  nido_release(w);
  return out;
}

/* pk(1952), ctx(1..255), msg, sig(3309) → ¿vale la firma? */
JNIEXPORT jboolean JNICALL
Java_expo_modules_nidop2p_NidoPqSig_nativeVerify(JNIEnv *env, jclass clazz, jbyteArray pkArr, jbyteArray ctxArr,
                                                 jbyteArray msgArr, jbyteArray sigArr) {
  (void)clazz;
  jboolean ok = JNI_FALSE;
  nido_sig_work *w = calloc(1, sizeof *w);
  if (w != NULL && nido_take(env, pkArr, w->pk, NIDO_MLDSA_PK_BYTES) == 0 &&
      nido_take(env, sigArr, w->sig, NIDO_MLDSA_SIG_BYTES) == 0 &&
      nido_take_upto(env, ctxArr, w->ctx, MAX_CTX_BYTES, &w->ctx_len) == 0 &&
      nido_take_upto(env, msgArr, w->msg, NIDO_MLDSA_MAX_MSG_BYTES, &w->msg_len) == 0 &&
      nido_mldsa_verify(w->pk, w->msg, w->msg_len, w->ctx, w->ctx_len, w->sig) == 0) {
    ok = JNI_TRUE;
  }
  nido_release(w);
  return ok;
}
