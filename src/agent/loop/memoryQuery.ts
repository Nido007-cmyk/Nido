/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.20 (M1): respondedor determinista de CONSULTAS de memoria.
 *
 * Investigación 2026-10-12: preguntar de vuelta («¿cómo se llama mi
 * mamá?», «¿cómo me llamo?», «¿cuál es mi color favorito?») no tenía
 * ninguna ruta determinista — 10/10 consultas de la sonda caían al
 * modelo, que acertaba solo si el 0.5B leía bien el contexto, y si no,
 * inventaba o citaba la «fuente» que fuera (evidencia física: la
 * estación Lista del Metro de Madrid como respuesta a «mi mamá se
 * llama Marta»). Aquí la respuesta sale de lo guardado, y cuando el
 * dato no está, la respuesta honesta también es determinista:
 * «todavía no me has contado eso». Nunca una invención con cita falsa.
 *
 * Solo reclama preguntas SOBRE la memoria del usuario (su gente, sus
 * datos). Cualquier otra pregunta devuelve null y sigue el flujo normal.
 */

import { extractDateISO } from "./rememberRouter";
import { toSecondPerson } from "./secondPerson";
import { formatDay, onDay } from "./toolRouter";
import { mentionsTerm } from "./memoryEquiv";

export type MemoryQueryLang = "es" | "en" | "pt";

export interface MemoryQueryData {
  facts: { content: string; category: string }[];
  people: { name: string; relationship?: string; notes?: string }[];
}

const fold = (s: string): string =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** Grupos de sinónimos de parentesco entre idiomas y registros. */
const REL_GROUPS: string[][] = [
  ["mama", "madre", "mom", "mother", "mae"],
  ["papa", "padre", "dad", "father", "pai"],
  ["hermano", "brother", "irmao"],
  ["hermana", "sister", "irma"],
  ["esposa", "wife"],
  ["esposo", "marido", "husband"],
  ["hijo", "son", "filho"],
  ["hija", "daughter", "filha"],
  ["abuelo", "grandfather", "avo", "avô"],
  ["abuela", "grandmother", "avo", "avó"],
  ["tio", "uncle"],
  ["tia", "aunt"],
  ["primo", "cousin"],
  ["prima", "cousin"],
  ["amigo", "friend"],
  ["amiga", "friend"],
  ["novio", "boyfriend", "namorado"],
  ["novia", "girlfriend", "namorada"],
  ["cunado", "brother-in-law", "cunhado"],
  ["cunada", "sister-in-law", "cunhada"],
  ["suegro", "father-in-law", "sogro"],
  ["suegra", "mother-in-law", "sogra"],
  ["nieto", "grandson", "neto"],
  ["nieta", "granddaughter", "neta"],
  ["sobrino", "nephew", "sobrinho"],
  ["sobrina", "niece", "sobrinha"],
  ["pareja", "partner"],
];

function sameRel(a: string, b: string): boolean {
  const fa = fold(a);
  const fb = fold(b);
  if (fa === fb) return true;
  return REL_GROUPS.some((g) => g.includes(fa) && g.includes(fb));
}

/** Coincidencia de parentesco SIN plegar acentos (solo minúsculas):
 *  «avô» y «avó» se distinguen solo por el acento y el pliegue los
 *  funde en «avo»; los grupos llevan las dos formas acentuadas para
 *  que esta pasada las mantenga separadas. */
function exactSameRel(a: string, b: string): boolean {
  const la = a.trim().toLowerCase();
  const lb = b.trim().toLowerCase();
  if (la === lb) return true;
  return REL_GROUPS.some((g) => g.includes(la) && g.includes(lb));
}

function findPersonByRel(mem: MemoryQueryData, rel: string) {
  // B9 (barrido «revisa todo», clase 1): con el abuelo (avô) guardado
  // antes que la abuela (avó), «minha avó» servía el nombre del abuelo
  // como si fuera la abuela — los dos grupos contienen «avo» plegado
  // y find devolvía el primer match. Primera pasada EXACTA, sin
  // plegar: si la forma dictada distingue (avô ≠ avó, sinónimos con
  // su grafía), manda ella. La pasada plegada queda para lo demás
  // (sinónimos entre idiomas, dictado sin acentos) con un solo
  // guardia: si pregunta y ficha traen las dos formas acentuadas del
  // par avô/avó y no son la misma, no hay match — sin abuela
  // guardada, la respuesta es la honesta, no el abuelo.
  const exact = mem.people.find((p) => p.relationship && exactSameRel(p.relationship, rel));
  if (exact) return exact;
  const relLow = rel.trim().toLowerCase();
  return (
    mem.people.find((p) => {
      if (!p.relationship) return false;
      const pLow = p.relationship.trim().toLowerCase();
      if ((relLow === "avô" || relLow === "avó") && (pLow === "avô" || pLow === "avó") && pLow !== relLow) {
        return false;
      }
      return sameRel(p.relationship, rel);
    }) ?? null
  );
}

const STR: Record<string, Record<MemoryQueryLang, string>> = {
  personName: {
    es: "Tu {{rel}} se llama {{name}}.",
    en: "Your {{rel}}'s name is {{name}}.",
    pt: "{{poss}} {{rel}} se chama {{name}}.",
  },
  selfName: { es: "Te llamas {{name}}.", en: "Your name is {{name}}.", pt: "Você se chama {{name}}." },
  birthday: {
    es: "El cumpleaños de {{who}} es {{day}}.",
    en: "{{who}}'s birthday is {{day}}.",
    pt: "O aniversário de {{who}} é {{day}}.",
  },
  yourBirthday: {
    es: "Tu cumpleaños es {{day}}.",
    en: "Your birthday is {{day}}.",
    pt: "Seu aniversário é {{day}}.",
  },
  factQuote: {
    es: "Según lo que me contaste: «{{fact}}».",
    en: "From what you told me: “{{fact}}”.",
    pt: "Pelo que você me contou: “{{fact}}”.",
  },
  notKnown: {
    // Pruebas adversarias del 2026-11-03: la búsqueda es por palabras, así
    // que un dato guardado en otra lengua («vivo en Tucson» ante «where
    // do I live?») no aparece, y «todavía no me has contado eso» afirmaba
    // algo falso. El texto dice lo que la app sabe: que no lo encuentra.
    es: "No lo encuentro en lo que me has contado. Si me lo dices, lo guardo.",
    en: "I can't find that in what you've told me. If you tell me, I'll save it.",
    pt: "Não encontro isso no que você me contou. Se você me contar, eu guardo.",
  },
  aboutYou: {
    es: "Esto es lo que me has contado:",
    en: "Here's what you've told me:",
    pt: "Isto é o que você me contou:",
  },
  // F-PC60 y F-PC61 (paquete de arreglos del móvil, §8.6 y §8.7).
  peopleCount: {
    es: "Tienes {{n}} {{rel}} {{kept}}: {{names}}.",
    en: "You have {{n}} {{rel}} saved: {{names}}.",
    pt: "Você tem {{n}} {{rel}} {{kept}}: {{names}}.",
  },
  // F-PC61 (serie de curas, tanda M): el resumen anuncia
  // el resto que no enseña (FPC55-61-CURA-PREP §2.7).
  aboutMore: {
    es: "…y {{n}} más.",
    en: "…and {{n}} more.",
    pt: "…e mais {{n}}.",
  },
};

function msg(key: string, lang: MemoryQueryLang, vars: Record<string, string> = {}): string {
  let s = STR[key][lang];
  for (const [k, v] of Object.entries(vars)) s = s.split(`{{${k}}}`).join(v);
  return s;
}

/** Posesivo pt según el género del parentesco (B10 = ADV-GM1-C1):
 *  la plantilla usaba «Sua» invariante y, abierto «meu» por B3,
 *  servía «Sua pai». La forma acentuada manda en el par avô/avó; el
 *  resto va por la lista masculina; lo no listado conserva «Sua»,
 *  que es el suelo de hoy. es «Tu» y en «Your» son neutros. */
const PT_MASC_REL = new Set([
  "pai", "irmao", "tio", "filho", "esposo", "marido", "sogro",
  "neto", "sobrinho", "primo", "cunhado", "namorado", "amigo",
]);
/** «como se llama mi mama?»: si lo guardado es la misma palabra con su acento, se responde con él. */
function accentedRel(stored: string | undefined, asked: string): string {
  const kept = stored?.trim().toLowerCase();
  return kept && fold(asked) === asked.toLowerCase() && fold(kept) === asked.toLowerCase() ? kept : asked;
}

function ptPossessive(rel: string): "Seu" | "Sua" {
  const low = rel.trim().toLowerCase();
  if (low === "avô") return "Seu";
  if (low === "avó") return "Sua";
  return PT_MASC_REL.has(fold(rel)) ? "Seu" : "Sua";
}

/** Forma pt canónica de cada grupo de REL_GROUPS, en su mismo orden:
 *  el parentesco de un registro servido (ficha o hecho), dicho en la
 *  lengua de la plantilla. «pareja» no trae forma pt en su grupo. */
const REL_PT_CANON: (string | null)[] = [
  "mãe", "pai", "irmão", "irmã", "esposa", "marido", "filho", "filha",
  "avô", "avó", "tio", "tia", "primo", "prima", "amigo", "amiga",
  "namorado", "namorada", "cunhado", "cunhada", "sogro", "sogra",
  "neto", "neta", "sobrinho", "sobrinha", null,
];

/** ADV-F-C2 (adversaria de formas): el posesivo pt se calculaba del
 *  token de la PREGUNTA, y con el dictado sin acento («minha avo») la
 *  respuesta servía «Sua avo se chama José.» — posesivo femenino para
 *  el abuelo, contra la propia ficha («avô»), que la app sí conoce.
 *  El género sale ahora del registro SERVIDO: si su parentesco, en su
 *  grafía exacta, pertenece a un solo grupo, manda la forma canónica
 *  pt de ese grupo. Si la grafía es ambigua entre grupos («avo»
 *  plegado, «cousin», «friend») o no hay registro, manda el token
 *  preguntado: ese es el suelo declarado por la tanda B9. */
function ptServingRel(servedRel: string | undefined, askedRel: string): string {
  if (servedRel) {
    const low = servedRel.trim().toLowerCase();
    let hit = -1;
    let hits = 0;
    REL_GROUPS.forEach((g, i) => {
      if (g.includes(low)) {
        hit = i;
        hits += 1;
      }
    });
    if (hits === 1 && REL_PT_CANON[hit]) return REL_PT_CANON[hit]!;
  }
  return askedRel;
}

const BIRTHDAY_RE = /cumplea[ñn]os|aniversario|birthday|aniversário/i;

/** La cláusula que trae un nombre dentro de un hecho, por lengua del
 *  hecho (B8): «se llama» (es), «se chama» (pt), «name is» /
 *  «is called» (en). ADV-F-C1 (adversaria de formas): dos redacciones
 *  pt comunes quedaban fuera — el reflexivo «chama-se» («a minha mãe
 *  chama-se Maria») y el marco «o nome d… é» («o nome do meu pai é
 *  João») — y la app decía «no me lo has contado» teniéndolo. La
 *  alternativa del marco exige la cópula «é» como palabra suelta
 *  (miradas con \p{L}: \b no ve las letras acentuadas).
 *  ADV-F2-C1 (adversaria de formas II): el marco solo existía en pt —
 *  «el nombre de mi padre es Juan» y «the name of my dad is John»
 *  daban notKnown con el dato presente, el desenlace exacto de B8 en
 *  las otras dos lenguas. Las alternativas es/en espejan la pt: el
 *  marco al inicio del hecho y su cópula («es» / «is») como palabra
 *  suelta, para que ni «esposa» ni «sister» la falsifiquen. */
const NAME_CLAUSE_RE = /se llama|se chama|chama-se|name is|is called|^o nome\b[^.!?]*?(?<![\p{L}])é(?![\p{L}])|^el nombre\b[^.!?]*?(?<![\p{L}])es(?![\p{L}])|^the name\b[^.!?]*?(?<![\p{L}])is(?![\p{L}])/iu;

/** F-PC57 (serie de curas, tanda M): ¿nombra el hecho a la
 *  persona? El casa es el que la propia pieza ya usa para
 *  `personName` en `birthdayServingSlice`: los tokens del
 *  nombre, plegados, como tokens consecutivos y enteros
 *  del hecho. La subcadena que esto sustituye casaba «Ana»
 *  dentro de «Anabel» y de «Mariana», «Juan» en «Juana» y
 *  «Luis» en «Luisa», y el orden de los hechos decidía
 *  entre personas distintas (FPC55-61-CURA-PREP §2.3). */
function factNamesPerson(content: string, personName: string): boolean {
  const tokens = factTokens(content);
  const nameWords = factTokens(personName).map((t) => fold(t.text));
  if (!nameWords.length) return false;
  for (let i = 0; i + nameWords.length <= tokens.length; i++) {
    let matches = true;
    for (let j = 0; j < nameWords.length; j++) {
      if (fold(tokens[i + j]!.text) !== nameWords[j]) {
        matches = false;
        break;
      }
    }
    if (matches) return true;
  }
  return false;
}


/** Hecho de cumpleaños de una persona (por nombre o parentesco) o propio. */
function findBirthdayFact(
  mem: MemoryQueryData,
  opts: { personName?: string; rel?: string; self?: boolean }
): string | null {
  const candidates = mem.facts.filter((f) => BIRTHDAY_RE.test(f.content));
  if (opts.self) {
    // Auditoría de la 0.1.70 (punto 5a): la frase propia explícita
    // manda; si ningún hecho la trae, vale el pronombre posesivo
    // («…y el mío es el 3 de mayo», «…and mine is May 3», «…e o meu
    // é dia 3 de maio») solo cuando su propia cláusula trae fecha
    // (selfBirthdaySpans).
    return (
      candidates.find((f) => SELF_BDAY_PHRASE_RE.test(f.content))?.content ??
      candidates.find((f) => selfBirthdaySpans(f.content).length > 0)?.content ??
      null
    );
  }
  if (opts.personName) {
    const hit = candidates.find((f) => factNamesPerson(f.content, opts.personName!));
    if (hit) return hit.content;
  }
  if (opts.rel) {
    const rel = opts.rel;
    // ADV-F2-C3 (adversaria de formas II): este buscador carecía de la
    // disciplina de findPersonByRel — buscaba solo por coincidencia
    // PLEGADA y, con solo el abuelo guardado, servía su fecha como
    // cumpleaños de la abuela (la colisión de B9 viva aquí). La misma
    // cura en dos pasadas: EXACTA primero (la grafía acentuada manda:
    // avô ≠ avó) y plegada después con la guardia del par — si
    // pregunta y hecho traen las dos formas acentuadas y no son la
    // misma, no hay match y el desenlace es el honesto.
    const rawWords = (c: string) => c.toLowerCase().split(/[^a-záéíóúàâêôãõçñü0-9-]+/);
    const exact = candidates.find((f) => rawWords(f.content).some((w) => w && exactSameRel(w, rel)));
    if (exact) return exact.content;
    const relLow = rel.trim().toLowerCase();
    const hit = candidates.find((f) =>
      rawWords(f.content).some((w) => {
        if (!w) return false;
        const wLow = w.trim().toLowerCase();
        if ((relLow === "avô" || relLow === "avó") && (wLow === "avô" || wLow === "avó") && wLow !== relLow) {
          return false;
        }
        return sameRel(w, rel);
      })
    );
    if (hit) return hit.content;
  }
  // Las notas de la ficha de la persona también pueden traer la frase.
  if (opts.personName) {
    const p = mem.people.find((x) => x.name === opts.personName);
    if (p?.notes && BIRTHDAY_RE.test(p.notes)) return p.notes;
  }
  return null;
}

/** Conjunciones que parten un hecho en cláusulas: la de cada lengua,
 *  como token suelto. La coma NO parte: «el cumpleaños de mi abuela,
 *  que vive en Tucson, es el 15 de marzo» es una sola cláusula con
 *  incisos, y partirla dejaría el ancla sin su fecha. */
const CLAUSE_CONJUNCTIONS = new Set(["e", "y", "and"]);

interface FactToken {
  text: string;
  start: number;
  end: number;
}

/** Tokens de un hecho con su posición: palabras (letras/dígitos, con
 *  el guion interno de «brother-in-law»), como los corta la pasada de
 *  findBirthdayFact. */
function factTokens(text: string): FactToken[] {
  const out: FactToken[] = [];
  const re = /[\p{L}0-9]+(?:-[\p{L}0-9]+)*/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    out.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return out;
}

/** ADV-F3-C1 (adversaria de formas III): el hecho ÚNICO que guarda
 *  DOS cumpleaños («o aniversário do meu avô é 20 de junho e o da
 *  minha avó é 15 de março») servía la fecha de la PRIMERA cláusula
 *  a la segunda persona, con la etiqueta mezclada — la selección del
 *  hecho es correcta (trae los dos datos), pero la extracción se
 *  ataba al hecho entero: extractDateISO sacaba su primera fecha y
 *  el «who» pt su primera palabra que casaba en plegado. La cura
 *  ata la extracción al SEGMENTO servido: la cláusula —entre
 *  conjunciones o frases (ADV-F4-C1)— que contiene la palabra que casó (el nombre de la
 *  ficha o el parentesco, localizado con la misma disciplina de dos
 *  pasadas de findBirthdayFact: exacta, luego plegada con la guardia
 *  avô/avó). Devuelve también esa palabra tal como está escrita,
 *  para que el posesivo pt salga del segmento servido. Sin ancla
 *  localizada (el hecho vino de las notas, sin nombre ni parentesco
 *  escritos), null: manda el hecho entero, como hasta hoy. Si el
 *  segmento no trae fecha, birthdayAnswer cita ESE segmento — nunca
 *  afirma la fecha de la otra cláusula.
 *
 *  ADV-PC1-C1 (adversaria de PC-1): el ancla puede ocurrir más
 *  de una vez — la persona preguntada mencionada antes, sin
 *  fecha, en un inciso o apositivo dentro de la cláusula de
 *  otro («…, el esposo de mi abuela, …») o en una cláusula
 *  previa por comas — y la primera mención capturaba el asiento:
 *  commaSubSlice recibía un tramo sin fecha y el cruce de PC-1
 *  sobrevivía entero. Se recogen TODAS las ocurrencias con la
 *  misma disciplina de dos pasadas y manda la primera cuyo
 *  subtramo de comas trae su fecha (pickAnchorSpan); si ninguna
 *  la trae, la primera, como hasta hoy. */
function birthdayServingSlice(
  fact: string,
  opts: { personName?: string; rel?: string }
): { slice: string; word: string | null } | null {
  const tokens = factTokens(fact);
  let spans: { from: number; to: number }[] = [];
  let relIdxs: number[] = [];
  if (opts.personName) {
    const nameWords = factTokens(opts.personName).map((t) => fold(t.text));
    if (nameWords.length) {
      for (let i = 0; i + nameWords.length <= tokens.length; i++) {
        let matches = true;
        for (let j = 0; j < nameWords.length; j++) {
          if (fold(tokens[i + j]!.text) !== nameWords[j]) {
            matches = false;
            break;
          }
        }
        if (matches) {
          spans.push({ from: tokens[i]!.start, to: tokens[i + nameWords.length - 1]!.end });
        }
      }
    }
  }
  if (!spans.length && opts.rel) {
    const rel = opts.rel;
    relIdxs = tokens.flatMap((tk, i) => (exactSameRel(tk.text, rel) ? [i] : []));
    if (!relIdxs.length) {
      const relLow = rel.trim().toLowerCase();
      relIdxs = tokens.flatMap((tk, i) => {
        const wLow = tk.text.trim().toLowerCase();
        if ((relLow === "avô" || relLow === "avó") && (wLow === "avô" || wLow === "avó") && wLow !== relLow) {
          return [];
        }
        return sameRel(tk.text, rel) ? [i] : [];
      });
    }
    spans = relIdxs.map((i) => ({ from: tokens[i]!.start, to: tokens[i]!.end }));
  }
  if (!spans.length) return null;
  // ADV-PC1-C1: con más de una ocurrencia, manda la primera cuyo
  // subtramo de comas trae su fecha; si ninguna, la primera.
  const chosen = pickAnchorSpan(fact, tokens, spans);
  const word = relIdxs.length ? tokens[relIdxs[chosen]!]!.text : null;
  const slice = clauseSlice(fact, tokens, spans[chosen]!.from, spans[chosen]!.to);
  return slice ? { slice, word } : null;
}

/** F-PC56 rama 1 (serie de curas, tanda M): la extracción
 *  de nombre de la rama 1, espejo de las cláusulas del
 *  selector (ADV-F-C1, ADV-F2-C1 y ADV-F2-C2, sin cambiar
 *  ni una letra): el verbo de nombre con su captura
 *  guardada contra la conjunción suelta, y los marcos
 *  «o nome / el nombre / the name» con su cópula. */
const NAME_VERB_EXTRACT_RE =
  /(?:se llama|se chama|chama-se|name is|is called)\s+([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][\p{L}]+(?: (?!(?:e|y|and)(?![\p{L}]))[\p{L}]+)?)/iu;
const NAME_FRAME_EXTRACT_RES: RegExp[] = [
  /^o nome\b[^.!?]*?(?<![\p{L}])é\s+([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][\p{L}]+(?: (?!(?:e|y|and)(?![\p{L}]))[\p{L}]+)?)/iu,
  /^el nombre\b[^.!?]*?(?<![\p{L}])es\s+([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][\p{L}]+(?: (?!(?:e|y|and)(?![\p{L}]))[\p{L}]+)?)/iu,
  /^the name\b[^.!?]*?(?<![\p{L}])is\s+([A-ZÁÉÍÓÚÑÜÀÂÊÔÃÕÇ][\p{L}]+(?: (?!(?:e|y|and)(?![\p{L}]))[\p{L}]+)?)/iu,
];

/** F-PC56 rama 1 (serie de curas, tanda M): el nombre que
 *  el hecho guarda PARA el parentesco preguntado, con la
 *  disciplina de segmento de su hermana
 *  `birthdayServingSlice` (FPC55-61-CURA-PREP §2.2). La
 *  rama servía la primera cláusula de nombre del hecho
 *  entero: en el hecho combinado, papá recibía el nombre
 *  de mamá. Aquí se localizan las ocurrencias del token
 *  de parentesco con la disciplina de dos pasadas de la
 *  hermana (exacta, luego plegada con la guardia
 *  avô/avó), se toma la cláusula de cada ocurrencia y
 *  dentro de ella se busca el nombre que esa cláusula le
 *  ata: los marcos sobre la cláusula como sobre un
 *  inicio, y el verbo de nombre desde el ancla. El
 *  primer segmento que rinde nombre manda; si ninguno
 *  rinde, null y la rama decide el desenlace honesto.
 *  Devuelve también la palabra de parentesco tal como
 *  está escrita en el hecho, para el posesivo pt. */
function nameServingSlice(
  fact: string,
  rel: string
): { name: string; word: string } | null {
  const tokens = factTokens(fact);
  let idxs = tokens.flatMap((tk, i) => (exactSameRel(tk.text, rel) ? [i] : []));
  if (!idxs.length) {
    const relLow = rel.trim().toLowerCase();
    idxs = tokens.flatMap((tk, i) => {
      const wLow = tk.text.trim().toLowerCase();
      if ((relLow === "avô" || relLow === "avó") && (wLow === "avô" || wLow === "avó") && wLow !== relLow) {
        return [];
      }
      return sameRel(tk.text, rel) ? [i] : [];
    });
  }
  for (const i of idxs) {
    const tk = tokens[i]!;
    const clause = clauseSlice(fact, tokens, tk.start, tk.end);
    for (const re of NAME_FRAME_EXTRACT_RES) {
      const m = re.exec(clause);
      if (m) return { name: m[1]!, word: tk.text };
    }
    const { end } = clauseBounds(fact, tokens, tk.start, tk.end);
    const m = NAME_VERB_EXTRACT_RE.exec(fact.slice(tk.start, end));
    if (m) return { name: m[1]!, word: tk.text };
  }
  return null;
}

/** Títulos y abreviaturas cuya punto NO cierra frase dentro de un
 *  hecho («el Dr. Pérez», «p. ej.»): si cortaran, el segmento del
 *  ancla perdería su fecha y la respuesta degradaría a cita. */
const SENTENCE_ABBREVS = new Set(["dr", "dra", "sr", "sra", "srta", "mr", "mrs", "ms", "st", "ej"]);

/** ADV-F4-C1 (adversaria de formas IV · MEDIA-BAJA): cortes de
 *  FRASE en el texto crudo — punto y punto y coma — como posiciones
 *  {start, after} (el segmento anterior acaba en start, sin la
 *  puntuación; el siguiente empieza en after). La segmentación de
 *  ADV-F3-C1 solo cortaba en conjunciones y el hecho combinado
 *  partido por punto reproducía el defecto entero: dos frases en
 *  un solo hecho («…es el 20 de junio. El de mi abuela es el 15 de
 *  marzo.») es una forma tan real de guardar los dos datos como
 *  la de la conjunción. Guardas del punto, medidas una a una:
 *  decimal («3.5»: dígito a ambos lados) no corta; la palabra
 *  previa de una sola letra (iniciales, «p.») no corta; la palabra
 *  previa en SENTENCE_ABBREVS («Dr.», «ej.») no corta. Una corrida
 *  de puntos (elipsis) cuenta como un solo corte tras la corrida.
 *  Un corte falso solo puede ENCOGER el segmento del ancla — el
 *  desenlace peor es la cita honesta, nunca la fecha ajena.
 *
 *  Cobertura medida de la adversaria de formas V (ataque 4): «!»
 *  y «?» cierran frase con el mismo daño tras ellos — el hecho
 *  partido por «!» («…es el 20 de junio! El de mi abuela…»)
 *  reproducía el cruce entero, en el asiento propio con la fecha
 *  ajena afirmada como cumpleaños del usuario. «!» es forma real
 *  de dictado con énfasis; «?» dentro de un hecho guardado es
 *  forma rara (una pregunta guardada como hecho). Una corrida de
 *  signos («?!», «!!») es un solo corte tras la corrida. Guarda
 *  del inciso, de la misma familia que las del punto: el signo
 *  seguido de coma es inciso entre signos («¿sabes?», «¡claro!»)
 *  dentro de la cláusula — la coma-inciso de siempre — y no
 *  corta, así el hecho con pregunta legítima entre paréntesis
 *  sigue sirviendo la fecha de su cláusula por plantilla; sin la
 *  coma, un corte de más solo encoge el segmento (cita honesta),
 *  nunca afirma la fecha ajena.
 *
 *  ADV-F6-C1 (adversaria de formas VI · MEDIA-BAJA): la guarda
 *  del inciso apagaba también el separador de frase real con la
 *  coma PEGADA al signo y sin conjunción tras ella («…es el 20
 *  de junio!, el de mi abuela es el 15 de marzo»): dictado que
 *  dicta la coma tras exclamar, o escritura en lista — y tras
 *  esa forma el cruce entero volvía, en los dos asientos y las
 *  tres lenguas. La guarda exige ahora la FORMA del inciso: el
 *  tramo de cláusula que el signo cerraría (desde el último
 *  corte de frase o la última conjunción) NO trae fecha ya
 *  servida — en el inciso la fecha de la cláusula va siempre
 *  DESPUÉS del signo («¿sabes?, es el 15 de marzo», «you know?,
 *  is March 15»), y en el separador la cláusula ya está completa
 *  con su fecha. La alternativa del signo de apertura en la
 *  cláusula se midió y se descartó como discriminador: la «¡»
 *  que abre la frase exclamativa misma («¡El cumpleaños de mi
 *  abuelo es el 20 de junio!, el de mi abuela…») la cumple sin
 *  ser inciso, y todo inciso medido queda cubierto por la
 *  ausencia de fecha. La propiedad de seguridad manda igual: un
 *  corte de más solo encoge el segmento (cita honesta). */
/** ADV-F6-C1: ¿el tramo de cláusula que un signo en `pos`
 *  cerraría ya trae fecha servida? El tramo va desde la última
 *  frontera aceptada (corte de frase ya asentado o conjunción
 *  suelta) hasta el signo. Con fecha, la cláusula está completa
 *  y el signo es separador aunque lleve la coma pegada; sin
 *  fecha, es la forma del inciso (su fecha va después del signo)
 *  y la guarda lo protege. La presencia se mide con el mismo
 *  extractor que sirve la fecha (extractDateISO cubre las tres
 *  lenguas y la forma numérica sin depender del idioma). */
function clauseServesDateBefore(
  fact: string,
  pos: number,
  breaks: { after: number }[]
): boolean {
  let start = 0;
  for (const b of breaks) if (b.after <= pos) start = Math.max(start, b.after);
  for (const tk of factTokens(fact)) {
    if (tk.end <= pos && CLAUSE_CONJUNCTIONS.has(tk.text.toLowerCase())) {
      start = Math.max(start, tk.end);
    }
  }
  return extractDateISO(fact.slice(start, pos)) !== null;
}

function sentenceBreaks(fact: string): { start: number; after: number }[] {
  const out: { start: number; after: number }[] = [];
  for (let i = 0; i < fact.length; i++) {
    const ch = fact[i]!;
    if (ch === ";") {
      out.push({ start: i, after: i + 1 });
      continue;
    }
    if (ch === "!" || ch === "?") {
      let j = i;
      while (fact[j + 1] === "!" || fact[j + 1] === "?") j++;
      // La coma tras el signo solo apaga el corte si el tramo que
      // el signo cerraría tiene la forma del inciso: sin fecha ya
      // servida (ADV-F6-C1). Con la cláusula completa, corta.
      if (fact[j + 1] !== "," || clauseServesDateBefore(fact, i, out)) {
        out.push({ start: i, after: j + 1 });
      }
      i = j;
      continue;
    }
    if (ch !== ".") continue;
    let j = i;
    while (fact[j + 1] === ".") j++;
    const after = j + 1;
    let k = i;
    while (k > 0 && /[\p{L}]/u.test(fact[k - 1]!)) k--;
    const prevWord = fact.slice(k, i).toLowerCase();
    const prevChar = fact[i - 1];
    const nextChar = fact[after];
    const decimal =
      j === i && prevChar !== undefined && /\d/.test(prevChar) && nextChar !== undefined && /\d/.test(nextChar);
    if (!decimal && prevWord.length !== 1 && !SENTENCE_ABBREVS.has(prevWord)) {
      out.push({ start: i, after });
    }
    i = j;
  }
  return out;
}

/** PC-1 (pre-censo de la puerta de barrido, 2026-11-02): dentro
 *  del segmento que clauseSlice ya delimitó (conjunciones y
 *  cortes de frase), la COMA sigue sin partir cláusulas — el
 *  inciso es su oficio asentado (suelo de ADV-F3-C1: «…, que
 *  vive en Tucson, …» no deja el ancla sin fecha) — pero el
 *  hecho combinado unido SOLO por comas («El cumpleaños de mi
 *  abuelo es el 20 de junio, el de mi abuela es el 15 de
 *  marzo») dejaba el segmento en el tramo entero y la
 *  extracción servía la fecha de la PRIMERA cláusula con fecha
 *  a cualquier asiento, afirmada por plantilla. La cura no
 *  parte nada: si el subtramo de comas que contiene el ancla
 *  trae SU fecha, se sirve ese subtramo — la fecha dentro del
 *  tramo de comas de la persona es la suya, esté donde esté la
 *  cláusula —; si no la trae (inciso, título, paréntesis), null
 *  y manda el segmento entero como hasta hoy, y con él sus
 *  desenlaces asentados: el inciso sirve la fecha tras sus
 *  comas y la frontera F-1 (primera cláusula SIN fecha cerrada
 *  por signo con coma pegada) sigue sirviendo la fecha de la
 *  segunda, porque su subtramo tampoco trae fecha y distinguir
 *  ese caso es el aparato diferido que su tanda nombró. La
 *  presencia se mide con el mismo extractor que sirve la
 *  fecha, como en clauseServesDateBefore. La coma entre
 *  dígitos («3,5») no es frontera ni aquí: es la guarda
 *  decimal de la familia del punto. Un subtramo de más solo
 *  puede ENCOGER lo servido hacia la cláusula del ancla —
 *  nunca trae la fecha de otra cláusula. */
/** Los subtramos de comas dentro del segmento [start, end) y el
 *  que contiene el tramo [from, to): la troceada cruda de
 *  commaSubSlice, sin su juicio de fecha. Sin comas en el
 *  segmento (la de entre dígitos no cuenta), null: hay un solo
 *  tramo posible y es el segmento entero. */
function commaSubRange(
  fact: string,
  start: number,
  end: number,
  from: number,
  to: number
): { s: number; e: number } | null {
  const ranges: { s: number; e: number }[] = [];
  let prev = start;
  for (let i = start + 1; i < end; i++) {
    if (fact[i] !== ",") continue;
    const before = fact[i - 1];
    const afterCh = fact[i + 1];
    if (before !== undefined && afterCh !== undefined && /\d/.test(before) && /\d/.test(afterCh)) {
      continue;
    }
    ranges.push({ s: prev, e: i });
    prev = i + 1;
  }
  if (!ranges.length) return null;
  ranges.push({ s: prev, e: end });
  return ranges.find((r) => from >= r.s && to <= r.e) ?? null;
}

function commaSubSlice(
  fact: string,
  start: number,
  end: number,
  from: number,
  to: number
): string | null {
  const mine = commaSubRange(fact, start, end, from, to);
  if (!mine) return null;
  const text = fact.slice(mine.s, mine.e);
  if (extractDateISO(text) === null) return null;
  return text.replace(/^[\s,;]+/, "").replace(/(?<![\s,;])[\s,;]+$/, "");
}

/** La cláusula de un hecho que contiene el tramo [from, to): desde
 *  la frontera anterior hasta la siguiente, donde frontera es la
 *  conjunción suelta de tokens o el corte de frase del texto crudo
 *  (ADV-F4-C1). Un corte de frase solo cuenta si separa dos tramos
 *  con contenido: el punto final del hecho no es frontera y el
 *  segmento servido queda byte a byte como antes de esta tanda. */
/** Las fronteras del segmento de un tramo [from, to): la
 *  delimitación asentada de clauseSlice (conjunciones sueltas y
 *  cortes de frase con contenido a ambos lados), sin el juicio
 *  de comas. */
function clauseBounds(
  fact: string,
  tokens: FactToken[],
  from: number,
  to: number
): { start: number; end: number } {
  let start = 0;
  let end = fact.length;
  for (const tk of tokens) {
    if (tk.end <= from && CLAUSE_CONJUNCTIONS.has(tk.text.toLowerCase())) start = Math.max(start, tk.end);
    if (tk.start >= to && CLAUSE_CONJUNCTIONS.has(tk.text.toLowerCase())) end = Math.min(end, tk.start);
  }
  for (const b of sentenceBreaks(fact)) {
    const hasBefore = tokens.some((tk) => tk.start < b.start);
    const hasAfter = tokens.some((tk) => tk.start >= b.after);
    if (!hasBefore || !hasAfter) continue;
    if (b.after <= from) start = Math.max(start, b.after);
    if (b.start >= to) end = Math.min(end, b.start);
  }
  return { start, end };
}

function clauseSlice(fact: string, tokens: FactToken[], from: number, to: number): string {
  const { start, end } = clauseBounds(fact, tokens, from, to);
  // PC-1: dentro del segmento, el subtramo de comas del ancla
  // manda si trae su fecha; si no, el segmento entero, como
  // hasta hoy (ver commaSubSlice).
  return commaSubSlice(fact, start, end, from, to) ?? fact.slice(start, end).replace(/^[\s,;]+/, "").replace(/(?<![\s,;])[\s,;]+$/, "");
}

/** ADV-PC1-C1 (adversaria de PC-1): ¿la cláusula propia de
 *  ESTA ocurrencia del ancla trae fecha extraíble? Su tramo es
 *  el subtramo de comas que la contiene si su segmento va
 *  troceado por comas, y su segmento entero si no (la cláusula
 *  tras la conjunción de la forma mixta: «…, el cumpleaños de
 *  mi abuelo es el 20 de junio y el de mi abuela es el 15 de
 *  marzo»). La vara es la de siempre: extractDateISO, el mismo
 *  extractor que sirve la fecha, como en commaSubSlice y en
 *  clauseServesDateBefore. */
function anchorSpanHasDate(
  fact: string,
  tokens: FactToken[],
  from: number,
  to: number
): boolean {
  const { start, end } = clauseBounds(fact, tokens, from, to);
  const mine = commaSubRange(fact, start, end, from, to);
  const text = mine ? fact.slice(mine.s, mine.e) : fact.slice(start, end);
  return extractDateISO(text) !== null;
}

/** ADV-PC1-C1: la condición de captura de la PRIMERA mención —
 *  su segmento va unido por comas y su propio subtramo de comas
 *  no trae fecha, así que commaSubSlice devuelve null y el
 *  segmento entero (con la fecha de otro) es lo que se sirve.
 *  Sin comas en su segmento no hay captura de esta familia: la
 *  mención previa separada por conjunción o por punto degrada
 *  a la cita honesta de su segmento, y esa cita no se toca. */
function anchorCommaCaptured(
  fact: string,
  tokens: FactToken[],
  from: number,
  to: number
): boolean {
  const { start, end } = clauseBounds(fact, tokens, from, to);
  const mine = commaSubRange(fact, start, end, from, to);
  if (!mine) return false;
  return extractDateISO(fact.slice(mine.s, mine.e)) === null;
}

/** ADV-PC1-C1: qué ocurrencia del ancla manda. Si la primera
 *  mención no está capturada por las comas, la primera, byte a
 *  byte como hasta hoy — la selección no se mueve fuera de la
 *  superficie del cargo. Si lo está (el apositivo o el inciso
 *  dentro de la cláusula de otro, la cláusula previa por
 *  comas), manda la primera ocurrencia posterior cuya cláusula
 *  propia trae su fecha: esa es la que clauseSlice debe
 *  recibir, porque es la única a la que puede servir su tramo.
 *  Si ninguna la trae, la primera, como hasta hoy. La frontera
 *  F-1 no vive aquí: su forma es de una sola ocurrencia, o su
 *  cláusula preguntada no trae fecha en ningún tramo
 *  (condición asentada), así que ninguna ocurrencia supera el
 *  juicio y su desenlace queda intacto; y los residuos
 *  R-A…R-D son de una sola ocurrencia o de cláusula sin tramo
 *  con fecha, así que tampoco se mueven. */
function pickAnchorSpan(
  fact: string,
  tokens: FactToken[],
  spans: { from: number; to: number }[]
): number {
  if (spans.length < 2) return 0;
  if (!anchorCommaCaptured(fact, tokens, spans[0]!.from, spans[0]!.to)) return 0;
  for (let k = 1; k < spans.length; k++) {
    if (anchorSpanHasDate(fact, tokens, spans[k]!.from, spans[k]!.to)) return k;
  }
  return 0;
}

/** ADV-F3-C1, asiento propio (medido al ejecutar esta tanda, en las
 *  tres lenguas): la selección de la rama SELF casa el hecho
 *  combinado por «mi cumplea» esté donde esté, y la extracción
 *  sacaba la primera fecha — con el cumpleaños de la abuela primero
 *  en el hecho, «¿cuándo es mi cumpleaños?» servía el 15 de marzo
 *  como propio. Mismo remedio: la cláusula que contiene la frase de
 *  primera persona que casó en la selección (la misma regex). */
const SELF_BDAY_PHRASE_RE = /mi cumplea|my birthday|meu anivers/i;

/** Auditoría de la 0.1.70 (punto 5a): el pronombre posesivo que
 *  ocupa el lugar de la frase propia en un hecho combinado: «el mío»
 *  (es), «mine» (en), «o meu» (pt, solo sin sustantivo detrás: ante
 *  cópula, «dia», «em», «cai», «fica» o puntuación, para que «o meu
 *  pai» no cuente). Es más débil que la frase explícita, así que solo
 *  vale cuando la cláusula propia de esa ocurrencia trae fecha
 *  extraíble: «…el mío no lo sé» o «…older than mine» no sirven nada
 *  como propio, y la fecha de otra persona nunca se sirve por él. */
const SELF_BDAY_PRONOUN_RE =
  /(?<![\p{L}])(?:el m[ií]o|mine|o meu(?=\s+(?:é|dia|em|cai|fica)(?![\p{L}])|\s*[,.;!?]|\s*$))(?![\p{L}])/iu;

function spansOf(fact: string, re: RegExp): { from: number; to: number }[] {
  const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
  const spans: { from: number; to: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = g.exec(fact)) !== null) {
    spans.push({ from: m.index, to: m.index + m[0].length });
    if (m[0].length === 0) g.lastIndex++;
  }
  return spans;
}

/** Las ocurrencias de primera persona del hecho: las de la frase
 *  explícita si las hay (como hasta hoy); si no, las del pronombre
 *  posesivo cuya cláusula propia trae fecha. */
function selfBirthdaySpans(fact: string): { from: number; to: number }[] {
  const explicit = spansOf(fact, SELF_BDAY_PHRASE_RE);
  if (explicit.length) return explicit;
  const pron = spansOf(fact, SELF_BDAY_PRONOUN_RE);
  if (!pron.length) return [];
  const tokens = factTokens(fact);
  return pron.filter((sp) => extractDateISO(clauseSlice(fact, tokens, sp.from, sp.to)) !== null);
}

function birthdaySelfSlice(fact: string): string | null {
  // ADV-PC1-C1: la frase propia puede ocurrir más de una vez;
  // entre sus ocurrencias manda la misma selección del asiento
  // persona (pickAnchorSpan): la primera cuyo subtramo de comas
  // trae su fecha, y si ninguna, la primera, como hasta hoy.
  const spans = selfBirthdaySpans(fact);
  if (!spans.length) return null;
  const tokens = factTokens(fact);
  const chosen = spans[pickAnchorSpan(fact, tokens, spans)]!;
  const slice = clauseSlice(fact, tokens, chosen.from, chosen.to);
  return slice || null;
}

/** Días hasta la próxima vez que llega ese día y mes (0 = hoy). */
function birthdayCountdown(iso: string, who: string | null, lang: MemoryQueryLang, now: Date = new Date()): string {
  const d = new Date(iso);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(today.getFullYear(), d.getMonth(), d.getDate());
  // El 29 de febrero en un año que no lo tiene: el próximo que sí.
  for (let y = today.getFullYear(); (next.getMonth() !== d.getMonth() || next < today) && y <= today.getFullYear() + 8; y++) {
    next = new Date(y + 1, d.getMonth(), d.getDate());
    if (next.getMonth() === d.getMonth() && next >= today) break;
  }
  if (next < today) next = new Date(today.getFullYear() + 1, d.getMonth(), d.getDate());
  const days = Math.round((next.getTime() - today.getTime()) / 86_400_000);
  const day = formatDay(next, lang);
  const whose =
    lang === "en"
      ? who
        ? `${who}'s birthday`
        : "your birthday"
      : lang === "pt"
        ? who
          ? `o aniversário de ${who}`
          : "o seu aniversário"
        : who
          ? `el cumpleaños de ${who}`
          : "tu cumpleaños";
  if (days === 0) return lang === "en" ? `It's today: ${whose}, ${day}.` : lang === "pt" ? `É hoje: ${whose}, ${day}.` : `Es hoy: ${whose}, ${day}.`;
  if (lang === "en") return `${days} day${days === 1 ? "" : "s"} until ${whose} (${day}).`;
  if (lang === "pt") return `Falta${days === 1 ? "" : "m"} ${days} dia${days === 1 ? "" : "s"} para ${whose} (${day}).`;
  return `Falta${days === 1 ? "" : "n"} ${days} día${days === 1 ? "" : "s"} para ${whose} (${day}).`;
}

/** El recuerdo dicho a quien lo contó («Vives en Valencia»); si no se puede decir bien, se cita. */
function factAnswer(fact: string, lang: MemoryQueryLang): string {
  return toSecondPerson(fact, lang) ?? msg("factQuote", lang, { fact });
}

function birthdayAnswer(fact: string, who: string | null, lang: MemoryQueryLang): string {
  const iso = extractDateISO(fact, lang);
  if (iso) {
    const day = onDay(new Date(iso), lang);
    return who
      ? msg("birthday", lang, { who, day })
      : msg("yourBirthday", lang, { day });
  }
  // Sin fecha no hay respuesta: se cita lo guardado, sin decirlo como si lo fuera.
  return msg("factQuote", lang, { fact });
}

const STOPWORDS = new Set([
  "como", "cual", "cuales", "cuando", "donde", "que", "qué", "cuál", "cómo", "cuándo", "dónde",
  "tengo", "tiene", "sabes", "sabe", "llama", "llamo", "nombre", "name", "what", "when", "where",
  "which", "whats", "about", "qual", "quando", "onde", "chama", "chamo", "mein", "meu", "minha",
  "mine", "your", "yours", "sobre", "contado", "cuentame", "have", "does",
  // 0.1.75: el verbo «ser/estar» de la pregunta no es un término: «¿a qué
  // soy alérgico?» no encontraba «I'm allergic to peanuts» porque «soy»
  // no estaba en el hecho inglés (ni «sou» en el español).
  "soy", "sou", "estoy", "estou",
  // «favorito/favorite» NO son stopwords: son justo lo que se pregunta
  // («¿cuál es mi color favorito?»); con ellas en la lista la búsqueda
  // se quedaba sin términos (batería trilingüe 0.1.20).
]);

export interface MemoryFactScore {
  /** El hecho con mayor puntuación (su texto), o null si ninguno puntúa. */
  fact: string | null;
  /** Cuántos términos de contenido de la pregunta aparecen en el hecho. */
  score: number;
  /** Cuántos términos de contenido trae la pregunta. */
  tokenCount: number;
}

/**
 * Búsqueda genérica por palabras en los hechos guardados, con la
 * puntuación a la vista. Es la ÚNICA fuente de puntuación: la usa la
 * rama genérica de answerMemoryQuery para elegir el hecho a citar y
 * la sonda de la puerta (memoryGateHit) para decidir si la pregunta
 * entra al loop — puerta y respuesta nunca discrepan (0.1.23).
 */
export function scoreMemoryFacts(mem: MemoryQueryData, question: string): MemoryFactScore {
  // Pieza 4 (resto de ADV-M1): la pregunta se des-fusiona antes de
  // puntuar («mima» → «mi mamá»), como ya hacía la vía de respuesta.
  // Esta función es la ÚNICA fuente de puntuación (puerta, respuesta y
  // testigo de ADV2): sin el plegado aquí, la sonda de la puerta no ve
  // el término «mamá» y la forma fusionada no entra pese a tener el
  // hecho guardado. Idempotente sobre texto ya des-fusionado.
  // I-04: los términos se deduplican. Un término repetido en la
  // pregunta («¿y el perro? ¿qué perro?») sumaba una vez por
  // aparición y contaba doble en tokenCount, así que una sola
  // palabra real pasaba las dos puertas (score >= 2, o score == 1
  // con «un único término») como si fueran dos distintas.
  const tokens = [...new Set(
    fold(unfuseMi(question))
      .split(/[^a-z0-9]+/)
      // >= 3: «car» y «cor» son términos de búsqueda reales en EN/PT.
      .filter((w) => w.length >= 3 && !STOPWORDS.has(w)),
  )];
  let best: { content: string; score: number } | null = null;
  for (const f of mem.facts) {
    const fc = fold(f.content);
    const score = tokens.reduce((n, t) => n + (mentionsTerm(fc, t) ? 1 : 0), 0);
    if (score > 0 && (!best || score > best.score)) best = { content: f.content, score };
  }
  return { fact: best?.content ?? null, score: best?.score ?? 0, tokenCount: tokens.length };
}

/**
 * 0.1.23: ¿la pregunta genérica tiene un hit FUERTE en la memoria?
 * Umbral aprobado por el dueño: score >= 2, o score == 1 cuando la
 * pregunta trae un único término de contenido («¿dónde vivo?» →
 * [vivo]). Con varios términos, un solo término compartido NO basta:
 * es justo el solape típico de las preguntas sobre documentos («¿qué
 * dice mi documento sobre…?») y de la charla, que deben seguir su ruta.
 */
export function memoryGateHit(userText: string, mem: MemoryQueryData): boolean {
  const t = (userText ?? "").trim();
  if (!t || !mem.facts.length) return false;
  const { score, tokenCount } = scoreMemoryFacts(mem, t);
  return score >= 2 || (score === 1 && tokenCount === 1);
}

/**
 * Formas de CONSULTA de memoria (las mismas que responde
 * answerMemoryQuery abajo). Viven como constantes compartidas porque
 * la puerta del chat (classifyIntent) necesita reconocerlas SIN tener
 * la memoria cargada: si la pregunta no entra al loop, la respuesta
 * determinista nunca ocurre (evidencia física 0.1.21: «¿cómo se llama
 * mi mamá?» caía al conocimiento y citaba el Metro de Madrid).
 */
const REL_NAME_Q_RES: RegExp[] = [
  // B4 (barrido «revisa todo», clase 1): las formas clásicas ganan la
  // cola de cortesía que los patrones nuevos de G-M1-R1 ya traían —
  // el dictado con «por favor»/«please» es habla común en los tres
  // idiomas y caía a notKnown con la ficha guardada.
  /¿?c[oó]mo se llama mi ([a-záéíóúñü ]+?)(?:[,\s]+(?:por favor|porfa))?\??$/i,
  /what'?s my ([a-z -]+?)'?s name(?:[,\s]+please)?\??$/i,
  // 0.1.34 (barrido de paridad): «what is my mom's name» (sin contraer) y
  // «what is the name of my mom» caían al modelo sin memoria guardada.
  /what is my ([a-z -]+?)'?s name(?:[,\s]+please)?\??$/i,
  /what is the name of my ([a-z -]+?)(?:[,\s]+please)?\??$/i,
  // B5 (barrido «revisa todo», clase 1): la forma «called» de REL en.
  /what(?:'s| is) my ([a-z -]+?) called(?:[,\s]+please)?\??$/i,
  // Auditoría de la 0.1.70: el artículo masculino «o meu» faltaba
  // («como se chama o meu pai?» caía a «você ainda não me contou isso»
  // con el padre guardado); solo entraba «a minha» y «meu» sin artículo.
  /como se chama (?:[ao] )?(?:minha?|meu) ([a-záéíóúãõçô ]+?)(?:[,\s]+por favor)?\??$/i,
  // G-M1-R1 (post-0.1.69, cruce de Grok): la forma española «¿cuál es
  // el nombre de mi X?» y su espejo portugués no estaban — la inglesa
  // entró en el barrido de paridad de la 0.1.34 y estas no. Sin patrón,
  // la pregunta caía a la rama genérica (punto 5), que solo puntúa
  // hechos: con el nombre guardado SOLO como ficha de persona, la
  // respuesta era «no me lo has contado» teniéndolo. Con el patrón, la
  // forma entra en la rama 1, donde la ficha se sirve por
  // findPersonByRel con la misma respuesta que da el hecho — el
  // asiento equivalente que la ficha 12 de la estantería nombra.
  // scoreMemoryFacts NO se toca: es la única fuente de puntuación de
  // la puerta y del testigo de ADV2, y moverla movería otras rutas.
  // Cola de cortesía («…, por favor») como en las formas de hora y
  // fecha de intent.ts; el dictado sin acentos ni signos casa por las
  // clases (cu[aá]l, (?:é|e)) y la des-fusión previa (unfuseMi).
  /¿?cu[aá]l es el nombre de mi ([a-záéíóúñü ]+?)(?:[,\s]+(?:por favor|porfa))?\??$/i,
  /qual (?:é|e) o nome d[aeo] (?:minha?|meu) ([a-záéíóúãõçô ]+?)(?:[,\s]+por favor)?\??$/i,
  // Tablet emulada, 2026-12-22: tras «guarda a Ana como mi hermana», que la
  // guía enseña, «quién es mi hermana» se iba al modelo. Una o dos palabras:
  // lo que sigue es una persona, no otra pregunta.
  /^\s*¿?(?:y )?qui[eé]n es mi ([a-záéíóúñü]+(?: [a-záéíóúñü]+)?)(?:[,\s]+(?:por favor|porfa))?\??$/i,
  /^\s*(?:and )?who(?:['’]?s| is) my ([a-z-]+(?: [a-z-]+)?)(?:[,\s]+please)?\??$/i,
  /^\s*(?:e )?quem (?:é|e) (?:[ao] )?(?:minha?|meu) ([a-záéíóúãõçêô]+(?: [a-záéíóúãõçêô]+)?)(?:[,\s]+por favor)?\??$/i,
];
const SELF_NAME_Q_RES: RegExp[] = [
  /¿?c[oó]mo me llamo\??$/i,
  /what'?s my name\??$/i,
  /como (?:eu )?me chamo\??$/i,
  /qual (?:é|e) (?:o )?meu nome\??$/i,
  // B1+B2 (barrido «revisa todo», clase 1): SELF se quedó sin la
  // forma que G-M1-R1 dio a REL y que REL en ganó en la 0.1.34 —
  // «¿cuál es mi nombre?» y «what is my name?» caían al modelo
  // (puerta false, classifyIntent «conversar») teniendo el hecho.
  /¿?cu[aá]l es mi nombre\??$/i,
  /what is my name\??$/i,
];
const BDAY_PERSON_Q_RES: RegExp[] = [
  /cu[aá]ndo es el cumplea[ñn]os de mi ([a-záéíóúñü ]+?)\??$/i,
  // B6 (barrido «revisa todo», clase 1): la contraída «when's» entra
  // junto a «when is», como SELF y REL ya traían la suya.
  /when(?:'s| is) my ([a-z -]+?)'?s birthday\??$/i,
  // ADV-F2-C5 (adversaria de formas II): la clase pt no traía «ô» y
  // la pregunta por el abuelo nunca entraba en la rama (caía a la cita
  // en crudo), asimetría con sus gemelas de REL_NAME_Q_RES. La «ô»
  // entra JUNTO a la guardia de findBirthdayFact (ADV-F2-C3), nunca
  // antes: sin ella, la dirección simétrica del servicio cruzado
  // quedaba expuesta en cuanto la pregunta entrara.
  /quando (?:é|e) o anivers[aá]rio d[aeo] (?:minha?|meu) ([a-záéíóúãõçô ]+?)\??$/i,
];
const BDAY_SELF_Q_RES: RegExp[] = [
  /cu[aá]ndo es mi cumplea[ñn]os\??$/i,
  /when is my birthday\??$/i,
  /quando (?:é|e) (?:o )?meu anivers[aá]rio\??$/i,
];
// Arreglos «todo es todo» (2026-11-03): «¿cuántos días faltan para mi
// cumpleaños?» caía a la charla, aunque la fecha estuviera guardada.
const BDAY_COUNTDOWN_SELF_RES: RegExp[] = [
  /cu[aá]nto(?:s d[ií]as)? (?:falta|faltan|queda|quedan) para mi cumplea[ñn]os\??$/i,
  /how (?:many days|long) (?:until|till|to|left until|is it until) my birthday\??$/i,
  /quantos dias faltam para o meu anivers[aá]rio\??$/i,
  /quanto falta para o meu anivers[aá]rio\??$/i,
];
const BDAY_COUNTDOWN_PERSON_RES: RegExp[] = [
  /cu[aá]nto(?:s d[ií]as)? (?:falta|faltan|queda|quedan) para el cumplea[ñn]os de (?:mi )?([a-záéíóúñü ]+?)\??$/i,
  /how (?:many days|long) (?:until|till|to|left until|is it until) (?:my )?([a-z -]+?)'?s birthday\??$/i,
  /quantos dias faltam para o anivers[aá]rio d[aeo] (?:minha |meu )?([a-záéíóúãõçô ]+?)\??$/i,
];
const ABOUT_ME_Q_RES: RegExp[] = [
  /qu[eé] (?:sabes|recuerdas|tienes guardado|has guardado) (?:de|sobre) m[ií]\??$/i,
  // B7 (barrido «revisa todo», clase 1): en gana «have saved/stored»
  // y pt los verbos que le faltaban (solo traía «sabe»): «lembra»,
  // «guardou» y «salvou» daban null — salían de la ruta de memoria.
  /what do you (?:know|remember|have saved|have stored) about me\??$/i,
  // C1-H2 (barrido 0.1.96): pt también con «de mim» (es ya tenía
  // «(de|sobre) mí») y con el reflexivo «se lembra».
  /o que (?:você|voce) (?:se )?(?:sabe|lembra|guardou|salvou) (?:de|sobre) mim\??$/i,
  // C1-H2: la pregunta de sí/no, en los tres idiomas.
  /(?:você|voce) (?:se )?lembra de mim\??$/i,
  /te acuerdas de m[ií]\??$/i,
  /do you remember me\??$/i,
];
/**
 * Primera persona (rama genérica de answerMemoryQuery, punto 5).
 * 0.1.42 (barrido): también un pasado en primera persona («¿dónde dejé el
 * coche?», «¿dónde estacioné?»). Con «u» y límites por letra: con \b, la
 * «é» final de «dejé» no cerraba la palabra y la forma nunca casaba.
 */
/**
 * ¿Pregunta algo? En el teléfono casi nadie escribe los signos: «donde vivo» o
 * «cual es mi color favorito» se iban al modelo con el dato guardado. «Cuando»
 * y «como» también empiezan frases que no preguntan, así que solo cuentan en
 * un mensaje corto; y quien decide sigue siendo el dato, no la forma.
 */
const UNMARKED_Q_RE =
  /^(?:(?:y|e|and|oye|hey|ei|nido)[,\s]+)*(?:(?:a|de|con|en|desde|por|para|em|com|from|to|in|with)\s+)?(?:qu[eé]|qui[eé]n(?:es)?|cu[aá]l(?:es)?|d[oó]nde|cu[aá]nt[oa]s?|what(?:['’]?s)?|who(?:['’]?s)?|whose|which|where(?:['’]?s)?|qual|quais|quem|onde|quant[oa]s?|o que)\s/i;
const UNMARKED_WHEN_RE = /^(?:(?:y|e|and|oye|hey|ei|nido)[,\s]+)*(?:cu[aá]ndo|c[oó]mo|when(?:['’]?s)?|how|quando)\s/i;

/**
 * «¿Qué hago si me quemo la mano?» pide una guía, no un dato guardado: con un
 * «me quemé la mano el lunes» en la memoria, la respuesta era esa frase.
 */
const ASKS_ADVICE_RE =
  /^\s*¿?(?:(?:y|e|and)\s+)?(?:qu[eé] (?:hago|debo hacer|puedo hacer|deber[ií]a hacer)|what (?:do|should|can|must) i do|o que (?:eu )?(?:fa[çc]o|devo fazer|posso fazer))(?!\p{L})/iu;

/**
 * Auditoría IN-12 (2026-12-23): preguntas de CUIDADO. «¿Es grave la fiebre de
 * mi hija?», «¿cuánto ibuprofeno le doy?», «¿cuándo la llevo al médico?»,
 * «¿puedo tomar amoxicilina con mi alergia a la penicilina?» comparten
 * palabras con un hecho guardado, y la sonda las contestaba repitiendo el
 * hecho («Tu hija tiene fiebre desde ayer.»), sin guía ni puerta de salud. Lo
 * guardado no responde a una pregunta de gravedad, dosis, cuándo ir o si se
 * puede tomar algo: pasa como contexto al flujo normal (chatSend). Las reglas
 * buscan en cualquier sitio de la frase, con huecos acotados (sin retroceso
 * cuadrático), y van con el mismo número por idioma.
 */
const CARE_RULES: { lang: MemoryQueryLang; re: RegExp }[] = [
  // Gravedad o preocupación.
  { lang: "es", re: /(?<!\p{L})(?:(?:es|est[aá]|son)(?: (?:muy|tan|algo))? (?:grave|graves|peligros[oa]s?|preocupante|normal|malo|mala)|debo preocuparme|me tengo que preocupar|hay que preocuparse)(?!\p{L})/iu },
  // Dosis: «cuánto/cuántas … le doy/tomo».
  { lang: "es", re: /(?<!\p{L})cu[aá]nt[oa]s?(?!\p{L})[^?¿.!]{0,60}?(?<!\p{L})(?:doy|damos|da|tomo|toma|tomar|dar|darle|darles)(?!\p{L})/iu },
  // ¿Se puede tomar, dar, comer…?
  { lang: "es", re: /(?<!\p{L})(?:puedo|podemos|puede|pueden|debo|deber[ií]a|se puede|es seguro|est[aá] bien|hay peligro (?:en|si)) (?:tomar|tomarme|darle|darles|dar|comer|beber|usar|mezclar|ponerle|aplicar)(?!\p{L})/iu },
  // ¿Qué le doy / qué tomo?
  { lang: "es", re: /(?<!\p{L})qu[eé] (?:le |les |me |te )?(?:doy|damos|tomo|puedo (?:tomar|dar|darle)|debo (?:tomar|dar|darle)|le (?:puedo |debo )?dar)(?!\p{L})/iu },
  // ¿Cuándo lo llevo / debo ir?
  { lang: "es", re: /(?<!\p{L})cu[aá]ndo (?:(?:lo|la|le|los|las) )?(?:llevo|llevamos|debo (?:llevar|ir)|deber[ií]a (?:llevar|ir)|tengo que (?:llevar|ir)|hay que (?:llevar|ir))(?!\p{L})/iu },
  { lang: "en", re: /(?<!\p{L})(?:(?:is|are|isn['’]t)(?: [\p{L}'’]+){0,4} (?:dangerous|serious|bad|normal|safe|worrying|an emergency)|should i (?:worry|be worried))(?!\p{L})/iu },
  { lang: "en", re: /(?<!\p{L})how (?:much|many)(?!\p{L})[^?.!]{0,60}?(?<!\p{L})(?:give|take|dose)(?!\p{L})/iu },
  { lang: "en", re: /(?<!\p{L})(?:(?:can|could|should|may|must) (?:i|we|she|he|they|my [\p{L}'’]+) (?:take|give|eat|drink|use|mix)|is it (?:ok|okay|safe|fine) to (?:take|give|eat|drink|use|mix))(?!\p{L})/iu },
  { lang: "en", re: /(?<!\p{L})what (?:should|can|do|could) (?:i|we) (?:give|take)(?!\p{L})/iu },
  { lang: "en", re: /(?<!\p{L})when (?:should|must) (?:i|we) (?:take|bring|go|see)(?!\p{L})/iu },
  { lang: "pt", re: /(?<!\p{L})(?:(?:é|está|esta|são)(?: (?:muito|tão|meio))? (?:grave|graves|perigos[oa]s?|preocupante|normal)|devo me preocupar|preciso me preocupar)(?!\p{L})/iu },
  { lang: "pt", re: /(?<!\p{L})quant[oa]s?(?!\p{L})[^?.!]{0,60}?(?<!\p{L})(?:dou|damos|dar|tomo|tomar|toma)(?!\p{L})/iu },
  { lang: "pt", re: /(?<!\p{L})(?:posso|podemos|pode|podem|devo|deveria|é seguro) (?:tomar|dar|comer|beber|usar|misturar|passar)(?!\p{L})/iu },
  { lang: "pt", re: /(?<!\p{L})o que (?:eu )?(?:dou|damos|tomo|posso (?:tomar|dar)|devo (?:tomar|dar))(?!\p{L})/iu },
  { lang: "pt", re: /(?<!\p{L})quando (?:(?:o|a) )?(?:levo|levamos|devo (?:levar|ir)|tenho que (?:levar|ir)|preciso (?:levar|ir))(?!\p{L})/iu },
];

/** IN-12: ¿pregunta por gravedad, dosis, cuándo ir o si se puede tomar algo? */
export function isCareQuestion(text: string): boolean {
  const t = (text ?? "").trim();
  return t.length > 0 && CARE_RULES.some((r) => r.re.test(t));
}

export function asksSomething(text: string): boolean {
  const t = (text ?? "").trim();
  if (/^¿/.test(t) || /\?$/.test(t) || UNMARKED_Q_RE.test(t)) return true;
  return UNMARKED_WHEN_RE.test(t) && t.split(/\s+/).length <= 8;
}

const FIRST_PERSON_RE =
  /(?<![\p{L}])(?:mi|mis|me|my|mine|i|meu|minha|meus|minhas|soy|sou|estoy|estou|tengo|vivo|trabajo|tenho|moro|chamo|dej[eé]|puse|guard[eé]|estacion[eé]|aparqu[eé]|deixei|estacionei)(?![\p{L}])/iu;

/**
 * 0.1.23: la FORMA de la pregunta genérica (punto 5): interrogativa y
 * en primera persona. Es el guardia exacto de la rama 5, exportado
 * para que la sonda de ChatScreen pre-filtre con él sin duplicarlo.
 * La forma sola NO decide nada: también caza las preguntas sobre
 * documentos y la charla con primera persona. Lo que separa las
 * familias es el hit (memoryGateHit): ¿existe el dato guardado?
 * \bi\b: el «I» inglés («what car do I have?») — sin él la puerta de
 * primera persona no se abría en inglés (batería trilingüe 0.1.20).
 */
/**
 * 0.1.42 (barrido): «¿dónde está la clave del wifi?» no está en primera
 * persona, pero si TODOS sus términos de contenido están en un mismo hecho
 * guardado (y son al menos dos), la pregunta es sobre ese hecho. Pregunta +
 * cobertura total: un documento o la charla rara vez comparten todos los
 * términos con una frase que el usuario guardó.
 */
export function memoryFullCoverageHit(userText: string, mem: MemoryQueryData): boolean {
  const t = (userText ?? "").trim();
  if (!t || !mem.facts.length) return false;
  if (!asksSomething(t) || isCareQuestion(t)) return false;
  const { score, tokenCount } = scoreMemoryFacts(mem, t);
  return tokenCount >= 2 && score === tokenCount;
}

// ---------------------------------- ADV2-09: el testigo exige el dato

/**
 * Segunda adversaria, ADV2-09: el testigo de H-06 se gana por la
 * FORMA del turno, y dos de las puertas que lo otorgan (la sonda:
 * hit fuerte y cobertura total) deciden por solape de tokens con un
 * hecho — sin mirar si el dato preguntado vive en ese hecho. Con la
 * herramienta de memoria desactivada (un estado que el producto
 * ofrece), la capa determinista no corre y la prosa inventada sobre
 * un dato que NO está en la memoria salía exenta de la red: el
 * hecho del cajón dice «horario» y no contiene ninguna hora.
 *
 * Diseño (a), el medido en la preparación contra el (b): cuando la
 * promoción viene de la sonda, el testigo exige además que el hecho
 * que promueve contenga una INSTANCIA de la clase de dato pedida —
 * la instancia es el dato, no la palabra de la clase. Sin clase
 * reconocida en la pregunta, el testigo no cambia: la exención de
 * H-06 queda intacta. (El diseño (b) — sin testigo cuando la
 * herramienta está apagada — se midió y se rechazó: volteaba la
 * fixture asentada del propio H-06 en ese mismo estado.)
 *
 * Alcance declarado: solo las promociones de la sonda. Los turnos
 * que el clasificador ruta «recordar» conservan el testigo de
 * siempre; esa puerta es otra familia (Núcleo 3). La clase
 * «lugar/dirección» no entra: no es comprobable con una instancia
 * cerrada (los lugares son vocabulario abierto).
 */
export type MemoryDatumClass = "time" | "number" | "date";

/** Palabras-gatillo por clase, cerradas y trilingües (tokens de la
 *  pregunta plegada; las formas son la palabra y sus plurales o
 *  flexiones del mismo concepto, nada más). */
const DATUM_TRIGGER_WORDS: Record<MemoryDatumClass, readonly string[]> = {
  time: [
    "horario", "horarios", "hora", "horas", "hour", "hours",
    "abre", "abren", "cierra", "cierran", "opening", "schedule",
  ],
  number: [
    "numero", "numeros", "telefono", "telefone", "tarjeta", "cartao",
    "clave", "codigo", "number", "numbers", "phone", "card", "code", "senha",
  ],
  date: [
    "cuando", "fecha", "cumpleanos", "aniversario",
    "when", "date", "birthday", "quando",
  ],
};

/** Meses (tokens plegados, es/en/pt): una fecha nombrada ES una
 *  instancia de fecha; un año suelto no lo es. */
const MONTH_TOKENS = new Set([
  "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
  "septiembre", "setiembre", "octubre", "noviembre", "diciembre",
  "january", "february", "march", "april", "may", "june", "july", "august",
  "september", "october", "november", "december",
  "janeiro", "fevereiro", "marco", "maio", "junho", "julho",
  "setembro", "outubro", "novembro", "dezembro",
]);

/** La instancia de cada clase dentro del hecho (texto plegado):
 *  hora = H:MM, «12 am/pm» o un rango («de 8 a 18», «from 9 to 5»,
 *  «das 8 às 18»); número = corrida de ≥3 dígitos con separadores;
 *  fecha = ISO, d/m o un mes nombrado (este último se prueba por
 *  token en factHasDatumInstance). */
const DATUM_INSTANCE_RES: Record<MemoryDatumClass, readonly RegExp[]> = {
  time: [
    /\b\d{1,2}:\d{2}\b/,
    /\b\d{1,2}\s*(?:am|pm)\b/,
    /\bde\s+\d{1,2}\s+a\s+\d{1,2}\b/,
    /\bdas\s+\d{1,2}\s+as\s+\d{1,2}\b/,
    /\bfrom\s+\d{1,2}\s+to\s+\d{1,2}\b/,
  ],
  number: [/\d(?:[\s.\-]?\d){2,}/],
  date: [/\b\d{4}-\d{2}-\d{2}\b/, /\b\d{1,2}\/\d{1,2}(?:\/\d{2,4})?\b/],
};

/** ¿Contiene el hecho una instancia de la clase pedida? */
export function factHasDatumInstance(fact: string, cls: MemoryDatumClass): boolean {
  const f = fold(fact);
  if (DATUM_INSTANCE_RES[cls].some((re) => re.test(f))) return true;
  if (cls === "date") return f.split(/[^a-z0-9]+/).some((w) => MONTH_TOKENS.has(w));
  return false;
}

/** Las clases de dato que la pregunta pide (vacío = ninguna). */
export function questionDatumClasses(question: string): MemoryDatumClass[] {
  const tokens = new Set(fold(question).split(/[^a-z0-9]+/).filter((w) => w.length > 0));
  return (Object.keys(DATUM_TRIGGER_WORDS) as MemoryDatumClass[]).filter((cls) =>
    DATUM_TRIGGER_WORDS[cls].some((w) => tokens.has(w)),
  );
}

/**
 * El testigo de una promoción de la sonda: ¿puede este turno
 * eximirse de la red como «respondido desde la memoria»? La misma
 * fuente de puntuación que la puerta y la respuesta
 * (scoreMemoryFacts): el hecho que promueve es su mejor hecho. Si
 * la pregunta no pide ninguna clase cerrada, el testigo es el de
 * siempre (true). Si la pide, el hecho debe contener TODAS las
 * clases pedidas (ADV3, A3-05): la exención cubre el turno entero,
 * y con el SOME de antes una sola clase presente dejaba la
 * ausente sin red. Con una sola clase, every ≡ some: el
 * desenlace de las preguntas de una clase no cambia.
 */
export function memoryProbeWitness(question: string, mem: MemoryQueryData): boolean {
  const classes = questionDatumClasses(question);
  if (classes.length === 0) return true;
  const { fact } = scoreMemoryFacts(mem, question);
  if (!fact) return true;
  return classes.every((cls) => factHasDatumInstance(fact, cls));
}

export function isGenericMemoryQuestionShape(userText: string): boolean {
  // Pieza 4 (resto de ADV-M1): paridad con la puerta real — la forma se
  // juzga sobre el texto des-fusionado («¿cómo se llama mima?» trae
  // «mi» tras des-fusionar), igual que isMemoryStyleQuery.
  const t = unfuseMi((userText ?? "").trim());
  if (!t) return false;
  return asksSomething(t) && FIRST_PERSON_RE.test(t) && !ASKS_ADVICE_RE.test(t) && !isCareQuestion(t);
}

/**
 * ¿Es esto una consulta SOBRE la memoria del usuario? Espejo de las
 * formas que answerMemoryQuery reclama (puntos 1–4). La usa la puerta
 * de intenciones para dejar pasar la pregunta al loop, que es quien
 * puede responderla desde lo guardado.
 *
 * El punto 5 (pregunta genérica en primera persona) NO se espeja a
 * propósito: esa forma es ambigua con las preguntas sobre documentos
 * («¿qué dice mi documento sobre…?», ejemplos de la guía que deben ir
 * al conocimiento) y con charla («¿qué tengo que hacer para…?»). La
 * rama 5 sigue viva dentro del loop para los turnos que entran por
 * otra vía; en la puerta mandan las formas inequívocas. Desde la
 * 0.1.23, esa familia entra por la sonda con hit de ChatScreen
 * (isGenericMemoryQuestionShape + memoryGateHit), no por el
 * clasificador, que se queda puro y sin memoria.
 */
// 0.1.25 (hallazgo físico, Tab A9+ 2026-10-12): el autocorrector o el
// dictado fusionan «mi mamá» en «mima» («mi papá» → «mipa», «mi hijo»
// → «mihijo»). Las formas de consulta exigen «mi» + parentesco como
// palabras separadas y la pregunta fusionada caía al modelo, que
// respondía en primera persona («Mi mamá se llama Marta») y con el
// banner de «sin fuentes». Se reescribe la fusión a su forma canónica
// SOLO para casar las formas de consulta: los dos consumidores de
// este módulo (la puerta vía isMemoryStyleQuery y la respuesta vía
// answerMemoryQuery) normalizan su copia antes de probar las formas.
const MI_FUSIONS: Record<string, string> = {
  mima: "mi mamá",
  mimama: "mi mamá",
  "mimamá": "mi mamá",
  mipa: "mi papá",
  mipapa: "mi papá",
  "mipapá": "mi papá",
  mimadre: "mi madre",
  mipadre: "mi padre",
  mihijo: "mi hijo",
  mihija: "mi hija",
  mihermano: "mi hermano",
  mihermana: "mi hermana",
  miesposo: "mi esposo",
  miesposa: "mi esposa",
  miabuelo: "mi abuelo",
  miabuela: "mi abuela",
};
const MI_FUSION_RE =
  /(^|\s)(mimam[aá]|mima|mipap[aá]|mipa|mimadre|mipadre|mihijo|mihija|mihermano|mihermana|miesposo|miesposa|miabuelo|miabuela)(?=\s|$|[?.,!])/gi;

export function unfuseMi(text: string): string {
  return text.replace(MI_FUSION_RE, (_m, pre: string, w: string) => pre + (MI_FUSIONS[w.toLowerCase()] ?? w));
}

/**
 * F-PC60 (serie de curas, tanda M): las formas de CONTEO
 * sobre fichas, como constantes compartidas que
 * `isMemoryStyleQuery` también reconoce — la disciplina
 * de espejo de las ramas 1 a 4, sin la cual la pregunta
 * con solo fichas guardadas ni entra en la ruta
 * (FPC55-61-CURA-PREP §2.6, formas en su letra). La
 * captura es la palabra preguntada, que la respuesta
 * sirve tal como el usuario la escribió; en las formas
 * totales, la palabra de personas de cada lengua.
 */
const COUNT_Q_RES: { re: RegExp; total?: boolean }[] = [
  { re: /¿?cu[áa]nt[oa]s?\s+(hijos|hijas|hermanos|hermanas|nietos|nietas|primos|primas|tíos|tías|sobrinos|sobrinas)\s+tengo\??$/i },
  { re: /¿?cu[áa]ntas?\s+(personas)\s+tienes\s+guardadas\??$/i, total: true },
  { re: /how many (kids|children|sons|daughters|brothers|sisters|grandchildren|cousins) do i have\??$/i },
  { re: /how many (people) do you have saved\??$/i, total: true },
  { re: /quant[oa]s?\s+(filhos|filhas|irmãos|irmãs|netos|netas|primos|primas|tios|tias|sobrinhos|sobrinhas)\s+(?:eu\s+)?tenho\??$/i },
  { re: /quantas (pessoas) você guardou\??$/i, total: true },
];

/** Los grupos de REL_GROUPS que cada palabra de conteo
 *  suma, por su índice en REL_GROUPS. La unión declarada
 *  de los plurales genéricos (§2.6): el plural genérico
 *  («hijos», «filhos», «kids», «children») cuenta los dos
 *  grupos hijo e hija, y el de hermanos los dos suyos;
 *  la misma clase gramatical manda en los demás pares
 *  (nietos, primos, tíos, sobrinos y sus formas pt/en sin
 *  género). Las formas específicas de género cuentan
 *  solo su grupo. */
const COUNT_TOKEN_GROUPS: Record<string, number[]> = {
  hijos: [6, 7], filhos: [6, 7], kids: [6, 7], children: [6, 7],
  hijas: [7], filhas: [7], daughters: [7], sons: [6],
  hermanos: [2, 3], irmaos: [2, 3], brothers: [2, 3], siblings: [2, 3],
  hermanas: [3], irmas: [3], sisters: [3],
  nietos: [22, 23], netos: [22, 23], grandchildren: [22, 23],
  nietas: [23], netas: [23],
  primos: [12, 13], cousins: [12, 13], primas: [13],
  tios: [10, 11], tias: [11],
  sobrinos: [24, 25], sobrinhos: [24, 25], sobrinas: [25],
};

/** Las palabras de conteo femeninas en es (plegadas): su
 *  participio en la respuesta es «guardadas». */
const ES_FEM_COUNT_WORDS = new Set([
  "hijas", "hermanas", "nietas", "primas", "tias", "sobrinas", "personas",
  // pt: «Você tem 2 irmãs guardadas» (fold quita las tildes).
  "filhas", "irmas", "netas", "amigas", "sobrinhas", "pessoas",
]);

/**
 * Preguntas que solo la memoria puede contestar: ninguna fuente sabe cuál es
 * tu color favorito ni dónde vives. Sin el dato guardado iban al modelo, que
 * recitaba el artículo «Color» (teléfono emulado, 2026-12-29, tras olvidar el
 * recuerdo). Ahora se dice que no está en lo contado.
 */
const ONLY_YOU_KNOW_RES = [
  /^[¿¡]?(?:sabes |dime )?cu[aá]l(?:es)? (?:es|son|era) mis? (?:[\p{L}]+ ){1,3}(?:favorit|preferid)[oa]s?[?!.]*$/iu,
  /^[¿¡]?(?:sabes |dime )?(?:d[oó]nde vivo|cu[aá]ntos a[nñ]os tengo|qu[eé] edad tengo|en qu[eé] trabajo|d[oó]nde trabajo)[?!.]*$/iu,
  /^(?:do you know |tell me )?what(?:'?s|’s| is| are| was) my favou?rite (?:[\p{L}]+ ?){1,3}[?!.]*$/iu,
  /^(?:do you know |tell me )?(?:where do i (?:live|work)|how old am i)[?!.]*$/iu,
  /^(?:sabe |me diga )?qua(?:l|is) (?:[ée]|s[aã]o|era) (?:[oa]s? )?(?:meus?|minhas?) (?:[\p{L}]+ ){1,3}(?:favorit|preferid)[oa]s?[?!.]*$/iu,
  /^(?:sabe )?(?:onde (?:eu )?(?:moro|trabalho)|quantos anos (?:eu )?tenho|que idade (?:eu )?tenho)[?!.]*$/iu,
];

export function onlyYouKnow(userText: string): boolean {
  const t = (userText ?? "").trim();
  return ONLY_YOU_KNOW_RES.some((re) => re.test(t));
}

export function isMemoryStyleQuery(userText: string): boolean {
  const t = unfuseMi((userText ?? "").trim()).replace(/(?<!\s)\s+([?!.]+)$/, "$1").replace(/(?<![.!])[.!]+$/, "");
  if (!t) return false;
  if (REL_NAME_Q_RES.some((re) => re.test(t))) return true;
  if (SELF_NAME_Q_RES.some((re) => re.test(t))) return true;
  if (BDAY_PERSON_Q_RES.some((re) => re.test(t))) return true;
  if (BDAY_SELF_Q_RES.some((re) => re.test(t))) return true;
  if (BDAY_COUNTDOWN_SELF_RES.some((re) => re.test(t))) return true;
  if (BDAY_COUNTDOWN_PERSON_RES.some((re) => re.test(t))) return true;
  if (ABOUT_ME_Q_RES.some((re) => re.test(t))) return true;
  if (COUNT_Q_RES.some((c) => c.re.test(t))) return true;
  return false;
}

export function answerMemoryQuery(
  userText: string,
  mem: MemoryQueryData,
  lang: MemoryQueryLang
): string | null {
  // 0.1.41 (prueba física): «Que sabes de mi ?» — el espacio antes del
  // signo dejaba fuera todos los patrones anclados con «\??$».
  const t = unfuseMi(userText.trim()).replace(/(?<!\s)\s+([?!.]+)$/, "$1").replace(/(?<![.!])[.!]+$/, "");
  if (!t) return null;

  // 1) «¿cómo se llama mi REL?» — nombre de una persona guardada.
  const relNameQ = REL_NAME_Q_RES.map((re) => re.exec(t)).find((m) => m !== null) ?? null;
  if (relNameQ) {
    const rel = relNameQ[1].trim();
    const person = findPersonByRel(mem, rel);
    if (person) return msg("personName", lang, { rel: accentedRel(person.relationship, rel), name: person.name, poss: ptPossessive(ptServingRel(person.relationship, rel)) });
    // Puede estar como hecho («mi mamá se llama Marta» con gatillo).
    // B8 (barrido «revisa todo», clase 1; semilla 2 de la adversaria
    // de G-M1-R1): la cláusula que trae el nombre se reconoce en la
    // lengua del HECHO, no solo en español — «se chama» (pt) y
    // «name is» / «is called» (en) guardan el mismo dato y la app
    // decía «no me lo has contado» en ninguna dirección. La
    // canónica es el suelo: el hecho es sirve como hasta hoy.
    const candidates = mem.facts.filter(
      (f) => BIRTHDAY_RE.test(f.content) === false && NAME_CLAUSE_RE.test(f.content)
        && fold(f.content).split(/[^a-z0-9-]+/).some((w) => w && sameRel(w, rel))
    );
    // F-PC56 rama 1 (serie de curas, tanda M): la selección
    // de hechos no cambia; lo que cambia es qué se extrae
    // de cada uno. Se iteran los hechos que la selección
    // admite, en su orden, y de cada uno se sirve el
    // nombre de la cláusula del parentesco preguntado
    // (nameServingSlice), nunca la primera cláusula del
    // hecho: en el hecho combinado, papá recibía el
    // nombre de mamá. La palabra de parentesco tal como
    // está escrita en el segmento servido es el registro
    // del que sale el género del posesivo pt (la
    // disciplina de ADV-F-C2, ahora sobre el segmento).
    // Si ningún segmento de ningún hecho rinde nombre
    // para quien se pregunta, el desenlace es el
    // notKnown honesto.
    for (const fact of candidates) {
      const served = nameServingSlice(fact.content, rel);
      if (served) {
        return msg("personName", lang, {
          rel: accentedRel(served.word ?? undefined, rel),
          name: served.name,
          poss: ptPossessive(ptServingRel(served.word, rel)),
        });
      }
    }
    return msg("notKnown", lang);
  }

  // 2) «¿cómo me llamo?» — el nombre del propio usuario.
  if (SELF_NAME_Q_RES.some((re) => re.test(t))) {
    const fact = mem.facts.find((f) => /me llamo|my name is|meu nome é/i.test(f.content));
    if (fact) {
      // F-PC56 rama 2 (serie de curas, tanda M): la captura
      // `(.+)$` servía la cola entera del hecho tras la
      // frase de nombre propio («Me llamo Ana y mi esposo
      // se llama Luis» → «Ana y mi esposo se llama Luis»).
      // La captura se aplica ahora sobre la cláusula de la
      // frase (clauseSlice, con la frase como ancla): el
      // nombre propio sale sin cola, y el compuesto
      // («Ana María») sale entero porque la conjunción no
      // entra en su cláusula.
      const phrase = /(?:me llamo|my name is|meu nome é)\s+/i.exec(fact.content);
      if (phrase) {
        const segment = clauseSlice(
          fact.content,
          factTokens(fact.content),
          phrase.index,
          phrase.index + phrase[0].length
        );
        const m = /(?:me llamo|my name is|meu nome é)\s+(.+)$/i.exec(segment);
        if (m) return msg("selfName", lang, { name: m[1].replace(/(?<![.!])[.!]+$/, "") });
      }
    }
    return msg("notKnown", lang);
  }

  // 3) Cumpleaños: de una persona o el propio.
  const bdayPersonQ = BDAY_PERSON_Q_RES.map((re) => re.exec(t)).find((m) => m !== null) ?? null;
  if (bdayPersonQ) {
    const rel = bdayPersonQ[1].trim();
    const person = findPersonByRel(mem, rel);
    const fact = findBirthdayFact(mem, { rel, personName: person?.name });
    // ADV-F3-C1 (adversaria de formas III): si el hecho guarda dos
    // cumpleaños, se sirve el SEGMENTO de la persona preguntada
    // (birthdayServingSlice): la fecha sale de su cláusula y la
    // palabra que manda el posesivo es la de ese segmento. Sin
    // segmento localizado, el hecho entero, como hasta hoy.
    const served = fact ? birthdayServingSlice(fact, { rel, personName: person?.name }) : null;
    // ADV-F2-C4 (adversaria de formas II): el «who» pt calculaba el
    // posesivo del token PREGUNTADO (ptPossessive(rel)) y servía
    // «sua avo» con la fecha del abuelo — la clase exacta de
    // ADV-F-C2 en la plantilla que aquel cargo no midió. Como en la
    // rama 1 desde F-C2, el género sale del registro SERVIDO: la
    // ficha que la rama ya trajo o, sin ficha, la palabra de
    // parentesco tal como está escrita en el hecho servido.
    const factRel = served?.word ?? fact?.split(/[^\p{L}]+/u).find((w) => w && sameRel(w, rel));
    const servedRel = ptServingRel(person?.relationship ?? factRel, rel);
    // 0.1.24 (auditoría, H-13): en EN el «who» abre la frase
    // («{{who}}'s birthday is on…») y salía en minúscula («your
    // mom's birthday…»); en ES/PT va tras «de», en minúscula bien.
    if (fact) return birthdayAnswer(served?.slice ?? fact, lang === "en" ? `Your ${rel}` : lang === "pt" ? `${ptPossessive(servedRel).toLowerCase()} ${rel}` : `tu ${rel}`, lang);
    return msg("notKnown", lang);
  }
  // Cuenta atrás hasta un cumpleaños guardado (propio o de alguien).
  if (BDAY_COUNTDOWN_SELF_RES.some((re) => re.test(t))) {
    const fact = findBirthdayFact(mem, { self: true });
    const iso = fact ? extractDateISO(birthdaySelfSlice(fact) ?? fact, lang) : null;
    return iso ? birthdayCountdown(iso, null, lang) : msg("notKnown", lang);
  }
  const countdownPerson = BDAY_COUNTDOWN_PERSON_RES.map((re) => re.exec(t)).find((m) => m !== null) ?? null;
  if (countdownPerson) {
    const who = countdownPerson[1].trim();
    const byName = mem.people.find((p) => fold(p.name) === fold(who)) ?? null;
    const byRel = byName ? null : mem.people.find((p) => !!p.relationship && sameRel(p.relationship, who)) ?? null;
    const person = byName ?? byRel;
    const fact = person
      ? findBirthdayFact(mem, { personName: person.name })
      : findBirthdayFact(mem, { rel: who }) ?? findBirthdayFact(mem, { personName: who });
    const served = fact ? birthdayServingSlice(fact, person ? { personName: person.name } : { rel: who, personName: who }) : null;
    const iso = fact ? extractDateISO(served?.slice ?? fact, lang) : null;
    // Quién, como en la respuesta de cumpleaños: el nombre si se preguntó
    // por nombre; si no, el parentesco con su posesivo.
    const isName = !!byName || (!person && /^[A-ZÁÉÍÓÚÑ]/.test(who));
    const label = isName ? (byName?.name ?? who) : lang === "en" ? `your ${who}` : lang === "pt" ? `${ptPossessive(who).toLowerCase()} ${who}` : `tu ${who}`;
    return iso ? birthdayCountdown(iso, label, lang) : msg("notKnown", lang);
  }
  if (BDAY_SELF_Q_RES.some((re) => re.test(t))) {
    const fact = findBirthdayFact(mem, { self: true });
    // ADV-F3-C1, asiento propio: en el hecho combinado se sirve la
    // cláusula de la frase propia (birthdaySelfSlice), no la primera
    // fecha del hecho; sin frase localizada, el hecho entero.
    if (fact) return birthdayAnswer(birthdaySelfSlice(fact) ?? fact, null, lang);
    return msg("notKnown", lang);
  }

  // 4) «¿qué sabes de mí?» — resumen de lo guardado.
  if (ABOUT_ME_Q_RES.some((re) => re.test(t))) {
    const lines: string[] = [];
    for (const f of mem.facts.slice(0, 6)) lines.push(`• ${f.content}`);
    for (const p of mem.people.slice(0, 4))
      lines.push(`• ${p.name}${p.relationship ? ` (${p.relationship})` : ""}`);
    if (!lines.length) return msg("notKnown", lang);
    // F-PC61 (serie de curas, tanda M): los topes (6
    // hechos, 4 personas) se quedan; lo que entra es el
    // anuncio del resto. Si quedan hechos o personas
    // fuera de lo enseñado, la respuesta añade la línea
    // final con su cuenta; con todo enseñado no se añade
    // ni una letra (la salida es byte a byte la de hoy).
    const rest =
      mem.facts.length - Math.min(6, mem.facts.length) +
      (mem.people.length - Math.min(4, mem.people.length));
    if (rest > 0) lines.push(msg("aboutMore", lang, { n: String(rest) }));
    return `${msg("aboutYou", lang)}\n${lines.join("\n")}`;
  }

  // 4b) F-PC60 (serie de curas, tanda M): «¿cuántos hijos
  // tengo?» — conteo sobre las FICHAS guardadas. Ninguna
  // rama contaba ítems: la forma caía a la cita de un
  // hecho o a la negación con las fichas presentes. La
  // rama cuenta las personas cuyo parentesco cae en los
  // grupos de la palabra preguntada (con la unión de los
  // plurales genéricos de COUNT_TOKEN_GROUPS) y sirve la
  // palabra tal como se escribió, el número y los
  // nombres en orden de guardado. La forma total cuenta
  // `mem.people` entero. Con cero personas de ese
  // parentesco la rama NO responde: cae a la rama 5, que
  // cita el hecho si el conteo vive como hecho («Tengo
  // cuatro hijos») o rinde el notKnown honesto.
  const countQ = COUNT_Q_RES.map((c) => ({ c, m: c.re.exec(t) })).find((x) => x.m !== null);
  if (countQ) {
    const word = countQ.m![1]!;
    const pool = countQ.c.total
      ? mem.people
      : mem.people.filter((p) => {
          if (!p.relationship) return false;
          const groups = COUNT_TOKEN_GROUPS[fold(word)] ?? [];
          const folded = fold(p.relationship);
          return groups.some((gi) => REL_GROUPS[gi]!.includes(folded));
        });
    if (pool.length) {
      return msg("peopleCount", lang, {
        n: String(pool.length),
        rel: word,
        // El participio es concuerda con la palabra
        // preguntada («hijos guardados», «personas
        // guardadas»): la batería de la tanda lo fija en
        // esa forma contra la plantilla de §2.6, y el
        // asiento de cierre lo declara. En pt manda la
        // forma fija de la plantilla, como en §2.6.
        kept: ES_FEM_COUNT_WORDS.has(fold(word)) ? "guardadas" : "guardados",
        names: pool.map((p) => p.name).join(", "),
      });
    }
  }

  // 5) Genérica sobre datos propios: «¿qué coche tengo?», «¿dónde vivo?»,
  // «¿cuál es mi color favorito?» — solo si la pregunta es interrogativa
  // y menciona algo en primera persona; si no, no es para esta ruta.
  // La forma es isGenericMemoryQuestionShape y la cita sale de
  // scoreMemoryFacts: las mismas piezas que usa la sonda de la puerta
  // (0.1.23), para que puerta y respuesta nunca discrepen.
  if (isGenericMemoryQuestionShape(t)) {
    const { fact } = scoreMemoryFacts(mem, t);
    if (fact) return factAnswer(fact, lang);
    return msg("notKnown", lang);
  }
  // 0.1.42: la otra puerta de la sonda (memoryFullCoverageHit), con la
  // misma regla, para que puerta y respuesta tampoco discrepen aquí.
  if (memoryFullCoverageHit(t, mem)) {
    const { fact } = scoreMemoryFacts(mem, t);
    if (fact) return factAnswer(fact, lang);
  }
  if (ONLY_YOU_KNOW_RES.some((re) => re.test(t))) return msg("notKnown", lang);

  return null;
}
