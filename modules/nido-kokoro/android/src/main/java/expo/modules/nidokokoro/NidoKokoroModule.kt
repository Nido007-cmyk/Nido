/*
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

package expo.modules.nidokokoro

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import android.os.Build
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/**
 * La voz Kokoro en el teléfono, sin red (src/voice/kokoro/engine.ts la usa).
 *
 *  - load(modelPath): abre el modelo ya verificado por la puerta de
 *    confianza del catálogo. Vuelve a abrirlo solo si cambia la ruta.
 *  - speak(requestId, utterances, voicePath, speed): un hilo sintetiza
 *    frase a frase y otro reproduce, así la segunda frase se prepara
 *    mientras suena la primera. Al acabar emite onKokoroDone; si se
 *    para, onKokoroStopped; si algo falla, onKokoroError. Cada evento
 *    lleva su requestId: una lectura vieja no puede cerrar una nueva.
 *  - stop(): corta la lectura en curso.
 *  - unload(): suelta el modelo y su memoria.
 *
 * Nada de aquí usa la red: los fonemas llegan de JS ya calculados y el
 * modelo y la voz son ficheros del teléfono.
 */
class NidoKokoroModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext) { "React context is null" }

  private val lock = Any()
  private var synth: KokoroSynth? = null
  private var modelPath: String? = null
  private var voicePath: String? = null
  private var voice: FloatArray? = null
  private var job: SpeakJob? = null

  override fun definition() = ModuleDefinition {
    Name("NidoKokoro")
    Events("onKokoroDone", "onKokoroStopped", "onKokoroError")

    AsyncFunction("load") { path: String, promise: Promise ->
      try {
        val swap = synchronized(lock) { synth == null || modelPath != path }
        if (swap) {
          // Cambia el modelo: la lectura en curso no puede seguir usando
          // la sesión que se va a cerrar.
          stopCurrent(emit = true)?.awaitSynth()
          synchronized(lock) { ensureLoaded(path) }
        }
        promise.resolve(null)
      } catch (e: Throwable) {
        promise.reject("KOKORO_LOAD_FAILED", "Couldn't open the Kokoro model: ${e.message}", e)
      }
    }

    AsyncFunction("isLoaded") { promise: Promise ->
      promise.resolve(synchronized(lock) { synth != null })
    }

    AsyncFunction("speak") { requestId: String, utterances: List<List<Int>>, vPath: String, speed: Double, promise: Promise ->
      try {
        val (s, v) = synchronized(lock) {
          val s = synth ?: throw IllegalStateException("model not loaded")
          if (voicePath != vPath || voice == null) {
            voice = KokoroSynth.readVoice(vPath)
            voicePath = vPath
          }
          s to voice!!
        }
        val lines = utterances.map { it.toIntArray() }.filter { it.isNotEmpty() }
        stopCurrent(emit = true)
        val next = SpeakJob(requestId, s, v, lines, KokoroCore.clampSpeed(speed))
        synchronized(lock) { job = next }
        next.start()
        promise.resolve(null)
      } catch (e: Throwable) {
        promise.reject("KOKORO_SPEAK_FAILED", "Couldn't start the Kokoro voice: ${e.message}", e)
      }
    }

    AsyncFunction("stop") { promise: Promise ->
      stopCurrent(emit = true)
      promise.resolve(null)
    }

    AsyncFunction("unload") { promise: Promise ->
      // Se espera a que el hilo de síntesis suelte la sesión antes de
      // cerrarla: cerrarla a media frase rompería el proceso.
      stopCurrent(emit = true)?.awaitSynth()
      synchronized(lock) {
        synth?.close()
        synth = null
        modelPath = null
        voice = null
        voicePath = null
      }
      promise.resolve(null)
    }

    OnDestroy {
      stopCurrent(emit = false)?.awaitSynth()
      synchronized(lock) {
        synth?.close()
        synth = null
      }
    }
  }

  private fun ensureLoaded(path: String) {
    if (synth != null && modelPath == path) return
    synth?.close()
    synth = null
    val bare = path.removePrefix("file://")
    synth = KokoroSynth(bare, KokoroCore.threadCount(Runtime.getRuntime().availableProcessors()))
    modelPath = path
  }

  /** Corta la lectura en curso, si la hay, y la devuelve (para esperar su síntesis). */
  private fun stopCurrent(emit: Boolean): SpeakJob? {
    val current = synchronized(lock) { job.also { job = null } } ?: return null
    current.cancel()
    if (emit) sendEvent("onKokoroStopped", mapOf("requestId" to current.requestId))
    return current
  }

  /** Una lectura: síntesis y reproducción en dos hilos con una cola entre ellos. */
  private inner class SpeakJob(
    val requestId: String,
    private val synth: KokoroSynth,
    private val voice: FloatArray,
    private val lines: List<IntArray>,
    private val speed: Float,
  ) {
    private val cancelled = AtomicBoolean(false)
    private val finished = AtomicBoolean(false)
    private val queue = LinkedBlockingQueue<ShortArray>(4)
    private val end = ShortArray(0)
    private var track: AudioTrack? = null
    private var focus: AudioFocusRequest? = null
    private var synthThread: Thread? = null
    private var playThread: Thread? = null

    fun start() {
      synthThread = Thread({ runSynth() }, "kokoro-synth").also { it.start() }
      playThread = Thread({ runPlayback() }, "kokoro-play").also { it.start() }
    }

    fun cancel() {
      if (!cancelled.compareAndSet(false, true)) return
      finished.set(true)
      synthThread?.interrupt()
      playThread?.interrupt()
      try {
        track?.pause()
        track?.flush()
      } catch (_: Throwable) {}
    }

    /** Espera (con tope) a que el hilo de síntesis termine su frase y salga. */
    fun awaitSynth(timeoutMs: Long = 10_000) {
      try {
        synthThread?.join(timeoutMs)
      } catch (_: InterruptedException) {
        Thread.currentThread().interrupt()
      }
    }

    private fun runSynth() {
      try {
        for (ids in lines) {
          if (cancelled.get()) return
          val wave = synth.synthesize(ids, voice, speed)
          if (cancelled.get()) return
          queue.put(KokoroCore.toPcm16(wave))
        }
        queue.put(end)
      } catch (_: InterruptedException) {
      } catch (e: Throwable) {
        fail(e)
      }
    }

    private fun runPlayback() {
      val minBuf = AudioTrack.getMinBufferSize(
        KokoroCore.SAMPLE_RATE, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT,
      )
      val attrs = AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANT)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
      val t = AudioTrack.Builder()
        .setAudioAttributes(attrs)
        .setAudioFormat(
          AudioFormat.Builder()
            .setSampleRate(KokoroCore.SAMPLE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .build(),
        )
        .setBufferSizeInBytes(maxOf(minBuf, KokoroCore.SAMPLE_RATE)) // ~0,5 s
        .setTransferMode(AudioTrack.MODE_STREAM)
        .build()
      track = t
      requestFocus(attrs)
      var written = 0L
      try {
        var playing = false
        while (!cancelled.get()) {
          val pcm = queue.poll(200, TimeUnit.MILLISECONDS) ?: continue
          if (pcm === end) break
          if (!playing) {
            t.play()
            playing = true
          }
          var off = 0
          while (off < pcm.size && !cancelled.get()) {
            val n = t.write(pcm, off, pcm.size - off)
            if (n < 0) throw IllegalStateException("AudioTrack write error $n")
            off += n
          }
          written += pcm.size
        }
        if (!cancelled.get() && written > 0) {
          // Espera a que suene lo ya escrito antes de decir que acabó:
          // el modo manos libres vuelve a escuchar en cuanto oye «acabé».
          val deadline = System.currentTimeMillis() + KokoroCore.durationMs(written) + 2_000
          while (!cancelled.get() && (t.playbackHeadPosition.toLong() and 0xFFFFFFFFL) < written &&
            System.currentTimeMillis() < deadline) {
            Thread.sleep(20)
          }
        }
        if (!cancelled.get() && finished.compareAndSet(false, true)) {
          clearJob()
          sendEvent("onKokoroDone", mapOf("requestId" to requestId))
        }
      } catch (_: InterruptedException) {
      } catch (e: Throwable) {
        fail(e)
      } finally {
        try {
          t.stop()
        } catch (_: Throwable) {}
        t.release()
        abandonFocus()
      }
    }

    private fun fail(e: Throwable) {
      if (cancelled.get() || !finished.compareAndSet(false, true)) return
      cancelled.set(true)
      synthThread?.interrupt()
      playThread?.interrupt()
      clearJob()
      sendEvent("onKokoroError", mapOf("requestId" to requestId, "message" to (e.message ?: e.javaClass.simpleName)))
    }

    private fun clearJob() {
      synchronized(lock) { if (job === this) job = null }
    }

    private fun requestFocus(attrs: AudioAttributes) {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      try {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
          .setAudioAttributes(attrs)
          .build()
        am.requestAudioFocus(req)
        focus = req
      } catch (_: Throwable) {}
    }

    private fun abandonFocus() {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
      val req = focus ?: return
      try {
        (context.getSystemService(Context.AUDIO_SERVICE) as AudioManager).abandonAudioFocusRequest(req)
      } catch (_: Throwable) {}
      focus = null
    }
  }
}
