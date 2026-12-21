/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * M-03, P-02 y X-04 (auditoría de las dos NIDO, 2026-12-21): la frase que
 * copia a su fuente y le cambia UNA pieza que la vuelve falsa. «Por debajo
 * de 5 grados» servido como «por encima», «menores de un año» como «mayores»,
 * «la puerta B» con la salida de la A, el orden de dos pasos al revés, quién
 * causa a quién. Todas comparten casi todo el léxico con la guía, así que el
 * apoyo por palabras las daba por fundadas; y varias de esas piezas («above»,
 * «under», «before», «am») son palabras vacías que el juez ni siquiera miraba.
 *
 * El juicio es de clase, no de frase: solo mira pares que ya son casi copia,
 * y solo dispara cuando la pieza cambiada pertenece a un eje de valores que
 * se excluyen. Si otra frase de las fuentes sostiene la respuesta tal cual,
 * calla. Módulo puro, idéntico en móvil y PC.
 */

export interface CopyContradiction {
  /** Índice, en la lista recibida, de la frase que la respuesta contradice. */
  sourceIndex: number;
  kind: "limite" | "eje" | "antes-despues" | "orden" | "papeles" | "identificador" | "polaridad";
}

const COPY_MIN = 0.75;
const SOURCE_MIN = 0.5;

function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\[\d+\]/g, " ")
    .replace(/[’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Grupos de valores que se excluyen: si la fuente dice uno y la copia otro, miente. */
const EXCLUSIVE: ReadonlyArray<ReadonlyArray<RegExp>> = [
  [/\b(?:izquierd[oa]s?|left|esquerd[oa]s?)\b/, /\b(?:derech[oa]s?|right|direit[oa]s?)\b/],
  [/\b(?:calientes?|hot|quentes?)\b/, /\b(?:fri[oa]s?|cold)\b/],
  [/\b(?:excepto|salvo|menos|except|excluding|exceto)\b/, /\b(?:incluid[oa]s?|incluyendo|incluso|including|inclusive|incluindo)\b/],
  [/\b(?:adultos?|adultas?|adults?)\b/, /\b(?:nin[oa]s?|bebes?|children|child|kids?|babies|baby|infants?|criancas?)\b/],
  [/\b(?:hombres?|men|man|homens?|homem)\b/, /\b(?:mujer(?:es)?|women|woman|mulher(?:es)?)\b/],
  [
    /\d\s*(?:a\.?\s?m\b)|\b(?:de|por) la manana\b|\bda manha\b|\bin the morning\b/,
    /\d\s*(?:p\.?\s?m\b)|\b(?:de|por) la (?:tarde|noche)\b|\bda (?:tarde|noite)\b|\b(?:in the (?:afternoon|evening)|at night)\b/,
  ],
  [
    /\b(?:lunes|mondays?|segundas?(?:-feiras?)?)\b/,
    /\b(?:martes|tuesdays?|tercas?(?:-feiras?)?)\b/,
    /\b(?:miercoles|wednesdays?|quartas?(?:-feiras?)?)\b/,
    /\b(?:jueves|thursdays?|quintas?(?:-feiras?)?)\b/,
    /\b(?:viernes|fridays?|sextas?(?:-feiras?)?)\b/,
    /\b(?:sabados?|saturdays?)\b/,
    /\b(?:domingos?|sundays?)\b/,
  ],
];

/** Antes/después, con lo que va detrás (de eso depende el sentido). */
const BEFORE_RE = /\b(?:antes d[eo]s?|antes de las?|antes del|before)\b/;
const AFTER_RE = /\b(?:despues de(?:l| las?)?|tras|after|depois d[eoa]s?|apos)\b/;

const UPPER = "por encima de(?:l)?|encima de(?:l)?|mas de|mayor(?:es)? (?:de|que)|above|over|more than|older than|greater than|higher than|acima d[eoa]s?|mais de|maior(?:es)? (?:de|que)";
const LOWER = "por debajo de(?:l)?|debajo de(?:l)?|menos de|menor(?:es)? (?:de|que)|below|under|less than|younger than|lower than|fewer than|abaixo d[eoa]s?";
const BOUND_RE = new RegExp(`\\b(?:(${UPPER})|(${LOWER}))\\s+(?:(?:el|la|los|las|the|o|a|os|as)\\s+)?([a-z0-9.,]+)`, "g");
const ONE_WORDS: Record<string, string> = { un: "1", una: "1", uno: "1", one: "1", um: "1", uma: "1", dos: "2", two: "2", dois: "2", duas: "2", tres: "3", three: "3" };
const key = (w: string) => ONE_WORDS[w] ?? w.replace(/[.,]+$/, "");

function bounds(f: string): Array<{ side: "up" | "down"; of: string }> {
  return [...f.matchAll(BOUND_RE)].map((m) => ({ side: m[1] ? "up" : "down", of: key(m[3]!) }));
}

const NEG_RE = /\b(?:no|nunca|jamas|tampoco|not|never|nao|cannot|nem)\b|n't\b/g;
const negations = (f: string) => (f.match(NEG_RE) ?? []).length;
/** Una negación que no niega la acción («no olvide», «no más de», «no solo»). */
const ABSORBED_NEG_RE =
  /\b(?:no|not|nao|don't|nunca|never) (?:(?:se|te|le|lo|la|be|to) )?(?:olvid|forget|esque|dud|hesit|dej|deix|fail|solo|only|so |somente|apenas|mas de|mais de|more than|less than|menos de)/;
const CONDITION_RE = /\b(?:si|if|unless|until|hasta|ate|a menos|sin|without|sem|excepto|salvo|except|exceto|cuando|when|quando|caso)\b/;

const CAUSE = "causa|causan|provoca|provocan|provocam|causam|produce|producen|origina|originan|genera|generan|gera|geram|causes?|triggers?|provokes?|leads? to|results? in";
const CAUSED_BY = "(?:es|son|e|sao|is|are|esta|estan) (?:causad[oa]s?|provocad[oa]s?|producid[oa]s?|originad[oa]s?|generad[oa]s?|caused|triggered|provoked) (?:por|pel[oa]s?|by)";
const ACTIVE_ONLY = "contiene|contienen|contains?|contem|previene|previenen|prevents?|previne|sustituye(?:n)? a|replaces?|substitui|protege(?:n)? a|protects?";
const ROLE_RE = new RegExp(`^(.+?)\\b(?:(${CAUSED_BY})|(${CAUSE})|(${ACTIVE_ONLY}))\\b(.+)$`);
const COMPARE_RE = /^(.+?)\b(mas|menos|mais|more|less)\b(.+?)\b(?:do que|que|than)\b(.+)$|^(.+?)\b([a-z]{3,}er)\b()\s+than\b(.+)$/;

const SEQUENCE_RE =
  /^(?:(?:primero|first|primeiro)[,\s]+)(.+?)[,;.]?\s+(?:(?:y|and|e)\s+)?(?:luego|despues(?! de)|then|after that|afterwards|depois(?! d[eoa])|em seguida|a continuacion)[,\s]+(.+)$/;

const ID_NOUNS =
  "puerta|zona|sala|piso|linea|ruta|paso|nivel|grupo|tipo|fase|salida|andar|porta|linha|rota|passo|door|gate|room|floor|line|zone|route|step|level|group|type|phase|exit|bus|vitamina|vitamin|hepatitis|hepatite";
const ID_RE = new RegExp(`\\b(${ID_NOUNS})\\s+([a-z]|\\d{1,3}|[a-z]\\d{1,2})\\b(?!')`, "g");

function identifiers(f: string): Set<string> {
  return new Set([...f.matchAll(ID_RE)].map((m) => `${m[1]} ${m[2]}`));
}

/**
 * La contradicción de una casi copia, o null. `stems` es contentStems del
 * juez: se recibe para no duplicar la vara de raíces ni crear un ciclo.
 */
export function copyContradiction(
  sentence: string,
  sources: readonly string[],
  stems: (text: string) => string[],
): CopyContradiction | null {
  const a = fold(sentence).replace(/[.!?]+$/, "");
  if (!a || /[?¿]/.test(sentence)) return null;
  const aStems = new Set(stems(sentence));
  if (aStems.size === 0) return null;

  let best: { hit: CopyContradiction; cover: number } | null = null;
  let sound = -1;
  sources.forEach((src, sourceIndex) => {
    const s = fold(src).replace(/[.!?]+$/, "");
    if (!s) return;
    const sStems = new Set(stems(src));
    const kind = judgePair(a, s, sentence, src, aStems, sStems, stems);
    if (kind === null) return;
    const cover = [...aStems].filter((w) => sStems.has(w)).length / aStems.size;
    if (kind === "conforme") sound = Math.max(sound, cover);
    else if (best === null || cover > best.cover) best = { hit: { sourceIndex, kind }, cover };
  });
  const found = best as { hit: CopyContradiction; cover: number } | null;
  if (found === null) return identifierSwap(a, sources, aStems, stems);
  // Otra frase de las fuentes dice exactamente lo que dice la respuesta.
  return sound >= 1 || (sound >= found.cover && found.hit.kind !== "polaridad") ? null : found.hit;
}

function judgePair(
  a: string,
  s: string,
  rawA: string,
  rawS: string,
  aStems: Set<string>,
  sStems: Set<string>,
  stems: (t: string) => string[],
): CopyContradiction["kind"] | "conforme" | null {
  // Lo que cambia (la pieza del eje) no cuenta para decidir si es copia.
  const swapped: Array<[RegExp, RegExp]> = [];
  for (const group of EXCLUSIVE) {
    const inA = group.filter((re) => re.test(a));
    const inS = group.filter((re) => re.test(s));
    const onlyA = inA.find((re) => !inS.includes(re));
    const onlyS = inS.find((re) => !inA.includes(re));
    if (onlyA && onlyS) swapped.push([onlyA, onlyS]);
  }
  let coreA = aStems;
  let coreS = sStems;
  if (swapped.length > 0) {
    let ta = a;
    let ts = s;
    for (const [ra, rs] of swapped) {
      ta = ta.replace(new RegExp(ra.source, "g"), " ");
      ts = ts.replace(new RegExp(rs.source, "g"), " ");
    }
    coreA = new Set(stems(ta));
    coreS = new Set(stems(ts));
  }
  const shared = [...coreA].filter((w) => coreS.has(w)).length;
  if (shared === 0) return null;
  const coverA = shared / coreA.size;
  const coverS = shared / coreS.size;
  if (coverA < COPY_MIN || coverS < SOURCE_MIN) return null;
  if (shared < 2 && !(coverA === 1 && coverS === 1)) return null;

  const sameParity = negations(a) % 2 === negations(s) % 2;

  // 1. El límite dado la vuelta sobre la misma cifra.
  const boundsS = bounds(s);
  for (const b of bounds(a)) {
    const twins = boundsS.filter((x) => x.of === b.of);
    if (twins.length > 0) {
      if (sameParity && twins.every((x) => x.side !== b.side)) return "limite";
    } else if (/^\d/.test(b.of) && sameParity) {
      // «durante 20 minutos» no es «durante menos de 20 minutos». Con un
      // tope ya puesto en la fuente («hasta 20», «10 a 20») no se juzga.
      const at = new RegExp(`(?:^|[^\\d.,])${b.of.replace(/[.]/g, "\\.")}(?![\\d.,]*\\d)`).exec(s);
      const lead = at ? s.slice(0, at.index + 1).trim() : "";
      const tail = at ? s.slice(at.index + at[0].length) : "";
      const range = /^\s*(?:a|to|y|o|or|and|e|[-–])\s*\d/.test(tail);
      if (at && !range && !/(?:hasta|up to|ate|al menos|at least|pelo menos|minimo(?: de)?|maximo(?: de)?|maximum(?: of)?|minimum(?: of)?|most|supere|exceed|exceder|exceda|pase de|entre|between|menos|[-–]|\d (?:a|to|y|o|or|and|e))$/.test(lead)) {
        const lit = new RegExp(`(?:durante|for|por|during|cada|every|a cada|de|of|es|is|son|are|e|sao)$`);
        if (lit.test(lead)) return "limite";
      }
    }
  }

  // 2. La pieza de un eje de valores que se excluyen.
  if (swapped.length > 0 && sameParity) return "eje";

  // 3. Antes/después con lo mismo detrás.
  const aB = BEFORE_RE.exec(a);
  const aA = AFTER_RE.exec(a);
  const sB = BEFORE_RE.exec(s);
  const sA = AFTER_RE.exec(s);
  const am = aB ?? aA;
  const sm = sB ?? sA;
  if (am && sm && !(aB && aA) && !(sB && sA) && !!aB !== !!sB && sameParity) {
    const post = new Set(stems(a.slice(am.index + am[0].length)));
    const srcPost = new Set(stems(s.slice(sm.index + sm[0].length)));
    const srcPre = new Set(stems(s.slice(0, sm.index)));
    const inPost = [...post].filter((w) => srcPost.has(w)).length;
    const inPre = [...post].filter((w) => srcPre.has(w)).length;
    if (inPost > inPre) return "antes-despues";
  }

  // 4. «Primero X y luego Y» con los pasos cambiados.
  const qa = SEQUENCE_RE.exec(a);
  const qs = SEQUENCE_RE.exec(s);
  if (qa && qs && crossed(qa[1]!, qa[2]!, qs[1]!, qs[2]!, stems)) return "orden";

  // 5. Quién hace qué a quién, y quién gana la comparación.
  const ra = ROLE_RE.exec(a);
  const rs = ROLE_RE.exec(s);
  if (ra && rs && sameParity) {
    const sameClass = !!ra[4] === !!rs[4];
    const passiveDiffers = !!ra[2] !== !!rs[2];
    if (sameClass) {
      if (!passiveDiffers && crossed(ra[1]!, ra[5]!, rs[1]!, rs[5]!, stems)) return "papeles";
      if (passiveDiffers && crossed(ra[1]!, ra[5]!, rs[5]!, rs[1]!, stems)) return "papeles";
    }
  }
  const ca = COMPARE_RE.exec(a);
  const cs = COMPARE_RE.exec(s);
  if (ca && cs && sameParity) {
    const pa = ca[1] !== undefined ? [ca[1], ca[2], ca[3], ca[4]] : [ca[5], ca[6], ca[7], ca[8]];
    const ps = cs[1] !== undefined ? [cs[1], cs[2], cs[3], cs[4]] : [cs[5], cs[6], cs[7], cs[8]];
    if (pa[1] === ps[1] && crossed(pa[0]!, pa[3]!, ps[0]!, ps[3]!, stems)) return "papeles";
  }

  // 6. La copia entera con la negación quitada o puesta, en otro orden.
  // Con el límite o el eje también cambiados, el «no» y el «sí» hablan de
  // cosas distintas («no a menores de un año», «sí a mayores»).
  const otherSide = bounds(a).some((b) => boundsS.some((x) => x.of === b.of && x.side !== b.side));
  if (!sameParity && !otherSide && swapped.length === 0 && coverA === 1 && shared >= 3 && coverS >= 0.6) {
    const denies = negations(a) % 2 === 1 ? a : s;
    const other = denies === a ? s : a;
    if (!ABSORBED_NEG_RE.test(denies) && !CONDITION_RE.test(denies.replace(CONDITION_RE.test(other) ? CONDITION_RE : /$^/, " ")) && !/[,;:]/.test(rawA.replace(/[.,]$/, "")) && !/[,;:]/.test(rawS.replace(/[.,]$/, ""))) {
      return "polaridad";
    }
    return null;
  }
  return sameParity ? "conforme" : null;
}

/** ¿El primer lado de A es el segundo de S, y al revés? */
function crossed(a1: string, a2: string, s1: string, s2: string, stems: (t: string) => string[]): boolean {
  const [x1, x2, y1, y2] = [a1, a2, s1, s2].map((t) => new Set(stems(t)));
  const hit = (p: Set<string>, q: Set<string>) => (p.size === 0 ? 0 : [...p].filter((w) => q.has(w)).length / p.size);
  if (x1!.size === 0 || x2!.size === 0) return false;
  return hit(x1!, y2!) >= 0.6 && hit(x2!, y1!) >= 0.6 && hit(x1!, y1!) < 0.6 && hit(x2!, y2!) < 0.6;
}

/** «La puerta B lleva a la salida» cuando la que lleva a la salida es la A. */
function identifierSwap(
  a: string,
  sources: readonly string[],
  aStems: Set<string>,
  stems: (t: string) => string[],
): CopyContradiction | null {
  const ids = identifiers(a);
  if (ids.size !== 1) return null;
  const id = [...ids][0]!;
  const noun = id.split(" ")[0]!;
  const claim = [...aStems].filter((w) => !stems(id).includes(w));
  if (claim.length === 0) return null;
  let own = -1;
  let foreign = false;
  for (let i = 0; i < sources.length; i++) {
    const f = fold(sources[i]!);
    const sid = identifiers(f);
    const has = new Set(stems(f));
    const covers = claim.every((w) => has.has(w));
    if (sid.has(id)) {
      if (covers) return null;
      if (own < 0 && [...sid].length === 1) own = i;
    } else if (covers && sid.size === 1 && [...sid][0]!.startsWith(`${noun} `)) foreign = true;
    else if (covers) return null;
  }
  return own >= 0 && foreign ? { sourceIndex: own, kind: "identificador" } : null;
}
