/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pinta los glifos v2 de tokens/nido.icons.json a los PNG de Android
 * (assets/icons/ink y assets/icons/gold, a 24, 48, 72 y 96 px), blancos
 * sobre transparente, porque NidoIcon los tiñe con los colores del tema.
 * La capa tinta lleva todo lo que es currentColor; la capa oro, solo lo
 * que es var(--nido-gold, currentColor).
 *
 * Usa @resvg/resvg-js, que no es dependencia del proyecto: para volver
 * a pintar hay que tenerlo en node_modules sin guardarlo en package.json
 * (npm install --no-save @resvg/resvg-js). Sin argumentos pinta; con
 * --check solo comprueba que cada glifo tiene sus PNG.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const ICONS = JSON.parse(readFileSync(join(ROOT, "tokens", "nido.icons.json"), "utf8"));
const SCALES = [["", 24], ["@2x", 48], ["@3x", 72], ["@4x", 96]];
const GOLD = /var\(--nido-gold, currentColor\)/g;

export function layers(markup) {
  return {
    ink: markup.replace(GOLD, "none").replace(/currentColor/g, "#FFFFFF"),
    gold: markup.replace(GOLD, "#FFFFFF").replace(/currentColor/g, "none"),
  };
}

function pngPath(layer, name, suffix) {
  return join(ROOT, "assets", "icons", layer, `nido-${name}${suffix}.png`);
}

async function render() {
  let Resvg;
  try {
    ({ Resvg } = await import("@resvg/resvg-js"));
  } catch {
    console.error("Falta @resvg/resvg-js: instálalo aparte para volver a pintar los iconos.");
    process.exit(1);
  }
  for (const [name, g] of Object.entries(ICONS.glyphs)) {
    const l = layers(g.markup);
    for (const [layer, body] of g.twoTone ? [["ink", l.ink], ["gold", l.gold]] : [["ink", l.ink]]) {
      for (const [suffix, px] of SCALES) {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${body}</svg>`;
        writeFileSync(pngPath(layer, name, suffix), new Resvg(svg, { fitTo: { mode: "width", value: px } }).render().asPng());
      }
    }
  }
}

function check() {
  const missing = [];
  for (const [name, g] of Object.entries(ICONS.glyphs)) {
    for (const [suffix] of SCALES) {
      if (!existsSync(pngPath("ink", name, suffix))) missing.push(`ink/${name}${suffix}`);
      if (g.twoTone && !existsSync(pngPath("gold", name, suffix))) missing.push(`gold/${name}${suffix}`);
    }
  }
  if (missing.length) {
    console.error(`Faltan PNG: ${missing.join(", ")}`);
    process.exit(1);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes("--check")) check();
  else await render();
}
