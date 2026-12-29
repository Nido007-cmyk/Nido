> **Language:** English · [Español](es/MODELS.md)

# Models, indexes, and datasets

This file documents every offline asset the app ships with or depends on, per the
bounty's "clearly document the models, datasets, indexes, and other resources used"
requirement.

## Phi-3.5-mini — retired for new setups since 0.1.143 (optional before that; the default until 2026-09-24)

**[Phi-3.5-mini-instruct](https://huggingface.co/microsoft/Phi-3.5-mini-instruct)**
(Microsoft, **MIT license**), quantized GGUF from
**[bartowski/Phi-3.5-mini-instruct-GGUF](https://huggingface.co/bartowski/Phi-3.5-mini-instruct-GGUF)**,
file `Phi-3.5-mini-instruct-Q4_K_M.gguf` (~2.23GB, sha256 below).

- **Retired from new picks (2026-12-09)**: the catalog entry is marked
  `hidden` — it no longer appears in the model lists on a phone that
  does not have it, while a phone that already downloaded it keeps
  seeing and using it as before. The file, pin and signature above are
  unchanged.
- 3.8B params, dense, Q4_K_M quantization
- Chosen over Qwen2.5-3B-Instruct because Qwen's 3B GGUF ships under the restrictive
  `qwen-research` license (non-commercial/research-only), which is a poor fit for a
  public open-source bounty submission; Phi-3.5-mini's MIT license has no such
  restriction.
- Strong reasoning-per-parameter for its size (outperforms most 1–3B dense models on
  MMLU/GSM8K-style benchmarks per its model card), directly targeting the bounty's
  ">1B dense model" reasoning bar.
- Runs via `llama.cpp`/`llama.rn` on Android CPU, mmap-streamable so weights aren't
  fully pinned in RAM.
- **Upgrade path (not yet implemented)**: a proper MoE model (e.g. an Apache/MIT
  licensed variant in the Qwen1.5-MoE / OLMoE family, ~2–3B active params) for more
  world knowledge at similar active-param RAM/speed cost, once benchmarked on-device
  against this baseline.

## Embedding model — chosen

**[bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5)** (BAAI, **MIT
license**), quantized GGUF from
**[CompendiumLabs/bge-small-en-v1.5-gguf](https://huggingface.co/CompendiumLabs/bge-small-en-v1.5-gguf)**,
file `bge-small-en-v1.5-q8_0.gguf` (~35MB, sha256 below).

- 33M params, well under the 300MB sub-budget, fast enough to stay resident alongside
  the primary LLM without meaningfully affecting the 12GB RAM budget.

## Local knowledge base / retrieval index

- **Lexical**: SQLite FTS5 virtual table (`chunks_fts`), built from the same source
  corpus as the vector index. See `src/rag/db.ts`.
- **Semantic**: brute-force cosine search over stored float32 embeddings
  (`chunk_embeddings` table). Fine at the corpus scale a phone can hold within the
  storage budget; revisit with a proper ANN index (e.g. quantized HNSW) only if
  corpus size makes brute-force too slow on-device.
- **Built-in encyclopedia**: `assets/essentials/`, the beginning of 3,806
  **Wikipedia** articles in Spanish, 3,855 in English and 3,717 in Portuguese
  (CC BY-SA 4.0), chosen by hand in `topics.txt`. `scripts/build-essentials.mjs`
  rebuilds the texts and `.github/workflows/essentials-vectors.yml` their
  search vectors, one per text and model; the phone computes none of them.
- **Attribution**: each entry links to its article, and every answer that uses
  it shows that link. See `assets/essentials/ATTRIBUTION.txt` and
  [ATTRIBUTION.md](../ATTRIBUTION.md).
- **Known limitation**: only the introductions, not the full articles.

## Language scope: multilingual search (optional, since 0.1.11)

> **Update.** The section below describes the original decision. Since then
> NIDO offers an optional multilingual embedding model,
> **multilingual-e5-small** (Q8_0 GGUF converted in CI by
> `.github/workflows/multilingual-e5.yml`, MIT license), with a multilingual
> build of the Vital pack. It is off by default; turning it on downloads the
> model once and rebuilds the search index in the background. Its score floors,
> margin and "distinctiveness" gap are calibrated in CI against Spanish,
> English and Portuguese questions (see `src/rag/embeddingProfile.ts` and
> [KNOWLEDGE_PACKS.md](KNOWLEDGE_PACKS.md#with-multilingual-search-on)).

### Original decision: English-only

bge-small-en-v1.5 is an English-only embedding model, and the bootstrap corpus is
English-only. This was a deliberate choice, not an oversight: swapping in a
per-locale embedding model would also require a per-locale knowledge base and
separate retrieval-quality testing per language, and the primary LLM
(Phi-3.5-mini-instruct) is itself primarily English-tuned — a multilingual
embedding model wouldn't meaningfully help without a multilingual LLM and corpus
to match. Worth revisiting (e.g. a multilingual embedding model matched to the
device's locale, paired with a multilingual LLM candidate and corpus) as future
work, not in this version.

## Default generation model: Qwen2.5-1.5B, or Qwen2.5-0.5B on low-RAM devices

The default model is chosen by detected device RAM at first-run setup
(`src/models/defaultModel.ts`, owner decision 2026-10-05):

- **Qwen2.5-1.5B-Instruct**
  ([Qwen/Qwen2.5-1.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct))
  (Alibaba, **Apache-2.0 license**), quantized GGUF from
  **[bartowski/Qwen2.5-1.5B-Instruct-GGUF](https://huggingface.co/bartowski/Qwen2.5-1.5B-Instruct-GGUF)**,
  file `Qwen2.5-1.5B-Instruct-Q4_K_M.gguf` (~0.92GB, sha256 in `src/models/manifest.ts`).
  The default on devices where the RAM pre-flight says it fits (roughly
  6 GB+ phones).
- **Qwen2.5-0.5B-Instruct**
  ([Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct))
  (Alibaba, **Apache-2.0 license**), quantized GGUF from
  **[bartowski/Qwen2.5-0.5B-Instruct-GGUF](https://huggingface.co/bartowski/Qwen2.5-0.5B-Instruct-GGUF)**,
  file `Qwen2.5-0.5B-Instruct-Q4_K_M.gguf` (~0.38GB, sha256 in
  `src/models/manifest.ts`). The default on low-RAM devices (e.g. 4 GB
  phones/tablets): ~0.52 GiB working set at its default n_ctx 2048, same
  Qwen2.5 ChatML template and stop sequences as the 1.5B, fastest
  tokens/sec of the catalog — but noticeably weaker at complex reasoning
  and instruction following (see the RAM/model audit of 2026-10-05).

The threshold is not a magic number: it falls out of the pre-flight formula
(`src/inference/ramBudget.ts`) — the 1.5B needs ~1.28 GiB working set, plus
a 0.5 GiB app-baseline estimate and the 2 GiB system-headroom policy, so
devices reporting >= ~3.8 GiB total RAM get the 1.5B and anything below gets
the 0.5B. The user can always switch in Settings > Tone & Model.

Downloaded alongside the embedding model during mandatory first-run setup —
the 1.5B keeps `required: true`; the 0.5B is `required: false` because it is
an *alternative* default, not an additional download (the setup installs
exactly one default LLM: `ModelManager.requiredModelsPresent()` and the
setup wizard both resolve it via `defaultLlmForDevice()`).

## Optional LLM catalog (choose your model)

Beyond the required default, Settings offers these models, each tested on a real
phone (Xiaomi 2311DRK48G, Dimensity 8300, 11.6 GB RAM; see
[DEVICE_EVALUATION.md](DEVICE_EVALUATION.md)):

| Candidate | Params | Quant | Size | License | Measured on the phone |
|---|---|---|---|---|---|
| Qwen2.5-0.5B-Instruct | 0.5B dense | Q4_K_M | 0.38GB | Apache-2.0 | not benchmarked yet; the low-RAM default (n_ctx 2048) |
| Qwen3-0.6B | 0.6B dense | Q4_K_M (unsloth) | 0.40GB | Apache-2.0 | not benchmarked yet; optional since 0.1.21, answers without "thinking" (noThink), n_ctx 3072 |
| Phi-3.5-mini-instruct | 3.8B dense | Q4_K_M | 2.39GB | MIT | ~4 tok/s; most complete comparisons and syntheses |
| Qwen2.5-7B-Instruct | 7B dense | Q4_K_M | 4.68GB | Apache-2.0 | ~2.7 tok/s; accurate, often too slow for the 120s step limit |
| LFM2.5-8B-A1B | 8B MoE, ~1.5B active | Q4_K_M | 5.16GB | LFM Open License v1.0 | ~15 tok/s; best reasoning, but it thinks first and needs a larger answer budget |
| Gemma 4 E4B | ~4B effective | QAT Q4_0 | 5.15GB | Apache-2.0 | loads and answers; not benchmarked yet |
| Gemma 4 E2B | ~2B effective | Q4_0 (ggml-org, from Google's QAT checkpoint) | 2.84GB | Apache-2.0 | not benchmarked yet; for phones with about 6 GB of RAM, where Gemma 4 E4B does not fit |

Sizes and SHA-256 checksums are in `src/models/manifest.ts`. Switching models re-loads the
inference engine (`LlamaEngine`/`EmbeddingEngine` now release their previous
context before loading a new one, avoiding a native memory leak on switch).

## Setup choices

First run offers two (`TIERS` in `src/models/manifest.ts`). Both download the
same required models; only the knowledge changes:

| Choice | Knowledge | Extra download |
|---|---|---|
| What NIDO already has | The built-in encyclopedia and the nine guide packs | none |
| With the larger Wikipedia | The above, plus the beginning of Wikipedia's ~50,000 Vital Articles, in English | ~164MB |

The old `corpus-standard` and `corpus-full` sets (random articles, in English)
are no longer offered, and a phone that had them removes them on update.

## "Deep Research Mode" — honest scope note

Settings has a "🔬 Deep Research Mode" toggle (`src/services/orchestrator.ts`)
that decomposes a question into 2-3 sub-questions, retrieves + answers each
separately, then synthesizes one final answer. This is **not** multiple AI
models/agents running concurrently — running 3 models at once, or a
dedicated planner/critic model, genuinely doesn't fit in the 12GB RAM budget
alongside everything else. It's several sequential `llamaEngine.generate()`
calls on the *same* single loaded model, playing different roles in turn.
Noticeably slower than a normal reply (multiple LLM passes instead of one) —
the UI badge says "Deep Research", not "multi-agent", and the in-app
description spells this out, to avoid overclaiming what's actually
happening.

`modules/ram-monitor` also exposes `getDeviceTotalRamBytes()` (device
physical RAM, not just this app's usage) so the model catalog can show a
rough 🟢/🟡/🔴 compatibility hint before downloading a large model —
estimated as weights + computed KV cache + compute buffers
(src/inference/ramBudget.ts, the same formula the load-time pre-flight
uses), which is an approximation, not a guarantee. A live Hugging Face model browser (search,
arbitrary GGUF repos) was considered and deliberately not built — real
scope beyond the curated, sha256-verified static catalog already in place,
for uncertain payoff.

## Multi-session chat history & conversation memory

Chat sessions/messages persist locally in the same SQLite database as the
knowledge base (`src/rag/db.ts`'s `chat_sessions`/`chat_messages` tables) —
`src/services/chatHistory.ts` is the CRUD layer, surfaced as a "Recent
Chats" list in the drawer with auto-generated titles and per-session
delete.

For long conversations, `src/services/summarize.ts` condenses older turns
into a running summary (prepended to the prompt alongside the last 3
exchanges kept verbatim — see `assemblePrompt`'s `history` param in
`src/rag/pure.ts`), instead of sending the whole transcript every time.

**Concurrency constraint worth being explicit about**: summarization is
itself an LLM call through the *same* `llamaEngine` context as the main
chat — `llama.cpp` contexts only run one completion at a time. It runs in
the background (`src/ui/chat/backgroundSummary.ts`), once the conversation
has been quiet for 15 seconds, and each message is summarized once. A new
message never waits for it: the summary is told to stop and the message is
shown right away. Only what needs the model or the search by meaning waits,
right before using it, until the model lets go of the piece it was reading.
A guide opened from the Emergency tab uses neither, so it is shown at once.

## UI dependency choices

The chat UI's animations (mic pulse/aura rings, processing indicator, drawer
slide) all use React Native's built-in `Animated` API rather than
`react-native-reanimated`, and the side drawer is hand-rolled rather than
`@react-navigation/drawer`. Both would work, but both are heavier native
dependency chains (worklets + Babel plugin; gesture-handler + screens + a
full navigator) for effects `Animated` and a simple slide-panel component
already deliver here — given this app is a single-screen state machine, not
a multi-route navigator, pulling in a routing library felt like solving a
problem this app doesn't have. `expo-linear-gradient` is the one new native
dependency added for the gradient background/glassmorphism look.

## Voice input (offline speech-to-text)

`modules/voice-input` wraps Android's built-in `SpeechRecognizer` with
`EXTRA_PREFER_OFFLINE`, exposed via `src/voice/VoiceInput.ts` and the mic
button in `ChatScreen`. No cloud STT API is called.

**Honest scope note**: this depends on a system-provided recognition service
(Google's, or an OEM's) being installed on the device. Most stock
Android/OEM builds ship one; **GrapheneOS and other de-Googled builds
typically do not**, so without Whisper voice input won't work there —
`isAvailable()` detects this and the UI shows a clear "unavailable" message
rather than pretending to listen. Typing always works everywhere regardless.

**Whisper (0.1.125)**: the optional catalog entry `whisper-base` (whisper.cpp
base, multilingual, ~148 MB, MIT) gives dictation that works on any phone
without the Android recognizer. With it downloaded, dictation records a
16 kHz mono WAV in the app cache (`modules/voice-input`, `startRecording`),
transcribes it with `whisper.rn` after the model passes the trust gate, then
releases the model and deletes the audio (`src/voice/whisperDictation.ts`).
`whisper-small-q5` (~190 MB, MIT) is an extra, optional download. It makes
about half as many mistakes in Spanish and Portuguese and takes about five
times longer. In English it helps with long sentences read aloud and does
slightly worse with short phrases (`eval/dictation/in-app-*.json`). It never
replaces the base model: with less than about 6 GB of RAM, or when it doesn't
fit in the memory free at that moment, NIDO uses the base model.
If Whisper does not fit in the memory free at that moment (~388 MB, the
figure whisper.cpp publishes for base), dictation falls back to the Android
on-device recognizer (owner's decision: Whisper first, Android as fallback).
The fallback also covers a Whisper failure in the session (recording or
transcription): dictation continues with the Android recognizer, the audio is
deleted either way, and after two failures in a row in the same app version
dictation goes straight to Android.

**Parakeet v3**: the optional catalog entry `parakeet-tdt-0.6b-v3-q4_k` (NVIDIA
Parakeet TDT 0.6B v3 converted by ggml-org, Q4_K, ~416 MB, CC BY 4.0) goes first
when it is downloaded and fits in memory (680 MB, a quarter more than the 543 MB
peak measured). It runs on the same `whisper.rn`. Whisper always computes thirty
seconds; Parakeet only what the recording lasts. It writes numbers as words, so
NIDO turns them into figures (`src/translate/numberWords.ts`), and it doesn't say
which language it heard, so NIDO decides from the text (`talkLang.ts`). Measured
on 2026-12-29 with the same recordings on a four-core computer, as wrong words out
of every hundred, before turning numbers into figures:

| Recordings | Parakeet v3 Q4_K | Whisper small | Whisper base |
| --- | --- | --- | --- |
| People reading sentences (FLEURS), Spanish | 2.5 | 5.0 | 11.7 |
| The same, English | 3.2 | 4.6 | 7.7 |
| The same, Portuguese | 3.6 | 6.2 | 9.7 |
| Short conversation phrases, computer voice, Spanish | 5.5 | 7.1 | 10.2 |
| The same, English | 10.1 | 3.2 | 4.0 |
| The same, Portuguese | 6.5 | 10.6 | 18.0 |
| Seconds per sentence, people | 0.6 | 7.0 | 1.3 |

With numbers turned into figures, those short phrases go from 10.1 to about 2 in
English, from 5.5 to about 3 in Spanish and from 6.5 to about 6 in Portuguese. The
Q8 file (669 MB) and the Q4_0 one (356 MB) were measured too: Q8 is no better in
the whole chain (382 of 516 phrases heard and translated well, against 381) and
Q4_0 is worse (369). Whisper small gets 379 and base, 351.

**Translator (Hy-MT3 1.8B)**: the optional catalog entry `hy-mt3-1.8b-q4km`
(Tencent, Q4_K_M, ~1.35 GB, Apache-2.0) only translates, and only the
face-to-face translator and the "Translate" button in NIDO messages use it.
Without it, the chat model translates and the screen says so. It was chosen by
measuring, on 516 phrases in the six directions between Spanish, English and
Portuguese (`src/translate/talkCases.ts` and `safetyCases.ts`): on its own it
gets 479 right, Qwen2.5 1.5B gets 370, Firefox's translator 442, NLLB 600M 449,
MADLAD-400 3B 481. With what NIDO adds (who speaks to whom, what was said just
before, times and numbers in figures, a short glossary, days fixed by rule, and
asking again when something doesn't match) it gets 499. On 180 new phrases
written afterwards (`finalCases.ts`) it gets 169, and 157 on its own. The Q8 file
is 40 % larger and gets no more right, so it isn't offered. When a "no", a
number, a day or a side doesn't match, the screen warns the two people.

**Kokoro reading voice**: the optional catalog entries `kokoro-82m-fp16`
(Kokoro-82M v1.0, the fp16 ONNX file, ~177 MB, Apache-2.0 weights) and
`kokoro-voice-es`, `kokoro-voice-en` and `kokoro-voice-pt` (one voice per
language, 522,240 bytes each) give read aloud a neural voice that runs on the
phone. The text is turned into phonemes in JavaScript (`src/voice/kokoro`:
own rules for Spanish and Brazilian Portuguese, the `phonemize` dictionary for
English) and only numbers reach the native module `modules/nido-kokoro`, which
runs the model with ONNX Runtime and plays the audio while it prepares the next
sentence. With the model and the voice for the app language downloaded, read
aloud uses them first; if they do not fit in the memory free at that moment
(450 MB, rounded up from ~433 MB measured on a computer with the same model),
or are missing, or fail, read aloud uses the system voice. CPR practice always
uses the system voice, because its cues follow the beat. The int8 file (92 MB)
was rejected: it produced invalid samples in about a third of the test
sentences. Details in `docs/KOKORO_DESIGN.md`.

## Delivery: one-time first-run download

The two required assets (Qwen2.5-1.5B and the embedding model) are declared with
`required: true` in `src/models/manifest.ts` (about 1 GB total). Qwen2.5-7B, LFM2.5-8B-A1B, Gemma 4 E4B and Gemma 4 E2B are optional suggestions in the same
catalog. Phi-3.5-mini was one until 0.1.143: it is retired for new setups
(`hidden` in the catalog) and stays listed only on phones that have it, or
that hold bytes of it (a partial download or an outdated file) to manage. The
app itself ships small (no multi-GB assets baked in, for fast builds/installs);
on first launch it shows a mandatory setup screen that downloads them — see
`ARCHITECTURE.md` "First-run model setup". Once done, the app works completely
offline from then on, matching "work completely offline once installed."

Each download has a 60-second *inactivity* timeout (`ModelManager.
downloadCatalogModel`, not a flat deadline — a slow-but-progressing download
isn't penalized, only zero progress for 60s is treated as stalled) and, in the
setup wizard, a visible error + Retry button per failed asset. Before this, a
stalled download (e.g. a host rate-limiting the connection) just sat at 0%
forever with no error and no way to retry — the mandatory first-run screen had
no escape hatch at all.

The same screen, reached later via the chat UI's "Models" button, additionally
lets a user fetch **optional, non-default** models over the network — only when
they explicitly tap "Download" on a specific entry. `ModelManager.downloadCatalogModel`
is the only code path in the shipped app that performs a network request;
`android.permission.INTERNET` is present in the build for that reason, but is
otherwise unused (in particular, never during chat/inference/retrieval).

An alternate build path (`modules/bundled-assets` +
`plugins/withBundledModels.js`) used to be able to bake the default models
directly into the APK instead, for a build that needed zero network ever.
It was retired in 0.1.99 — the plugin copied the weights without verifying
them at copy time — see `ARCHITECTURE.md`.

### Pre-seeding models you already have locally

Two different situations, two different mechanisms:

- **Weights verified on your dev machine**: `scripts/setup-models.sh`
  downloads the GGUF files into `assets/models/` (exact filenames:
  `primary-llm.gguf`, `qwen2.5-1.5b-instruct-q4km.gguf`,
  `embedding.gguf`) and sha256-verifies whatever is already there,
  skipping re-downloads that match. Until 0.1.98 a config plugin then
  baked them into the APK at `expo prebuild` time; that plugin was
  retired in 0.1.99 (it copied without verifying at copy time), so
  today this step only produces verified local files — the source for
  the `adb` route below. Does nothing for an app already installed on
  a device.
- **An already-installed debuggable build**, skipping the in-app download
  entirely: push the files straight into the app's private storage with
  `adb`. The app's storage isn't directly writable by `adb push`, so stage
  on `/sdcard` first and use `run-as` (only works on a **debuggable**
  build — a signed release build will refuse this):

  ```bash
  adb push primary-llm.gguf /sdcard/Download/
  adb shell run-as team.nido.app mkdir -p files/models
  adb shell run-as team.nido.app cp /sdcard/Download/primary-llm.gguf files/models/primary-llm.gguf
  ```

  Repeat per asset. Two things must match exactly or `ModelManager.statusOf`
  treats the file as corrupt/absent and deletes it: the **filename**
  (`models/<name>.gguf`, per `src/models/manifest.ts`'s `filename` field)
  and the **byte size** (`sizeBytes` in the same file — this is the only
  check the app makes at runtime; sha256 is only checked on demand, nothing
  calls it automatically). Worth confirming with `ls -la` against the
  manifest before pushing, since a re-uploaded or differently-quantized
  file from Hugging Face can silently differ in size.

## Hardware acceleration (since 0.1.110)

Inference still runs through llama.cpp (`llama.rn`), on the CPU by
default. A gate (`src/inference/accelGate.ts`) reads the backend
device list at load time: a GPU device is used only when it reports
an Adreno 700 or newer, except the Adreno 730 (since 0.1.140: with this
engine its OpenCL backend can close the app while loading, see
`ADRENO_OPENCL_EXCLUDED`), and a GPU or NPU that ever closed the app
while loading is not tried again on that phone (`accelGuard.ts`), and the accelerated profile budgets its
offloaded layers from the device's real memory (the same RAM budget
guard as the CPU profiles, with the KV cache charged at 1.5 bytes
per element for its K q8_0 / V f16 layout and flash attention off).
If creating the accelerated context fails, the usual CPU cascade
runs and the conversation is untouched. A Hexagon NPU (v73 or
newer) is never chosen on its own: an experimental Settings switch,
off by default and shown only when an HTP device is present, lets
it win for the models whose declared catalog format it can
accelerate (Q4_0 or Q8_0; the `quant` field of each entry in
`src/models/manifest.ts`). The model manager's benchmark button
times the loaded model on the device that ran it. No acceleration
figure is claimed yet: no device in the project reaches the gate's
floor today (the owner's Tab A9+ is Adreno 619 / Hexagon v66), so
the gain is unmeasured. The APK carries the OpenCL and Hexagon
backends again, about 18 MB more; `scripts/check-apk-trims.py`
fails the release build if the pair or the HTP assets go missing,
or if the Hexagon backend symbol is not defined in the built
library.

## Verification

Every catalog entry is declared in `src/models/manifest.ts` with a `sha256` and
`sizeBytes`. `ModelManager` verifies bundled installs by exact byte size (cheap,
safe for multi-GB files) and can verify full sha256 on demand (used for the
small embedding model; a multi-GB full-file JS-side sha256 is a known,
documented limitation — see `ARCHITECTURE.md` Status). `scripts/setup-models.sh`
does the authoritative sha256 verification, once, on the dev machine, before
`expo prebuild` bundles the files into the build.

## Speculative decoding (0.1.127, experimental)

On devices with 8 GiB of RAM or more, with the setting on (off by default)
and `qwen2.5-0.5b-instruct-q4km` downloaded, `qwen2.5-7b-instruct-q4km` loads
with llama.rn's `speculative: { type: "draft-simple", n_max: 4, p_min: 0.6 }`
and the 0.5B as draft on CPU (`src/inference/speculative.ts`). The draft's
weights and KV go into the same load plan; if the model would not keep the
same context and profile with it, it loads without it, and if llama.cpp
rejects the pair, the same profile loads without it. Measured with llama.cpp
b12445 on CPU (docs/perf/ESPECULATIVA_2026-11-28.md): 7B + 0.5B ×1.13
(×2.28 counting, ×0.93–×1.14 on prose), same text; 1.5B + 0.5B ×0.83, so that
pair is not offered.

## Photos (0.1.126)

Asking about a photo uses a vision projector (mmproj) on top of a language
model, with llama.rn's `initMultimodal` (CPU, at most 256 tokens per image).
Two signed options, both optional:

- `lfm2-vl-450m-q4_0` (kind `vision`, ~219 MB) + `lfm2-vl-450m-mmproj-q8_0`
  (~104 MB): fits a 4 GB phone; answers in Spanish and English (Portuguese is
  not in its model card). It is never offered as a chat model: it is loaded
  only for the photo question, with its projector counted in the same memory
  plan (`extraResidentBytes`), and unloaded afterwards.
- `gemma-4-e4b-it-mmproj` (~990 MB, same Google repo and commit as the Gemma 4
  E4B entry): when Gemma 4 is the active chat model, its projector is attached
  for the question and released afterwards; all three languages.

The picked image (system picker, no new permission) is a copy in the app
cache that is deleted when the answer is ready, on success or failure
(`src/vision/photoQuestion.ts`); the chat keeps the question with a [Photo]
mark, never the image.
