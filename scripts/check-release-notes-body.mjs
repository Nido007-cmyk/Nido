#!/usr/bin/env node
/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Puerta de CI (20-dic): compone el cuerpo de la release de la versión
 * de package.json como lo hará el flujo Android APK y falla si lleva
 * una frase prohibida («has not been tested on a physical phone yet»)
 * o un marcador sin terminar (PENDING, PENDIENTE, TODO, TBD). Así lo
 * ve el PR de versión, antes de fusionar, y no la release ya pública.
 */
import { readFileSync } from "node:fs";
import { bodyProblems, composeBody } from "./lib/release-notes-body-lib.mjs";

const ver = `${JSON.parse(readFileSync("package.json", "utf8")).version}-alpha`;
const { body, error } = composeBody(
  readFileSync("docs/ALPHA_RELEASE_NOTES.md", "utf8"),
  readFileSync("CHANGELOG.md", "utf8"),
  ver,
);
if (error) {
  console.log(`::error title=Release notes::${error}`);
  process.exit(1);
}
const problems = bodyProblems(body);
for (const p of problems) {
  const what = p.kind === "forbidden" ? `frase prohibida «${p.text}»` : `marcador sin terminar: ${p.text}`;
  console.log(`::error title=Release notes of ${ver}::línea ${p.line} del cuerpo compuesto: ${what}`);
}
if (problems.length > 0) process.exit(1);
console.log(`PASS: el cuerpo compuesto de ${ver} (${body.length} caracteres) no lleva frases prohibidas ni marcadores sin terminar`);
