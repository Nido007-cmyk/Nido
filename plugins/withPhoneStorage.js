// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * withPhoneStorage.js
 *
 * En Android 7, al elegir una carpeta para el respaldo, la lista del sistema
 * salía vacía: esconde el almacenamiento del teléfono hasta que alguien
 * encuentra «Mostrar almacenamiento interno» en su menú. Con este extra lo
 * enseña desde el principio (visto en Android 7.0 emulado). expo-file-system
 * no deja añadir nada a esa petición, así que se añade al salir de la ventana.
 */
const { withMainActivity } = require("@expo/config-plugins");

const MARKER = "NIDO: el almacenamiento del teléfono, a la vista (plugins/withPhoneStorage.js)";
const OVERRIDE = `
  // ${MARKER}
  @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
  override fun startActivityForResult(intent: android.content.Intent, requestCode: Int, options: android.os.Bundle?) {
    if (android.os.Build.VERSION.SDK_INT < 28 && intent.action == android.content.Intent.ACTION_OPEN_DOCUMENT_TREE) {
      intent.putExtra("android.content.extra.SHOW_ADVANCED", true)
    }
    super.startActivityForResult(intent, requestCode, options)
  }
`;

/** Lo añade al final de la clase. Si la plantilla cambia, para la compilación en vez de callarse. */
function showPhoneStorage(contents) {
  if (contents.includes(MARKER)) return contents;
  const end = contents.lastIndexOf("}");
  if (end < 0 || !/class MainActivity\b/.test(contents) || /\bvoid\s+onCreate\s*\(/.test(contents)) {
    throw new Error("withPhoneStorage: no se reconoce MainActivity");
  }
  return `${contents.slice(0, end).trimEnd()}\n${OVERRIDE}}${contents.slice(end + 1)}`;
}

function withPhoneStorage(config) {
  return withMainActivity(config, (c) => {
    c.modResults.contents = showPhoneStorage(c.modResults.contents);
    return c;
  });
}

module.exports = withPhoneStorage;
module.exports.showPhoneStorage = showPhoneStorage;
