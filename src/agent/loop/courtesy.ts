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
 *    favor», «porfavor», «porfa», «please», «pls», «se faz favor», «faz
 *    favor», «por gentileza», «pfv»; de agradecimiento «gracias», «muchas
 *    gracias», «thanks», «thank you», «obrigado/obrigada»; y los emojis
 *    🙏 😊 🙂. Nada de «pf», «plz» ni otras formas sin medir.
 *  - Los agradecimientos a menudo SON el contenido: solo se pelan con coma
 *    delante y sin dos puntos antes. Tras «decir», «say», «dizer», «es»,
 *    «is», «for»… (lo dicho o lo nombrado) no se pela ninguna forma, y
 *    tras dos puntos («anota: gracias») tampoco.
 *  - Contra la sobre-pela: una forma con mayúscula inicial detrás de un
 *    espacio (sin coma) es contenido, un título («la canción se llama Por
 *    favor», «the song is called Please Please Please»); y una forma
 *    repetida («please please») tampoco se pela. Con coma delante, sí:
 *    «Crea una nota, Por favor». Y tras un punto que cierra la frase, la
 *    cortesía que abre la siguiente se pela (C-2: «crea una nota. Por
 *    favor», la forma típica del dictado).
 *  - Tras la cópula («es», «é») la cortesía es el contenido atribuido
 *    («la contraseña es por favor»): la doble pasada la conserva íntegra
 *    en las capturas (C-1).
 *  - Doble pasada: se clasifica el texto pelado y el sin pelar. Si el
 *    pelado clasifica, manda el pelado (su captura es la íntegra, sin la
 *    cortesía), salvo que el sin pelar capture un cuerpo dictado para otra
 *    persona (un mensaje): ahí la cortesía es para ella. Si el pelado no
 *    clasifica, el resultado es el de siempre.
 */

/** Marcas de PETICIÓN: van a NIDO aunque no lleven coma delante.
 * Lote de la casa (L-20/L-21): «porfavor» pegado, la forma que el
 * dictado produce, y «faz favor» suelto (la batería solo traía
 * «se faz favor») se miden como la misma clase y entran en la
 * lista; sin medir siguen fuera «pf» y «plz».
 * 0.1.130 (H-3): la forma desnuda «faz favor» tiene una guarda
 * de marco verbal (FAZ_FAVOR_VERB_HEADS): en portugués también
 * es el verbo «fazer» con su complemento, y pelarlo corrompía
 * la memoria («o João sempre me faz favor» se guardaba como
 * «o João sempre me»). */
const REQUEST_FORMS = ["por favor", "porfavor", "por gentileza", "se faz favor", "faz favor", "please", "porfa", "pls", "pfv"];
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

/**
 * 0.1.130 (H-3 de la auditoría sobre la 0.1.129): las palabras
 * que, justo antes de «faz favor», lo leen como el verbo
 * «fazer» con su complemento y no como la cortesía a NIDO: los
 * clíticos del beneficiario («me faz favor» = me hace un
 * favor), la negación y el hábito («não faz favor», «nunca faz
 * favor», «sempre faz favor») y el sujeto («ele faz favor»).
 * Tras una de ellas la forma desnuda no se pela; con coma
 * delante («salva uma nota, faz favor», el caso de L-21) sigue
 * siendo la cortesía, y «se faz favor» no pasa por esta guarda.
 */
const FAZ_FAVOR_VERB_HEADS = new Set([
  "me", "te", "lhe", "nos", "vos", "lhes",
  "não", "nao", "nunca", "jamais", "sempre",
  "ele", "ela", "eles", "elas",
]);

const alt = (forms: string[]) =>
  forms
    .slice()
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/\s+/g, "\\s+"))
    .join("|");
/** separador · forma · cola de signos. */
// Coste (0.1.140): el separador solo puede empezar donde no hay otro
// separador justo antes. Sin esa guarda, cada posición de una tira larga
// de espacios reintentaba el `[\\s,;]+` entero (cuadrático: ~60 ms con
// 8.000 espacios en un PC, más en un teléfono). La coincidencia más a la
// izquierda es la misma: empieza al principio de la tira.
const TRAILING_WORD_RE = new RegExp(`(^|(?<![\\s,;])[\\s,;]+)(${alt([...REQUEST_FORMS, ...THANKS_FORMS])})[\\s.!?,;]*$`, "iu");
const THANKS_RE = new RegExp(`^(?:${alt(THANKS_FORMS)})$`, "iu");
const TRAILING_EMOJI_RE = new RegExp(`(?<!\\s)\\s*(?:${EMOJI_FORMS.join("|")})(?:\\uFE0F)?[\\s.!?,;]*$`, "u");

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
  // C-2 (re-auditoría del PR #426): si la cortesía abre una frase nueva
  // tras un punto que cerró la anterior («crea una nota. Por favor», la
  // forma típica que produce el dictado), no es un título ni un
  // agradecimiento dictado: es la cortesía a NIDO, como las demás.
  const sentenceBreak = /[.!?]\s*$/.test(before);
  // Título: mayúscula inicial y sin coma delante → contenido.
  if (!withComma && !sentenceBreak && /^\p{Lu}/u.test(form)) return null;
  // Repetida a secas («please please»): contenido, un título.
  // Lote de la casa (L-22): la repetida CON COMA («…, por favor,
  // por favor») no es un título: es cortesía encadenada, y se
  // pela como las demás; la guarda solo frena la desnuda, donde
  // la forma anterior va pegada con un espacio y nada más.
  const prevChunk = before.replace(/(?<![\s,;.!?])[\s,;.!?]+$/, "").toLowerCase();
  const formNorm = form.toLowerCase().replace(/\s+/g, " ");
  if (prevChunk.endsWith(formNorm)) {
    const prevHead = prevChunk.slice(0, prevChunk.length - formNorm.length).trimEnd();
    if (!prevHead.endsWith(",")) return null;
  }
  // Lo dicho o lo nombrado: «decir gracias», «word is please».
  const prevWord = (prevChunk.match(/([\p{L}\p{N}]+)$/u)?.[1] ?? "").toLowerCase();
  if (!withComma && CONTENT_INTRODUCERS.has(prevWord)) return null;
  // 0.1.130 (H-3): «faz favor» como verbo no se pela (ver
  // FAZ_FAVOR_VERB_HEADS): la frase es un hecho o una nota
  // sobre lo que alguien hace, no un ruego a NIDO.
  if (formNorm === "faz favor" && !withComma && FAZ_FAVOR_VERB_HEADS.has(prevWord)) return null;
  // Agradecimiento: solo con coma y sin dos puntos antes (en un cuerpo
  // dictado tras «:», el «gracias» es del cuerpo). Tras un punto que
  // cierra la frase, el agradecimiento que abre la siguiente se pela
  // como las demás formas, salvo que un cuerpo tras «:» lo reclame.
  if (
    THANKS_RE.test(form.replace(/\s+/g, " ")) &&
    (!withComma || before.includes(":")) &&
    !(sentenceBreak && !before.includes(":"))
  )
    return null;
  const out = (sentenceBreak ? before.replace(/(?<![\s,;:!.?])[\s,;:!.?]+$/, "") : before.replace(/(?<![\s,;:])[\s,;:]+$/, "")).trimEnd();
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

const COURTESY_CHAIN_RE = new RegExp(
  `^(?:${alt([...REQUEST_FORMS, ...THANKS_FORMS])}|${EMOJI_FORMS.join("|")})(?:\\s*(?:,|;)\\s*(?:${alt([...REQUEST_FORMS, ...THANKS_FORMS])}|${EMOJI_FORMS.join("|")})|\\s+(?:${alt([...REQUEST_FORMS, ...THANKS_FORMS])}|${EMOJI_FORMS.join("|")}))*\s*[.!?,;]*$`,
  "iu",
);

/**
 * ¿Es el texto SOLO cortesía (una forma, o una cadena: «por
 * favor gracias», «gracias 🙏»)? Lote de la casa (L-19): la
 * guarda de la captura de nota lo cobra — un «cuerpo» que es
 * solo la cortesía no es contenido, aunque la pela se
 * abstenga de tocarlo en su sitio (el agradecimiento sin
 * coma a menudo ES el contenido de un cuerpo mayor: aquí el
 * cuerpo entero es la forma, y no hay nada más que guardar).
 */
export function isPureCourtesy(text: string): boolean {
  return COURTESY_CHAIN_RE.test((text ?? "").trim());
}

/**
 * ¿Termina la cabeza en una palabra tras la que una cortesía
 * es lo DICHO o lo NOMBRADO («save a note saying please»)?
 * La misma lista que gobierna la abstención de la pela.
 */
export function isContentIntroducerTail(head: string): boolean {
  const prevWord = (head.replace(/(?<![\s,;.!?])[\s,;.!?]+$/, "").match(/([\p{L}\p{N}]+)$/u)?.[1] ?? "").toLowerCase();
  return CONTENT_INTRODUCERS.has(prevWord);
}

/**
 * La cópula como última palabra del texto pelado: «la contraseña es»,
 * «minha senha é». Tras ella, la cortesía no es un ruego a NIDO: es el
 * contenido atribuido («la contraseña ES "por favor"»).
 */
const COPULA_TAIL_RE = /(?:^|\s)(?:es|é)$/iu;

/**
 * Doble pasada: con cortesía final, se clasifica el texto pelado y el sin
 * pelar.
 *  - Si el pelado no clasifica, manda el sin pelar (lo de siempre).
 *  - Si el sin pelar captura un cuerpo DICTADO para otra persona (un
 *    mensaje: `keepRaw`), manda el sin pelar: la cortesía es para ella.
 *  - C-1 (re-auditoría del PR #426): si la cortesía iba tras la cópula
 *    («anota que la contraseña es por favor») y el sin pelar clasifica
 *    al mismo tipo con captura que el pelado (`sameCapture`), manda el
 *    sin pelar: su captura es la íntegra, con la cortesía dentro. Es la
 *    doble pasada de PC acotada a la clase de la cópula: sin cópula
 *    («el tren sale a las seis, por favor») manda el pelado, y si el
 *    sin pelar no clasifica («qué hora es, porfa»), también.
 *  - Si no, manda el pelado: su captura es la íntegra, sin la cortesía.
 */
export function classifyPeelingCourtesy<T>(
  text: string,
  classify: (t: string) => T | null,
  keepRaw?: (raw: T) => boolean,
  sameCapture?: (peeled: T, raw: T) => boolean,
): T | null {
  const raw = text ?? "";
  const peeled = peelTrailingCourtesy(raw);
  if (peeled === raw.trim()) return classify(raw);
  const fromPeeled = classify(peeled);
  if (fromPeeled === null) return classify(raw);
  const copula = sameCapture !== undefined && COPULA_TAIL_RE.test(peeled);
  if (keepRaw || copula) {
    const fromRaw = classify(raw);
    if (fromRaw !== null) {
      if (keepRaw && keepRaw(fromRaw)) return fromRaw;
      if (copula && sameCapture!(fromPeeled, fromRaw)) return fromRaw;
    }
  }
  return fromPeeled;
}
