# Kokoro reading voice: design and measurements

Read aloud in NIDO mobile can use **Kokoro-82M v1.0**, a neural
text-to-speech model, on the phone and without internet. It is optional:
without it, or when it cannot run at that moment, read aloud keeps using the
system voice (`src/voice/tts.ts`), exactly as before.

## Pieces

| Piece | Where | What it does |
|---|---|---|
| Catalog entries | `src/models/manifest.ts` | `kokoro-82m-fp16` (kind `tts`) and `kokoro-voice-es`, `kokoro-voice-en`, `kokoro-voice-pt` (kind `voice`). Same signed catalog, trust gate and download funnel as every other model. |
| Text to phonemes | `src/voice/kokoro/` | `normalize.ts` (numbers, money, times, units, acronyms → words; emergency numbers digit by digit), `g2pEs.ts` and `g2pPt.ts` (own rules for Spanish and Brazilian Portuguese, espeak-style IPA), `g2pEn.ts` (the `phonemize` dictionary, converted to Kokoro's symbols), `phonemize.ts` (sentences, chunks that fit the model, ids). |
| Engine | `src/voice/kokoro/engine.ts` | Checks presence, memory and trust, opens the model, sends the ids, tracks one reading at a time, unloads the model after 45 s idle, steps aside after two failures in a row until the app restarts. If a reading fails before any sound, the system voice reads the whole text; if it fails mid-way, the system voice goes on from the first sentence that did not play in full (`onKokoroError` carries `played` and `linesPlayed`). A model unloaded while it was opening is opened again before reading. A long answer starts with its first two chunks (`speakFirst`) and the rest is converted while they play and added to the same reading (`append`), so the first word does not wait for the whole text. |
| Native module | `modules/nido-kokoro` | ONNX Runtime session (`KokoroSynth.kt`), pure core with its JVM battery (`KokoroCore.kt`, `jvm-check/`), and the Expo module (`NidoKokoroModule.kt`): one thread synthesizes sentence by sentence, another plays through `AudioTrack`, so the next sentence is ready while the first one sounds. `onKokoroDone` is sent only after the written audio has played. Every stop (the stop button, losing audio focus to an incoming call, a failure) pauses and flushes the track first, so the half second already in its buffer does not play over the call. |
| Settings | `src/ui/VoiceSettings.tsx` | Under Voice: which voice reads now (the system voice once Kokoro has stepped aside), and the four catalog cards. |

Nothing in this path uses the network: the phonemes are computed in
JavaScript and only integers reach the native module; the model and the voices
are files on the phone that passed the trust gate.

## Choices, with the evidence

**Model file: fp16 (177,464,787 bytes), not int8 (92 MB).** On a computer,
with ONNX Runtime and the same input, the int8 file produced NaN samples and
samples above 1.0 in about a third of the Spanish and Portuguese test
sentences, and how many depended on the thread count; that is heard as clicks.
The fp16 and fp32 files produced none, with 1, 2 and 4 threads. fp16 was also
faster than int8 on that computer: 1,938 ms against 3,970 ms for a sentence of
82 phonemes (4.6 s of audio, 2 threads).

**Memory gate: 450 MB.** Measured on the same computer as the growth of the
process between opening the fp16 model and finishing the first sentence:
about 433 MB (fp32 about 570 MB, int8 about 263 MB). `KOKORO_MEMORY_BYTES`
rounds it up. The phone may differ; the gate reads the memory free at that
moment, minus Android's low-memory threshold and a 128 MiB margin, as the
Whisper gate does.

**Runtime: ONNX Runtime for Android 1.32.0** (Maven
`com.microsoft.onnxruntime:onnxruntime-android:1.32.0`, MIT; AAR sha256
`8e8dbb412ed4939675a157702f0c1e3621b436a645af7f7244536ac20bfad628`). The
release build packages arm64 only (`reactNativeArchitectures=arm64-v8a`, which
the React Native Gradle plugin turns into the app's `abiFilters`):
`libonnxruntime.so` is 36,307,784 bytes and 16 KB aligned. sherpa-onnx was
not used because its Kokoro path links espeak-ng, which is GPL-3.0.

**Own Spanish and Portuguese rules, `phonemize` for English.** Spanish and
Brazilian Portuguese spelling is regular enough for rules (stress by accent
or by rule, digraphs, nasal vowels, soft b/d/g, t/d before i in Brazil).
English is not, so it uses `phonemize` 2.0.1 (MIT, pure JavaScript, its own
dictionary), loaded only the first time English is read. Its dictionary adds
about 3 MB compressed to the JavaScript bundle. `phonemize` also declares
`pinyin-pro` (MIT, Chinese), so it is in `package-lock.json` and in
`THIRD_PARTY_NOTICES.md`, but only phonemize's Chinese entry points use it:
the root entry NIDO imports does not reach it, and it is not in the bundle
(`src/voice/kokoro/phonemizeSinChino.test.ts` guards that). Hermes compiles it
(`hermesc` from `hermes-compiler`, the phone's compiler, accepts the whole
bundle including its look-behind regular expressions).

**Preparing the text does not freeze the screen.** Normalization and
phonemes run on the JavaScript thread, the one that draws the interface. The
work goes in short steps (the normalization, then groups of at most 30 words)
and gives the turn back to the interface whenever 8 ms of work have passed.
`node scripts/hermes-router-cost.mjs` (the pre-release check in Hermes)
measures the longest step on 4,000-character hostile inputs in the three
languages: 19 ms at most with `hermes-engine-cli` 0.12.0, against the 60 ms
limit the check enforces. That run found two costs that grew with the square
of the input and are fixed: number patterns that rescanned a long run of
digits from every position (4,000 digits took 1.1 s), and English words
thousands of letters long (seconds); words longer than 48 letters are now
skipped. Stopping while a reading is being prepared means nothing sounds,
neither Kokoro nor the system voice.

**CPR practice keeps the system voice.** Its cues follow the beat and cannot
wait for a 177 MB model to open (`speakAloud(..., { systemVoiceOnly: true })`).

## Sources

- Model: `https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.fp16.onnx`
  (release asset of kokoro-onnx, MIT; Kokoro-82M weights Apache-2.0), pinned
  by sha256 and size.
- Voices: `onnx-community/Kokoro-82M-v1.0-ONNX` on Hugging Face at commit
  `1939ad2a8e416c0acfeecc08a694d14ef25f2231` (Apache-2.0): `ef_dora`
  (Spanish), `af_heart` (English), `pf_dora` (Brazilian Portuguese).

## Tests

- `src/voice/kokoro/*.test.ts`: numbers, normalization, the three
  pronunciations, chunking within the model's 509-phoneme limit, every phoneme
  in the model's table, preparation in short steps that yield to the
  interface, and the engine (gates, one reading at a time, stop while
  preparing, idle unload, stepping aside after failures).
- `src/voice/tts.test.ts`: Kokoro first, system voice as fallback, CPR on the
  system voice, stop cuts both, stop while preparing sounds nothing.
- `scripts/check-native-cores.mjs` (CI, kotlinc): the 32 checks of
  `KokoroCore.kt` (voice file, style row, padding, speed, PCM conversion).
- `scripts/hermes-router-cost.mjs`: the cost of each preparation step in
  Hermes.
- `modules/nido-kokoro/jvm-check/KokoroCoreCheck.kt` (run by
  `scripts/check-native-cores.mjs` in CI): voice file layout, style row,
  padding and input limits, speed, PCM conversion.
