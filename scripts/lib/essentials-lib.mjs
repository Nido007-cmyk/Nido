/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Lo puro de la enciclopedia que trae la app: limpiar el principio de un
// artículo y elegir sus otros nombres. Con pruebas: essentials-lib.test.mjs.

/** Tope del texto de una entrada: se lee de un vistazo y cabe entero en la ventana del buscador. */
export const MAX_BODY = 1000;

const IPA = "ˈˌɪʊɛɔæʃʒθðŋɾβɣʎɲʁɐɨʉɡɫχʰʲːˑʌɑɒɜɹɻɟʝɕʑɦʔ̩̃";

const LANGUAGES = "(?:latin american |american |mexican |european |brazilian |castilian |british )?(?:alem[áa]n|alem[ãa]o|german|ingl[éêe]s|english|espa[ñn]ol|castellano|spanish|espanhol|castelhano|franc[ée]s|franc[êe]s|french|italiano|italian|portugu[ée]s|portugu[êe]s|portuguese|lat[íi]n|latim|ruso|russo|russian|[áa]rabe|arabic|griego|grego|greek|hebreo|hebraico|hebrew|japon[ée]s|japon[êe]s|japanese|chino|chin[êe]s|chinese|neerland[ée]s|holand[êe]s|dutch|catal[áa]n|catal[ãa]o|catalan|polaco|polon[êe]s|polish|sueco|swedish|dan[ée]s|danish|noruego|norwegian|turco|turkish|n[áa]huatl|quechua|guaran[íi]|cherokee|navajo)(?: (?:europeo|europeu|brasile[ñnir]+[oa]|brasileiro|cl[áa]sico|american[oa]?|brit[áa]nico|local|sudamericano|rioplatense))?";
const JUNK = [
  /^[\s\p{P}\p{S}]*$/u,
  /^(?:o|or|ou|y|and|e|also|también|também)$/iu,
  // «pronunciado en inglés», «IPA», «escuchar», «US».
  /^(?:(?:pronunciad[oa]|pron(?:unciaci[óo]n|unciation|ounced|úncia|\.)?|se pronuncia|ipa|afi|api|us|uk|listen|escuchar|ouvir|audio|locally|localmente|aproximadamente)(?![\p{L}]))(?!.*\d{3})[^()]{0,60}$/iu,
  // «GWAH-də-lə-HAR-ə», «sur-VAN-teez».
  /^[^\d]*(?:\p{Lu}{2,}-\p{L}|\p{L}-\p{Lu}{2,})[^\d]*$/u,
  new RegExp(`^(?:y|e|and|o|or|ou)\\s+(?:en|em|in)\\s+${LANGUAGES}$`, "iu"),
  // El código de un idioma suelto: «es-419».
  /^(?:[a-z]{2}|[a-z]{2}-[a-z0-9]{2,4}|[_\p{P}]+\p{Ll}{1,6})$/iu,
  // Lo que queda de ellas: «-teez», «(t)suu-».
  /^(?:-[^\d\s]{1,14}|[^\d\s]{1,14}-)$/u,
  // Un idioma suelto, sin la palabra que anunciaba.
  new RegExp(`^(?:(?:en|em|in|from|del?|do)\\s+)?${LANGUAGES}\\s*[:,]?\\s*(?:escuchar|ouvir|listen|audio|pronunciad[oa]|pronunciation)?:?$`, "iu"),
  new RegExp(`^[^\\s]{0,40}[${IPA}][^\\n]{0,60}$`, "u"),
];
const isJunk = (piece) => JUNK.some((re) => re.test(piece.trim()));

const count = (s, c) => s.split(c).length - 1;

/** Una palabra escrita con signos de pronunciación, sin corchetes que la delaten. */
const IPA_WORD = /[ʃʒʁɹʊɪˈˌɾβɣʎʔɑɒʌɜɐ]/u;
const bareIpa = (piece) => {
  const at = piece.indexOf(":");
  const said = (at < 0 ? piece : piece.slice(at + 1)).trim().split(/\s+/).filter(Boolean);
  const odd = said.filter((w) => IPA_WORD.test(w) || /^[a-zæðŋɔəɛθø]*[æðɔəɛθ][a-zæðŋɔəɛθø]*$/u.test(w));
  if (odd.length === 0) return piece;
  const rest = said.filter((w) => !odd.includes(w) && !/^(?:o|or|ou|y|and|e)$/.test(w));
  return rest.length === 0 && odd.some((w) => IPA_WORD.test(w) || said.length <= 3) ? "" : odd.every((w) => IPA_WORD.test(w)) ? piece.replace(new RegExp(odd.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), "gu"), "").replace(/\s+/g, " ").trim() : piece;
};

/** «Kýpros pronunciado:» → «Kýpros». */
const TAIL_SAID = /\s*(?:pronunciad[oa]|pronounced|pronunciation|pronúncia(?: nativa)?|pronuncia-se|pronunciación(?: en \p{L}+)?)\s*:?\s*$/iu;

/** Ordena lo que va entre paréntesis: fuera la pronunciación, los audios y lo que quedó vacío. */
function tidyParens(s) {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    if (s[i] !== "(") {
      out += s[i];
      continue;
    }
    let depth = 0;
    let end = -1;
    for (let k = i; k < s.length && k < i + 900; k++) {
      if (s[k] === "\n") break;
      if (s[k] === "(") depth++;
      else if (s[k] === ")" && --depth === 0) {
        end = k;
        break;
      }
    }
    if (end < 0) {
      out += s[i];
      continue;
    }
    const inner = tidyParens(s.slice(i + 1, end));
    const pieces = splitTop(inner, ";")
      .map((p) => {
        const parts = splitTop(p, ",");
        // Dentro de un trozo, «GWAH…, US, escuchar» se quita; una lista normal se queda.
        const kept = parts.filter((x) => !isJunk(x));
        return bareIpa((kept.length === parts.length ? p : kept.join(",")).trim()).replace(TAIL_SAID, "").trim();
      })
      .filter((p) => p && !isJunk(p));
    if (pieces.length) out += `(${pieces.join("; ")})`;
    else out = out.replace(/\s+$/, "");
    i = end;
  }
  return out;
}

/** Separa por un signo sin entrar en los paréntesis de dentro. */
function splitTop(s, sep) {
  const parts = [];
  let depth = 0;
  let from = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === "(") depth++;
    else if (s[i] === ")") depth--;
    else if (s[i] === sep && depth === 0) {
      parts.push(s.slice(from, i));
      from = i + 1;
    }
  }
  parts.push(s.slice(from));
  return parts;
}

/** Los símbolos de pronunciación, los audios y los restos que dejan no son para leer. */
export function cleanIntro(text, max = MAX_BODY) {
  let s = String(text ?? "").replace(/\r/g, "").replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, "").replace(/[\u00a0\u2009\u202f\u200a]/g, " ");
  s = s
    // Restos de la página: imágenes, enlaces sin deshacer y un enlace partido.
    .replace(/\[\[(?:File|Image|Archivo|Imagen|Ficheiro|Imagem):[^\]]*\]\]\s*/gi, "")
    .replace(/\[\[[^[\]|]*\|([^[\]]*)\]\]/g, "$1")
    .replace(/\n\|[^\]]*\]\][^.\n]*\.?/g, "")
    .replace(/\{\\displaystyle[^\n]*?\}+/g, "")
    .replace(/\{\{|\}\}/g, "")
    .replace(/\(\d{4}-\d{2}-\d{2}\)/g, "")
    .replace(/ⓘ|🔊/g, "")
    // Siglas que iban de superíndice: «paracetamolDCI».
    .replace(/(\p{Ll})(?:DCI|INN|DCB|BAN|USAN)(?!\p{L})/gu, "$1")
    // «[1]», «[cita requerida]», «[carece de fontes]?», una pronunciación o una transcripción.
    .replace(/\[(\p{Ll}[\p{Ll} ]{0,20})\](?!\?)/gu, (m, w) => (/requerida|needed|fontes|fuente|quien|quién|who|when|cu[áa]ndo/i.test(w) ? "" : w))
    .replace(/\s?\[[^\]\n]{0,80}\]\??/g, "")
    .replace(/^[^\n]*\]/gm, (line) => line.replace(/(?<!\[[^\]]*)\]/g, ""))
    .replace(new RegExp(`/(?:[^/\\n()]|\\([^()\\n]{0,8}\\)){0,60}[${IPA}ə](?:[^/\\n()]|\\([^()\\n]{0,8}\\)){0,60}/`, "gu"), "")
    // «(pronunciado em inglês: [...] ()» es un paréntesis que no se cerró.
    .split("\n").map((line) => (count(line, "(") > count(line, ")") ? line.replace(/\s*\(\s*\)/, ")") : line)).join("\n")
    // Una frase partida en dos renglones.
    .replace(/([\p{L}\p{N},;)])[ \t]*\n+[ \t]*(?=\p{Ll})/gu, "$1 ")
    .replace(/\n\s*([,.;:)])/g, "$1");
  s = tidyParens(s);
  const paragraphs = s
    .split(/\n+/)
    .map((p) =>
      p
        .replace(/[ \t]+/g, " ")
        .replace(/\s+([,.;:!?)])/g, "$1")
        .replace(/([,;:])(?:\s*[,;:])+/g, "$1")
        .replace(/\(\s+/g, "(")
        .replace(/([.!?])\d{1,2}$/g, "$1")
        .trim(),
    )
    .map(closeParen)
    .map((p) => p.replace(HATNOTE, "").trim())
    .filter((p) => p.length > 0 && !/^(?:Coordenadas|Coordinates)\s*:/.test(p));
  const out = cutAtSentence(paragraphs, max);
  return !out || /[.!?…»”"')\]]$/.test(out) ? out : `${out.replace(/[\s,;:]+$/, "")}.`;
}

/** «No confundir con…»: un aviso para quien navega, no parte del artículo. */
const HATNOTE = /^(?:No (?:debe )?confundir(?:se)? con|Para otros usos|Véase también|Este artículo trata|Not to be confused with|For other uses|This article is about|Não confundir com|Para outros significados|Nota:)[^.]*\.\s*/;

/** «Virginia (oficialmente … (en inglés: …), es uno»: en el original falta cerrar. */
function closeParen(p) {
  const open = (p.match(/\(/g) ?? []).length;
  const close = (p.match(/\)/g) ?? []).length;
  if (open !== close + 1 || close === 0) return p;
  const at = p.indexOf(")", p.lastIndexOf("(", p.length));
  return at < 0 ? p : `${p.slice(0, at + 1)})${p.slice(at + 1)}`;
}

const ABBREV = /(?:^|[\s(])(?:\p{L}|Sr|Sra|Dr|Dra|St|Mr|Mrs|Ms|Jr|Sr|Prof|Gral|Cía|Inc|Ltd|etc|aprox|ca|cf|vs|núm|no|pág|art|ed|op|cit|lat|gr|ej|EE|UU|a|d|C|b|c|s|v|U|S|D|p|Fr|Gen|Lt|Col|Capt|Sgt|e\.g|i\.e|a\.k\.a|al)\.$/u;

/** Corta entre frases, nunca a mitad de una; si la primera ya no cabe, entra entera. Lo que no acaba en frase («son:») no entra. */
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
    const rest = p.slice(from).trim();
    if (/[.!?…»”"')\]]$/.test(rest) || (!out && parts.length === 0)) parts.push(rest);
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
