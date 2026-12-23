// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.

/**
 * withWholeWords.js (0.1.157): que no desaparezca la última palabra.
 *
 * Desde Android 15, un TextView parte las líneas contando el dibujo de cada
 * letra (useBoundsForWidth) y no solo su avance. React Native 0.86 mide el
 * texto con la cuenta de siempre y le da justo ese ancho: cuando la última
 * letra dibuja un pelo por fuera, el TextView baja la palabra a otra línea
 * que nadie reservó, y no se ve. En la tablet emulada con Android 15 salía
 * «Centrar en» por «Centrar en mí» y «Qwen2.5» por «Qwen2.5 1.5B».
 *
 * La cura es que las dos cuentas sean la misma: el estilo por defecto de los
 * textos de la app apaga useBoundsForWidth. El atributo existe desde la API
 * 35, así que va en values-v35; antes de eso el estilo no cambia nada.
 */
const { withDangerousMod, withAndroidStyles, AndroidConfig } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

const STYLE = "NidoTextView";
/** El estilo que ya usa el tema de la app (Material) para un texto. */
const PARENT = "android:Widget.Material.TextView";

const xml = (items) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Lo escribe plugins/withWholeWords.js -->
<resources>
  <style name="${STYLE}" parent="${PARENT}">${items}</style>
</resources>
`;

const FILES = {
  "values/nido_text.xml": xml(""),
  "values-v35/nido_text.xml": xml(`
    <item name="android:useBoundsForWidth">false</item>
  `),
};

function writeStyles(resDir) {
  for (const [file, content] of Object.entries(FILES)) {
    const to = path.join(resDir, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, content);
  }
}

/** android:textViewStyle en AppTheme. Lanza si el tema ya no se llama así: en silencio volverían las palabras cortadas. */
function pointThemeAtStyle(styles) {
  const theme = (styles.resources.style ?? []).find((s) => s.$.name === "AppTheme");
  if (!theme) throw new Error("[withWholeWords] styles.xml sin AppTheme: ¿cambió la plantilla de Expo?");
  theme.item = (theme.item ?? []).filter((i) => i.$.name !== "android:textViewStyle");
  theme.item.push(AndroidConfig.Resources.buildResourceItem({ name: "android:textViewStyle", value: `@style/${STYLE}` }));
  return styles;
}

function withWholeWords(config) {
  config = withAndroidStyles(config, (c) => {
    c.modResults = pointThemeAtStyle(c.modResults);
    return c;
  });
  return withDangerousMod(config, [
    "android",
    async (c) => {
      writeStyles(path.join(c.modRequest.platformProjectRoot, "app", "src", "main", "res"));
      return c;
    },
  ]);
}

module.exports = withWholeWords;
module.exports.writeStyles = writeStyles;
module.exports.pointThemeAtStyle = pointThemeAtStyle;
