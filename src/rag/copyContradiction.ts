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
  kind: "limite" | "eje" | "antes-despues" | "orden" | "papeles" | "identificador" | "polaridad" | "cantidad";
}

const COPY_MIN = 0.75;
const SOURCE_MIN = 0.5;
/** Con la fuente larga, la respuesta tiene que estar entera dentro de ella. */
const LONG_COPY_MIN = 1;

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
  // RN-14 (auditoría 2026-12-23): los antónimos de consejo. «En el dengue se
  // evita el ibuprofeno» no es «se usa»; «siempre» no es «nunca».
  [
    /\b(?:evit\w*|avoid\w*)\b/,
    /\b(?:usa|usan|usar|use|usen|uses|using|utiliz\w*|toma|toman|tomar|take|takes|dale|darle|dar|give|gives|recomiend\w*|recomend\w*|recommend\w*)\b/,
  ],
  [/\b(?:siempre|always|sempre)\b/, /\b(?:nunca|never|jamas|jamais)\b/],
  [/\b(?:aument\w*|increas\w*|raises?|eleva|elevan|elevam)\b/, /\b(?:disminu\w*|reduc\w*|reduz\w*|decreas\w*|lowers?|diminu\w*)\b/],
  [/\b(?:permitid[oa]s?|permite|permiten|allowed|permitted)\b/, /\b(?:prohibid[oa]s?|prohibe|prohiben|forbidden|prohibited|proibid[oa]s?|proibe)\b/],
  [/\b(?:segur[oa]s?|safe)\b/, /\b(?:peligros[oa]s?|dangerous|unsafe|perigos[oa]s?)\b/],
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
const BOUND_RE = new RegExp(`\\b(?:(${UPPER})|(${LOWER}))\\s+(?:(?:el|la|los|las|the|o|a|os|as)\\s+)?([a-z0-9.,]+)(?=\\s+([^\\s,.;:()]+)|)`, "g");
/** RN-14: el límite dicho detrás de la cifra, «1 año o más», «38 °C or more», «1 ano ou mais». */
const POSTFIX_BOUND_RE =
  /\b(\d[\d.,]*|un|una|uno|one|um|uma|dos|two|dois|duas|tres|three)\s+(?:([^\s,.;:()]+)\s+)?(?:old\s+|de edad\s+|de idade\s+)?(?:o|or|ou)\s+(?:(mas|more|mais|mayor(?:es)?|older|greater|maior(?:es)?|superior(?:es)?)|(menos|less|fewer|younger|menor(?:es)?|inferior(?:es)?))\b/g;
const ONE_WORDS: Record<string, string> = { un: "1", una: "1", uno: "1", one: "1", um: "1", uma: "1", dos: "2", two: "2", dois: "2", duas: "2", tres: "3", three: "3" };
const key = (w: string) => ONE_WORDS[w] ?? w.replace(/[.,]+$/, "");
/** La unidad del límite, sin plural: «año» y «años» son la misma. */
const unitKey = (w: string | undefined) => (w ? w.replace(/(?:es|s)$/, "").slice(0, 4) : undefined);

interface Bound {
  side: "up" | "down";
  of: string;
  unit?: string;
  /** Dicho detrás de la cifra («1 año o más»). */
  post?: true;
}

function bounds(f: string): Bound[] {
  const out: Bound[] = [...f.matchAll(BOUND_RE)].map((m) => ({ side: m[1] ? "up" : "down", of: key(m[3]!), unit: unitKey(m[4]) }));
  for (const m of f.matchAll(POSTFIX_BOUND_RE)) out.push({ side: m[3] ? "up" : "down", of: key(m[1]!), unit: unitKey(m[2]), post: true });
  return out;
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
  const counted = countedOf(sentence, stems);
  let allCounted: Counted[] | undefined;
  const seen = new Map<string, Set<string>>();
  sources.forEach((src, sourceIndex) => {
    // RN-14: la frase entera y sus trozos («En el dengue se evita el ibuprofeno y
    // la aspirina (aumentan el riesgo de sangrado): usa paracetamol»). Lo que se
    // sirve en su lugar es siempre la frase entera de la guía.
    for (const unit of sourceUnits(src)) {
      const s = fold(unit).replace(/[.!?]+$/, "");
      if (!s) continue;
      const sStems = new Set(stems(unit));
      let kind = judgePair(a, s, sentence, unit, aStems, sStems, stems);
      if (kind === null || kind === "conforme") kind = movedNegation(a, s, stems, seen) ?? kind;
      if (kind === null) continue;
      const cover = [...aStems].filter((w) => sStems.has(w)).length / aStems.size;
      if (kind === "conforme") sound = Math.max(sound, cover);
      else if (best === null || cover > best.cover) best = { hit: { sourceIndex, kind }, cover };
    }
    if (counted.length > 0 && countConflict(sentence, counted, src, () => (allCounted ??= sources.flatMap((x) => countedOf(x, stems))), stems)) {
      const cover = [...aStems].filter((w) => new Set(stems(src)).has(w)).length / aStems.size;
      if (best === null || cover > best.cover) best = { hit: { sourceIndex, kind: "cantidad" }, cover };
    }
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
  // La paridad de lo que queda: «nunca» es a la vez la pieza del eje y una negación.
  let sameCoreParity = negations(a) % 2 === negations(s) % 2;
  if (swapped.length > 0) {
    let ta = a;
    let ts = s;
    for (const [ra, rs] of swapped) {
      ta = ta.replace(new RegExp(ra.source, "g"), " ");
      ts = ts.replace(new RegExp(rs.source, "g"), " ");
    }
    coreA = new Set(stems(ta));
    coreS = new Set(stems(ts));
    sameCoreParity = negations(ta) % 2 === negations(ts) % 2;
  }
  const shared = [...coreA].filter((w) => coreS.has(w)).length;
  if (shared === 0) return null;
  const coverA = shared / coreA.size;
  const coverS = shared / coreS.size;
  const sameParity = negations(a) % 2 === negations(s) % 2;
  // RN-14: la fuente es una frase larga de la que la respuesta copia un trozo
  // («Si el niño tiene menos de 1 año, dale miel» de «Si puede ser una pila… y
  // el niño tiene 1 año o más… dale 10 ml de miel»): solo se juzga el límite
  // dado la vuelta sobre la misma cifra y la misma unidad.
  if (coverA >= LONG_COPY_MIN && coverS < SOURCE_MIN && shared >= 3) {
    if (!sameParity) return null;
    const longS = bounds(s);
    return bounds(a).some((b) => !!b.unit && longS.some((x) => x.of === b.of && x.unit === b.unit && x.side !== b.side)) ? "limite" : null;
  }
  if (coverA < COPY_MIN || coverS < SOURCE_MIN) return null;
  if (shared < 2 && !(coverA === 1 && coverS === 1)) return null;

  // 1. El límite dado la vuelta sobre la misma cifra.
  const boundsS = bounds(s);
  for (const b of bounds(a)) {
    const twins = boundsS.filter((x) => x.of === b.of && (!(x.post || b.post) || (!!x.unit && x.unit === b.unit)));
    if (twins.length > 0) {
      if (sameParity && twins.every((x) => x.side !== b.side)) return "limite";
    } else if (/^\d/.test(b.of) && sameParity && !b.post) {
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
  if (swapped.length > 0 && sameCoreParity) return "eje";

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

/** La frase de la guía y, si los tiene, sus trozos entre «;», «:» y paréntesis. */
function sourceUnits(src: string): string[] {
  const parts = src.split(/[;:()]/).map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 3);
  return parts.length > 1 ? [src, ...parts] : [src];
}

/** Palabras vacías para la negación movida: no cuentan como lo negado. */
const NEG_SKIP = new Set("se te le lo la les los me nos you it to be do does did a o the el los las an un una um uma".split(" "));
const NEG_WORDS = new Set(["no", "not", "nunca", "never", "nao", "jamas", "jamais", "nem"]);
/** Raíz floja de un verbo o un nombre: «lleva», «lleves» y «llevar» son la misma. */
const loose = (w: string) => w.slice(0, 4);
function looseWords(f: string, stems: (t: string) => string[]): string[] {
  return f
    .replace(/n't\b/g, " not")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => (NEG_WORDS.has(w) || stems(w).length > 0 ? w : ""));
}
/** Lo que niega cada negación, fuera de las condiciones («si no hay humo» es otra cosa). */
function negatedTargets(f: string): Set<string> | null {
  const out = new Set<string>();
  for (const clause of f.replace(/n't\b/g, " not").split(/[,;:()]/)) {
    const ws = clause.split(/[^a-z0-9]+/).filter(Boolean);
    let inCondition = false;
    for (let i = 0; i < ws.length; i++) {
      if (/^(?:si|if|unless|cuando|when|quando|caso)$/.test(ws[i]!)) inCondition = true;
      // «No uses orina ni agua dulce»: con la negación repartida no se juzga.
      if (/^(?:ni|nor|nem)$/.test(ws[i]!)) return null;
      if (!NEG_WORDS.has(ws[i]!)) continue;
      // «se não houver» es la condición portuguesa; «no se mueve», un pronombre.
      if (inCondition || ws[i - 1] === "se") return null;
      // Lo negado es la palabra que sigue, sea o no vacía («no uses», «don't give»).
      const next = ws.slice(i + 1, i + 4).find((w) => !NEG_SKIP.has(w) && !NEG_WORDS.has(w));
      if (next) out.add(loose(next));
    }
  }
  return out;
}

/**
 * RN-14: la negación cambiada de sitio. «No lleves a la persona en coche si puedes
 * esperar a una ambulancia» servido como «Lleva a la persona en coche si puedes, no
 * esperes a una ambulancia»: las mismas palabras, las mismas negaciones, y lo
 * contrario.
 */
function movedNegation(a: string, s: string, stems: (t: string) => string[], seen: Map<string, Set<string>>): "polaridad" | null {
  const na = negations(a);
  if (na === 0 || na !== negations(s)) return null;
  const lemmas = (f: string) => new Set(looseWords(f, stems).filter((w) => w && !NEG_WORDS.has(w)).map(loose));
  let la = seen.get(a);
  if (!la) seen.set(a, (la = lemmas(a)));
  const ls = lemmas(s);
  const shared = [...la].filter((w) => ls.has(w)).length;
  if (shared < 4 || shared / la.size < 0.8 || shared / ls.size < 0.6) return null;
  const ta = negatedTargets(a);
  const ts = negatedTargets(s);
  if (!ta || !ts || ta.size === 0 || ts.size === 0) return null;
  const nowDenied = [...ta].some((w) => !ts.has(w) && ls.has(w));
  const nowAllowed = [...ts].some((w) => !ta.has(w) && la.has(w));
  return nowDenied && nowAllowed ? "polaridad" : null;
}

/** Las cifras dichas con letras, para contarlas como cifras (RN-14: «cuatro aspirinas»). */
const COUNT_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, one: 1, um: 1, uma: 1,
  dos: 2, two: 2, dois: 2, duas: 2, tres: 3, three: 3, cuatro: 4, four: 4, quatro: 4,
  cinco: 5, five: 5, seis: 6, six: 6, siete: 7, seven: 7, sete: 7, ocho: 8, eight: 8, oito: 8,
  nueve: 9, nine: 9, nove: 9, diez: 10, ten: 10, dez: 10, once: 11, eleven: 11, onze: 11, doce: 12, twelve: 12, doze: 12,
  veinte: 20, twenty: 20, vinte: 20,
};
const COUNT_LINK = new Set(["para", "de", "for", "of", "pra", "do", "da", "del"]);
const RANGE_LINK = new Set(["a", "to", "y", "e", "and", "o", "or", "ou"]);
interface Counted {
  lo: number;
  hi: number;
  noun: string;
  /** Lo que dice de qué: «para adultos», «infantiles», «adult». */
  what: string;
}
const countWords = (t: string) => fold(t).replace(/n't\b/g, " not").split(/[^a-z0-9]+/).filter(Boolean);
const countValue = (w: string | undefined): number | null =>
  w === undefined ? null : /^\d{1,4}$/.test(w) ? Number(w) : w in COUNT_WORDS ? COUNT_WORDS[w]! : null;

/** «una aspirina para adultos», «2 a 4 aspirinas infantiles», «four adult aspirins». */
function countedOf(text: string, stems?: (t: string) => string[]): Counted[] {
  const ws = countWords(text);
  const isContent = (w: string | undefined) => !!w && !/^\d/.test(w) && countValue(w) === null && w.length >= 3 && (!stems || stems(w).length > 0);
  const out: Counted[] = [];
  for (let i = 0; i < ws.length; i++) {
    let lo = countValue(ws[i]);
    if (lo === null) continue;
    let j = i + 1;
    let hi = lo;
    if (RANGE_LINK.has(ws[j]!) && countValue(ws[j + 1]) !== null && /^\d/.test(ws[i]!)) {
      hi = countValue(ws[j + 1])!;
      j += 2;
    }
    if (hi < lo) [lo, hi] = [hi, lo];
    const noun = ws[j];
    if (!isContent(noun)) continue;
    let k = j + 1;
    if (COUNT_LINK.has(ws[k]!)) k++;
    const what = ws[k];
    if (!isContent(what)) continue;
    out.push({ lo, hi, noun: loose(noun!), what: loose(what!) });
  }
  return out;
}

/**
 * RN-14: la cantidad cambiada de algo que la guía cuenta. «Que mastique cuatro
 * aspirinas para adultos» cuando la guía dice «una aspirina para adultos»: la
 * misma cosa, contada de otra manera. Solo si la respuesta es casi copia de la
 * frase y ninguna frase de las fuentes cuenta lo mismo.
 */
function countConflict(
  sentence: string,
  counted: readonly Counted[],
  src: string,
  allCounted: () => Counted[],
  stems: (t: string) => string[],
): boolean {
  const norm = (t: string) => countWords(t).map((w) => (COUNT_WORDS[w] !== undefined && w.length > 2 ? String(COUNT_WORDS[w]) : w)).join(" ");
  const aStems = new Set(stems(norm(sentence)));
  const sStems = new Set(stems(norm(src)));
  const shared = [...aStems].filter((w) => sStems.has(w)).length;
  if (shared < 3 || shared / aStems.size < COPY_MIN) return false;
  const parity = negations(fold(sentence)) % 2;
  // El trozo de la guía que cuenta esa cosa, con la misma polaridad que la respuesta.
  const here = sourceUnits(src)
    .filter((u) => negations(fold(u)) % 2 === parity)
    .flatMap((u) => countedOf(u, stems));
  return counted.some((c) => {
    const same = (x: Counted) => x.noun === c.noun && x.what === c.what;
    if (!here.some(same)) return false;
    return !allCounted().some((x) => same(x) && x.lo <= c.lo && c.hi <= x.hi);
  });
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
