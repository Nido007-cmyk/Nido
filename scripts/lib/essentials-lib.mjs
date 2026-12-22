/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Lo puro de la enciclopedia que trae la app: limpiar el principio de un
// artículo y elegir sus otros nombres. Con pruebas: essentials-lib.test.mjs.

/** Tope del texto de una entrada: se lee de un vistazo y cabe entero en la ventana del buscador. */
export const MAX_BODY = 1000;

const IPA = "ˈˌəɪʊɛɔæʃʒθðŋɾβɣʎɲʁɐɨʉɡɫχʰʲːˑʌɑɒɜɹɻɟʝɕʑɦʔ̩̃";

/** Los símbolos de pronunciación, los audios y los restos que dejan no son para leer. */
export function cleanIntro(text, lang = "en", max = MAX_BODY) {
  let s = String(text ?? "").replace(/\r/g, "").replace(/\u00ad|\u200b|\u200e|\u200f|\ufeff/g, "").replace(/[\u00a0\u2009\u202f\u200a]/g, " ");
  // Pronunciación: entre corchetes o entre barras, y con «escuchar».
  s = s.replace(new RegExp(`\\[[^\\]\\n]{0,80}[${IPA}][^\\]\\n]{0,80}\\]`, "gu"), "");
  s = s.replace(new RegExp(`/[^/\\n]{0,60}[${IPA}][^/\\n]{0,60}/`, "gu"), "");
  s = s.replace(/ⓘ|\(\s*(?:listen|escuchar|ouvir|audio)\s*\)|🔊/gi, "");
  s = s.replace(/\[(?:\d+|cita requerida|citation needed|note \d+|nota \d+)\]/gi, "");
  s = s.replace(/\{\\displaystyle[^}]*\}?/g, "");
  // Lo que queda colgando dentro de un paréntesis.
  for (let i = 0; i < 3; i++) {
    s = s
      .replace(/(?:\b(?:pronunciad[oa]|pronunciación(?: en [\p{L}]+)?|pronounced|pronunciation|pronúncia(?: em [\p{L}]+)?|AFI|IPA|API|AFI local|locally|localmente|also|US|UK)\s*:?\s*)(?=[,;)]|\s*(?:o|or|ou)\s*[,;)])/giu, "")
      .replace(/([(;,])\s*(?:[\p{L}][\p{L} ]{1,24}:\s*)(?=[;,)])/gu, "$1")
      .replace(/\(\s*[,;:·–-]\s*/g, "(")
      .replace(/[,;:]\s*(?=[,;)])/g, "")
      .replace(/\(\s+/g, "(")
      .replace(/\s+\)/g, ")")
      .replace(/\s*\(\s*(?:o|or|ou|y|and|e)?\s*\)/g, "");
  }
  s = s
    .split(/\n+/)
    .map((p) => p.replace(/[ \t]+/g, " ").replace(/\s+([,.;:!?)])/g, "$1").trim())
    .filter((p) => p.length > 0 && !/^(?:Coordenadas|Coordinates)\b/.test(p));
  return cutAtSentence(s, max, lang);
}

const ABBREV = /(?:^|[\s(])(?:\p{L}|Sr|Sra|Dr|Dra|St|Mr|Mrs|Ms|Jr|Sr|Prof|Gral|Cía|Inc|Ltd|etc|aprox|ca|cf|vs|núm|no|pág|art|ed|op|cit|lat|gr|ej|EE|UU|a|d|C|b|c|s|v|U|S|D|p|Fr|Gen|Lt|Col|Capt|Sgt|e\.g|i\.e|a\.k\.a|al)\.$/u;

/** Corta entre frases, nunca a mitad de una; si la primera ya no cabe, entra entera. */
function cutAtSentence(paragraphs, max) {
  let out = "";
  for (const p of paragraphs) {
    const parts = [];
    let from = 0;
    for (const m of p.matchAll(/[.!?…](?:["»”’)\]]*)(?=\s+[\p{Lu}\d«“"¿¡(])/gu)) {
      const end = m.index + m[0].length;
      if (ABBREV.test(p.slice(from, m.index + 1))) continue;
      parts.push(p.slice(from, end).trim());
      from = end;
    }
    parts.push(p.slice(from).trim());
    let first = true;
    for (const s of parts) {
      if (!s) continue;
      const glue = out ? (first ? "\n" : " ") : "";
      if (out && out.length + glue.length + s.length > max) return out;
      out += glue + s;
      first = false;
    }
  }
  return out;
}

const fold = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export { fold };

/**
 * Los otros nombres de un artículo que alguien teclearía: cortos, distintos
 * del título y entre sí, sin fechas ni listas. Los que son el título de otro
 * artículo de la enciclopedia no valen.
 */
export function pickAliases(title, names, taken = new Set(), max = 14) {
  const seen = new Set([fold(title), fold(title.replace(/\s*\([^)]*\)$/, ""))]);
  const good = [];
  for (const n of names) {
    const clean = n.replace(/_/g, " ").trim();
    const f = fold(clean);
    if (!f || f.length < 2 || clean.length > 42 || f.split(" ").length > 6) continue;
    if (seen.has(f) || taken.has(clean.toLowerCase())) continue;
    if (/[:/#*{}[\]|<>«»“”"]|^\d|\b\d{3,}\b|^(?:lista|list|anexo|categor|historia de|history of|história)/i.test(clean)) continue;
    if (!/\p{Script=Latin}/u.test(clean) || /[^\p{Script=Latin}\p{N}\s\p{P}]/u.test(clean)) continue;
    seen.add(f);
    good.push(clean);
  }
  return good.sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).slice(0, max);
}
