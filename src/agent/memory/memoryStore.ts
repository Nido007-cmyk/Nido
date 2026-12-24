/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * memoryStore.ts — NIDO: memoria persistente del agente, 100% en el dispositivo.
 *
 * USA EL DatabaseManager centralizado (`src/security/databaseManager.ts`):
 * - Una sola conexión a `nido_memory.db` compartida con task/skills/graph stores
 * - WriteQueue global, wipe gate y epoch centralizados
 * - SQLCipher fail-closed, cero fallback a plaintext
 *
 * Las funciones de lifecycle (getMemoryDb, writeMemoryTransaction, etc.)
 * delegan al DatabaseManager. Las funciones CRUD usan esas primitivas.
 */

// Tipo local para evitar importar expo-sqlite (paquete roto en entorno de tests).
// H8-2026-10-06: debe coincidir con SecureDbHandle (ver databaseManager.ts).
interface SQLiteDatabase {
  execAsync(sql: string): Promise<void>;
  getAllAsync<T = unknown>(sql: string, params?: unknown[]): Promise<T[]>;
  getFirstAsync<T = unknown>(sql: string, params?: unknown[]): Promise<T | null>;
  runAsync(sql: string, params?: unknown[]): Promise<{ lastInsertRowId: number; changes: number }>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
  closeAsync(): Promise<void>;
}
import type { Fact, Preference, Person, DailyLogEntry, MemorySnapshot } from "./types";

/**
 * H6-2026-10-06: tope de longitud por ítem de memoria (~125 tokens).
 * Un fact gigante ya no hace que se descarte toda la memoria.
 */
export const MAX_FACT_CONTENT_CHARS = 500;
export const MAX_PREFERENCE_VALUE_CHARS = 500;
export const MAX_PERSON_NOTES_CHARS = 500;
import {
  getDatabase,
  writeTransaction,
  joinAmbientTransaction,
  closeDatabase,
  wipeDatabase,
  getDatabaseEpoch,
  safeJsonParse,
} from "../../security/databaseManager";
import {
  clockFromMinuteOfDay,
  dateWithReminderSchedule,
  isCalendarRepeat,
  isReminderRepeat,
  nextOccurrence,
  reminderDayFromRow,
  reminderDayOf,
  type ReminderRepeat,
} from "./reminderRepeat";
import { factAttribute, attributeValuesMatch } from "./factAttribute";

const DB_NAME = "nido_memory.db";
/** Nombre del fichero de la base de memoria (lo necesita appReset para verificar el borrado). */
export const MEMORY_DB_NAME = DB_NAME;

/**
 * Generación actual del ciclo de vida de la base de memoria. Los módulos
 * que cachean estado derivado del esquema (p. ej. el DDL de p2p/store) la
 * usan para invalidar su caché tras Clear All Data: sin esto, el flag
 * "ya migrado" sobreviviría al wipe y la base nueva quedaría sin tablas.
 *
 * DELEGADO al DatabaseManager: todos los stores comparten el mismo epoch.
 */
export function getMemoryDbEpoch(): number {
  return getDatabaseEpoch();
}
/**
 * @deprecated La clave la maneja el DatabaseManager vía keyManager.
 * Mantenido por compatibilidad; ahora es no-op.
 */
export function setMemoryEncryptionKey(hex: string | null): void {
  // No-op: el DatabaseManager obtiene la clave de keyManager.
}

/**
 * @deprecated El DatabaseManager maneja el ciclo de vida de la clave.
 * Mantenido por compatibilidad; ahora es no-op.
 */
export function resetMemoryKeyCache(): void {
  // No-op: el DatabaseManager no cachea la clave de esta forma.
}

function newId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * DELEGADO al DatabaseManager: todos los stores comparten la misma conexión.
 * @deprecated Usar getDatabase() del DatabaseManager directamente.
 */
export function getMemoryDb(): Promise<SQLiteDatabase> {
  return getDatabase();
}

/**
 * Escrituras serializadas. DELEGADO al DatabaseManager.
 *
 * Exportada para que el store P2P (`src/p2p/store.ts`, que vive en esta
 * misma base) pase por el MISMO guard de epoch: un único epoch por base,
 * una única cola serializada.
 */
export function writeMemoryTransaction<T>(
  work: (db: SQLiteDatabase) => Promise<T>
): Promise<T> {
  return writeTransaction(work);
}

/**
 * La escritura de los guardados de ESTE módulo. F6-4: dentro de la
 * importación se unen a la transacción ambiente de la fusión (ver
 * withImportTransactionScope); fuera de ella, el camino de siempre.
 *
 * N-09 (2026-12-21): solo ellos. Cuando se unía cualquiera, un mensaje de
 * un contacto que llegaba durante la importación entraba en su transacción,
 * se daba por guardado, y si la importación fallaba desaparecía con ella.
 */
function writeOwnTransaction<T>(work: (db: SQLiteDatabase) => Promise<T>): Promise<T> {
  if (importScopeDepth > 0) {
    const joined = joinAmbientTransaction(work);
    if (joined) return joined;
  }
  return writeTransaction(work);
}

/**
 * F6-4 (ROMPER Tanda F): ámbito de la importación de memoria
 * portable. Mientras dura, las escrituras de las funciones de
 * guardado de este módulo se unen a la transacción que el ámbito
 * abre (la de la fusión entera), en vez de abrir cada una la suya:
 * la importación es todo o nada. El ámbito es un contador con
 * restauración del valor previo: un ámbito dentro de otro no rompe
 * el exterior al cerrarse.
 */
let importScopeDepth = 0;

export async function withImportTransactionScope<T>(fn: () => Promise<T>): Promise<T> {
  importScopeDepth++;
  try {
    return await fn();
  } finally {
    importScopeDepth--;
  }
}

// ---------------------------------------------------------------- facts

export async function saveFact(input: {
  content: string;
  category?: Fact["category"];
  confidence?: number;
  source?: Fact["source"];
}): Promise<Fact> {
  // H6-2026-10-06: cap por ítem para que un fact gigante no rompa el
  // presupuesto de contexto (antes: se descartaba TODA la memoria).
  const content = (input.content ?? "").slice(0, MAX_FACT_CONTENT_CHARS);
  // DEDUP-2026-10-08: si ya existe un fact casi idéntico, actualizarlo en
  // vez de insertar un duplicado (el usuario repite el dato con otras palabras).
  // R1-2026-10-08: el dedup está acotado a la MISMA fuente. Sin esto, un fact
  // de un peer ("peer:abc: mom birthday march 15") matcheaba por inclusión
  // un fact del dueño ("mom birthday march 15") y SOBREESCRIBÍA su fila:
  // corrupción ciega de la memoria del dueño por contenido remoto.
  const existing = await findSimilarFact(content, input.source ?? "user");
  if (existing) {
    // 0.1.128 (auditoría profunda M-4, cura de la ronda 16 del gemelo de
    // PC): si lo cazado es la NEGACIÓN del entrante (o al revés), no es un
    // duplicado sino una CORRECCIÓN: la fila pasa a decir exactamente lo
    // último que dijo el usuario. Sin esta rama, «no tomo café» guardado se
    // tragaba el «tomo café» nuevo por contención (y la fusión nunca debe
    // dejar una negación que el usuario acaba de desmentir).
    const merged = negationContradiction(content, existing.content)
      ? content
      : mergeFactContent(content, existing.content);
    const updatedAt = new Date().toISOString();
    await writeOwnTransaction(async (db) => {
      await db.runAsync("UPDATE facts SET content = ?, updated_at = ? WHERE id = ?;", [
        merged,
        updatedAt,
        existing.id,
      ]);
    });
    return { ...existing, content: merged, updatedAt };
  }
  // N-02: si el Jaccard no cazó nada, la pasada de atributo sobre los
  // facts de la misma fuente (factAttribute.ts): los duplicados entre
  // idiomas miden 0,00–0,25 y conviven — incluido el contradictorio.
  // Misma clave y mismo valor (o multivaluado): se fusiona en esa
  // fila. Misma clave de valor único con valor distinto: es una
  // corrección y gana lo nuevo. Sin clave: se guarda como siempre.
  const attrHit = await findAttributeFact(content, input.source ?? "user");
  if (attrHit) {
    const newContent = attrHit.replace ? content : mergeFactContent(content, attrHit.fact.content);
    const updatedAt = new Date().toISOString();
    await writeOwnTransaction(async (db) => {
      await db.runAsync("UPDATE facts SET content = ?, updated_at = ? WHERE id = ?;", [
        newContent,
        updatedAt,
        attrHit.fact.id,
      ]);
    });
    return { ...attrHit.fact, content: newContent, updatedAt };
  }
  const fact: Fact = {
    id: newId(),
    content,
    category: input.category ?? "general",
    confidence: input.confidence ?? 1.0,
    source: input.source ?? "user",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await writeOwnTransaction(async (db) => {
    await db.runAsync(
      "INSERT INTO facts (id, content, category, confidence, source, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?);",
      [fact.id, fact.content, fact.category, fact.confidence, fact.source, fact.createdAt, fact.updatedAt]
    );
  });
  return fact;
}

/**
 * Qué contenido queda cuando un hecho nuevo se parece a uno guardado.
 *
 * - Si uno CONTIENE al otro, es el mismo dato con más o menos detalle: se
 *   conserva el más completo («mi perro se llama Toby» ⊂ «mi perro se
 *   llama Toby y es café»).
 * - Si solo se parecen (comparten casi todas las palabras pero alguna
 *   cambia), es una CORRECCIÓN y manda lo último que dijo el usuario.
 *
 * 0.1.41 (prueba física, Tab A9+): «mi cumpleaños es el 3 de mayo» contra
 * un «…el 5 de mayo» guardado antes da Jaccard 0,75: se tomaba como
 * duplicado y, con la misma longitud, se quedaba el VIEJO. La corrección
 * se perdía en silencio y NIDO seguía diciendo «5 de mayo».
 */
export function mergeFactContent(incoming: string, stored: string): string {
  const a = normalizeFactText(incoming);
  const b = normalizeFactText(stored);
  if (a === b) return stored;
  // 0.1.128 (M-4): con distinta polaridad (uno negado y el otro no) la
  // contención no fusiona nunca: quedarse el negado tragaría la afirmación
  // que el usuario acaba de decir. Manda lo último dicho.
  if (polarityDiffers(a, b)) return incoming;
  // 0.1.128 (M-4): contención con frontera de palabra (como el gemelo de
  // PC): «carnet» ya no contiene a «carne».
  if (containsWithWordBoundary(b, a)) return stored;
  if (containsWithWordBoundary(a, b)) return incoming;
  return incoming;
}

/** Contención de frases con frontera de palabra (los dos acolchados con un espacio). */
export function containsWithWordBoundary(container: string, contained: string): boolean {
  if (!contained) return false;
  return ` ${container} `.includes(` ${contained} `);
}

/**
 * 0.1.128 (auditoría profunda M-4): los marcadores de negación, sobre el
 * texto ya normalizado (sin acentos: «não» → «nao»; las contracciones
 * inglesas llegan partidas: «don't» → «don t»). La tabla es la del gemelo
 * de PC (ronda 16): los compuestos van primero, para no dejar un «do»
 * huérfano al quitar solo «not».
 */
const NEGATION_MARKERS: string[][] = [
  ["ya", "no"],
  ["no", "longer"],
  ["ja", "nao"],
  ["do", "not"],
  ["does", "not"],
  ["did", "not"],
  ["don", "t"],
  ["doesn", "t"],
  ["didn", "t"],
  ["isn", "t"],
  ["aren", "t"],
  ["can", "t"],
  ["won", "t"],
  ["no"],
  ["not"],
  ["nao"],
  ["nunca"],
  ["never"],
  ["jamais"],
];

/**
 * Relleno admisible al casar el resto (artículos, cópulas, temporales y
 * sujetos opcionales): retirado el marcador, si lo que sobra es solo esto,
 * es EL MISMO hecho. La tabla es la del gemelo de PC.
 */
const NEGATION_LEFTOVER_OK = new Set([
  "el", "la", "los", "las", "un", "una", "unos", "unas", "the", "a", "an",
  "o", "os", "as", "um", "uma", "de", "del", "do", "da", "es", "is", "e",
  "ahora", "now", "agora", "desde", "since", "hoje", "today",
  "actualmente", "currently",
  "todavia", "aun", "ainda",
  "yo", "eu", "i",
  // 0.1.131 (barrido de la revisión a fondo): el intensificador
  // desnudo de la negación inglesa y la de es/pt («I really don't
  // like coffee»): no aporta contenido, como el «nada» de la
  // clase (a). El «at all» NO entra como tokens sueltos («all»
  // puede ser el cuantificador del objeto: «I don't like all
  // the coffee» sigue conviviendo); lo lee la cláusula (B) como
  // pareja pegada.
  "really", "realmente",
]);

/** Retira UNA ocurrencia de un marcador (compuestos primero); null si no hay. */
function stripNegationMarker(norm: string): string[] | null {
  const tokens = norm.split(" ").filter(Boolean);
  for (const marker of NEGATION_MARKERS) {
    for (let i = 0; i + marker.length <= tokens.length; i++) {
      let hit = true;
      for (let k = 0; k < marker.length; k++) {
        if (tokens[i + k] !== marker[k]) {
          hit = false;
          break;
        }
      }
      if (hit) return [...tokens.slice(0, i), ...tokens.slice(i + marker.length)];
    }
  }
  return null;
}

/** ¿Es `needle` una subsecuencia de `hay` (mismo orden, no necesariamente contigua)? */
function isSubsequence(needle: string[], hay: string[]): boolean {
  let i = 0;
  for (const t of hay) {
    if (i < needle.length && t === needle[i]) i++;
  }
  return i === needle.length;
}

/** Los tokens de `hay` que el emparejamiento voraz de la subsecuencia `needle` deja fuera, en orden. */
function subsequenceLeftover(needle: string[], hay: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  for (const t of hay) {
    if (i < needle.length && t === needle[i]) i++;
    else out.push(t);
  }
  return out;
}

/**
 * 0.1.131 (H-6 resto): el marco `needle` leído sobre `hay` como la
 * subsecuencia de arriba, pero con los tokens de RELLENO de la aguja
 * (NEGATION_LEFTOVER_OK) saltables: la corrección inglesa con «isn't»
 * pierde la cópula que el afirmado sí trae («my cat isn't called
 * Luna» contra «my cat is called Luna»: el marcador se llevó el «is»
 * y la subsecuencia estricta no casaba). Devuelve el sobrante de
 * `hay`, o null si algún token de contenido de la aguja no casa o
 * casan menos de dos (un marco de un solo token no dirime nada).
 */
function matchFrameLeftover(needle: string[], hay: string[]): string[] | null {
  const out: string[] = [];
  let i = 0;
  let contentMatched = 0;
  for (const t of hay) {
    // Saltar el relleno de la aguja que no es este token.
    while (i < needle.length && needle[i] !== t && NEGATION_LEFTOVER_OK.has(needle[i])) i++;
    if (i < needle.length && needle[i] === t) {
      if (!NEGATION_LEFTOVER_OK.has(needle[i])) contentMatched++;
      i++;
    } else {
      out.push(t);
    }
  }
  // El relleno que la aguja traiga al final también es saltable;
  // el contenido, no.
  while (i < needle.length && NEGATION_LEFTOVER_OK.has(needle[i])) i++;
  if (i < needle.length) return null;
  if (contentMatched < 2) return null;
  return out;
}

/** Las palabras de «ninguna cosa» de los tres idiomas, para la clase (C) de restMatches. */
const NOTHING_VALUE_TOKENS = new Set(["nada", "nothing", "none", "nenhum", "ninguno", "ninguna"]);

/**
 * ¿Comparten las dos un marco de al menos dos tokens y una cierra con
 * la palabra de «nada» donde la otra pone un valor? («no soy alérgico
 * a nada» contra «soy alérgico a la penicilina»: el mismo marco, y el
 * «nada» es el valor que el otro texto sustituye.)
 */
function swapsNothingForValue(nothingSide: string[], valueSide: string[]): boolean {
  let p = 0;
  while (p < nothingSide.length && p < valueSide.length && nothingSide[p] === valueSide[p]) p++;
  if (p < 2) return false;
  const nTail = nothingSide.slice(p);
  const vTail = valueSide.slice(p);
  return (
    nTail.length === 1 &&
    NOTHING_VALUE_TOKENS.has(nTail[0]) &&
    vTail.length >= 1 &&
    !vTail.some((t) => NOTHING_VALUE_TOKENS.has(t))
  );
}

/**
 * ¿Casa el resto (sin el marcador) con el otro texto?
 *  - igual, o
 *  - uno contiene al otro con frontera y lo que sobra es relleno (es el
 *    mismo hecho: la tabla de PC), o
 *  - `allowDetail`: el resto NEGADO es el núcleo y el otro lo contiene con
 *    más detalle («mi perro no se llama Toby» contra «mi perro se llama Toby
 *    y es café»). Ese par no lo dirime PC (conviven): aquí sí, porque dos
 *    filas que se contradicen no pueden entrar juntas en el contexto. Solo
 *    cuando el detalle está en el lado AFIRMADO: «no me gusta el café frío»
 *    contra «me gusta el café» no es par (el negado dice más).
 *
 * 0.1.130 (H-6 de la auditoría sobre la 0.1.129): la medición, guardando
 * de verdad, cobró tres clases más escapando de la contención contigua,
 * y entran como cláusulas tras las de arriba, bajo el mismo
 * `allowDetail` (el detalle sigue valiendo solo en el lado afirmado):
 *  - (A) el detalle EN MEDIO del núcleo afirmado: el resto negado es
 *    subsecuencia del afirmado («no tengo hijos» contra «tengo dos
 *    hijos», «no tengo perro» contra «tengo un perro»);
 *  - (B) la corrección con valor de reemplazo que REPITE el marco: el
 *    afirmado es subsecuencia del resto negado y lo que sobra es
 *    relleno o abre repitiendo una palabra del afirmado («…no se
 *    llama Toby, se llama Max», «…ya no vivo en Madrid, vivo en
 *    Lima», «…ya no es rojo, es azul»). «…no se llama Toby ni Rex»
 *    no abre repitiendo el marco y sigue conviviendo;
 *  - (C) la sustitución por «nada» en el mismo marco
 *    (swapsNothingForValue, en las dos direcciones).
 */
function restMatches(restTokens: string[], other: string, allowDetail: boolean): boolean {
  const rest = restTokens.join(" ");
  if (!rest) return false;
  if (rest === other) return true;
  const otherTokens = other.split(" ").filter(Boolean);
  if (allowDetail && otherTokens.length > restTokens.length && containsWithWordBoundary(other, rest)) return true;
  const [longer, shorter] = restTokens.length >= otherTokens.length ? [restTokens, otherTokens] : [otherTokens, restTokens];
  const longerStr = longer.join(" ");
  const shorterStr = shorter.join(" ");
  if (shorterStr && containsWithWordBoundary(longerStr, shorterStr)) {
    const padded = ` ${longerStr} `;
    const idx = padded.indexOf(` ${shorterStr} `);
    const leftover = [
      ...padded.slice(0, idx).split(" ").filter(Boolean),
      ...padded.slice(idx + shorterStr.length + 2).split(" ").filter(Boolean),
    ];
    if (leftover.every((t) => NEGATION_LEFTOVER_OK.has(t))) return true;
  }
  if (!allowDetail) return false;
  // (A) el detalle en medio del núcleo afirmado.
  if (otherTokens.length > restTokens.length && isSubsequence(restTokens, otherTokens)) return true;
  // (B) la corrección con reemplazo que repite el marco.
  // 0.1.131 (H-6 resto): el marco se lee con matchFrameLeftover
  // (el relleno de la aguja es saltable: el «is» que «isn't» se
  // llevó) y el sobrante admite tres formas, medidas una a una:
  // solo relleno o palabras de «nada» (el intensificador «no me
  // gusta nada el té» deja solo «nada» fuera del marco), que abra
  // repitiendo una palabra del afirmado (la forma de la 0.1.130),
  // o que repita una palabra de contenido del afirmado en
  // cualquier punto de la cola: la corrección puede abrir con su
  // sujeto o con relleno antes de repetir el marco («she's
  // called Nala», «ahora trabajo en una escuela»). El sobrante
  // que no repite el marco sigue conviviendo («ni Rex», «con
  // leche», «tres» contra «dos»).
  if (restTokens.length > otherTokens.length) {
    const leftover = matchFrameLeftover(otherTokens, restTokens);
    if (leftover !== null) {
      // El intensificador inglés «at all» vale como relleno solo
      // como pareja pegada («I don't like coffee at all»): se
      // retira UNA pareja adyacente antes de juzgar el sobrante,
      // y «all» suelto sigue siendo contenido («I don't like all
      // the coffee» convive).
      const atAll = leftover.findIndex((t, k) => t === "at" && leftover[k + 1] === "all");
      const judged = atAll >= 0 ? [...leftover.slice(0, atAll), ...leftover.slice(atAll + 2)] : leftover;
      if (judged.every((t) => NEGATION_LEFTOVER_OK.has(t) || NOTHING_VALUE_TOKENS.has(t))) return true;
      if (leftover.length > 0 && otherTokens.includes(leftover[0])) return true;
      if (leftover.some((t) => !NEGATION_LEFTOVER_OK.has(t) && otherTokens.includes(t))) return true;
    }
  }
  // (C) la sustitución por «nada» en el mismo marco.
  if (swapsNothingForValue(restTokens, otherTokens) || swapsNothingForValue(otherTokens, restTokens)) return true;
  return false;
}

/** ¿Uno de los dos lleva un marcador de negación y el otro no? */
export function polarityDiffers(a: string, b: string): boolean {
  const x = normalizeFactText(a);
  const y = normalizeFactText(b);
  return (stripNegationMarker(x) !== null) !== (stripNegationMarker(y) !== null);
}

/**
 * 0.1.128 (auditoría profunda M-4): ¿se contradicen? Uno de los dos es el
 * otro con un marcador de negación (al frente o en medio) y el resto casa.
 * Es una CORRECCIÓN, nunca un duplicado: gana lo último dicho. La comparten
 * la traída (findSimilarFact) y el dirimen (saveFact): si solo se
 * extendiera una, la clase volvería por la otra puerta.
 */
export function negationContradiction(a: string, b: string): boolean {
  const x = normalizeFactText(a);
  const y = normalizeFactText(b);
  if (!x || !y || x === y) return false;
  const rx = stripNegationMarker(x);
  const ry = stripNegationMarker(y);
  // Los dos negados («no tomo café» / «no tomo té»): no es este caso.
  if (rx !== null && ry !== null) return false;
  if (rx !== null && restMatches(rx, y, true)) return true;
  if (ry !== null && restMatches(ry, x, true)) return true;
  return false;
}

/**
 * Normaliza un texto para COMPARAR facts: minúsculas, sin puntuación,
 * espacios simples y diacríticos plegados.
 *
 * N-03: «Lucía» y «Lucia» son el mismo hecho escrito dos veces (con y
 * sin acentos) y, sin plegar, su Jaccard caía a 0,67 < 0,75: el
 * duplicado convivía. Se pliega con la receta de la casa (NFD + fuera
 * marcas U+0300–U+036F) en este único punto, por el que pasan
 * findSimilarFact, mergeFactContent y factSimilarity. La «ñ» se
 * protege con un marcador antes de plegar y se restaura después:
 * «un año» y «un ano» son hechos distintos y NO deben colisionar.
 * Esto solo normaliza la comparación — el contenido guardado
 * conserva la ortografía del usuario; esta función nunca produce
 * el texto que se persiste.
 */
const ENYE_MARK = "\uE001";
export function normalizeFactText(s: string): string {
  return (s ?? "")
    .toLowerCase()
    // L-30 (lote de la casa, 2026-11-29): la énclise portuguesa con guion
    // («chama-se») es el mismo hecho que la próclise («se chama»), pero la
    // puntuación de abajo parte el guion y deja «chama se», que no casa
    // con «se chama» ni por igualdad ni por contención: el par negado
    // («não se chama» / «chama-se») escapaba al dirimen de M-4 y las dos
    // filas convivían. Se colapsa el orden enclítico del reflexivo aquí,
    // sobre el guion y antes de partirlo; esto solo normaliza la
    // comparación, nunca el texto que se persiste.
    .replace(/(\p{L}+)-se(?![\p{L}])/gu, "se $1")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\u00F1/g, ENYE_MARK)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\uE001/g, "\u00F1")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Similitud Jaccard sobre palabras. 1 = idénticos, 0 = sin palabras en común.
 */
export function factSimilarity(a: string, b: string): number {
  const wa = new Set(normalizeFactText(a).split(" ").filter(Boolean));
  const wb = new Set(normalizeFactText(b).split(" ").filter(Boolean));
  if (wa.size === 0 || wb.size === 0) return 0;
  let inter = 0;
  for (const w of wa) if (wb.has(w)) inter++;
  return inter / (wa.size + wb.size - inter);
}

/**
 * Busca un fact existente muy similar al contenido dado.
 * Detecta: contenido idéntico normalizado, uno contenido en el otro,
 * o similitud Jaccard >= 0.75.
 *
 * R1-2026-10-08: `onlySource` acota la comparación a facts de la misma
 * fuente. Un fact de un peer NUNCA debe matchear (y por tanto sobrescribir)
 * un fact del dueño: el contenido remoto no es confiable.
 */
export async function findSimilarFact(
  content: string,
  onlySource?: Fact["source"]
): Promise<Fact | null> {
  const norm = normalizeFactText(content);
  if (!norm) return null;
  const facts = await getFacts(500);
  for (const f of facts) {
    if (onlySource && f.source !== onlySource) continue;
    const fn = normalizeFactText(f.content);
    if (!fn) continue;
    if (fn === norm) return f;
    // 0.1.128 (M-4): la negación también trae (los pares miden 0,56–0,71 y
    // ni la contención ni el Jaccard los cazaban: convivían contradictorios).
    if (negationContradiction(content, f.content)) return f;
    // Distinta polaridad sin contradicción («no me gusta el café frío» /
    // «me gusta el café»): son dos hechos compatibles; ninguna fusión.
    if (polarityDiffers(content, f.content)) continue;
    // 0.1.128 (M-4): contención con frontera de palabra.
    if (containsWithWordBoundary(fn, norm) || containsWithWordBoundary(norm, fn)) return f;
    if (factSimilarity(content, f.content) >= 0.75) return f;
  }
  return null;
}

/**
 * N-02: busca un fact de la misma fuente que instancia el mismo
 * atributo cerrado que el contenido entrante. Devuelve si hay que
 * fusionar en su fila (replace=false) o si es una corrección sobre un
 * atributo de valor único (replace=true: gana lo nuevo). La acotación
 * por fuente es la de R1, heredada: un fact de un peer nunca absorbe
 * ni reemplaza uno del dueño, ni al revés.
 */
async function findAttributeFact(
  content: string,
  onlySource: Fact["source"]
): Promise<{ fact: Fact; replace: boolean } | null> {
  const incoming = factAttribute(content);
  if (!incoming) return null;
  const facts = await getFacts(500);
  let replaceCandidate: Fact | null = null;
  for (const f of facts) {
    if (f.source !== onlySource) continue;
    const stored = factAttribute(f.content);
    if (!stored || stored.key !== incoming.key) continue;
    if (!incoming.singleValued) return { fact: f, replace: false };
    if (attributeValuesMatch(incoming, stored)) return { fact: f, replace: false };
    // Corrección posible; se sigue por si otra fila sí fusiona.
    if (!replaceCandidate) replaceCandidate = f;
  }
  return replaceCandidate ? { fact: replaceCandidate, replace: true } : null;
}

export async function getFacts(limit = 100): Promise<Fact[]> {
  const db = await getMemoryDb();
  const rows = await db.getAllAsync<any>(
    "SELECT id, content, category, confidence, source, created_at AS createdAt, updated_at AS updatedAt FROM facts ORDER BY updated_at DESC LIMIT ?;",
    [limit]
  );
  return rows as Fact[];
}

/**
 * R1 FIX 2026-10-08: facts del PROPIETARIO solamente, para inyectar en el
 * contexto de sus conversaciones. Los facts con source='peer' (escritos por
 * un NIDO par vía task:remember) NUNCA entran aquí: son contenido remoto no
 * confiable y permitirlos sería inyección de prompt persistente en el agente
 * del dueño (sobrevive reboots: SQLite).
 *
 * Allowlist explícita ('user','inferred'), NO `!= 'peer'`: una fuente futura
 * desconocida no entra al contexto por defecto (fail-closed). Si algún día
 * se quiere consultar memoria de peers, debe ser por una vía separada y
 * explícitamente marcada como no confiable, nunca por el snapshot ambiental.
 */
export async function getOwnerFacts(limit = 100): Promise<Fact[]> {
  const db = await getMemoryDb();
  const rows = await db.getAllAsync<any>(
    "SELECT id, content, category, confidence, source, created_at AS createdAt, updated_at AS updatedAt FROM facts WHERE source IN ('user','inferred') ORDER BY updated_at DESC LIMIT ?;",
    [limit]
  );
  // 0.1.128 (M-4): las filas contradictorias que guardó una versión
  // anterior no entran juntas en el contexto: gana la más reciente.
  return dropContradictedFacts(rows as Fact[]);
}

/**
 * 0.1.128 (auditoría profunda M-4): de una lista ordenada de más nueva a
 * más vieja, quita cada hecho que contradice (negationContradiction) a uno
 * más nuevo de la MISMA fuente. Para las filas que una versión anterior
 * dejó conviviendo; las nuevas ya se dirimen al guardar.
 */
export function dropContradictedFacts(facts: Fact[]): Fact[] {
  const kept: Fact[] = [];
  for (const f of facts) {
    if (kept.some((k) => k.source === f.source && negationContradiction(k.content, f.content))) continue;
    kept.push(f);
  }
  return kept;
}

export async function deleteFact(id: string): Promise<void> {
  await writeOwnTransaction(async (db) => {
    await db.runAsync("DELETE FROM facts WHERE id = ?;", [id]);
  });
}

// ---------------------------------------------------------- preferences

export async function setPreference(key: string, value: string): Promise<void> {
  // H6-2026-10-06: cap por ítem.
  const cappedValue = (value ?? "").slice(0, MAX_PREFERENCE_VALUE_CHARS);
  await writeOwnTransaction(async (db) => {
    await db.runAsync(
      "INSERT INTO preferences (key, value, updated_at) VALUES (?, ?, datetime('now')) " +
        "ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now');",
      [key, cappedValue]
    );
  });
}

export async function getPreference(key: string): Promise<string | null> {
  const db = await getMemoryDb();
  const row = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM preferences WHERE key = ?;",
    [key]
  );
  return row?.value ?? null;
}

export async function getAllPreferences(): Promise<Preference[]> {
  const db = await getMemoryDb();
  const rows = await db.getAllAsync<any>(
    "SELECT key, value, updated_at AS updatedAt FROM preferences ORDER BY key;"
  );
  return rows as Preference[];
}

// -------------------------------------------------------------- people

export async function savePerson(input: {
  name: string;
  relationship?: string;
  notes?: string;
}): Promise<Person> {
  // DEDUP 2026-10-07: si ya existe una persona con el mismo nombre (case-insensitive),
  // actualizar en vez de duplicar.
  const existing = await getPeople();
  const normalized = input.name.toLowerCase().trim();
  const dup = existing.find((p) => p.name.toLowerCase().trim() === normalized);
  if (dup) {
    const updated: Person = {
      ...dup,
      relationship: input.relationship ?? dup.relationship,
      notes: input.notes?.slice(0, MAX_PERSON_NOTES_CHARS) ?? dup.notes,
      updatedAt: new Date().toISOString(),
    };
    await writeOwnTransaction(async (db) => {
      await db.runAsync(
        "UPDATE people SET relationship = ?, notes = ?, updated_at = ? WHERE id = ?;",
        [updated.relationship ?? null, updated.notes ?? null, updated.updatedAt, dup.id]
      );
    });
    return updated;
  }

  // Lote 0.1.132 (auditoría n.º 2, A-1): la relación de valor
  // único (el cónyuge) se dirime por relación, espejo del
  // dedup por nombre de arriba y del marco name:rel de
  // factAttribute. savePerson deduplicaba solo por nombre:
  // la corrección del nombre del cónyuge («mi esposa se
  // llama Ana» → «…María») creaba una segunda ficha con la
  // misma relación y las dos se servían. Si ya hay una ficha
  // con esa relación canónica y otro nombre, la ficha se
  // RENOMBRA (gana lo último dicho), no se duplica. Solo
  // cónyuge: hermano, hijo y demás admiten varios.
  const SPOUSE_REL_CANON: Record<string, string> = {
    esposa: "esposa", wife: "esposa",
    esposo: "esposo", marido: "esposo", husband: "esposo",
  };
  const relFold = (s: string): string =>
    s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
  const inCanon = input.relationship ? SPOUSE_REL_CANON[relFold(input.relationship)] : undefined;
  if (inCanon) {
    const spouseCard = existing.find(
      (p) => p.relationship && SPOUSE_REL_CANON[relFold(p.relationship)] === inCanon
    );
    if (spouseCard) {
      const updated: Person = {
        ...spouseCard,
        name: input.name,
        notes: input.notes?.slice(0, MAX_PERSON_NOTES_CHARS) ?? spouseCard.notes,
        updatedAt: new Date().toISOString(),
      };
      await writeOwnTransaction(async (db) => {
        await db.runAsync(
          "UPDATE people SET name = ?, notes = ?, updated_at = ? WHERE id = ?;",
          [updated.name, updated.notes ?? null, updated.updatedAt, spouseCard.id]
        );
      });
      return updated;
    }
  }

  const person: Person = {
    id: newId(),
    name: input.name,
    relationship: input.relationship,
    // H6-2026-10-06: cap por ítem.
    notes: input.notes?.slice(0, MAX_PERSON_NOTES_CHARS),
    updatedAt: new Date().toISOString(),
  };
  await writeOwnTransaction(async (db) => {
    await db.runAsync(
      "INSERT INTO people (id, name, relationship, notes, updated_at) VALUES (?, ?, ?, ?, ?);",
      [person.id, person.name, person.relationship ?? null, person.notes ?? null, person.updatedAt]
    );
  });
  return person;
}

export async function getPeople(): Promise<Person[]> {
  const db = await getMemoryDb();
  const rows = await db.getAllAsync<any>(
    "SELECT id, name, relationship, notes, updated_at AS updatedAt FROM people ORDER BY updated_at DESC;"
  );
  return rows as Person[];
}

export async function deletePerson(id: string): Promise<void> {
  await writeOwnTransaction(async (db) => {
    await db.runAsync("DELETE FROM people WHERE id = ?;", [id]);
  });
}

// ----------------------------------------------------------- daily log

export async function logDay(entry: string, day?: string): Promise<DailyLogEntry> {
  const item: DailyLogEntry = {
    id: newId(),
    day: day ?? new Date().toISOString().slice(0, 10),
    entry,
    createdAt: new Date().toISOString(),
  };
  await writeOwnTransaction(async (db) => {
    await db.runAsync("INSERT INTO daily_log (id, day, entry, created_at) VALUES (?, ?, ?, ?);", [
      item.id,
      item.day,
      item.entry,
      item.createdAt,
    ]);
  });
  return item;
}

export async function getRecentLog(limit = 20): Promise<DailyLogEntry[]> {
  const db = await getMemoryDb();
  const rows = await db.getAllAsync<any>(
    "SELECT id, day, entry, created_at AS createdAt FROM daily_log ORDER BY created_at DESC LIMIT ?;",
    [limit]
  );
  return rows as DailyLogEntry[];
}

/** Todo lo que el agente inyecta en el contexto de cada conversación. */
export async function snapshot(): Promise<MemorySnapshot> {
  const [facts, preferences, people, recentLog] = await Promise.all([
    // R1: solo facts del propietario. Los facts de peers (source='peer')
    // quedan fuera del contexto por diseño (ver getOwnerFacts).
    getOwnerFacts(50),
    getAllPreferences(),
    getPeople(),
    getRecentLog(10),
  ]);
  return { facts, preferences, people, recentLog };
}

/**
 * Borrado total: cierra y elimina la base. La clave del Keystore se borra aparte.
 *
 * Semántica wipe-terminal (ver rag/db.resetDatabase): el epoch se invalida
 * primero y de forma síncrona, así que el trabajo encolado bajo el ciclo de
 * vida anterior falla explícitamente (DbLifecycleEndedError) en vez de
 * reabrir/repoblar la base. Sin drenaje del trabajo en vuelo (ver
 * resetDatabase §2): el reset completa aunque una transacción vieja siga
 * abierta; la terminalidad la garantizan el bump síncrono + unlink +
 * checkGone. El cierre es best-effort. R1: una base ausente es "ya limpia";
 * cualquier otro error de borrado se propaga.
 */
/**
 * DELEGADO al DatabaseManager: wipe centralizado para todos los stores.
 * Después del wipe, ningún store puede recuperar datos viejos.
 */
export async function clearMemoryDb(): Promise<void> {
  await wipeDatabase();
}

// ---------------------------------------------------------------- notes

export interface AgentNote {
  id: string;
  title: string;
  body: string;
  created_at: string;
  updated_at: string;
}

/** Guarda una nota en la base cifrada. Devuelve la nota creada. */
export async function saveNote(input: {
  title: string;
  body?: string;
  /**
   * 2026-12-05 (importar memoria): las fechas originales de una nota
   * importada. Sin ellas, la nota nace ahora, como siempre.
   */
  createdAt?: string;
  updatedAt?: string;
}): Promise<AgentNote> {
  // 0.1.20 (evidencia Tab A9+): la ruta determinista deriva el título de
  // las primeras palabras del cuerpo, así que en notas cortas título y
  // cuerpo quedaban idénticos y la lista de notas los pintaba duplicados.
  // Una nota cuyo cuerpo ES el título es una nota solo-título: cuerpo "".
  const rawBody = input.body ?? "";
  const bodyIsTitle = rawBody.trim().replace(/(?<![.,;:!?¡¿])[.,;:!?¡¿]+$/, "") === input.title.trim();
  const note: AgentNote = {
    id: newId(),
    title: input.title,
    body: bodyIsTitle ? "" : rawBody,
    created_at: input.createdAt ?? new Date().toISOString(),
    updated_at: input.updatedAt ?? input.createdAt ?? new Date().toISOString(),
  };
  await writeOwnTransaction(async (db) => {
    await db.runAsync(
      "INSERT INTO agent_notes (id, title, body, created_at, updated_at) VALUES (?, ?, ?, ?, ?);",
      [note.id, note.title, note.body, note.created_at, note.updated_at]
    );
  });
  return note;
}

/**
 * 0.1.20: normaliza notas ya guardadas con cuerpo idéntico al título
 * (ver saveNote): al leer se presentan como solo-título, sin migrar la
 * base — las filas viejas dejan de verse duplicadas en la lista y al
 * leerlas en voz alta no se repite la misma frase dos veces.
 */
function collapseTitleBody(note: AgentNote): AgentNote {
  if (note.body && note.body.trim().replace(/(?<![.,;:!?¡¿])[.,;:!?¡¿]+$/, "") === note.title.trim()) {
    return { ...note, body: "" };
  }
  return note;
}

/** Lista las notas (título + fecha), más recientes primero. */
export async function listNotes(limit = 50): Promise<AgentNote[]> {
  const db = await getMemoryDb();
  const rows = await db.getAllAsync<AgentNote>(
    "SELECT id, title, body, created_at, updated_at FROM agent_notes ORDER BY created_at DESC LIMIT ?;",
    [limit]
  );
  return rows.map(collapseTitleBody);
}

/** Lee una nota completa por id. Null si no existe. */
export async function getNote(id: string): Promise<AgentNote | null> {
  const db = await getMemoryDb();
  const row = await db.getFirstAsync<AgentNote>(
    "SELECT id, title, body, created_at, updated_at FROM agent_notes WHERE id = ?;",
    [id]
  );
  return row ? collapseTitleBody(row) : null;
}

/** Cambia el texto de una nota sin tocar su título ni su fecha de creación (las listas). */
export async function updateNoteBody(id: string, body: string): Promise<void> {
  await writeOwnTransaction(async (db) => {
    await db.runAsync("UPDATE agent_notes SET body = ?, updated_at = ? WHERE id = ?;", [body, new Date().toISOString(), id]);
  });
}

/** Elimina una nota por id. */
export async function deleteNote(id: string): Promise<void> {
  await writeOwnTransaction(async (db) => {
    await db.runAsync("DELETE FROM agent_notes WHERE id = ?;", [id]);
  });
}

// ---------------------------------------------------------------- reminders

export interface AgentReminder {
  id: string;
  text: string;
  due_at: string | null;
  done: number;
  created_at: string;
  /** 0.1.32: «day»/«week» si se repite; null si es de una vez. */
  repeat?: ReminderRepeat | null;
  /** S8: la hora del reloj pedida (minutos desde medianoche), si el
   * recordatorio se repite; la guarda agent_reminder_clock. */
  minute_of_day?: number | null;
  /** SN-5: el día pedido (agent_reminder_day), si el recordatorio se repite. */
  req_weekday?: number | null;
  req_month_day?: number | null;
  req_month?: number | null;
}

const REMINDER_COLS =
  "r.id AS id, r.text AS text, r.due_at AS due_at, r.done AS done, r.created_at AS created_at, COALESCE(rr.every, rc.every) AS repeat, ck.minute_of_day AS minute_of_day, dy.weekday AS req_weekday, dy.month_day AS req_month_day, dy.month AS req_month";
const REMINDER_FROM =
  "agent_reminders r LEFT JOIN agent_reminder_repeat rr ON rr.reminder_id = r.id LEFT JOIN agent_reminder_repeat_cal rc ON rc.reminder_id = r.id LEFT JOIN agent_reminder_clock ck ON ck.reminder_id = r.id LEFT JOIN agent_reminder_day dy ON dy.reminder_id = r.id";

/** SN-5: guarda (o rehace) el día pedido de un recordatorio que se repite. */
async function writeReminderDay(db: { runAsync: (sql: string, params: unknown[]) => Promise<unknown> }, id: string, at: Date): Promise<void> {
  const d = reminderDayOf(at);
  await db.runAsync(
    "INSERT OR REPLACE INTO agent_reminder_day (reminder_id, weekday, month_day, month) VALUES (?, ?, ?, ?);",
    [id, d.weekday, d.monthDay, d.month]
  );
}

/**
 * SN-5: los recordatorios repetidos de antes de esta versión no tienen día
 * guardado. El arranque se lo pone con la lectura local de hoy (la misma
 * que se usaba hasta ahora), y desde ahí un cambio de zona ya no lo mueve.
 */
export async function backfillReminderDay(id: string, at: Date): Promise<void> {
  if (Number.isNaN(at.getTime())) return;
  await writeOwnTransaction(async (db) => {
    const exists = await db.getFirstAsync<{ n: number }>("SELECT 1 AS n FROM agent_reminder_day WHERE reminder_id = ?;", [id]);
    if (!exists) await writeReminderDay(db, id, at);
  });
}

/** Crea un recordatorio. due_at en ISO-8601 o null (sin fecha). */
export async function saveReminder(input: {
  text: string;
  dueAt?: string | null;
  /** 0.1.32: se repite cada día/semana (necesita fecha). */
  repeat?: ReminderRepeat | null;
}): Promise<AgentReminder> {
  return (await saveReminderWithStatus(input)).reminder;
}

/**
 * Auditoría 2026-12-15 (MF12): como saveReminder, pero dice si lo creó o
 * si devolvió uno idéntico que ya existía. El «deshacer» solo puede
 * apuntar a lo que se acaba de crear: antes, pedir dos veces el mismo
 * recordatorio y deshacer borraba el ORIGINAL.
 */
export async function saveReminderWithStatus(input: {
  text: string;
  dueAt?: string | null;
  repeat?: ReminderRepeat | null;
}): Promise<{ reminder: AgentReminder; created: boolean }> {
  // DEDUP 2026-10-07: no crear duplicado si ya existe uno pendiente similar.
  // M6 FIX: también comparar dueAt. Si el texto coincide pero la fecha es
  // diferente, no es duplicado (el usuario cambió la fecha).
  const existing = await listReminders(50);
  const normalized = input.text.toLowerCase().trim();
  const dueAtNorm = input.dueAt ?? null;
  const repeat = isReminderRepeat(input.repeat) && dueAtNorm ? input.repeat : null;
  const dup = existing.find(
    (r) =>
      !r.done &&
      r.text.toLowerCase().trim() === normalized &&
      (r.due_at ?? null) === dueAtNorm &&
      (r.repeat ?? null) === repeat
  );
  if (dup) return { reminder: dup, created: false };

  const reminder: AgentReminder = {
    id: newId(),
    text: input.text,
    due_at: input.dueAt ?? null,
    done: 0,
    created_at: new Date().toISOString(),
    repeat,
  };
  await writeOwnTransaction(async (db) => {
    await db.runAsync(
      "INSERT INTO agent_reminders (id, text, due_at, done, created_at) VALUES (?, ?, ?, 0, ?);",
      [reminder.id, reminder.text, reminder.due_at, reminder.created_at]
    );
    if (repeat) {
      const table = isCalendarRepeat(repeat) ? "agent_reminder_repeat_cal" : "agent_reminder_repeat";
      await db.runAsync(`INSERT INTO ${table} (reminder_id, every) VALUES (?, ?);`, [reminder.id, repeat]);
      // Auditoría 2026-12-15 (MF7): la hora del reloj pedida, para que un
      // cambio de hora no la corra para siempre.
      const at = new Date(reminder.due_at as string);
      if (!Number.isNaN(at.getTime())) {
        await db.runAsync("INSERT OR REPLACE INTO agent_reminder_clock (reminder_id, minute_of_day) VALUES (?, ?);", [
          reminder.id,
          at.getHours() * 60 + at.getMinutes(),
        ]);
        // SN-5: y el día pedido, para que un cambio de zona no lo mueva.
        await writeReminderDay(db, reminder.id, at);
      }
    }
  });
  return { reminder, created: true };
}

/** Recordatorios pendientes (no hechos), ordenados por fecha. */
export async function listReminders(limit = 50): Promise<AgentReminder[]> {
  const db = await getMemoryDb();
  return db.getAllAsync<AgentReminder>(
    `SELECT ${REMINDER_COLS} FROM ${REMINDER_FROM} WHERE r.done = 0 ORDER BY r.due_at IS NULL, r.due_at ASC LIMIT ?;`,
    [limit]
  );
}

/** Pendientes cuya fecha ya pasó (para avisar al abrir la app). */
export async function getDueReminders(nowIso?: string): Promise<AgentReminder[]> {
  const now = nowIso ?? new Date().toISOString();
  const db = await getMemoryDb();
  return db.getAllAsync<AgentReminder>(
    `SELECT ${REMINDER_COLS} FROM ${REMINDER_FROM} WHERE r.done = 0 AND r.due_at IS NOT NULL AND r.due_at <= ? ORDER BY r.due_at ASC;`,
    [now]
  );
}

/**
 * Marca un recordatorio como hecho. 0.1.32: si se repite, no se cierra: su
 * fecha avanza a la próxima vez (el sistema ya tiene programado el aviso
 * repetido; aquí solo se mantiene la lista al día).
 */
export async function completeReminder(id: string, now: Date = new Date()): Promise<void> {
  await writeOwnTransaction(async (db) => {
    const row = await db.getFirstAsync<{
      due_at: string | null;
      every: string | null;
      minute_of_day: number | null;
      req_weekday: number | null;
      req_month_day: number | null;
      req_month: number | null;
    }>(
      `SELECT r.due_at AS due_at, COALESCE(rr.every, rc.every) AS every, ck.minute_of_day AS minute_of_day, dy.weekday AS req_weekday, dy.month_day AS req_month_day, dy.month AS req_month FROM ${REMINDER_FROM} WHERE r.id = ?;`,
      [id]
    );
    if (row && isReminderRepeat(row.every) && row.due_at) {
      // Si el aviso llega un poco ANTES de su hora (alarma inexacta), la
      // vez actual cuenta como entregada: se avanza desde la mayor.
      // SN-5: la vez actual, en la zona de ahora, cae en el día pedido
      // (tras un cambio de zona el día local del instante puede ser otro,
      // y avanzar desde él arrastraba el desplazamiento para siempre).
      const due = dateWithReminderSchedule(
        new Date(row.due_at),
        row.every,
        row.minute_of_day,
        reminderDayFromRow(row.req_weekday, row.req_month_day, row.req_month)
      );
      const after = due.getTime() > now.getTime() ? due : now;
      const next = nextOccurrence(due, row.every, after, clockFromMinuteOfDay(row.minute_of_day));
      await db.runAsync("UPDATE agent_reminders SET due_at = ? WHERE id = ?;", [next.toISOString(), id]);
      return;
    }
    await db.runAsync("UPDATE agent_reminders SET done = 1 WHERE id = ?;", [id]);
  });
}

/**
 * Cambia la hora de un recordatorio (o lo vuelve a abrir si ya había
 * sonado). El que se repite sigue repitiéndose, desde la hora nueva.
 */
export async function moveReminder(id: string, dueAt: string): Promise<void> {
  const at = new Date(dueAt);
  if (Number.isNaN(at.getTime())) throw new Error("NIDO: invalid reminder date");
  await writeOwnTransaction(async (db) => {
    await db.runAsync("UPDATE agent_reminders SET due_at = ?, done = 0 WHERE id = ?;", [dueAt, id]);
    await db.runAsync("UPDATE agent_reminder_clock SET minute_of_day = ? WHERE reminder_id = ?;", [at.getHours() * 60 + at.getMinutes(), id]);
    // SN-5: el día pedido también es el nuevo (solo si se repite: los de
    // una vez no lo usan).
    const repeats = await db.getFirstAsync<{ n: number }>("SELECT 1 AS n FROM agent_reminder_clock WHERE reminder_id = ?;", [id]);
    if (repeats) await writeReminderDay(db, id, at);
  });
}

/** Cuánto tiempo después de sonar se entiende «pospón el recordatorio» como ese. */
const RUNG_RECENTLY_MS = 6 * 3_600_000;

/** El último recordatorio de una vez que sonó hace poco, o null. */
export async function lastRungReminder(now: Date = new Date()): Promise<AgentReminder | null> {
  const db = await getMemoryDb();
  return (
    (await db.getFirstAsync<AgentReminder>(
      `SELECT ${REMINDER_COLS} FROM ${REMINDER_FROM} WHERE r.done = 1 AND r.due_at IS NOT NULL AND r.due_at <= ? AND r.due_at >= ? ORDER BY r.due_at DESC LIMIT 1;`,
      [now.toISOString(), new Date(now.getTime() - RUNG_RECENTLY_MS).toISOString()]
    )) ?? null
  );
}

/** Elimina un recordatorio por id. */
export async function deleteReminder(id: string): Promise<void> {
  await writeOwnTransaction(async (db) => {
    await db.runAsync("DELETE FROM agent_reminder_repeat WHERE reminder_id = ?;", [id]);
    await db.runAsync("DELETE FROM agent_reminder_clock WHERE reminder_id = ?;", [id]);
    await db.runAsync("DELETE FROM agent_reminder_day WHERE reminder_id = ?;", [id]);
    await db.runAsync("DELETE FROM agent_reminder_repeat_cal WHERE reminder_id = ?;", [id]);
    await db.runAsync("DELETE FROM agent_reminders WHERE id = ?;", [id]);
  });
}
