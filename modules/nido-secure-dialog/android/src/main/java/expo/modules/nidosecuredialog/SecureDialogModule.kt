/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidosecuredialog

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.graphics.Color
import android.graphics.drawable.ColorDrawable
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.appcompat.app.AlertDialog
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.atomic.AtomicBoolean

/**
 * R3 — Secure confirmation dialogs.
 *
 * P-F2 set FLAG_SECURE on MainActivity's window, but FLAG_SECURE is a
 * per-Window flag: React Native's Alert.alert() shows through RN's
 * AlertFragment (a DialogFragment), which creates its own AlertDialog on a
 * SEPARATE Android window whose flags are independent of the activity's.
 * So the activity flag never covered the agent-confirmation and
 * pairing-fingerprint dialogs.
 *
 * This module shows a two-button confirmation AlertDialog and sets
 * FLAG_SECURE on the DIALOG's own window before showing it — the only
 * surface the flag can land on to protect that dialog's pixels.
 *
 * It looks like the rest of NIDO (NidoDialogView), in the theme the app sends
 * with setDialogStyle; the look never changes what a tap means.
 */
class SecureDialogModule : Module() {
  @Volatile private var style: DialogStyle? = null

  /**
   * Offensive audit (0.1.18): the backup key was copied with a plain
   * clipboard write, so it showed in the keyboard's clipboard preview and
   * stayed in clipboard history (Gboard / Samsung keep it). Marked as
   * sensitive, Android 13+ hides it from previews and keyboards don't save
   * it; clearIfEquals() lets JS remove it after a short time.
   */
  private fun clipboard(): ClipboardManager? =
    (appContext.reactContext ?: appContext.currentActivity)
      ?.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager

  private fun onMain(promise: Promise, block: () -> Any) {
    Handler(Looper.getMainLooper()).post {
      try {
        promise.resolve(block())
      } catch (e: Exception) {
        promise.reject("CLIPBOARD_ERROR", "NidoSecureDialog: ${e.message}", e)
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("NidoSecureDialog")

    /*
     * 0.1.79 — «Permitir capturas de pantalla» (opcional, apagado por
     * defecto). MainActivity arranca SIEMPRE con FLAG_SECURE
     * (plugins/withFlagSecure.js); JS solo lo quita si la persona lo pidió
     * y ninguna pantalla con secretos está a la vista. Resuelve con el
     * estado aplicado.
     */
    AsyncFunction("setWindowSecure") { secure: Boolean, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("NO_ACTIVITY", "NidoSecureDialog: no current activity", null)
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          if (secure) {
            activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
          } else {
            activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
          }
          promise.resolve(secure)
        } catch (e: Exception) {
          promise.reject("WINDOW_ERROR", "NidoSecureDialog: ${e.message}", e)
        }
      }
    }

    AsyncFunction("copySensitive") { text: String, promise: Promise ->
      onMain(promise) {
        val cm = clipboard() ?: throw IllegalStateException("no clipboard")
        val clip = ClipData.newPlainText("NIDO", text)
        val extras = PersistableBundle()
        // ClipDescription.EXTRA_IS_SENSITIVE (API 33); the same key is read by
        // keyboards on older versions too.
        extras.putBoolean("android.content.extra.IS_SENSITIVE", true)
        clip.description.extras = extras
        cm.setPrimaryClip(clip)
        true
      }
    }

    AsyncFunction("clearClipboardIfEquals") { text: String, promise: Promise ->
      onMain(promise) {
        val cm = clipboard() ?: return@onMain false
        val current = try {
          cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.text?.toString()
        } catch (_: Exception) {
          null
        }
        if (current != text) return@onMain false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) cm.clearPrimaryClip()
        else cm.setPrimaryClip(ClipData.newPlainText("", ""))
        true
      }
    }

    /**
     * 0.1.46 — teclado incógnito (como Signal). Marca el campo de texto que
     * tiene el foco con IME_FLAG_NO_PERSONALIZED_LEARNING: el teclado no debe
     * aprender ni guardar lo que se escribe en NIDO (diccionario personal,
     * sugerencias, historial). Recorre todas las ventanas de la app
     * (API 29+), así cubre también los Modal de React Native, que viven en
     * otra ventana. Devuelve cuántos campos marcó (0 si ninguno).
     */
    AsyncFunction("applyIncognitoKeyboard") { promise: Promise ->
      onMain(promise) {
        val roots: List<View> =
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
              android.view.inspector.WindowInspector.getGlobalWindowViews()
            } catch (_: Exception) {
              emptyList()
            }
          } else {
            emptyList()
          }
        val all = roots.ifEmpty { listOfNotNull(appContext.currentActivity?.window?.decorView) }
        val flag = EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING
        var applied = 0
        for (root in all) {
          val field = root.findFocus() as? EditText ?: continue
          if ((field.imeOptions and flag) == 0) {
            field.imeOptions = field.imeOptions or flag
            (field.context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager)
              ?.restartInput(field)
          }
          applied++
        }
        applied
      }
    }

    /** El tema de NIDO para sus diálogos. Uno incompleto no cambia nada: se queda el anterior. */
    Function("setDialogStyle") { values: Map<String, Any?> ->
      try {
        style = DialogStyle(values)
        true
      } catch (_: RuntimeException) {
        false
      }
    }

    AsyncFunction("showSecureAlert") {
        title: String,
        message: String,
        cancelLabel: String,
        confirmLabel: String,
        cancelable: Boolean,
        danger: Boolean,
        promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(
          "NO_ACTIVITY",
          "NidoSecureDialog: no current activity; cannot show a secure dialog",
          null
        )
        return@AsyncFunction
      }
      activity.runOnUiThread {
        try {
          val settled = AtomicBoolean(false)
          fun settle(value: Boolean) {
            if (settled.compareAndSet(false, true)) {
              promise.resolve(value)
            }
          }
          val builder = AlertDialog.Builder(activity).setCancelable(cancelable)
          val look = style
          var shown: AlertDialog? = null
          if (look != null) {
            // Con el aspecto de NIDO. Cancelar no contesta aquí: cierra, y cerrar es «no».
            builder.setView(
              NidoDialogView.build(
                activity, look, title, message,
                listOf(
                  NidoDialogView.Action(
                    confirmLabel, if (danger) look.danger else look.primary, if (danger) look.onDanger else look.onPrimary, null,
                  ) {
                    settle(true)
                    shown?.dismiss()
                  },
                  NidoDialogView.Action(cancelLabel, Color.TRANSPARENT, look.quiet, look.quietBorder) { shown?.dismiss() },
                ),
              ),
            )
          } else {
            // Antes de que la app mande su tema: el diálogo de Android.
            builder
              .setTitle(title)
              .setMessage(message)
              .setNegativeButton(cancelLabel) { _, _ -> settle(false) }
              .setPositiveButton(confirmLabel) { _, _ -> settle(true) }
          }
          val dialog = builder.create()
          shown = dialog
          // R3: the flag lands on the DIALOG window's own flags. Setting it
          // on the activity window (P-F2) does not propagate to Dialog
          // windows — each Window carries independent flags.
          dialog.window?.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
          // Dismiss (back button / tap-outside) resolves false: fail-closed,
          // same contract as the previous Alert.alert call sites.
          dialog.setOnDismissListener { settle(false) }
          dialog.show()
          // Android 11 y anteriores: si otra app lo tapa, los toques no cuentan
          // (en 12+ sus ventanas ya se ocultan). Esta ventana no hereda lo de la app.
          dialog.window?.decorView?.filterTouchesWhenObscured = true
          // Con teclado, el foco empieza en Cancelar. Con el dedo no cambia nada.
          dialog.window?.decorView?.findViewWithTag<View>(NidoDialogView.FIRST_FOCUS)?.requestFocus()
          if (look != null) {
            val metrics = activity.resources.displayMetrics
            val room = metrics.widthPixels - (2 * NidoDialogView.MARGIN_DP * metrics.density).toInt()
            dialog.window?.apply {
              setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
              setDimAmount(look.dim)
              setLayout(minOf(room, (NidoDialogView.MAX_WIDTH_DP * metrics.density).toInt()), ViewGroup.LayoutParams.WRAP_CONTENT)
            }
          }
        } catch (e: Exception) {
          promise.reject("DIALOG_ERROR", "NidoSecureDialog: ${e.message}", e)
        }
      }
    }
  }
}
