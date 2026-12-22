// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * withBundledPacks.js (0.1.95)
 *
 * Copia los packs de primer arranque de assets/bundled-packs/ a
 * android/app/src/main/assets/packs/ en cada `expo prebuild --clean`, para
 * que viajen dentro del APK. src/models/firstRunPacks.ts los instala desde
 * ahí con ModelManager.installBundled, que verifica tamaño y SHA-256 contra
 * el catálogo firmado antes de marcarlos instalados.
 *
 * A diferencia del retirado withBundledModels.js (los GGUF; retirado en
 * la 0.1.99 por copiar los pesos sin verificarlos al copiar), aquí
 * la falta de un archivo esperado hace FALLAR el prebuild: un APK sin estos
 * packs saldría sin números de emergencia hasta la primera descarga, y eso
 * tiene que verse en el CI, no en el teléfono de alguien.
 *
 * Verificación física PENDIENTE (Tab A9+, build publicada): instalación
 * limpia en modo avión, la pestaña de Emergencia del asistente muestra los
 * números del país y la biblioteca abre las guías.
 */
const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SOURCE_DIR = path.join(__dirname, "..", "assets", "bundled-packs");

/** Los cuatro archivos: dos packs × dos modelos de búsqueda. */
const EXPECTED_FILES = [
  "nido-esencial.sqlite",
  "nido-esencial-e5.sqlite",
  "nido-local.sqlite",
  "nido-local-e5.sqlite",
];

/** Los vectores de los textos que trae la app (src/rag/shippedVectors.ts), con su índice. */
const VECTORS_DIR = path.join(__dirname, "..", "assets", "corpus", "vectors");
const VECTOR_FILES = Object.keys(require("../assets/corpus/vectors/index.json").files);

/** Copia los archivos esperados a destDir. Lanza si falta alguno. Devuelve los copiados. */
function copyBundledPacks(sourceDir, destDir, files = EXPECTED_FILES) {
  const missing = files.filter((f) => !fs.existsSync(path.join(sourceDir, f)));
  if (missing.length > 0) {
    throw new Error(
      `[withBundledPacks] faltan packs de primer arranque en ${sourceDir}: ${missing.join(", ")}`
    );
  }
  fs.mkdirSync(destDir, { recursive: true });
  for (const file of files) {
    fs.copyFileSync(path.join(sourceDir, file), path.join(destDir, file));
  }
  return [...files];
}

function withBundledPacks(config) {
  return withDangerousMod(config, [
    "android",
    async (cfg) => {
      const assets = path.join(cfg.modRequest.platformProjectRoot, "app", "src", "main", "assets");
      const copied = copyBundledPacks(SOURCE_DIR, path.join(assets, "packs"));
      const vectors = copyBundledPacks(VECTORS_DIR, path.join(assets, "vectors"), VECTOR_FILES);
      console.log(`[withBundledPacks] ${copied.length} packs y ${vectors.length} archivos de vectores copiados a ${assets}`);
      return cfg;
    },
  ]);
}

module.exports = withBundledPacks;
module.exports.copyBundledPacks = copyBundledPacks;
module.exports.EXPECTED_FILES = EXPECTED_FILES;
module.exports.SOURCE_DIR = SOURCE_DIR;
module.exports.VECTORS_DIR = VECTORS_DIR;
module.exports.VECTOR_FILES = VECTOR_FILES;
