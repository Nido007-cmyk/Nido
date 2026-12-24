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
import java.util.concurrent.Executors
import java.util.concurrent.ExecutorService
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
 *  - speakFirst(requestId, utterances, voicePath, speed): igual, pero la
 *    lectura queda abierta y espera más frases (K-11: una respuesta larga
 *    empieza a sonar sin esperar a que JS la pase entera a fonemas).
 *  - append(requestId, utterances, last): más frases para la lectura
 *    abierta; `last` la cierra. Si `requestId` ya no es la lectura en
 *    curso (se paró o la sustituyó otra), no hace nada.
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

  /**
   * V-6: el trabajo largo del módulo (abrir el modelo, esperar a
   * que la síntesis suelte la sesión antes de hablar o descargar)
   * corre en este hilo propio y no en la cola del módulo de Expo:
   * mientras una carga dura lo que dure, `stop` e `isLoaded`
   * responden al momento en vez de esperar detrás en la misma
   * cola. Un solo hilo: el orden load → speak → unload se
   * conserva tal cual.
   */
  private val worker: ExecutorService = Executors.newSingleThreadExecutor { r ->
    Thread(r, "kokoro-module").apply { isDaemon = true }
  }

  private var synth: KokoroSynth? = null
  private var modelPath: String? = null
  private var voicePath: String? = null
  private var voice: FloatArray? = null
  private var job: SpeakJob? = null
  /**
   * VN-19 (auditoría del 23 dic): sube con cada `stop`. Desde V-6 `speak`
   * prepara en el hilo propio y `stop` corre en la cola de Expo: un `stop`
   * que llegaba mientras `speak` aún preparaba no encontraba `job` y no
   * hacía nada, y luego la lectura sonaba entera. `speak` anota el número
   * al llegar (en la cola, en el orden de las llamadas) y no arranca si
   * entre medias hubo un `stop`.
   */
  private var stopEpoch = 0L

  override fun definition() = ModuleDefinition {
    Name("NidoKokoro")
    Events("onKokoroDone", "onKokoroStopped", "onKokoroError")

    AsyncFunction("load") { path: String, promise: Promise ->
      onWorker(promise, "KOKORO_LOAD_FAILED", "Couldn't open the Kokoro model") {
        val swap = synchronized(lock) { synth == null || modelPath != path }
        if (swap) {
          // Cambia el modelo: la lectura en curso no puede seguir usando
          // la sesión que se va a cerrar.
          stopCurrent(emit = true)?.awaitSynth()
          synchronized(lock) { ensureLoaded(path) }
        }
      }
    }

    AsyncFunction("isLoaded") { promise: Promise ->
      promise.resolve(synchronized(lock) { synth != null })
    }

    AsyncFunction("speak") { requestId: String, utterances: List<List<Int>>, vPath: String, speed: Double, promise: Promise ->
      val epoch = synchronized(lock) { stopEpoch }
      onWorker(promise, "KOKORO_SPEAK_FAILED", "Couldn't start the Kokoro voice") {
        val (s, v) = synchronized(lock) {
          val s = synth ?: throw IllegalStateException("model not loaded")
          if (voicePath != vPath || voice == null) {
            voice = KokoroSynth.readVoice(vPath)
            voicePath = vPath
          }
          s to voice!!
        }
        val lines = utterances.map { it.toIntArray() }.filter { it.isNotEmpty() }
        // Como en load y unload: la lectura vieja tiene que soltar la
        // sesión compartida antes de que la nueva sintetice con ella.
        stopCurrent(emit = true)?.awaitSynth()
        val next = SpeakJob(requestId, s, v, lines, KokoroCore.clampSpeed(speed))
        // VN-19: se pidió parar mientras se preparaba: no suena.
        val go = synchronized(lock) {
          if (stopEpoch != epoch) false else {
            job = next
            true
          }
        }
        if (go) next.start()
      }
    }

    // K-11: como speak, con la lectura abierta a más frases (append).
    AsyncFunction("speakFirst") { requestId: String, utterances: List<List<Int>>, vPath: String, speed: Double, promise: Promise ->
      val epoch = synchronized(lock) { stopEpoch }
      onWorker(promise, "KOKORO_SPEAK_FAILED", "Couldn't start the Kokoro voice") {
        val (s, v) = synchronized(lock) {
          val s = synth ?: throw IllegalStateException("model not loaded")
          if (voicePath != vPath || voice == null) {
            voice = KokoroSynth.readVoice(vPath)
            voicePath = vPath
          }
          s to voice!!
        }
        val lines = utterances.map { it.toIntArray() }.filter { it.isNotEmpty() }
        stopCurrent(emit = true)?.awaitSynth()
        val next = SpeakJob(requestId, s, v, lines, KokoroCore.clampSpeed(speed), open = true)
        // VN-19: se pidió parar mientras se preparaba: no suena.
        val go = synchronized(lock) {
          if (stopEpoch != epoch) false else {
            job = next
            true
          }
        }
        if (go) next.start()
      }
    }

    // K-11: en la cola de Expo, sin esperas: solo añade a la lectura en curso.
    AsyncFunction("append") { requestId: String, utterances: List<List<Int>>, last: Boolean, promise: Promise ->
      val current = synchronized(lock) { job }
      if (current != null && current.requestId == requestId) {
        current.append(utterances.map { it.toIntArray() }.filter { it.isNotEmpty() }, last)
      }
      promise.resolve(null)
    }

    AsyncFunction("stop") { promise: Promise ->
      synchronized(lock) { stopEpoch++ }
      stopCurrent(emit = true)
      promise.resolve(null)
    }

    AsyncFunction("unload") { promise: Promise ->
      onWorker(promise, "KOKORO_UNLOAD_FAILED", "Couldn't unload the Kokoro model") {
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
      }
    }

    OnDestroy {
      stopCurrent(emit = false)?.awaitSynth()
      synchronized(lock) {
        synth?.close()
        synth = null
      }
      worker.shutdown()
    }
  }

  /**
   * Corre el cuerpo en el hilo de trabajo del módulo (V-6) y
   * resuelve o rechaza la promesa desde allí, con el mismo código
   * y mensaje que tenía cada función. Si el módulo ya se destruyó
   * y el hilo no acepta trabajo, la promesa se rechaza igual: no
   * queda colgada.
   */
  private fun onWorker(promise: Promise, code: String, what: String, block: () -> Unit) {
    try {
      worker.execute {
        try {
          block()
          promise.resolve(null)
        } catch (e: Throwable) {
          promise.reject(code, "$what: ${e.message}", e)
        }
      }
    } catch (e: Throwable) {
      promise.reject(code, "$what: ${e.message}", e)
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
    initial: List<IntArray>,
    private val speed: Float,
    open: Boolean = false,
  ) {
    /** K-11: marca de «no hay más frases» (las frases vacías no llegan aquí). */
    private val linesEnd = IntArray(0)
    /**
     * K-11: las frases por sintetizar. Una lectura abierta (speakFirst)
     * recibe más por `append` y se cierra con `linesEnd`; la de `speak`
     * llega ya cerrada.
     */
    private val lines = LinkedBlockingQueue<IntArray>().apply {
      addAll(initial)
      if (!open) add(linesEnd)
    }
    private val cancelled = AtomicBoolean(false)
    private val finished = AtomicBoolean(false)
    private val queue = LinkedBlockingQueue<ShortArray>(4)
    private val end = ShortArray(0)
    private var track: AudioTrack? = null
    private var focus: AudioFocusRequest? = null
    private var synthThread: Thread? = null
    private var playThread: Thread? = null
    /** Ya sonó algo de esta lectura (para que la capa TS sepa si puede leerla entera con la voz del sistema). */
    @Volatile private var played = false
    /** Frases enteras ya escritas en la pista: si algo falla, la capa TS sigue leyendo desde la siguiente. */
    @Volatile private var linesPlayed = 0

    fun start() {
      synthThread = Thread({ runSynth() }, "kokoro-synth").also { it.start() }
      playThread = Thread({ runPlayback() }, "kokoro-play").also { it.start() }
    }

    fun cancel() {
      if (!cancelled.compareAndSet(false, true)) return
      finished.set(true)
      synthThread?.interrupt()
      playThread?.interrupt()
      silence(track)
    }

    /**
     * Calla la pista YA: pausa y tira lo que queda en el búfer. En modo
     * stream, `stop()` solo deja de aceptar datos y suena lo ya escrito
     * (unos 0,5 s), así que toda parada pasa por aquí antes (K-4).
     */
    private fun silence(t: AudioTrack?) {
      if (t == null) return
      try {
        t.pause()
        t.flush()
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

    /** K-11: más frases para esta lectura; `last` la cierra. */
    fun append(more: List<IntArray>, last: Boolean) {
      if (cancelled.get()) return
      lines.addAll(more)
      if (last) lines.add(linesEnd)
    }

    private fun runSynth() {
      try {
        while (true) {
          if (cancelled.get()) return
          val ids = lines.poll(200, TimeUnit.MILLISECONDS) ?: continue
          if (ids === linesEnd) break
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
      // Todo dentro del try: si la ruta de audio rechaza el formato o no
      // hay recursos, build() lanza ANTES de que exista pista, y sin este
      // envoltorio el hilo moría sin emitir Done/Error/Stopped y la capa
      // TS se quedaba «hablando» para siempre (auditoría de la casa,
      // caza de errores 2026-12-16, K-1).
      var built: AudioTrack? = null
      try {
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
        built = t
        track = t
        if (!requestFocus(attrs)) {
          fail(IllegalStateException("audio focus denied"))
          return
        }
        var written = 0L
        var playing = false
        while (!cancelled.get()) {
          val pcm = queue.poll(200, TimeUnit.MILLISECONDS) ?: continue
          if (pcm === end) break
          if (!playing) {
            t.play()
            playing = true
            played = true
          }
          var off = 0
          while (off < pcm.size && !cancelled.get()) {
            val n = t.write(pcm, off, pcm.size - off)
            if (n < 0) throw IllegalStateException("AudioTrack write error $n")
            off += n
          }
          written += pcm.size
          if (!cancelled.get()) linesPlayed++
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
        val t = built
        if (t != null) {
          // K-4: si la lectura se cortó (parada, pérdida del foco, fallo),
          // lo que quedaba en el búfer no suena: sin esto, `stop()` lo
          // dejaba sonar encima de la llamada entrante.
          if (cancelled.get()) silence(t)
          try {
            t.stop()
          } catch (_: Throwable) {}
          t.release()
        }
        abandonFocus()
      }
    }

    /** La lectura pierde el foco de audio (llamada entrante y parecidos):
     * se corta como si la hubieran parado a mano, avisando a la capa TS. */
    private fun stopSelf() {
      if (!finished.compareAndSet(false, true)) return
      cancelled.set(true)
      synthThread?.interrupt()
      // K-4: como cancel(), callar la pista en el acto y despertar al
      // hilo de reproducción; antes solo se cortaba la síntesis y el
      // búfer seguía sonando sobre la llamada.
      playThread?.interrupt()
      silence(track)
      clearJob()
      sendEvent("onKokoroStopped", mapOf("requestId" to requestId))
    }

    private fun fail(e: Throwable) {
      if (cancelled.get() || !finished.compareAndSet(false, true)) return
      cancelled.set(true)
      synthThread?.interrupt()
      playThread?.interrupt()
      clearJob()
      // «played»: si aún no sonó nada, la capa TS lee el texto con la voz
      // del sistema en vez de quedarse callada (pasada como usuario,
      // 2026-12-16: un fallo al abrir el audio dejaba la lectura muda).
      sendEvent(
        "onKokoroError",
        mapOf(
          "requestId" to requestId,
          "message" to (e.message ?: e.javaClass.simpleName),
          "played" to played,
          "linesPlayed" to linesPlayed,
        ),
      )
    }

    private fun clearJob() {
      synchronized(lock) { if (job === this) job = null }
    }

    /**
     * Pide el foco de audio y devuelve si lo concedieron. Antes el
     * resultado se ignoraba y no había listener: una llamada entrante no
     * pausaba la lectura y esta seguía sonando por encima (auditoría de
     * la casa, caza de errores 2026-12-16, K-3). Ahora, perder el foco
     * corta la lectura avisando a la capa TS, y si el foco se deniega
     * (llamada en curso) runPlayback falla y la app cae a la voz del
     * sistema. En APIs < 26 no hay petición posible: se sigue como antes.
     */
    private fun requestFocus(attrs: AudioAttributes): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
      return try {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
          .setAudioAttributes(attrs)
          .setOnAudioFocusChangeListener { change ->
            if (change == AudioManager.AUDIOFOCUS_LOSS ||
              change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT
            ) {
              stopSelf()
            }
          }
          .build()
        val granted = am.requestAudioFocus(req) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
        if (granted) focus = req
        granted
      } catch (_: Throwable) {
        true
      }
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
