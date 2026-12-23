/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * El cuerpo de la release tal como lo compone el flujo Android APK
 * (paso «Compose release notes»), sin el APK: la sección «Install and
 * verify» queda con sus marcadores <APK_…>, que el flujo rellena al
 * construir. La comprobación mira lo que de verdad saldría publicado.
 */

/** Frases que el cuerpo publicado no puede llevar nunca. */
export const FORBIDDEN_PHRASES = [
  // Regla del dueño desde el 26-nov: las notas invitan a reportar.
  "has not been tested on a physical phone yet",
];

/** Marcadores de trabajo sin terminar que no pueden publicarse. */
export const UNFINISHED_MARKERS = [/\bPENDING\b/, /\bPENDIENTE\b/, /\bTODO\b/, /\bTBD\b/];

export function composeBody(notes, changelog, ver) {
  const esc = ver.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`^## ${esc}\\b[\\s\\S]*?(?=^## |(?![\\s\\S]))`, "m").exec(changelog);
  if (!m) return { error: `CHANGELOG.md has no section for ${ver}` };
  const chBody = m[0].trim().split("\n").slice(1).join("\n").trim();
  const head = notes
    .split(/^## (?:Earlier releases|What changed in )/m)[0]
    .replace(/^> [\s\S]*?(?=^## )/m, "")
    .trimEnd();
  if (!notes.includes("## Known limitations")) return { error: "ALPHA_RELEASE_NOTES.md has no Known limitations" };
  const tail = "## Known limitations" + notes.split("## Known limitations").slice(1).join("## Known limitations");
  const im = /^## Install and verify\n[\s\S]*?(?=^## )/m.exec(notes);
  if (!im) return { error: 'ALPHA_RELEASE_NOTES.md has no "Install and verify" section' };
  return { body: `${head}\n\n## What changed in ${ver}\n\n${chBody}\n\n${im[0].trim()}\n\n${tail}` };
}

/** Problemas del cuerpo: frases prohibidas y marcadores sin terminar. */
export function bodyProblems(body) {
  const out = [];
  const lines = body.split("\n");
  lines.forEach((line, i) => {
    for (const p of FORBIDDEN_PHRASES) {
      if (line.toLowerCase().includes(p)) out.push({ line: i + 1, kind: "forbidden", text: p });
    }
    for (const re of UNFINISHED_MARKERS) {
      if (re.test(line)) out.push({ line: i + 1, kind: "unfinished", text: line.trim().slice(0, 120) });
    }
  });
  return out;
}
