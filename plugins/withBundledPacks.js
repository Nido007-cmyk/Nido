// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * withBundledPacks.js (0.1.95)
 *
 * Copia a android/app/src/main/assets/, en cada `expo prebuild --clean`, lo
 * que NIDO trae puesto para servir sin internet desde el primer arranque:
 *   - packs/: las guías y los números de emergencia (assets/bundled-packs/).
 *     Los instala src/models/firstRunPacks.ts con ModelManager.installBundled,
 *     que verifica tamaño y SHA-256 contra el catálogo firmado;
 *   - essentials/: la enciclopedia de la app y sus vectores
 *     (assets/essentials/), que lee src/rag/essentials.ts.
 *
 * A diferencia del retirado withBundledModels.js (los GGUF; retirado en
 * la 0.1.99 por copiar los pesos sin verificarlos al copiar), aquí
 * la falta de un archivo esperado hace FALLAR el prebuild: un APK sin estos
 * packs saldría sin números de emergencia hasta la primera descarga, y eso
 * tiene que verse en el CI, no en el teléfono de alguien.
 */
const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SOURCE_DIR = path.join(__dirname, "..", "assets", "bundled-packs");

/** Los packs de NIDO, cada uno para los dos modelos de búsqueda. */
const PACKS = ["esencial", "local", "ninos", "crisis", "sin-servicios", "hogar", "desastres", "campo", "viaje", "cuba"];
const EXPECTED_FILES = PACKS.flatMap((id) => [`nido-${id}.sqlite`, `nido-${id}-e5.sqlite`]);

/** Los textos de la enciclopedia y sus vectores, con los nombres que lee src/rag/essentials.ts. */
const ESSENTIALS_DIR = path.join(__dirname, "..", "assets", "essentials");
const ESSENTIALS_FILES = [
  "ATTRIBUTION.txt",
  ...["es", "en", "pt"].map((l) => `${l}.json`),
  ...Object.keys(require("../assets/essentials/vectors/index.json").files).map((f) => `vectors/${f}`),
];

/** Copia los archivos esperados a destDir. Lanza si falta alguno. Devuelve los copiados. */
function copyBundledPacks(sourceDir, destDir, files = EXPECTED_FILES) {
  const missing = files.filter((f) => !fs.existsSync(path.join(sourceDir, f)));
  if (missing.length > 0) {
    throw new Error(
      `[withBundledPacks] faltan packs de primer arranque en ${sourceDir}: ${missing.join(", ")}`
    );
  }
  for (const file of files) {
    fs.mkdirSync(path.dirname(path.join(destDir, file)), { recursive: true });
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
      const texts = copyBundledPacks(ESSENTIALS_DIR, path.join(assets, "essentials"), ESSENTIALS_FILES);
      console.log(`[withBundledPacks] ${copied.length} packs y ${texts.length} archivos de la enciclopedia copiados a ${assets}`);
      return cfg;
    },
  ]);
}

module.exports = withBundledPacks;
module.exports.copyBundledPacks = copyBundledPacks;
module.exports.EXPECTED_FILES = EXPECTED_FILES;
module.exports.SOURCE_DIR = SOURCE_DIR;
module.exports.ESSENTIALS_DIR = ESSENTIALS_DIR;
module.exports.ESSENTIALS_FILES = ESSENTIALS_FILES;
