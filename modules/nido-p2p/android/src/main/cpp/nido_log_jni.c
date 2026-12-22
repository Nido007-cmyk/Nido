// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// El motor del modelo (llama.rn) escribe en el registro del sistema, en cada
// respuesta y en cada búsqueda, las fichas de todo el texto que lee: números que
// se vuelven a convertir en palabras con el vocabulario del modelo, que es
// público. El registro no lo leen otras apps, pero sí viaja en los informes de
// errores de Android y se ve con un cable. Aquí se descartan esas líneas y pasan
// las demás, avisos y fallos incluidos.
#include <android/log.h>
#include <dlfcn.h>
#include <jni.h>
#include <string.h>

// Existen desde Android 11 (API 30) y la app llega más atrás: se buscan al arrancar.
typedef void (*nido_set_logger)(__android_logger_function);
static __android_logger_function to_logd;

/** Lo de llama.rn por debajo de aviso, y el fallo que repite el texto («embd: …»). */
static int carries_text(const struct __android_log_message *m) {
  if (m->tag == NULL || strcmp(m->tag, "RNLlama") != 0) return 0;
  return m->priority < ANDROID_LOG_WARN || (m->message != NULL && strstr(m->message, "embd: ") != NULL);
}

static void keep(const struct __android_log_message *m) {
  if (!carries_text(m)) to_logd(m);
}

JNIEXPORT jboolean JNICALL Java_expo_modules_nidop2p_NidoLog_filter(JNIEnv *env, jobject self) {
  (void)env;
  (void)self;
  nido_set_logger set_logger = (nido_set_logger)dlsym(RTLD_DEFAULT, "__android_log_set_logger");
  to_logd = (__android_logger_function)dlsym(RTLD_DEFAULT, "__android_log_logd_logger");
  if (set_logger == NULL || to_logd == NULL) return JNI_FALSE;
  set_logger(keep);
  return JNI_TRUE;
}
