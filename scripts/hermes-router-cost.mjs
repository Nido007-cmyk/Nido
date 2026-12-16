#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * hermes-router-cost.mjs — frente B (0.1.141).
 *
 * Mide en Hermes (el motor de JavaScript del teléfono) el coste de los
 * extractores que corren con cada mensaje. V8, el motor de las pruebas,
 * esconde algunos casos cuadráticos porque usa literales de la regex como
 * prefiltro; Hermes no. Así se vio que TRAILING_EMOJI_RE tardaba ~1,4 s
 * con 8.000 espacios y una «x».
 *
 * Uso: HERMES_BIN=/ruta/a/hermes node scripts/hermes-router-cost.mjs
 *   El único Hermes de línea de órdenes publicado en npm es
 *   hermes-engine-cli 0.12.0 (linux64-bin/hermes). Es antiguo: no entiende
 *   \p{…} ni las clases, así que el script baja las clases con Babel y
 *   cambia \p{L}, \p{Lu} y \p{N} por rangos parecidos (shim.ts). Sirve
 *   para medir COSTE, no para comprobar resultados.
 * Sale con 1 si alguna forma de 4.000 caracteres pasa de 60 ms. Es paso
 * obligado antes de cada versión (AGENTS.md, punto 8); a propósito no está
 * en la CI: el único Hermes publicado en npm es de 2022.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const require = createRequire(path.join(root, "package.json"));
const hermes = process.env.HERMES_BIN;
if (!hermes) {
  console.error("Falta HERMES_BIN (ruta al binario hermes).");
  process.exit(2);
}
const out = mkdtempSync(path.join(tmpdir(), "hermes-cost-"));
const bundle = path.join(out, "bundle.js");
const esbuild = require("esbuild");
esbuild.buildSync({
  entryPoints: [path.join(here, "hermes-cost", "entry.ts")],
  bundle: true,
  format: "iife",
  target: "es2018",
  platform: "neutral",
  // phonemize (la voz Kokoro en inglés) solo declara main/module.
  mainFields: ["module", "main"],
  outfile: bundle,
  logLevel: "error",
});

// Los literales con \p{…} se bajan aquí con la misma función que shim.ts
// usa en tiempo de ejecución para los `new RegExp(...)`.
const shimSrc = readFileSync(path.join(here, "hermes-cost", "shim.ts"), "utf8");
const MAP = Function(`return ${/const MAP = (\{[^\n]*\});/.exec(shimSrc)[1]}`)();
function lower(p) {
  let o = "";
  let inClass = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === "\\") {
      const m = /^\\([pP])\{([A-Za-z_]+)\}/.exec(p.slice(i));
      if (m) {
        const body = MAP[m[2]] || MAP.L;
        o += m[1] === "P" ? (inClass ? body : `[^${body}]`) : inClass ? body : `[${body}]`;
        i += m[0].length - 1;
        continue;
      }
      o += p.slice(i, i + 2);
      i++;
      continue;
    }
    if (c === "[" && !inClass) inClass = true;
    else if (c === "]" && inClass) inClass = false;
    o += c;
  }
  return o;
}
const babel = require("@babel/core");
const lowered = babel.transformSync(readFileSync(bundle, "utf8"), {
  babelrc: false,
  configFile: false,
  // Script, no módulo: el diccionario de phonemize exporta palabras como
  // «await», que en un módulo serían palabra reservada.
  sourceType: "script",
  plugins: [
    require.resolve("@babel/plugin-transform-classes"),
    () => ({
      visitor: {
        RegExpLiteral(p) {
          if (/\\[pP]\{/.test(p.node.pattern)) p.node.pattern = lower(p.node.pattern);
        },
      },
    }),
  ],
}).code;
const final = path.join(out, "bundle.hermes.js");
writeFileSync(final, lowered);
const text = execFileSync(hermes, [final], { encoding: "utf8", maxBuffer: 1 << 24 });
process.stdout.write(text);
const worst = text
  .split("\n")
  .map((l) => /^(?:ok|SLOW) 4000 (\S+) (\d+) ms/.exec(l))
  .filter(Boolean)
  .map((m) => [m[1], Number(m[2])])
  .sort((a, b) => b[1] - a[1]);
if (worst.length === 0) {
  console.error("Hermes no devolvió mediciones.");
  process.exit(2);
}
console.log(`\nPeor caso con 4.000 caracteres: ${worst[0][0]} ${worst[0][1]} ms`);
process.exit(worst[0][1] > 60 ? 1 : 0);
