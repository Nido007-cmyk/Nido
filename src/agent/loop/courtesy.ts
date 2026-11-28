/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.128 (auditoría profunda M-1/M-2): la cortesía AL CERRAR.
 *
 * Al abrir, los patrones de los enrutadores ya pelan «por favor» / «please»
 * con su prefijo POLITE. Al cerrar no la pelaba nadie: «crea una nota, por
 * favor», «remind me, please», «salva uma nota, por favor» daban null y el
 * turno caía al modelo de 0.5B (M-1), y cuando sí clasificaban la cortesía
 * se guardaba como contenido: una nota con cuerpo «por favor», el
 * recordatorio «comprar leche, por favor», el hecho «mi color favorito es el
 * azul, por favor» en la memoria larga (M-2).
 *
 * La cortesía va dirigida a NIDO, no es contenido. Reglas:
 *  - Alternancia SOLO de formas medidas (la batería de
 *    courtesy.test.ts las recorre en los tres idiomas): de petición «por
 *    favor», «porfa», «please», «pls», «se faz favor», «por gentileza»,
 *    «pfv»; de agradecimiento «gracias», «muchas gracias», «thanks», «thank
 *    you», «obrigado/obrigada»; y los emojis 🙏 😊 🙂. Nada de «pf», «plz»
 *    ni otras formas sin medir.
 *  - Los agradecimientos a menudo SON el contenido: solo se pelan con coma
 *    delante y sin dos puntos antes. Tras «decir», «say», «dizer», «es»,
 *    «is», «for»… (lo dicho o lo nombrado) no se pela ninguna forma, y
 *    tras dos puntos («anota: gracias») tampoco.
 *  - Contra la sobre-pela: una forma con mayúscula inicial detrás de un
 *    espacio (sin coma) es contenido, un título («la canción se llama Por
 *    favor», «the song is called Please Please Please»); y una forma
 *    repetida («please please») tampoco se pela. Con coma delante, sí:
 *    «Crea una nota, Por favor».
 *  - Doble pasada: se clasifica el texto pelado y el sin pelar. Si el
 *    pelado clasifica, manda el pelado (su captura es la íntegra, sin la
 *    cortesía), salvo que el sin pelar capture un cuerpo dictado para otra
 *    persona (un mensaje): ahí la cortesía es para ella. Si el pelado no
 *    clasifica, el resultado es el de siempre.
 */

/** Marcas de PETICIÓN: van a NIDO aunque no lleven coma delante. */
const REQUEST_FORMS = ["por favor", "por gentileza", "se faz favor", "please", "porfa", "pls", "pfv"];
/**
 * AGRADECIMIENTOS: a menudo SON el contenido («recuérdame decir gracias»,
 * «manda a Ana: gracias»). Solo se pelan con coma delante y sin dos puntos
 * antes en el texto.
 */
const THANKS_FORMS = ["muchas gracias", "gracias", "thank you", "thanks", "muito obrigado", "muito obrigada", "obrigado", "obrigada"];
const EMOJI_FORMS = ["🙏", "😊", "🙂"];

/**
 * Palabras tras las que una cortesía es lo DICHO o lo NOMBRADO, no una
 * cortesía a NIDO: «decir gracias», «saying thank you», «dizer obrigado»,
 * «mi palabra favorita es gracias», «search my notes for please», «se
 * llama por favor».
 */
const CONTENT_INTRODUCERS = new Set([
  // es
  // (sin «es»/«era»: «qué hora es, porfa» es la pregunta más común; el
  // agradecimiento tras «es» ya lo protege la regla de la coma)
  "decir", "decirle", "digo", "dice", "diga", "dile", "di", "dijo", "digas", "llama", "llamada", "llamado", "palabra", "como",
  // en
  "say", "saying", "says", "said", "tell", "is", "was", "called", "word", "for", "as",
  // pt
  // (sin «é»: «o que é, por favor», «que horas são» — mismo motivo)
  "dizer", "diz", "dizendo", "disse", "chama", "chamada", "chamado", "palavra",
]);

const alt = (forms: string[]) =>
  forms
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/\s+/g, "\\s+"))
    .join("|");
/** separador · forma · cola de signos. */
const TRAILING_WORD_RE = new RegExp(`(^|[\\s,;]+)(${alt([...REQUEST_FORMS, ...THANKS_FORMS])})[\\s.!?,;]*$`, "iu");
const THANKS_RE = new RegExp(`^(?:${alt(THANKS_FORMS)})$`, "iu");
const TRAILING_EMOJI_RE = new RegExp(`\\s*(?:${EMOJI_FORMS.join("|")})(?:\\uFE0F)?[\\s.!?,;]*$`, "u");

/** Pela UNA cortesía final; null si no hay (o si es contenido). */
function peelOnce(text: string): string | null {
  const e = TRAILING_EMOJI_RE.exec(text);
  if (e && e.index > 0) {
    const before = text.slice(0, e.index).trimEnd();
    // «anota: 🙏»: el emoji es todo lo dictado.
    if (before.endsWith(":")) return null;
    return before.length > 0 ? before : null;
  }
  const m = TRAILING_WORD_RE.exec(text);
  if (!m) return null;
  const sep = m[1];
  const form = m[2];
  const before = text.slice(0, m.index);
  if (before.trim().length === 0) return null;
  // «anota: gracias», «manda a Ana: gracias»: tras los dos puntos, la
  // cortesía es TODO lo dictado.
  if (/:\s*$/.test(before)) return null;
  const withComma = /[,;]/.test(sep);
  // Título: mayúscula inicial y sin coma delante → contenido.
  if (!withComma && /^\p{Lu}/u.test(form)) return null;
  // Repetida («please please»): contenido.
  const prevChunk = before.replace(/[\s,;]+$/, "").toLowerCase();
  if (prevChunk.endsWith(form.toLowerCase().replace(/\s+/g, " "))) return null;
  // Lo dicho o lo nombrado: «decir gracias», «word is please».
  const prevWord = (prevChunk.match(/([\p{L}\p{N}]+)$/u)?.[1] ?? "").toLowerCase();
  if (!withComma && CONTENT_INTRODUCERS.has(prevWord)) return null;
  // Agradecimiento: solo con coma y sin dos puntos antes (en un cuerpo
  // dictado tras «:», el «gracias» es del cuerpo).
  if (THANKS_RE.test(form.replace(/\s+/g, " ")) && (!withComma || before.includes(":"))) return null;
  const out = before.replace(/[\s,;:]+$/, "").trimEnd();
  return out.length > 0 ? out : null;
}

/**
 * El texto sin las cortesías del final (como mucho dos encadenadas:
 * «…, gracias 🙏»). Devuelve el texto tal cual si no hay ninguna.
 */
export function peelTrailingCourtesy(text: string): string {
  let out = (text ?? "").trim();
  for (let i = 0; i < 2; i++) {
    const next = peelOnce(out);
    if (next === null) break;
    out = next;
  }
  return out;
}

/** ¿Lleva el texto una cortesía final que se pelaría? */
export function hasTrailingCourtesy(text: string): boolean {
  return peelTrailingCourtesy(text) !== (text ?? "").trim();
}

/**
 * Doble pasada: con cortesía final, se clasifica el texto pelado y el sin
 * pelar.
 *  - Si el pelado no clasifica, manda el sin pelar (lo de siempre).
 *  - Si el sin pelar captura un cuerpo DICTADO para otra persona (un
 *    mensaje: `keepRaw`), manda el sin pelar: la cortesía es para ella.
 *  - Si no, manda el pelado: su captura es la íntegra, sin la cortesía.
 */
export function classifyPeelingCourtesy<T>(
  text: string,
  classify: (t: string) => T | null,
  keepRaw?: (raw: T) => boolean,
): T | null {
  const raw = text ?? "";
  const peeled = peelTrailingCourtesy(raw);
  if (peeled === raw.trim()) return classify(raw);
  const fromPeeled = classify(peeled);
  if (fromPeeled === null) return classify(raw);
  if (keepRaw) {
    const fromRaw = classify(raw);
    if (fromRaw !== null && keepRaw(fromRaw)) return fromRaw;
  }
  return fromPeeled;
}
