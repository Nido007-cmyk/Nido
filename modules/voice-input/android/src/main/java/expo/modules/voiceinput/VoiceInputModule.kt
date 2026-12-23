/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.voiceinput

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import androidx.core.content.ContextCompat
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.RandomAccessFile
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Offline speech-to-text via Android's built-in SpeechRecognizer with
 * EXTRA_PREFER_OFFLINE. This depends on a system-provided recognition
 * service (Google's, or an OEM's) being installed — commonly true on stock
 * Android/most OEM builds, commonly FALSE on GrapheneOS or other
 * de-Googled builds with no such service. isAvailable() reflects this
 * honestly rather than pretending to work; the JS side (src/voice/VoiceInput.ts)
 * surfaces it as an "unavailable" state instead of a silent failure.
 *
 * Audit 2026-10-29: "prefer offline" is a request, not a guarantee. On
 * Android 12+ (API 31) the system can say whether an ON-DEVICE recognizer
 * exists (isOnDeviceRecognitionAvailable) and create one
 * (createOnDeviceSpeechRecognizer), which by contract never sends audio
 * off the phone. engineState() reports "onDevice", "system" or "none";
 * startListening(onDeviceOnly) refuses with E_ON_DEVICE_UNAVAILABLE instead
 * of silently falling back to a recognizer that may go online.
 *
 * 0.1.125: the cross-device path is whisper.cpp (whisper.rn): this module
 * only records the WAV it transcribes (startRecording/stopRecording); see
 * src/voice/whisperDictation.ts and docs/MODELS.md.
 */
class VoiceInputModule : Module() {
  private var recognizer: SpeechRecognizer? = null
  private val mainHandler = Handler(Looper.getMainLooper())

  // 0.1.125 (dictado con Whisper): grabación PCM 16 kHz mono 16 bits a un
  // WAV en la caché de la app, solo en el teléfono. La transcribe
  // whisper.cpp (src/voice/whisperDictation.ts) y el JS borra el fichero
  // en cuanto termina. Nada sale del teléfono.
  //
  // 0.1.128 (auditoría profunda H-6): cada grabación lleva su propia
  // bandera y su cerrojo. stopRecording solo resuelve cuando el hilo ha
  // escrito la cabecera WAV y cerrado el fichero; si no termina a tiempo,
  // rechaza (el JS borra el audio y cae al reconocedor de Android) en vez
  // de entregar un WAV con la cabecera a ceros. Un hilo viejo que acabe
  // tarde ya no puede apagar una grabación nueva: solo toca su bandera.
  private class RecordSession(val path: String, val startedAt: Long) {
    val active = AtomicBoolean(true)
    val finished = CountDownLatch(1)
    @Volatile var peak = 0
  }
  @Volatile private var session: RecordSession? = null
  private var recordThread: Thread? = null

  override fun definition() = ModuleDefinition {
    Name("VoiceInput")

    Events(
      "onSpeechStart", "onSpeechEnd", "onPartialResults", "onResults", "onError", "onRecordLimit",
      "onRecordSilence", "onRecordNoSpeech", "onRecordError",
    )

    // 0.1.125: graba a `path` (WAV 16 kHz mono) hasta stopRecording() o
    // hasta `maxMs`; al llegar al tope emite onRecordLimit y deja de grabar.
    AsyncFunction("startRecording") { path: String, maxMs: Int, promise: Promise ->
      withMicPermission(promise) { beginRecording(path, maxMs, null, promise) }
    }

    // Modo conversación (manos libres): como startRecording, pero la
    // grabación se para sola. Con VoiceVad.kt: tras hablar y callar
    // `silenceMs` emite onRecordSilence; si en `noSpeechMs` nadie habla
    // emite onRecordNoSpeech. En los dos casos el WAV ya está cerrado y
    // stopRecording lo entrega al instante.
    AsyncFunction("startRecordingHandsFree") { path: String, maxMs: Int, silenceMs: Int, noSpeechMs: Int, promise: Promise ->
      val vad = VoiceVad(
        silenceMs = if (silenceMs > 0) silenceMs else VoiceVad.DEFAULT_SILENCE_MS,
        noSpeechMs = if (noSpeechMs > 0) noSpeechMs else VoiceVad.DEFAULT_NO_SPEECH_MS,
      )
      withMicPermission(promise) { beginRecording(path, maxMs, vad, promise) }
    }

    // Para la grabación y resuelve con { path, durationMs, peak } (o null si
    // no había ninguna).
    AsyncFunction("stopRecording") { promise: Promise ->
      val current = session
      if (current == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      current.active.set(false)
      Thread {
        val done = try {
          current.finished.await(STOP_WAIT_MS, TimeUnit.MILLISECONDS)
        } catch (_: InterruptedException) {
          false
        }
        if (!done) {
          // El hilo sigue escribiendo: el WAV aún no tiene cabecera.
          promise.reject("E_RECORD_NOT_FINISHED", "Recording thread did not finish in time", null)
          return@Thread
        }
        if (session === current) session = null
        promise.resolve(mapOf("path" to current.path, "durationMs" to (System.currentTimeMillis() - current.startedAt).toDouble(), "peak" to current.peak))
      }.start()
    }

    AsyncFunction("isAvailable") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve(false)
        return@AsyncFunction
      }
      mainHandler.post {
        promise.resolve(SpeechRecognizer.isRecognitionAvailable(context))
      }
    }

    AsyncFunction("engineState") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.resolve("none")
        return@AsyncFunction
      }
      mainHandler.post {
        promise.resolve(engineStateOf(context))
      }
    }

    // 0.1.157: los idiomas que el reconocedor del teléfono tiene descargados;
    // null si no hay reconocedor en el teléfono o Android es anterior al 13.
    AsyncFunction("installedLanguages") { promise: Promise ->
      val context = appContext.reactContext
      if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
        promise.resolve(null)
        return@AsyncFunction
      }
      mainHandler.post {
        try {
          if (onDeviceAvailable(context)) InstalledLanguages.ask(context) { promise.resolve(it) }
          else promise.resolve(null)
        } catch (e: Exception) {
          promise.reject("E_LANGUAGES", e.message ?: "Could not ask the recognizer for its languages", e)
        }
      }
    }

    // `language` es la variante que se escucha («es-US»); `systemService`, no usar
    // el reconocedor del teléfono porque no tiene ese idioma (solo si la persona
    // permite el servicio del sistema).
    AsyncFunction("startListening") { onDeviceOnly: Boolean, language: String?, systemService: Boolean, promise: Promise ->
      val context = appContext.reactContext
      if (context == null) {
        promise.reject("E_NO_CONTEXT", "No React context available", null)
        return@AsyncFunction
      }

      val hasPermission = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.RECORD_AUDIO
      ) == PackageManager.PERMISSION_GRANTED

      if (hasPermission) {
        beginListening(context, onDeviceOnly, language, systemService, promise)
        return@AsyncFunction
      }

      val permissions = appContext.permissions
      if (permissions == null) {
        promise.reject("E_NO_PERMISSIONS_MODULE", "Permissions module unavailable", null)
        return@AsyncFunction
      }
      permissions.askForPermissions({ result ->
        val granted = result[Manifest.permission.RECORD_AUDIO]?.status == PermissionsStatus.GRANTED
        if (granted) {
          beginListening(context, onDeviceOnly, language, systemService, promise)
        } else {
          promise.reject("E_PERMISSION_DENIED", "Microphone permission denied", null)
        }
      }, Manifest.permission.RECORD_AUDIO)
    }

    AsyncFunction("stopListening") { promise: Promise ->
      mainHandler.post {
        recognizer?.stopListening()
        promise.resolve(null)
      }
    }

    OnDestroy {
      session?.active?.set(false)
      mainHandler.post {
        recognizer?.destroy()
        recognizer = null
      }
    }
  }

  private fun onDeviceAvailable(context: Context): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      SpeechRecognizer.isOnDeviceRecognitionAvailable(context)

  private fun engineStateOf(context: Context): String = when {
    onDeviceAvailable(context) -> "onDevice"
    SpeechRecognizer.isRecognitionAvailable(context) -> "system"
    else -> "none"
  }

  private fun beginListening(
    context: Context,
    onDeviceOnly: Boolean,
    language: String?,
    systemService: Boolean,
    promise: Promise,
  ) {
    mainHandler.post {
      try {
        recognizer?.destroy()
        recognizer = null
        val onDevice = onDeviceAvailable(context) && (onDeviceOnly || !systemService)
        if (onDeviceOnly && !onDevice) {
          promise.reject("E_ON_DEVICE_UNAVAILABLE", "No on-device speech recognizer on this phone", null)
          return@post
        }
        val created = if (onDevice && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
        } else {
          SpeechRecognizer.createSpeechRecognizer(context)
        }
        recognizer = created.apply {
          setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) {}

            override fun onBeginningOfSpeech() {
              sendEvent("onSpeechStart", mapOf<String, Any?>())
            }

            override fun onRmsChanged(rmsdB: Float) {}
            override fun onBufferReceived(buffer: ByteArray?) {}

            override fun onEndOfSpeech() {
              sendEvent("onSpeechEnd", mapOf<String, Any?>())
            }

            override fun onError(error: Int) {
              sendEvent(
                "onError",
                mapOf("code" to error.toString(), "message" to errorMessage(error))
              )
            }

            override fun onResults(results: Bundle?) {
              val text = results
                ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull() ?: ""
              sendEvent("onResults", mapOf("text" to text))
            }

            override fun onPartialResults(partialResults: Bundle?) {
              val text = partialResults
                ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull() ?: ""
              sendEvent("onPartialResults", mapOf("text" to text))
            }

            override fun onEvent(eventType: Int, params: Bundle?) {}
          })
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
          putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
          putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
          putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
          if (language != null) putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
        }

        recognizer?.startListening(intent)
        promise.resolve(null)
      } catch (e: Exception) {
        promise.reject("E_START_FAILED", e.message ?: "Failed to start listening", e)
      }
    }
  }

  /** Corre `start` con el permiso del micrófono, pidiéndolo si hace falta. */
  private fun withMicPermission(promise: Promise, start: () -> Unit) {
    val context = appContext.reactContext
    if (context == null) {
      promise.reject("E_NO_CONTEXT", "No React context available", null)
      return
    }
    val hasPermission = ContextCompat.checkSelfPermission(
      context,
      Manifest.permission.RECORD_AUDIO
    ) == PackageManager.PERMISSION_GRANTED
    if (hasPermission) {
      start()
      return
    }
    val permissions = appContext.permissions
    if (permissions == null) {
      promise.reject("E_NO_PERMISSIONS_MODULE", "Permissions module unavailable", null)
      return
    }
    permissions.askForPermissions({ result ->
      val granted = result[Manifest.permission.RECORD_AUDIO]?.status == PermissionsStatus.GRANTED
      if (granted) start()
      else promise.reject("E_PERMISSION_DENIED", "Microphone permission denied", null)
    }, Manifest.permission.RECORD_AUDIO)
  }

  private fun beginRecording(path: String, maxMs: Int, vad: VoiceVad?, promise: Promise) {
    // Una grabación activa, o un hilo anterior que aún no ha terminado.
    if (session?.active?.get() == true || recordThread?.isAlive == true) {
      promise.reject("E_BUSY", "Already recording", null)
      return
    }
    val rate = 16000
    val minBuf = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    if (minBuf <= 0) {
      promise.reject("E_RECORD_UNSUPPORTED", "16 kHz mono recording not supported", null)
      return
    }
    val record = try {
      AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, minBuf * 4)
    } catch (e: Exception) {
      promise.reject("E_RECORD_FAILED", e.message ?: "AudioRecord failed", e)
      return
    }
    if (record.state != AudioRecord.STATE_INITIALIZED) {
      record.release()
      promise.reject("E_RECORD_FAILED", "AudioRecord not initialized", null)
      return
    }
    val file = File(path.removePrefix("file://"))
    file.parentFile?.mkdirs()
    val limitMs = if (maxMs > 0) maxMs.toLong() else 60_000L
    // VN-17 (auditoría del 23 dic): sin sitio para el WAV entero (16 kHz,
    // 16 bits: 32 000 bytes por segundo) más un margen, no se graba. Antes
    // la grabación moría a medias y se contaba como fallo de Whisper.
    val needed = limitMs / 1000 * 32_000L + 44L + RECORD_SPACE_MARGIN_BYTES
    val free = file.parentFile?.usableSpace ?: 0L
    if (free in 1L until needed) {
      record.release()
      promise.reject("E_NO_SPACE", "Not enough free space to record ($free bytes)", null)
      return
    }
    val out = try {
      RandomAccessFile(file, "rw").apply { setLength(0); write(ByteArray(44)) }
    } catch (e: Exception) {
      record.release()
      promise.reject(if (isNoSpace(e)) "E_NO_SPACE" else "E_RECORD_FAILED", e.message ?: "Cannot open file", e)
      return
    }
    val rec = RecordSession(file.absolutePath, System.currentTimeMillis())
    session = rec
    val limit = limitMs
    recordThread = Thread {
      val buf = ByteArray(minBuf)
      var dataBytes = 0L
      var hitLimit = false
      var heard = VoiceVad.Verdict.CONTINUE
      // V-1 (caza de errores de la casa, 2026-12-16): este hilo tragaba
      // toda excepción y el finally solo emitía limit/silence/noSpeech.
      // Si startRecording o read lanzaban (una llamada entrante que toma
      // el micrófono, una ruta Bluetooth que cae), no salía NINGÚN evento
      // y el modo conversación se quedaba «escuchando» para siempre.
      // Ahora el fallo se guarda y sale por onRecordError, y tres
      // lecturas con código de error seguidas cuentan como fallo (read
      // devuelve códigos negativos cuando el micrófono muere, y el bucle
      // giraba sobre ellos hasta el tope de tiempo con un WAV truncado).
      var failure: Throwable? = null
      var readErrors = 0
      try {
        record.startRecording()
        while (rec.active.get()) {
          val n = record.read(buf, 0, buf.size)
          if (n > 0) {
            readErrors = 0
            out.write(buf, 0, n)
            dataBytes += n
            rec.peak = maxOf(rec.peak, VoiceVad.loudest(buf, n))
            if (vad != null) {
              heard = vad.feed(buf, n)
              if (heard != VoiceVad.Verdict.CONTINUE) break
            }
          } else if (n < 0) {
            readErrors++
            if (readErrors >= 3) {
              failure = IllegalStateException("AudioRecord read error $n")
              break
            }
          }
          if (System.currentTimeMillis() - rec.startedAt >= limit) {
            hitLimit = true
            break
          }
        }
      } catch (e: Exception) {
        failure = e
      } finally {
        try { record.stop() } catch (_: Exception) {}
        record.release()
        // VN-17: si la cabecera no se puede escribir (disco lleno), el WAV no
        // vale: se avisa como fallo de grabación, no se calla.
        try {
          writeWavHeader(out, dataBytes, rate)
        } catch (e: Exception) {
          if (failure == null) failure = e
        }
        try { out.close() } catch (_: Exception) {}
        rec.active.set(false)
        // La cabecera ya está escrita y el fichero cerrado: ahora sí.
        rec.finished.countDown()
        when {
          failure != null -> sendEvent(
            "onRecordError",
            mapOf<String, Any?>(
              "message" to (failure.message ?: failure.javaClass.simpleName),
              "code" to (if (isNoSpace(failure)) "E_NO_SPACE" else "E_RECORD"),
            ),
          )
          hitLimit -> sendEvent("onRecordLimit", mapOf<String, Any?>())
          heard == VoiceVad.Verdict.SILENCE -> sendEvent("onRecordSilence", mapOf<String, Any?>())
          heard == VoiceVad.Verdict.NO_SPEECH -> sendEvent("onRecordNoSpeech", mapOf<String, Any?>())
        }
      }
    }.also { it.start() }
    promise.resolve(null)
  }

  private companion object {
    /** Espera máxima de stopRecording a que el hilo cierre el WAV. */
    const val STOP_WAIT_MS = 3000L
    /** VN-17: sitio libre que se deja además del WAV entero. */
    const val RECORD_SPACE_MARGIN_BYTES = 1L * 1024 * 1024
  }

  /** VN-17: ¿el fallo es de disco lleno? (ENOSPC en Android). */
  private fun isNoSpace(e: Throwable): Boolean {
    var cur: Throwable? = e
    while (cur != null) {
      val m = cur.message ?: ""
      if (cur is java.io.IOException && (m.contains("ENOSPC") || m.contains("No space", ignoreCase = true))) return true
      cur = cur.cause
    }
    return false
  }

  /** Cabecera RIFF/WAVE de 44 bytes para PCM 16 bits mono. */
  private fun writeWavHeader(out: RandomAccessFile, dataBytes: Long, rate: Int) {
    val byteRate = rate * 2
    val h = java.nio.ByteBuffer.allocate(44).order(java.nio.ByteOrder.LITTLE_ENDIAN)
    h.put("RIFF".toByteArray()); h.putInt((36 + dataBytes).toInt()); h.put("WAVE".toByteArray())
    h.put("fmt ".toByteArray()); h.putInt(16); h.putShort(1); h.putShort(1)
    h.putInt(rate); h.putInt(byteRate); h.putShort(2); h.putShort(16)
    h.put("data".toByteArray()); h.putInt(dataBytes.toInt())
    out.seek(0)
    out.write(h.array())
  }

  private fun errorMessage(error: Int): String = when (error) {
    SpeechRecognizer.ERROR_AUDIO -> "Audio recording error"
    SpeechRecognizer.ERROR_CLIENT -> "Client side error"
    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Insufficient permissions"
    SpeechRecognizer.ERROR_NETWORK -> "Network error"
    SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network timeout"
    SpeechRecognizer.ERROR_NO_MATCH -> "No speech match"
    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Recognizer busy"
    SpeechRecognizer.ERROR_SERVER -> "Server error"
    SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech input"
    else -> "Unknown error ($error)"
  }
}
