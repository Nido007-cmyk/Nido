// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.nidop2p

import android.util.Log

/** Lo que se le escribe a NIDO no pasa por el registro del sistema (ver nido_log_jni.c). Se pone al arrancar, antes de que exista ningún modelo. */
internal object NidoLog {
  fun install() {
    val on = try {
      System.loadLibrary("nidolog")
      filter()
    } catch (e: UnsatisfiedLinkError) {
      false
    }
    // Antes de Android 11 no hay cómo filtrarlo: queda dicho en docs/security.
    if (!on) Log.w("NidoLog", "sin filtro del registro en este Android")
  }

  private external fun filter(): Boolean
}
