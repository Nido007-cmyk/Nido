// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

package expo.modules.voiceinput

import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.annotation.RequiresApi

/**
 * Los idiomas que el reconocedor del teléfono tiene descargados (0.1.157).
 * Android lo cuenta desde la versión 13. `done` llega una sola vez, con null si
 * el reconocedor no contesta: quien llama pide entonces la variante preferida.
 * Hay que llamarla en el hilo principal, como todo SpeechRecognizer.
 */
@RequiresApi(Build.VERSION_CODES.TIRAMISU)
internal object InstalledLanguages {
  private const val WAIT_MS = 1500L

  fun ask(context: Context, done: (List<String>?) -> Unit) {
    val main = Handler(Looper.getMainLooper())
    val recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
    var answered = false
    fun finish(languages: List<String>?) {
      if (answered) return
      answered = true
      recognizer.destroy()
      done(languages)
    }
    main.postDelayed({ finish(null) }, WAIT_MS)
    recognizer.checkRecognitionSupport(
      Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH),
      { main.post(it) },
      object : RecognitionSupportCallback {
        override fun onSupportResult(support: RecognitionSupport) = finish(support.installedOnDeviceLanguages)
        override fun onError(error: Int) = finish(null)
      },
    )
  }
}
