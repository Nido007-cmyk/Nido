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
  let s = String(text ?? "").replace(/\r/g, "")
    // Donde iba la llamada a una nota queda una marca sin ancho, y a veces no hay espacio: «sordez)​es».
    .replace(/([\p{L}\p{N},;:.)»”"])\u200b+(?=\p{L})/gu, "$1 ")
    .replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, "").replace(/[\u00a0\u2009\u202f\u200a]/g, " ");
  s = s
    // Restos de la página: imágenes, enlaces sin deshacer y un enlace partido.
    .replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, "")
    .replace(/\[\[(?:File|Image|Archivo|Imagen|Ficheiro|Imagem):[^\]]*\]\]\s*/gi, "")
    .replace(/\[\[[^[\]|]*\|([^[\]]*)\]\]/g, "$1")
    .replace(/\n\|[^\]]*\]\][^.\n]*\.?/g, "")
    .replace(/\{\\displaystyle[^\n]*?\}+/g, "")
    .replace(/\{\{|\}\}/g, "")
    .replace(/\(\d{4}-\d{2}-\d{2}\)/g, "")
    .replace(/ⓘ|🔊/g, "")
    // «(sur-VAN-teez, -tiz; Spanish: ; (29 September 1547…»: sobra el primer paréntesis.
    .replace(/\(((?:[^()[\]\n]|\[[^\]\n]*\]){0,160});\s*\((?=\d|c\. ?\d|\p{L}+ \d)/gu, (m, before) => (/\d{3}/.test(before.replace(/\[[^\]]*\]/g, "")) ? m : "("))
    // «((em urdu) Jalāl»: el idioma, entre sus propios paréntesis.
    .replace(/\(\((em|en|in) ([^()\n]{3,30})\)\s*/g, "($1 $2: ")
    .replace(/,?\s*pronunciad[oa]\s*\/[^/\n]{2,60}\//g, "")
    .replace(/,\s*pronunciad[oa]\s*:\s*(?:\[[^\]\n]{0,60}\]\s*)?(?:\(\s*\)\s*)?,/g, ",")
    .replace(/ AO 1990(?=\s)/g, "")
    // «서울?, SeoulRR, SŏulMR»: una llamada de ayuda y las siglas de cada transcripción.
    .replace(/([\uac00-\ud7af])\?/g, "$1")
    .replace(/(\p{Ll})(?:RR|MR)(?!\p{L})/gu, "$1")
    .replace(/(\p{Script=Latin})(?=[\p{Script=Han}\p{Script=Hangul}])/gu, "$1 ")
    // Siglas que iban de superíndice: «paracetamolDCI».
    .replace(/(\p{Ll})(?:DCI|INN|DCB|BAN|USAN)(?!\p{L})/gu, "$1")
    // «[1]», «[cita requerida]», «[carece de fontes]?», una pronunciación o una transcripción.
    .replace(/\[(\p{Ll}[\p{Ll} ]{0,20})\](?!\?)/gu, (m, w) => (/[ʃʒʁɹʊɪɾβɣʎʔɑɒʌɜɐɛɔəɡŋðθæɲ]|requerida|needed|fontes|fuente|quien|quién|who|when|cu[áa]ndo/i.test(w) ? "" : w))
    .replace(/\s?\[[^\]\n]{0,80}\]\??/g, "")
    .replace(/^[^\n]*\]/gm, (line) => line.replace(/(?<!\[[^\]]*)\]/g, ""))
    .replace(new RegExp(`/(?:[^/\\n()]|\\([^()\\n]{0,8}\\)){0,60}[${IPA}ə](?:[^/\\n()]|\\([^()\\n]{0,8}\\)){0,60}/`, "gu"), "")
    // «(pronunciado em inglês: [...] ()» es un paréntesis que no se cerró.
    .split("\n").map((line) => (count(line, "(") > count(line, ")") ? line.replace(/\s*\(\s*\)/, ")") : line)).join("\n")
    .split("\n").reduce(joinLists, []).join("\n")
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
    .map(openParen)
    .map(startOfLine)
    .map((p) => p.replace(HATNOTE, "").trim())
    .filter((p) => p.length > 0 && !/^(?:Coordenadas|Coordinates)\s*:/.test(p));
  const out = cutAtSentence(paragraphs, max);
  return !out || /[.!?…»”"')\]]$/.test(out) ? out : `${out.replace(/[\s,;:]+$/, "")}.`;
}

const endOfItem = (s) => s.replace(/[;,.]+$/, "").replace(/\s+(?:y|e|o|u|and|or|ou)$/i, "");

/** Una lista llega un elemento por renglón, sin sus viñetas: «enfermedades como:», «hipertensión», «infarto». */
function joinLists(out, line, i, lines) {
  const item = line.trim();
  const lead = out.length - 1 - (out.at(-1)?.trim() === "" ? 1 : 0);
  const open = out[lead]?.trimEnd() ?? "";
  if (/^[\p{Ll}«]/u.test(item) && open.endsWith(":") && !/^\p{Ll}\S*=/u.test(item)) {
    out.length = lead + 1;
    // «…se escribe así:», la fórmula, «donde a es…»: sin la fórmula no se entiende.
    if (/^(?:en )?(?:donde|where|onde|siendo)\s/i.test(item)) {
      out[lead] = open.replace(/(?:^|(?<=[.!?]\s))[^.!?]*:$/, "");
      return out;
    }
    out[lead] = `${open} ${endOfItem(item)}\u0001`;
  } else if (/^\p{Ll}/u.test(item) && open.endsWith("\u0001")) out[lead] = `${open.slice(0, -1)}; ${endOfItem(item)}\u0001`;
  else out.push(line);
  if (i === lines.length - 1) for (let k = 0; k < out.length; k++) out[k] = out[k].replace(/\u0001/g, ".");
  return out;
}

/** Un renglón que empieza en minúscula: una fórmula suelta, o el principio de una frase que se perdió. */
function startOfLine(p, i) {
  if (/⏟/.test(p)) return "";
  if (i === 0 || !/^\p{Ll}/u.test(p)) return p;
  if (/^\p{Ll}\S*=|^(?:en )?(?:donde|where|onde)\s/u.test(p)) return "";
  // «…fórmula C6H12O6.\naldosa, esto es, …»
  if (/^\p{Ll}+,/u.test(p)) return p.replace(/^.*?[.!?]\s+(?=\p{Lu})/su, "");
  return p[0].toUpperCase() + p.slice(1);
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

/** «Bartolomé de las Casas, OP; 11 de noviembre de 1484 – …) fue»: en el original falta abrir. */
function openParen(p) {
  let depth = 0;
  let at = -1;
  for (let i = 0; i < Math.min(p.length, 400) && at < 0; i++) {
    if (p[i] === "(") depth++;
    else if (p[i] === ")" && --depth < 0) at = i;
  }
  if (at < 0) return p;
  const said = new RegExp(`\\s+(?:en|em|in)\\s+${LANGUAGES}\\s*[,;:]\\s*`, "iu").exec(p.slice(0, at));
  const cut = p.lastIndexOf(";", at);
  const [name, rest] = said ? [p.slice(0, said.index), p.slice(said.index + said[0].length, at)] : cut < 0 ? ["", ""] : [p.slice(0, cut), p.slice(cut + 1, at)];
  return /\d{3}/.test(rest) ? `${name} (${rest.trim()})${p.slice(at + 1)}` : p;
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
    if (/[.!?…»”"')\]]$/.test(rest) || (!out && parts.length === 0)) parts.push(rest.replace(/\s*:$/, "."));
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
/** Sin lo que va entre paréntesis: «Vela (iluminación)» se busca como «vela». */
const bare = (s) => fold(s.replace(/\s*\([^)]*\)/g, ""));
export { fold };

/**
 * Los otros nombres de un artículo que alguien teclearía: cortos, distintos
 * del título y entre sí, sin fechas ni listas. Los que son el título de otro
 * artículo de la enciclopedia no valen.
 */
/**
 * Los otros nombres que son una frase de crisis («Kill myself», «Quitarse la
 * vida», «Desearlo con todas tus fuerzas») no son un nombre del tema: con
 * ellos la búsqueda por erratas llevaba esa frase al artículo (auditoría del
 * móvil 2026-12-23, RN-10). Se quedan fuera.
 */
const CRISIS_ALIAS = /\b(?:kill (?:myself|oneself|yourself)|end (?:my|one's|your) life|matar(?:se|me|te)|quitar(?:se|me|te) la vida|desearlo con todas tus fuerzas|(?:se|me) matar|tirar a (?:pr[oó]pria|minha) vida)\b/i;

export function pickAliases(title, names, taken = new Set(), max = 14) {
  const seen = new Set([bare(title)]);
  const good = [];
  for (const n of names) {
    const clean = n.replace(/_/g, " ").trim();
    const f = bare(clean);
    if (!f || f.length < 2 || clean.length > 42 || f.split(" ").length > 6) continue;
    if (seen.has(f) || taken.has(clean.toLowerCase())) continue;
    if (/[:/#*{}[\]|<>«»“”"]|^\d|\b\d{3,}\b|^(?:lista|list|anexo|categor|historia de|history of|história)/i.test(clean)) continue;
    if (!/\p{Script=Latin}/u.test(clean) || /[^\p{Script=Latin}\p{N}\s\p{P}]/u.test(clean)) continue;
    if (CRISIS_ALIAS.test(clean) || CRISIS_ALIAS.test(f)) continue;
    seen.add(f);
    good.push(clean);
  }
  return good.sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).slice(0, max);
}

/** Un texto más corto que esto no cuenta nada. */
export const MIN_BODY = 60;

/**
 * Las entradas de un idioma, listas para guardar.
 * `items`: [número de Wikidata, título, { text, names }].
 * `ids`: cómo está escrito cada tema en topics.txt → su número.
 * `names`: los nombres de la calle que Wikipedia no tiene como redirección, por
 *   el título del artículo o por el tema de topics.txt («Pope Francis»).
 * `fixes`: [lo que dice, lo que tenía que decir] de los pocos textos que en
 *   Wikipedia estaban rotos aquel día.
 */
export function entries(items, lang, { ids = [], names = {}, fixes = {}, warn = () => {} } = {}) {
  const taken = new Set(items.map(([, t]) => t.toLowerCase()));
  const out = [];
  const used = new Set();
  const asked = new Map();
  for (const [topic, q] of ids) asked.set(q, [...(asked.get(q) ?? []), topic]);
  for (const [q, t, e] of items) {
    let b = cleanIntro(e?.text ?? "");
    for (const [wrong, right] of fixes[t] ?? []) {
      if (!b.includes(wrong)) warn(`«${t}» ya no dice «${wrong}»: quita el arreglo`);
      b = b.replace(wrong, right);
    }
    if (b.length < MIN_BODY) {
      warn(`texto corto: ${t} (${b.length})`);
      continue;
    }
    const topics = asked.get(q) ?? [];
    for (const k of [t, ...topics]) used.add(k);
    // «es:Vela (iluminación)» en topics.txt es también un nombre de ese tema.
    const typed = topics.flatMap((k) => (k.startsWith(`${lang}:`) ? [k.slice(3).replace(/\s*\([^)]*\)$/, "")] : []));
    // Los nombres propios van delante: son los que la gente dice.
    const mine = [...[t, ...topics].flatMap((k) => names[k] ?? []), ...typed].filter((n, i, all) => bare(n) !== bare(t) && all.findIndex((o) => bare(o) === bare(n)) === i);
    const seen = new Set(mine.map(bare));
    out.push({ q, t, b, a: [...mine, ...pickAliases(t, e?.names ?? [], taken).filter((n) => !seen.has(bare(n)))] });
  }
  for (const t of Object.keys(names)) if (!used.has(t)) warn(`names.json nombra «${t}», que no está`);
  for (const t of Object.keys(fixes)) if (!used.has(t)) warn(`fixes.json arregla «${t}», que no está`);
  return out;
}

export const toJson = (rows) => `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
