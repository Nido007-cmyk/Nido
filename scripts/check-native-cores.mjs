#!/usr/bin/env node
// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Auditoría 0.1.112, bloque 6: primeras baterías JVM de tres módulos
// nativos que no tenían ninguna. Cada uno expone su lógica pura en un
// fichero sin Android, que el módulo usa tal cual:
//   - nido-p2p:      NidoP2PFraming.kt  (framing, saludo, direcciones LAN, subred)
//   - nido-keyvault: NidoKeyVaultBlob.kt (formato y sellado del blob)
//   - nido-ocr:      NidoOcrCore.kt     (tamaños, página escaneada, hashes de tessdata)
// S-3 reducida (lote de la casa): el cuarto módulo gana la suya aquí.
//   - ram-monitor:   RamMonitorCore.kt  (presión, saneado de fallos, /proc, batería)
//   - nido-kokoro:   KokoroCore.kt      (voz, fila de estilo, entrada, PCM)
//   - voice-input:   VoiceVad.kt        (fin de frase del modo conversación)
// Mapas sin red (2026-12-16):
//   - nido-geo:      NidoGeoCore.kt     (fijos del GPS, satélites, rumbo, filtro de la brújula)
// Lo que depende del teléfono (Bluetooth, Keystore, BiometricPrompt,
// Tesseract, PdfRenderer, el receptor GPS y los sensores) no se prueba aquí.
//
// Necesita kotlinc y java. Uso:
//   KOTLINC=/ruta/a/kotlinc node scripts/check-native-cores.mjs
// Sin kotlinc: dice SKIP y sale con 0 (la CI lo descarga y lo corre).

import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const kotlinc = process.env.KOTLINC || "kotlinc";
try {
  execFileSync(kotlinc, ["-version"], { stdio: "ignore" });
} catch {
  console.log("check-native-cores: SKIP (no hay kotlinc; define KOTLINC)");
  process.exit(0);
}

const SUITES = [
  {
    name: "check-p2p-framing",
    sources: [
      "modules/nido-p2p/android/src/main/java/expo/modules/nidop2p/NidoP2PFraming.kt",
      "modules/nido-p2p/jvm-check/NidoP2PFramingCheck.kt",
    ],
    main: "expo.modules.nidop2p.NidoP2PFramingCheckKt",
    args: [],
  },
  {
    name: "check-keyvault-blob",
    sources: [
      "modules/nido-keyvault/android/src/main/java/expo/modules/nidokeyvault/NidoKeyVaultBlob.kt",
      "modules/nido-keyvault/jvm-check/NidoKeyVaultBlobCheck.kt",
    ],
    main: "expo.modules.nidokeyvault.NidoKeyVaultBlobCheckKt",
    args: [],
  },
  {
    name: "check-ocr-core",
    sources: [
      "modules/nido-ocr/android/src/main/java/expo/modules/nidoocr/NidoOcrCore.kt",
      "modules/nido-ocr/android/src/main/java/expo/modules/nidoocr/PaperReaderCore.kt",
      "modules/nido-ocr/jvm-check/NidoOcrCoreCheck.kt",
    ],
    main: "expo.modules.nidoocr.NidoOcrCoreCheckKt",
    args: [join(ROOT, "modules/nido-ocr/android/src/main/assets/tessdata")],
  },
  {
    // En qué orden se lee una página de PDF (2026-12-31).
    name: "check-pdf-order",
    sources: [
      "modules/nido-pdf-text/android/src/main/java/expo/modules/nidopdftext/NidoPdfOrder.kt",
      "modules/nido-pdf-text/jvm-check/NidoPdfOrderCheck.kt",
    ],
    main: "expo.modules.nidopdftext.NidoPdfOrderCheckKt",
    args: [],
  },
  {
    // S-3 reducida (lote de la casa): el cuarto módulo de la
    // breve gana su núcleo y su batería, en la forma de los
    // tres de arriba.
    name: "check-rammonitor-core",
    sources: [
      "modules/ram-monitor/android/src/main/java/expo/modules/rammonitor/RamMonitorCore.kt",
      "modules/ram-monitor/jvm-check/RamMonitorCoreCheck.kt",
    ],
    main: "expo.modules.rammonitor.RamMonitorCoreCheckKt",
    args: [],
  },
  {
    // Voz Kokoro: lectura de la voz, fila de estilo, rellenos y límites
    // de la entrada, velocidad y paso a PCM. Las voces y el modelo se
    // descargan del catálogo firmado y no viven en el repositorio, así
    // que la batería usa una voz sintética.
    name: "check-kokoro-core",
    sources: [
      "modules/nido-kokoro/android/src/main/java/expo/modules/nidokokoro/KokoroCore.kt",
      "modules/nido-kokoro/jvm-check/KokoroCoreCheck.kt",
    ],
    main: "expo.modules.nidokokoro.KokoroCoreCheckKt",
    args: [],
  },
  {
    // Modo conversación: el detector que para la grabación sola cuando
    // terminas la frase o cuando nadie habla. Señales sintéticas.
    name: "check-voice-vad",
    sources: [
      "modules/voice-input/android/src/main/java/expo/modules/voiceinput/VoiceVad.kt",
      "modules/voice-input/jvm-check/VoiceVadCheck.kt",
    ],
    main: "expo.modules.voiceinput.VoiceVadCheckKt",
    args: [],
  },
  {
    // Mapas sin red: el núcleo puro de nido-geo (rumbo desde la matriz
    // de rotación, ángulos, filtro de fijos GPS y ritmo de la brújula).
    name: "check-geo-core",
    sources: [
      "modules/nido-geo/android/src/main/java/expo/modules/nidogeo/NidoGeoCore.kt",
      "modules/nido-geo/jvm-check/NidoGeoCoreCheck.kt",
    ],
    main: "expo.modules.nidogeo.NidoGeoCoreCheckKt",
    args: [],
  },
  {
    // 2026-12-21: la red de calles, las rutas y la búsqueda de nombres.
    // Contra TypeScript, número a número: check-streets-parity.mjs.
    name: "check-street-engine",
    sources: [
      "modules/nido-geo/android/src/main/java/expo/modules/nidogeo/StreetGraph.kt",
      "modules/nido-geo/android/src/main/java/expo/modules/nidogeo/StreetEngine.kt",
      "modules/nido-geo/jvm-check/StreetEngineCheck.kt",
    ],
    main: "expo.modules.nidogeo.StreetEngineCheckKt",
    args: [],
  },
  {
    // H-M5: las decisiones del motor de avisos (programar, al sonar
    // la alarma, alarma exacta y las tablas de expo), extraídas a su
    // núcleo sin Android; NotifyEngine delega en él.
    name: "check-notify-engine",
    sources: [
      "modules/nido-notify/android/src/main/java/expo/modules/nidonotify/NotifyEngineCore.kt",
      "modules/nido-notify/jvm-check/NotifyEngineCoreCheck.kt",
    ],
    main: "expo.modules.nidonotify.NotifyEngineCoreCheckKt",
    args: [],
  },
  {
    // 2026-12-22: husos, alarmas, volumen y las listas cerradas de lo
    // que se puede abrir en el teléfono (nido-phone), sin Android.
    name: "check-phone-core",
    sources: [
      "modules/nido-phone/android/src/main/java/expo/modules/nidophone/PhoneCore.kt",
      "modules/nido-phone/jvm-check/PhoneCoreCheck.kt",
    ],
    main: "expo.modules.nidophone.PhoneCoreCheckKt",
    args: [],
  },
  {
    // H-M6: la glue PQC (el códec hex de NidoPqcHex y el contrato
    // null de NidoPqc y NidoPqSig sin la librería nativa). Los
    // vectores, y las dos con su librería de verdad, van en pqc.yml.
    // Compilan en JVM: su available se inicializa en try/catch y
    // queda false sin la .so, que es el estado que se fija.
    name: "check-pqc",
    sources: [
      "modules/nido-p2p/android/src/main/java/expo/modules/nidop2p/NidoPqcHex.kt",
      "modules/nido-p2p/android/src/main/java/expo/modules/nidop2p/NidoPqc.kt",
      "modules/nido-p2p/android/src/main/java/expo/modules/nidop2p/NidoPqSig.kt",
      "modules/nido-p2p/jvm-check/NidoPqcCheck.kt",
    ],
    main: "expo.modules.nidop2p.NidoPqcCheckKt",
    args: [],
  },
  {
    // H-M8: la máquina del lock compartido (transición 0↔1, no
    // contada) y la tabla de contrato de los dos servicios en
    // primer plano. La cuenta por activo vive en TS con su
    // batería; el arranque real de los servicios es aparato.
    name: "check-wakelock-core",
    sources: [
      "modules/download-wake-lock/android/src/main/java/expo/modules/downloadwakelock/WakeLockCore.kt",
      "modules/download-wake-lock/jvm-check/WakeLockCoreCheck.kt",
    ],
    main: "expo.modules.downloadwakelock.WakeLockCoreCheckKt",
    args: [],
  },
  {
    // 2026-12-21: la huella SHA-256 de los ficheros bajados, en nativo.
    name: "check-file-hash",
    sources: [
      "modules/download-wake-lock/android/src/main/java/expo/modules/downloadwakelock/FileHashCore.kt",
      "modules/download-wake-lock/jvm-check/FileHashCheck.kt",
    ],
    main: "expo.modules.downloadwakelock.FileHashCheckKt",
    args: [],
  },
  {
    // 2026-12-21: los packs que viajan en el APK. El destino llega como URI
    // file://, y la copia fallaba en todos los teléfonos.
    name: "check-bundled-assets",
    sources: [
      "modules/bundled-assets/android/src/main/java/expo/modules/bundledassets/BundledAssetsCore.kt",
      // DN-2, DN-4 (auditoría 2026-12-23): la carpeta usb-import, sin seguir enlaces.
      "modules/bundled-assets/android/src/main/java/expo/modules/bundledassets/UsbFolderCore.kt",
      // Lo mismo en Android 7, que no trae java.nio.file.
      "modules/bundled-assets/android/src/main/java/expo/modules/bundledassets/FolderCore.kt",
      "modules/bundled-assets/jvm-check/BundledAssetsCheck.kt",
    ],
    main: "expo.modules.bundledassets.BundledAssetsCheckKt",
    args: [],
  },
  {
    // «NIDO de mano en mano» (2026-12-29): lo que un teléfono le sirve a otro.
    name: "check-handoff",
    sources: [
      "modules/nido-p2p/android/src/main/java/expo/modules/nidop2p/HandoffCore.kt",
      "modules/nido-p2p/jvm-check/HandoffCheck.kt",
    ],
    main: "expo.modules.nidop2p.HandoffCheckKt",
    args: [],
  },
];

let failed = false;
for (const s of SUITES) {
  const dir = mkdtempSync(join(tmpdir(), `${s.name}-`));
  const jar = join(dir, "check.jar");
  execFileSync(kotlinc, [...s.sources.map((p) => join(ROOT, p)), "-include-runtime", "-d", jar], {
    stdio: ["ignore", "inherit", "inherit"],
  });
  const out = execFileSync("java", ["-Dstdout.encoding=UTF-8", "-cp", jar, s.main, ...s.args], { encoding: "utf8" });
  process.stdout.write(out);
  if (!new RegExp(`${s.name}: PASS`).test(out)) failed = true;
}
process.exit(failed ? 1 : 0);
