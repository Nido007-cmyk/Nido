> **Language:** English · [Español](AGENTS.es.md)

# AGENTS.md — compiling & installing NIDO from source

This file is for an AI coding agent (or anyone scripting a build) that needs
to go from a clean checkout to a running app on a real Android device — the
exact commands, and the non-obvious constraints that make the naive path
fail. For what the app *is* and how it's designed, read `README.md` and
`ARCHITECTURE.md` first; this file only covers build/install mechanics.

## The one fact that changes everything: this is NOT an Expo Go app

`app.json`'s plugins do **not** include `expo-dev-client` (removed 2026-09-27;
see `.github/workflows/android-apk.yml`), and this repo has seventeen
**custom native modules** (`modules/bundled-assets`, `modules/download-wake-lock`,
`modules/exact-alarm`, `modules/nido-cpr`, `modules/nido-geo`, `modules/nido-keyvault`, `modules/nido-kokoro`, `modules/nido-launch`, `modules/nido-notify`,
`modules/nido-ocr`, `modules/nido-p2p`, `modules/nido-pdf-text`,
`modules/nido-secure-dialog`, `modules/nido-vectors`, `modules/ram-monitor`,
`modules/voice-input`) plus `llama.rn`
(native LLM inference). None of that runs inside the generic Expo Go app from the
Play Store. Every build must go through `expo prebuild` to generate a real native
Android project, then a real native build (`expo run:android` or an EAS cloud build) — there is no
`expo start` + "scan QR code with Expo Go" path for this app. If you're
tempted to just run `npx expo start` and expect it to work standalone: it
won't — it only starts the Metro bundler, which a development build (built
via one of the two paths below) then connects to.

## Prerequisites

- Node.js (any recent LTS; developed against Node 24) and npm.
- One of:
  - **A local Android SDK + NDK + JDK** (Android Studio installs all three) —
    needed for `expo run:android` (builds and installs directly on a
    connected device/emulator over USB).
  - **No local Android SDK at all** — use the EAS cloud build path instead
    (`eas.json` is already configured; needs an Expo account,
    `npx eas-cli login`, no local toolchain).
- A physical Android device with USB debugging enabled and `adb` able to see
  it (`adb devices` lists it), if installing locally rather than via EAS. The
  bounty/project this app targets explicitly requires a real device, not
  just an emulator, for final verification — but an emulator works fine for
  iterating during development.

## Compile from source and install (local Android SDK path)

```bash
git clone <repo-url>
cd nido-app
npm install
npx expo prebuild -p android --clean   # generates ./android from app.json + plugins — gitignored, regenerate any time
npx expo run:android --device          # builds the native app AND installs it on the connected device
```

Or via the `Makefile` (`make help` lists everything):

```bash
make install        # npm install (+ tells you whether you have the Android SDK)
make run-android    # prebuild + run:android
```

**`--clean` on prebuild is not optional after touching `app.json` or its
plugins** (icon, name, any native config). Without it, `expo prebuild` can
leave a stale `android/` project with old values baked in, and a plain
`npm install` will never fix that — it never touches `android/` at all.
When in doubt, `--clean`.

`make setup` is the interactive wizard for humans (`scripts/setup.mjs`); an agent
should use the explicit commands above instead. It reads answers from stdin, so it
can be scripted if needed (e.g. `printf '2\n1\n' | node scripts/setup.mjs`).

## Release APK (no Metro needed)

```bash
npx expo prebuild -p android --clean
cd android && ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a
# -> android/app/build/outputs/apk/release/app-release.apk
```

`plugins/withReleaseSigning.js` signs it with the key named by
`NIDO_UPLOAD_STORE_FILE`, `NIDO_UPLOAD_KEY_ALIAS`, `NIDO_UPLOAD_STORE_PASSWORD`
and `NIDO_UPLOAD_KEY_PASSWORD` in `~/.gradle/gradle.properties` (never in the
repo; in CI they come from the NIDO_UPLOAD_* GitHub Secrets — see
docs/SIGNING.md). With that key the build also checks the finished APK
(`scripts/check-release-apk.py`): every native library and module, every guide pack, the version and the
signature. If anything NIDO promises is missing, the build fails; a new native library has to be written
down in `scripts/apk-contents.json` with what it is for. Without the key the release build is debug-signed, which is fine for your own
phone. An APK signed with a different key can't install over an existing NIDO:
Android requires uninstalling first, which deletes the app's downloaded models.
A first release build takes about 40 minutes.

## Publishing a version: keep the repo up to date

Every version bump (the APK workflow releases when `package.json`'s version
changes on `main`) goes with, in the same PR:

1. `package.json`, `app.json` (`version` and `android.versionCode` + 1) and
   `APP_VERSION` in `src/security/backup.ts` — all the same version.
2. A `CHANGELOG.md` entry written for users (what changed for them, not how).
3. If a user-visible feature or limitation changed: the "What it does today"
   list in `README.md` **and** `README.es.md`, and "What's working" / "Known
   limitations" in `docs/ALPHA_RELEASE_NOTES.md`.
4. If retrieval, models or packs changed: `docs/KNOWLEDGE_PACKS.md` /
   `docs/MODELS.md` and their `docs/es/` copies.
5. If a roadmap item was done or added: `docs/ROADMAP.md` and `docs/es/ROADMAP.md`.
6. If the change touches how the assistant behaves: check it against
   [NIDO's constitution](docs/NIDO_CONSTITUTION.md). Changing a firm rule
   means changing the constitution on purpose, with tests
   (`docs/constitution-rules.json`, `scripts/check-constitution.mjs`).
7. If the notes quote a test count: copy the "Line for the release notes"
   from the CI run's **Test count** summary, so it carries command,
   environment and run. `scripts/check-release-test-figures.mjs` checks it
   (see docs/release/RELEASE_MODEL.md §6).
8. Before every version, run the per-message cost check in Hermes, the
   phone's JavaScript engine: `HERMES_BIN=<path to hermes> node
   scripts/hermes-router-cost.mjs`. It exits with 1 if any 4,000-character
   hostile message takes more than 60 ms. The normal tests run in V8,
   which hides some quadratic regexes (0.1.141 found three extractors at
   ~285 ms each that V8 did not show). Use `hermes-engine-cli` 0.12.0
   (`linux64-bin/hermes`) from a temporary folder; it is not a dependency
   of the repo on purpose.
9. The public face announces the new version, in the same PR: the version
   badge and the download link in `README.md` and `README.es.md`, the
   link to the current PC release in both, and "(version X)" plus the
   CI run's test figures in `ARCHITECTURE.md` and `ARCHITECTURE.es.md`.
   The run to cite is the one that built the published commit (the
   Android APK run on `main` after the merge), not the pull request run
   of the release branch (0.1.146 cited the branch run).
   CI enforces the in-repo part with `node scripts/check-public-face.mjs`
   (0.1.142 shipped with all of these still on 0.1.141).
9b. If a router rule table changed (any `lang:` table in
   `src/agent/loop`), run `node scripts/check-rule-census.mjs --print`.
   Every table must have the same number of rules in es, en and pt, or a
   declared asymmetry with its exact counts and grammatical reason
   (0.1.146 shipped with Portuguese at 5 of 9 "send via NIDO" forms).
   CI runs it too.
10. If the version changes the `llama.rn` pin (the phone's inference
    engine) or the `node-llama-cpp` pin (the desktop engine that builds
    the knowledge packs), the embedding-compatibility gate must pass
    before publishing. Capture the fixed probe set
    (`src/rag/embeddingProbes.json`) twice **with the engine being
    upgraded**, same embedding model and same prefix (`""` for
    bge-small, `--prefix "passage: "` for multilingual-e5), then
    `npm run verify:embedding-compat -- <old.json> <new.json>` must exit
    0 (every probe's cosine ≥ 0.99988, the floor in
    `src/rag/embeddingCompat.ts`):
    - **`llama.rn`**: on one phone, on a debuggable development build
      served by Metro with the chat screen open —
      `npm run embed:probes:device -- --out old.json` with the current
      pin, then again with the candidate pin installed
      (`--out new.json`). Only the phone runs llama.rn; a desktop
      capture does not measure it.
    - **`node-llama-cpp`**: `npm run embed:probes -- <model.gguf>
      old.json` with the current version, then with the new one.

    The check refuses two captures whose model, prefix or engine
    differ. Below the floor the engine does not ship, or the packs are
    re-embedded first: every pack in the field was embedded with the
    current engines, and a drifting engine silently unmakes their
    vectors. Dependabot never proposes either pin (see
    `.github/dependabot.yml`): an engine bump is a manual PR that
    carries the gate's output.

After the release:

- Check that the published `app-release.apk.sha256` matches the asset's
  digest.
- Sweep the public face outside this repo, the same day, each in its own
  repo by PR: the PC README (`README.md` and `README.es.md` of
  Nido008: link to the current mobile release; on a PC release also the
  badge, the cover text, the installer name and its SHA-256), on a PC
  release the README of nido-pc-dev's live branch (installer name,
  release link and SHA-256), the
  website's front page (`salvorapacks-site/index.html`: "the current
  version" of Android and of PC) and its install page
  (`salvorapacks-site/instalar-tu-pack/index.html`:
  `window.SALVORA_DATOS.nido` version and fingerprint, and the fallback
  text of every `data-nido` element). Take every fingerprint from the
  release's own `.sha256` file, never from memory. Then, with those repos
  cloned next to this one, the closing check must pass:

  ```bash
  node scripts/check-public-face.mjs \
    --apk-sha256 <app-release.apk.sha256 of this release> \
    --pc-dir ../Nido008 --pc-dev-dir ../nido-pc-dev \
    --pc-version <current PC version> \
    --pc-sha256 <installer .sha256 of the current PC release> \
    --site-dir ../salvorapacks-site
  ```

  A PC release runs the same command after its own sweep. If
  `PRIVACY.md` changed, republish it on the `gh-pages` branch too.

## No local Android SDK: build via EAS instead

```bash
npm install
npx eas-cli login                                      # one-time, needs an Expo account
npx eas-cli build --platform android --profile preview # builds an installable .apk in the cloud
```

or `make build-eas`. This produces a downloadable `.apk` (see `eas.json`'s
`preview` profile) — download it and `adb install <file>.apk`, or transfer it
to the device directly.

## After install: the app is not immediately usable — one more step

First launch shows a **mandatory, one-time setup screen** that downloads the
default model (Qwen2.5-1.5B on phones with enough RAM, Qwen2.5-0.5B on smaller ones, plus an embedding model — about 0.4 to 1.1 GB total depending on the device) — this is the app's only required network access, and the app is
gated behind it (`ModelManager.requiredModelsPresent()` in
`src/models/ModelManager.ts` decides whether the chat screen or the setup
wizard shows). If you're scripting an unattended install-and-verify flow,
this download has to complete (or you pre-seed the files — see next
section) before the app is otherwise usable. After that first setup, the
app works fully offline.

### Skipping the in-app download (pre-seeding models)

The build path that used to bake the GGUF weights into the APK itself
(the `withBundledModels.js` config plugin, fed by
`scripts/setup-models.sh` + `assets/models/`) was retired in 0.1.99: the
plugin copied the weights into the build without verifying them at copy
time. What remains is the route for an already-installed **debuggable**
build: push the verified files straight into the app's private storage
with `adb` — see `docs/MODELS.md`'s "Pre-seeding models you already have
locally" section for the exact filenames/checksums and the commands.
Release builds always do the in-app download.

## Verifying the build without a device (what an agent without device access can actually check)

```bash
npm run typecheck   # tsc --noEmit — must be clean
npm test            # vitest run — the full unit suite, native-module-dependent
                     # code (expo-sqlite/llama.rn/expo-file-system) is deliberately
                     # untested here; see src/rag/pure.ts and its siblings for
                     # what IS unit-tested and why
```

Neither of these proves the native build/install actually works — they only
prove the JS/TS layer is internally consistent. There is no way to verify a
real device install without a real device; don't claim success from
typecheck/tests alone if the task was specifically about building/installing.

## Benchmarking models on a connected phone

With a phone on USB, an agent can run the evaluation end to end without anyone
tapping the screen. Full guide: [docs/DEVICE_EVALUATION.md](docs/DEVICE_EVALUATION.md).

```bash
adb devices                                  # exactly one device, state "device"
curl -s http://localhost:8081/status         # "packager-status:running" (Metro)
npm run eval:device -- --dry-run             # see every adb command first
npm run eval:device -- --models <name>       # run; results in eval-results/<date>/
npm run eval:summary -- --report <jsonl>     # report from a saved run
```

Before and during a run:

- **Check the phone isn't busy.** `eval:device` reloads the app. Don't run it,
  reinstall, force-stop or reload while a model download is in progress
  (`adb shell dumpsys power | grep NIDO:ModelDownload`, or a growing file in
  `adb exec-out run-as team.nido.app ls -l files/models`); a download caught
  mid-transfer by the restart may have to start over, and a paused download
  resumes. The phone's owner may be using it: ask first.
- **Don't edit app source files while a run is going.** Metro hot-reloads them
  into the running app, which can interrupt the evaluation. Docs and scripts are
  fine.
- **Keep the screen on.** Locking the phone backgrounds the app. If the phone
  won't accept `settings put global stay_on_while_plugged_in`, send
  `adb shell input keyevent KEYCODE_WAKEUP` every 30 seconds for the length of
  the run, then stop.
- **Use `--queries greeting-1` for a quick probe** of a new model (does it load,
  what prompt format does it get) before a full 17-question run.
- **Report only what the phone measured.** The JSONL is the source of truth;
  a model that fails to load is recorded as failures, not skipped.

To check a Hugging Face GGUF before anyone downloads it, read its header (the
first few MB) for `general.architecture` and `tokenizer.chat_template`: the
architecture must be supported by the llama.rn build in `node_modules`.

## Building a knowledge pack

Full guide: [docs/KNOWLEDGE_PACKS.md](docs/KNOWLEDGE_PACKS.md).

```bash
npm run pack:build -- --limit 200 --id test-pack   # quick check that the pipeline works
npm run pack:build                                 # the full Vital Articles level 5 pack
npm run pack:push -- build/knowledge-pack/<id>.sqlite  # copy onto a USB-connected dev build
```

- A full level 5 build takes hours (downloading ~50k introductions, then
  embedding); run it in the background and let it resume if interrupted, since
  every step is cached under `build/knowledge-pack/<id>/`.
- Packs must be embedded with the app's model (`assets/models/embedding.gguf`,
  checked by SHA-256); the app ignores packs built with another one.
- Don't commit `.sqlite` packs to git; they go to a release asset (see the guide).

## Common pitfalls

- **Blank/white screen, or "Failed to connect to `<LAN IP>`" after starting
  Metro**: almost always Wi-Fi client/AP isolation (common on phone hotspots
  and many routers) blocking the phone and dev machine from reaching each
  other, even on the same network. USB debugging isn't affected. Fix: force
  Metro onto the USB `adb reverse` tunnel instead of Wi-Fi —
  `npx expo start --localhost` (or `make start`, which already does this).
- **`ClassNotFoundException: expo.modules.splashscreen.SplashScreenManager`
  in logs**: a red herring — a caught, harmless, expected exception from a
  soft-dependency check, not a real build problem. Don't spend time chasing it.
- **A stale `android/` directory causing weird build errors after editing
  `app.json`**: see the `--clean` note above.
- **Don't run destructive git/native-reset commands to "fix" a build
  problem** (`rm -rf android`, force-pushes, etc.) without checking
  `git status` first and understanding why the build actually failed —
  most build failures here are the two points above, not something that
  needs nuking the repo state.
