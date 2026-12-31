/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import type * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import { canShareFiles, pickFiles, shareFile } from "../utils/systemDialogs";
import { extractPdfTextCapped, PdfTextError } from "./pdfText";
import { isOcrAvailable, recognizeImageText, recognizeScannedPdfPages, OCR_PROVENANCE_NOTE, OcrError, OcrLang } from "./ocr";
import { attachmentKind, KIND_SAMPLE_BYTES, MAX_OCR_PAGES, type UnsupportedReason } from "./attachmentPolicy";
import { embeddingEngine } from "../rag/embed";
import {
  getDbEpoch,
  insertChunk,
  insertChunkWithoutEmbedding,
  createCustomCollection,
  measureCollectionStoredBytes,
  deleteCustomCollection,
  deleteOrphanCollectionChunks,
  setCustomCollectionActive,
  listCustomCollections,
  getCollectionDocs,
  getMetaValue,
  setMetaValue,
  listAllCollectionDocFingerprints,
  listCollectionChunks,
  recordCollectionDocFingerprints,
  recordImportWarnings,
  listImportWarnings as listImportWarningsInDb,
  dismissImportWarnings as dismissImportWarningsInDb,
  CustomCollection,
  AllDocFingerprintRow,
  DocFingerprintRow,
  StoredImportWarning,
} from "../rag/db";
import { enforceStorageBudget, DEFAULT_DOC_STORAGE_BUDGET_BYTES } from "../rag/docStorageBudget";
import { sha256Hex } from "../models/sha256";
import { sanitizeUntrustedTitle } from "../agent/policy/policyEngine";

/**
 * User-supplied document import for the local knowledge base (Settings >
 * Knowledge Base > Import Documents). Formats:
 *
 * - .txt / .md: read as plain text.
 * - .csv: naive comma-split per line (no quoted-field escaping) - fine for
 *   simple exports, not a full CSV parser.
 * - .json: if it matches the same {title, source, body}[] shape used by the
 *   app's own downloadable corpus packs (assets/corpus/*.json), each entry
 *   is imported as its own doc; otherwise the whole file is chunked as text.
 * - .pdf: embedded/selectable text via modules/nido-pdf-text (Apache
 *   PDFBox-Android on-device, no network). Scanned pages (the whole
 *   PDF, or loose pages inside a mixed one) go through OCR via
 *   modules/nido-ocr (src/services/ocr.ts; design in
 *   docs/OCR_DESIGN.md) and enter as their own doc, marked with
 *   its OCR provenance. In a build without the module, an
 *   all-scanned import says so (error code scannedNoOcr) instead
 *   of a generic "no text".
 * - images (jpg/png/webp/gif/bmp/heic/heif/avif, by extension or by
 *   their own bytes via attachmentPolicy): printed text read with
 *   the same on-device OCR, provenance marked the same way.
 *   Password-protected PDFs are rejected with a clear error rather
 *   than attempted.
 */

const CHARS_PER_TOKEN = 4; // rough English-text heuristic, no tokenizer on-device
const CHUNK_CHARS = 500 * CHARS_PER_TOKEN;
const OVERLAP_CHARS = 50 * CHARS_PER_TOKEN;

export const SUPPORTED_MIME_TYPES = [
  "text/plain",
  "text/markdown",
  "text/csv",
  // Android llama así a un .csv: sin esta línea, el selector lo enseñaba en gris.
  "text/comma-separated-values",
  "application/json",
  // Auditoría IN-8 (2026-12-23): la app lee .html, .xml, .log, .tsv y .md,
  // pero el selector de Android los dejaba en gris. Van con sus nombres
  // habituales y, para el .md o el .log que el teléfono no sabe nombrar,
  // «application/octet-stream»: lo que no sea texto lo rechazan después
  // sus propios bytes (attachmentPolicy), como a las imágenes.
  "text/x-markdown",
  "text/html",
  "application/xhtml+xml",
  "text/xml",
  "application/xml",
  "text/x-log",
  "text/tab-separated-values",
  "application/octet-stream",
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/bmp",
  "image/heic",
  "image/heif",
  "image/avif",
];

/** Extensiones que el selector puede dar a una imagen (el despacho final lo deciden los bytes, attachmentPolicy). */
const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif", "bmp", "heic", "heif", "avif"]);
/** Extensiones de texto ya despachadas por su rama: no hace falta clasificarlas por magia. */
const TEXT_DISPATCH_EXTENSIONS = new Set(["txt", "md", "markdown", "csv", "tsv", "json", "html", "htm", "xhtml", "xml", "log"]);
/** Páginas web: entran por su texto, sin etiquetas (IN-8). */
const HTML_EXTENSIONS = new Set(["html", "htm", "xhtml"]);

/**
 * Offensive audit (0.1.18): limits. A 300 MB log picked by mistake was read
 * whole into a JS string (the app could be killed for memory) and then
 * embedded chunk by chunk for hours. 25 MB of text is ~12,000 pages; PDFs are
 * measured by the text they give (MAX_IMPORT_CHUNKS).
 */
export const MAX_IMPORT_TEXT_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_IMPORT_PDF_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_IMPORT_CHUNKS = 4000;
/** Más páginas que esto no se leen (un libro largo tiene ~1000). */
export const MAX_IMPORT_PDF_PAGES = 3000;

export type DocImportErrorCode =
  | "tooLarge"
  | "tooManyChunks"
  | "pdfPassword"
  | "pdfUnreadable"
  | "noText"
  | "scannedNoOcr"
  | "imageNoOcr"
  | "ocrFailed"
  /** Cura del ZIP: todo el lote era de un tipo que no se importa. */
  | "unsupported";

/** Error with a code the screen shows in the app language (message: for logs). */
export class DocImportError extends Error {
  readonly code: DocImportErrorCode;
  readonly vars: Record<string, string>;
  constructor(code: DocImportErrorCode, message: string, vars: Record<string, string> = {}) {
    super(message);
    this.name = "DocImportError";
    this.code = code;
    this.vars = vars;
  }
}

export interface ImportProgress {
  stage: "reading" | "ocr" | "chunking" | "embedding";
  chunkIndex?: number;
  chunkCount?: number;
}

/**
 * Auditoría 2026-10-29: cuántos trozos daría un texto de esta longitud, sin
 * trocearlo. Sirve para rechazar un texto enorme ANTES de crear miles de
 * trozos en memoria (un PDF pequeño puede descomprimirse en cientos de MB de
 * texto). Coincide con chunkText: 1 trozo hasta CHUNK_CHARS y después uno
 * cada CHUNK_CHARS − OVERLAP_CHARS caracteres.
 */
export function estimateChunkCount(length: number): number {
  if (length <= 0) return 0;
  if (length <= CHUNK_CHARS) return 1;
  return 1 + Math.ceil((length - CHUNK_CHARS) / (CHUNK_CHARS - OVERLAP_CHARS));
}

/** Caracteres que caben en `chunks` trozos (lo inverso de estimateChunkCount). */
export function maxCharsForChunks(chunks: number): number {
  if (chunks <= 0) return 0;
  return CHUNK_CHARS + (chunks - 1) * (CHUNK_CHARS - OVERLAP_CHARS);
}

function tooManyChunks(count: number): DocImportError {
  return new DocImportError("tooManyChunks", `Too much text: about ${count} chunks.`, {
    max: String(MAX_IMPORT_CHUNKS),
  });
}

function chunkText(text: string): string[] {
  const trimmed = text.trim();
  if (trimmed.length === 0) return [];
  if (trimmed.length <= CHUNK_CHARS) return [trimmed];

  const chunks: string[] = [];
  let start = 0;
  while (start < trimmed.length) {
    const end = Math.min(start + CHUNK_CHARS, trimmed.length);
    chunks.push(trimmed.slice(start, end));
    if (end >= trimmed.length) break;
    start = end - OVERLAP_CHARS;
  }
  return chunks;
}

/** Una fila de CSV en sus casillas: lo que va entre comillas no se parte. */
function csvCells(line: string, separator: string): string[] {
  if (!line.includes('"')) return line.split(separator);
  const out: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"' && quoted && line[i + 1] === '"') cell += line[++i];
    else if (c === '"') quoted = !quoted;
    else if (c === separator && !quoted) {
      out.push(cell);
      cell = "";
    } else cell += c;
  }
  return [...out, cell];
}

function csvToText(raw: string, separator?: string): string {
  const lines = raw.split(/\r?\n/).filter((line) => line.trim().length > 0);
  // Excel en español separa con punto y coma: manda el que más sale en la primera fila.
  const first = lines[0] ?? "";
  const by = separator ?? (first.split(";").length > first.split(",").length ? ";" : ",");
  return lines.map((line) => csvCells(line, by).join(" | ")).join("\n");
}

/** Etiquetas que cortan el texto: detrás va un salto de línea. */
const HTML_BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "br", "dd", "div", "dl", "dt", "figcaption", "figure",
  "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hr", "li", "main", "nav", "ol",
  "p", "pre", "section", "table", "tbody", "thead", "tfoot", "title", "tr", "ul",
]);
/** Etiquetas cuyo contenido no es texto para leer. */
const HTML_CONTENT_TAG_RE = /<\/?(?:head|body|main|article|section|header|footer|nav|div|p|h[1-6]|ul|ol|table|blockquote|pre)(?=[\s>])/gi;
const HTML_SKIP_CONTENT = new Set(["script", "style", "noscript", "template", "svg"]);
const HTML_NAMED_ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", laquo: "«", raquo: "»",
  aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", ntilde: "ñ", uuml: "ü",
  Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", Ntilde: "Ñ",
  ccedil: "ç", Ccedil: "Ç", atilde: "ã", otilde: "õ", acirc: "â", ecirc: "ê", ocirc: "ô", agrave: "à",
  iquest: "¿", iexcl: "¡", hellip: "…", ndash: "\u2013", mdash: "\u2014", euro: "€", copy: "©", reg: "®",
};
const TAG_NAME_RE = /<\/?([a-zA-Z][a-zA-Z0-9-]*)/y;
const ENTITY_RE = /&(#[xX][0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z]{2,8});/g;

function decodeEntity(whole: string, body: string): string {
  if (body[0] === "#") {
    const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
    if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "";
    return String.fromCodePoint(code);
  }
  return HTML_NAMED_ENTITIES[body] ?? whole;
}

/**
 * El texto que se lee de una página web (IN-8): sin etiquetas, sin scripts ni
 * estilos, con las entidades resueltas. Se recorre una sola vez con indexOf
 * (nada de regex con retroceso sobre un archivo de hasta 25 MB).
 */
export function htmlToText(raw: string): string {
  const parts: string[] = [];
  const n = raw.length;
  // Lo que ya se buscó y no se cierra en lo que queda: no se vuelve a buscar.
  const unclosed = new Set<string>();
  let i = 0;
  while (i < n) {
    const lt = raw.indexOf("<", i);
    if (lt < 0) {
      parts.push(raw.slice(i));
      break;
    }
    if (lt > i) parts.push(raw.slice(i, lt));
    if (raw.startsWith("<!--", lt)) {
      const end = unclosed.has("<!--") ? -1 : raw.indexOf("-->", lt + 4);
      if (end < 0) unclosed.add("<!--");
      // HT-1 (auditoría 2026-12-29): un comentario sin cerrar no se lleva la página.
      const loose = end < 0 ? raw.indexOf(">", lt + 4) : -1;
      i = end >= 0 ? end + 3 : loose < 0 ? n : loose + 1;
      continue;
    }
    if (raw.startsWith("<!", lt) || raw.startsWith("<?", lt)) {
      const end = raw.indexOf(">", lt);
      i = end < 0 ? n : end + 1;
      continue;
    }
    TAG_NAME_RE.lastIndex = lt;
    const m = TAG_NAME_RE.exec(raw);
    if (!m) {
      parts.push("<");
      i = lt + 1;
      continue;
    }
    const gt = raw.indexOf(">", lt);
    if (gt < 0) break;
    const name = m[1].toLowerCase();
    const closing = raw[lt + 1] === "/";
    i = gt + 1;
    if (!closing && HTML_SKIP_CONTENT.has(name) && raw[gt - 1] !== "/") {
      const closeRe = new RegExp(`</${name}\\s*>`, "gi");
      closeRe.lastIndex = i;
      const close = unclosed.has(name) ? null : closeRe.exec(raw);
      if (close) {
        i = close.index + close[0].length;
        continue;
      }
      unclosed.add(name);
      // HT-1: sin cierre, el resto del texto se perdía entero. Un <script> o un
      // <style> cortado llega hasta la próxima etiqueta de contenido; en los
      // demás se quita solo la etiqueta.
      if (name === "script" || name === "style") {
        HTML_CONTENT_TAG_RE.lastIndex = i;
        i = HTML_CONTENT_TAG_RE.exec(raw)?.index ?? n;
      }
      continue;
    }
    if (HTML_BLOCK_TAGS.has(name)) parts.push("\n");
    else if (!closing && (name === "td" || name === "th")) parts.push(" | ");
  }
  return parts
    .join("")
    .replace(ENTITY_RE, decodeEntity)
    .split("\n")
    .map((line) => {
      const clean = line.replace(/[ \t\f\v\u00a0\r]+/g, " ").trim();
      // La primera celda de una fila no lleva separador delante.
      return clean.startsWith("| ") ? clean.slice(2) : clean === "|" ? "" : clean;
    })
    .filter((line, k, all) => line.length > 0 || (k > 0 && all[k - 1].length > 0))
    .join("\n")
    .trim();
}

type ParsedDoc = { title: string; source: string; body: string; ocr?: boolean };

/** Lo que una importación va anotando para nombrar su error si al final no entra nada. */
interface ImportSink {
  emptyPdfNames: string[];
  ocrFailedNames: string[];
  /**
   * El OCR de páginas de un PDF que SÍ corrió y devolvió vacío
   * (no rechazó: resolvió sin texto), aporte lo que aporte su
   * capa de texto (Adversaria H-01: antes solo se anotaba sin
   * capa, y el PDF mixto callaba sus páginas escaneadas). Se
   * anota aparte de ocrFailedNames a propósito: el error de
   * vacío total distingue «resolvió vacío» (noText) de «la
   * llamada rechazó» (ocrFailed) — esa distinción es la que
   * separa las ramas del fallo en el aparato — y esta lista da
   * el nombre a los avisos por fichero.
   */
  ocrEmptyNames: string[];
  /**
   * L-14 (gemela de R15 H-3): las páginas escaneadas
   * leídas y las que había, por fichero, cuando el tope
   * MAX_OCR_PAGES cortó la lista. Sin esta anotación el
   * corte era invisible: el PDF entraba con las primeras
   * páginas y ninguna superficie sabía que faltaban.
   */
  ocrTruncatedByName: Map<string, { read: number; total: number }>;
  noOcrImageNames: string[];
  /**
   * La huella de cada rechazo de OCR, por nombre de fichero: el
   * código del OcrError y su mensaje acotado. Antes de R-06 P5 el
   * catch del importador tiraba el error entero y ni el código ni
   * el mensaje sobrevivían a ninguna superficie.
   */
  ocrErrorByName: Map<string, { code: string; message: string }>;
  /**
   * Cura del ZIP: el veredicto «unsupported» del clasificador,
   * cobrado por fin — cada fichero que el despacho rechazó por
   * su tipo, con su razón, para que el aviso por fichero y el
   * error de lote vacío lo nombren en vez de dejarlo caer a la
   * lectura como texto, que era la caída hasta esta cura.
   */
  rejectedUnsupportedByName: Map<string, UnsupportedReason>;
}

/** Tope del mensaje de error de OCR que se conserva: el del módulo nativo, sin contenido del usuario. */
const OCR_ERROR_MESSAGE_MAX = 200;

/**
 * Anota un rechazo de OCR conservando su huella (código y mensaje
 * acotado del OcrError), en vez del catch desnudo que lo enterraba.
 */
function noteOcrFailure(sink: ImportSink | undefined, filename: string, e: unknown): void {
  if (!sink) return;
  sink.ocrFailedNames.push(filename);
  const code = e instanceof OcrError ? e.code : "OCR_FAILED";
  const message = (e instanceof Error ? e.message : String(e)).slice(0, OCR_ERROR_MESSAGE_MAX);
  sink.ocrErrorByName.set(filename, { code, message });
}

/**
 * Por qué un fichero no aportó texto a una importación con éxito
 * (R-06 P5): el aviso que la Biblioteca enseña en la colección.
 * `ocrFailed` lleva la huella del rechazo (código y mensaje del
 * nativo, acotado); `ocrEmpty` es un OCR que corrió y volvió sin
 * texto; `imageNoOcr`, una imagen en una versión sin el módulo.
 */
export type ImportWarningReason =
  /** Cura del ZIP: el despacho lo rechazó por su tipo; no se leyó. */
  | "unsupported"
  | "ocrFailed"
  | "ocrEmpty"
  /** L-14: el tope de páginas escaneadas dejó páginas fuera (ver pagesRead/pagesTotal). */
  | "ocrTruncated"
  | "imageNoOcr"
  | "noText"
  /** C-06: el contenido ya vive en la biblioteca y no ha entrado. */
  | "alreadyImported"
  /** C-06: el contenido entra, pero es casi igual a un documento ya presente. */
  | "similarImported";

export interface ImportWarning {
  name: string;
  reason: ImportWarningReason;
  ocrCode?: string;
  ocrMessage?: string;
  /** L-14: las páginas escaneadas leídas y las que había, cuando la razón es ocrTruncated. */
  pagesRead?: number;
  pagesTotal?: number;
  /**
   * C-06 (alreadyImported/similarImported): la colección donde el
   * documento ya vive. Ausente cuando la única copia está en la
   * misma colección sobre la que cuelga el aviso.
   */
  detail?: string;
  /**
   * C-06: el nombre de fichero que el documento ya tenía — un
   * fichero renombrado se avisa con AMBOS nombres para que la
   * persona encuentre el original.
   */
  previousName?: string;
}

/** La colección creada por una importación, con los avisos por fichero sin texto de esa importación. */
export interface ImportedCollection extends CustomCollection {
  importWarnings: ImportWarning[];
  /**
   * L-13 (gemela de R15 H-2): los nombres de las colecciones
   * que la pasada de presupuesto expulsó tras esta
   * importación, en su orden de expulsión. Hasta aquí el
   * resultado de enforceStorageBudget se descartaba en el
   * llamador y la expulsión era invisible: la pantalla los
   * nombra en el momento del hecho. Vacío si no expulsó
   * nada; ausente en la vía de duplicado total, donde no
   * corre ninguna pasada.
   */
  evictedNames?: string[];
  /**
   * C-06, caso 1 con el lote entero: todo documento con contenido
   * ya vivía en la biblioteca, así que NO se ha creado colección
   * alguna y esta es la que ya guarda el primer duplicado. No es un
   * error: la tarjeta ofrece «importar de todos modos» en el momento.
   */
  duplicateImport?: boolean;
}

/** Opciones extra de una importación (C-06). */
export interface ImportDocumentsOptions {
  /**
   * «Importar de todos modos»: la persona, delante del aviso de
   * idéntico, pide la copia a sabiendas. Sin esta opción, un
   * documento cuyo contenido ya vive en la biblioteca no entra.
   */
  forceDuplicates?: boolean;
}

/** El aviso de un fichero, leído de los sumideros de su importación. */
function importWarningFor(name: string, sink: ImportSink): ImportWarning {
  // El rechazo por tipo va primero: ese fichero no pasó por OCR
  // ni por PDF, así que no puede estar en ninguna lista vieja.
  if (sink.rejectedUnsupportedByName.has(name)) return { name, reason: "unsupported" };
  if (sink.ocrFailedNames.includes(name)) {
    const detail = sink.ocrErrorByName.get(name);
    return {
      name,
      reason: "ocrFailed",
      ...(detail ? { ocrCode: detail.code, ocrMessage: detail.message } : {}),
    };
  }
  if (sink.ocrEmptyNames.includes(name)) return { name, reason: "ocrEmpty" };
  if (sink.noOcrImageNames.includes(name)) return { name, reason: "imageNoOcr" };
  return { name, reason: "noText" };
}

/** H-11: los avisos persistidos de unas colecciones, leídos de la base. */
export async function listImportWarnings(
  collectionIds: readonly string[]
): Promise<Record<string, ImportWarning[]>> {
  const stored = await listImportWarningsInDb(collectionIds);
  const out: Record<string, ImportWarning[]> = {};
  for (const [id, warnings] of Object.entries(stored)) {
    out[id] = warnings.map((w) => {
      const base = { ...w, reason: w.reason as ImportWarningReason };
      // L-14: el aviso de truncación persistió su conteo
      // en el detail («leídas/total»): al leer se
      // descompone en sus campos, como en PC.
      if (base.reason === "ocrTruncated" && typeof w.detail === "string") {
        const m = /^(\d+)\/(\d+)$/.exec(w.detail);
        if (m) return { ...base, pagesRead: Number(m[1]), pagesTotal: Number(m[2]) };
      }
      return base;
    });
  }
  return out;
}

/** H-11: descarta un grupo de avisos (colección, razón) ya vistos. */
export async function dismissImportWarnings(
  collectionId: string,
  reason: ImportWarningReason
): Promise<void> {
  await dismissImportWarningsInDb(collectionId, reason);
}

// ---------------------------------------------------------------------------
// C-06: identidad por huella del contenido extraído
// ---------------------------------------------------------------------------

/**
 * Normalización v1 de la identidad: recorta los extremos y colapsa
 * cada racha de blancos (espacios, tabuladores, saltos) a un solo
 * espacio. Es la forma canónica sobre la que se huella un documento:
 * dos copias del mismo texto separadas por un salto de línea de más
 * son el mismo documento.
 *
 * Desviación declarada del papel de diseño (que huellaba
 * título + "\n" + cuerpo): la huella es del CUERPO solo. Con el
 * título dentro, un fichero renombrado — cuyo título derivado cambia
 * con el nombre — escaparía del caso idéntico, y el propio papel
 * pide que el renombrado avise con ambos nombres; el falso positivo
 * que el papel acepta (dos documentos plantilla con el mismo texto
 * son el mismo documento) solo se cumple con el cuerpo solo.
 */
export function normalizeContentText(text: string): string {
  return text.trim().replace(/\s+/g, " ");
}

/**
 * La huella de identidad de un documento: SHA-256 del cuerpo
 * normalizado (v1). Un cuerpo vacío o de solo blancos no tiene
 * identidad (null): los ficheros sin texto siguen el camino de los
 * avisos, nunca el de los duplicados. Salvedad OCR declarada: la
 * huella de un documento reconocido es la de ESE texto reconocido —
 * dos lecturas del mismo papel pueden diferir y no casar; eso
 * degrada a «no detectado», nunca a un falso duplicado.
 */
export function docContentFingerprint(body: string): string | null {
  const normalized = normalizeContentText(body);
  if (normalized.length === 0) return null;
  return sha256Hex(new TextEncoder().encode(normalized));
}

/** La huella de un trozo, sobre la misma normalización v1. */
function chunkFingerprint(piece: string): string {
  return sha256Hex(new TextEncoder().encode(normalizeContentText(piece)));
}

/** C-06: fracción de trozos compartidos a partir de la cual un documento nuevo se dice parecido a uno presente. */
const SIMILARITY_THRESHOLD = 0.9;

/** Intersección con multiplicidad de dos listas de huellas de trozo. */
function sharedChunkCount(a: readonly string[], b: readonly string[]): number {
  const counts = new Map<string, number>();
  for (const f of a) counts.set(f, (counts.get(f) ?? 0) + 1);
  let shared = 0;
  for (const f of b) {
    const n = counts.get(f) ?? 0;
    if (n > 0) {
      shared++;
      counts.set(f, n - 1);
    }
  }
  return shared;
}

let ocrNotePrefixes: string[] | null = null;

/**
 * Reconstruye el cuerpo de un documento desde sus trozos guardados:
 * quita la nota de procedencia OCR del primer trozo (el importador
 * la antepone al cuerpo antes de trocear) y cose cada trozo
 * siguiente por su solape — trozo_i empieza OVERLAP_CHARS antes del
 * final del anterior, así que aporta desde ese desplazamiento.
 * Los prefijos se calculan perezosos, al primer uso: a nivel de
 * módulo romperían los mundos de prueba que simulan ./ocr sin la
 * tabla de notas.
 */
function reconstructDocBody(bodies: readonly string[]): string {
  if (bodies.length === 0) return "";
  ocrNotePrefixes ??= Object.values(OCR_PROVENANCE_NOTE).map((note) => `${note}\n\n`);
  let first = bodies[0];
  for (const prefix of ocrNotePrefixes) {
    if (first.startsWith(prefix)) {
      first = first.slice(prefix.length);
      break;
    }
  }
  let out = first;
  for (let i = 1; i < bodies.length; i++) out += bodies[i].slice(OVERLAP_CHARS);
  return out;
}

/**
 * 2026-12-24 (idea de BOAR, ficha 776): el texto que NIDO guardó de una
 * importación, documento a documento, para poder leerlo en la Biblioteca.
 * Agrupa los trozos por documento en su orden de inserción y los cose con
 * reconstructDocBody, igual que el registro de huellas. El nombre es el
 * del archivo de origen; sin él, el título.
 */
export function docsFromChunks(rows: readonly { doc_id: string; title: string; body: string; source: string | null }[]): Array<{ name: string; text: string }> {
  const byDoc = new Map<string, Array<{ title: string; body: string; source: string | null }>>();
  for (const r of rows) {
    const arr = byDoc.get(r.doc_id);
    if (arr) arr.push(r);
    else byDoc.set(r.doc_id, [r]);
  }
  return [...byDoc.values()].map((parts) => ({
    name: (parts[0].source ?? "").trim() || parts[0].title,
    text: reconstructDocBody(parts.map((p) => p.body)).trim(),
  }));
}

export async function readCollectionText(collectionId: string): Promise<Array<{ name: string; text: string }>> {
  return docsFromChunks(await listCollectionChunks(collectionId));
}

/** Marca en meta de que el registro perezoso ya corrió (la clave lleva la versión de la normalización). */
const REGISTRY_MARK_KEY = "import_fp_registry_v1";

/**
 * C-06: el registro perezoso de lo importado ANTES de la cura. Las
 * colecciones viejas no tienen filas de huella: se reconstruye el
 * cuerpo de cada documento cosiendo sus trozos y se registra su
 * huella (kind "registry"), SIN BORRAR NADA — los gemelos que ya
 * vivían duplicados quedan avisados por nombre en la colección de
 * la copia posterior; borrar la copia es la acción de la persona.
 *
 * Corre una sola vez (marca en meta), es best-effort entero — el
 * patrón de la barrida de huérfanos: si algo falla no se pone la
 * marca y se reintenta en la próxima apertura o importación, y un
 * fallo del registro nunca tumba ni la importación ni la Biblioteca.
 */
export async function ensureImportFingerprintRegistry(opts?: {
  lifecycleEpoch?: number;
}): Promise<void> {
  try {
    if (await getMetaValue(REGISTRY_MARK_KEY)) return;
    const writeOpts =
      opts?.lifecycleEpoch != null ? { lifecycleEpoch: opts.lifecycleEpoch } : undefined;
    const collections = await listCustomCollections();
    const createdAtById = new Map(collections.map((c) => [c.id, c.createdAt]));
    const existing = await listAllCollectionDocFingerprints();
    const have = new Set(existing.map((r) => `${r.collectionId}${r.docId}`));
    const byFp = new Map<string, AllDocFingerprintRow[]>();
    const group = (r: AllDocFingerprintRow) => {
      const arr = byFp.get(r.fingerprint);
      if (arr) arr.push(r);
      else byFp.set(r.fingerprint, [r]);
    };
    existing.forEach(group);
    for (const c of collections) {
      const chunks = await listCollectionChunks(c.id);
      const byDoc = new Map<string, typeof chunks>();
      for (const ch of chunks) {
        const arr = byDoc.get(ch.doc_id);
        if (arr) arr.push(ch);
        else byDoc.set(ch.doc_id, [ch]);
      }
      const rows: DocFingerprintRow[] = [];
      for (const [docId, parts] of byDoc) {
        if (have.has(`${c.id}${docId}`)) continue;
        const fp = docContentFingerprint(reconstructDocBody(parts.map((p) => p.body)));
        if (!fp) continue;
        const row: DocFingerprintRow = {
          docId,
          fingerprint: fp,
          fileName: parts[0]?.source ?? "",
          kind: "registry",
        };
        rows.push(row);
        group({ ...row, collectionId: c.id, collectionName: c.name });
      }
      if (rows.length > 0) await recordCollectionDocFingerprints(c.id, rows, writeOpts);
    }
    // Gemelos ya vivos (entre colecciones o dentro de una): aviso en
    // la copia posterior nombrando a la primera; nada se borra.
    for (const rows of byFp.values()) {
      if (rows.length < 2) continue;
      const sorted = [...rows].sort(
        (a, b) =>
          (createdAtById.get(a.collectionId) ?? 0) - (createdAtById.get(b.collectionId) ?? 0) ||
          a.docId.localeCompare(b.docId)
      );
      const first = sorted[0];
      for (const extra of sorted.slice(1)) {
        const warning: StoredImportWarning = {
          name: extra.fileName,
          reason: "alreadyImported",
          ...(extra.collectionId !== first.collectionId ? { detail: first.collectionName } : {}),
          previousName: first.fileName,
        };
        await recordImportWarnings(extra.collectionId, [extra.fileName], [warning], writeOpts);
      }
    }
    await setMetaValue(REGISTRY_MARK_KEY, "1", writeOpts);
  } catch {
    // Best-effort: sin marca, se reintenta la próxima vez.
  }
}

/** El entorno de reconocimiento de UNA importación: idioma de la app y si esta versión trae el módulo. */
interface ImportEnv {
  lang: OcrLang;
  ocrAvailable: boolean;
  onProgress?: (p: ImportProgress) => void;
}

/** Lo que Windows-1252 pone donde Latin-1 no tiene letra (0x80 a 0x9f). */
const WINDOWS_1252 = [
  0x20ac, 0x81, 0x201a, 0x192, 0x201e, 0x2026, 0x2020, 0x2021, 0x2c6, 0x2030, 0x160, 0x2039, 0x152, 0x8d, 0x17d, 0x8f,
  0x90, 0x2018, 0x2019, 0x201c, 0x201d, 0x2022, 0x2013, 0x2014, 0x2dc, 0x2122, 0x161, 0x203a, 0x153, 0x9d, 0x17e, 0x178,
];

/** El texto de unos bytes que no son UTF-8: UTF-16 si lo dice su marca; si no, el de Windows. */
export function decodeLegacyText(bytes: Uint8Array): string {
  const little = bytes[0] === 0xff && bytes[1] === 0xfe;
  const big = bytes[0] === 0xfe && bytes[1] === 0xff;
  const parts: string[] = [];
  const step = little || big ? 2 : 1;
  for (let from = step === 2 ? 2 : 0; from < bytes.length; from += 8192) {
    const codes: number[] = [];
    for (let i = from; i + step <= Math.min(from + 8192, bytes.length); i += step) {
      const b = bytes[i]!;
      if (step === 2) codes.push(little ? b | (bytes[i + 1]! << 8) : (b << 8) | bytes[i + 1]!);
      else codes.push(b >= 0x80 && b < 0xa0 ? WINDOWS_1252[b - 0x80]! : b);
    }
    parts.push(String.fromCharCode(...codes));
  }
  return parts.join("");
}

/**
 * Un fichero de texto, con sus letras. Android lo lee como UTF-8 y donde no lo es
 * pone «\ufffd»: un CSV de Excel o un .txt del Bloc de notas perdía las tildes y
 * las eñes, y ya no se encontraba nada al buscar. Entonces se leen los bytes.
 */
async function readTextFile(uri: string): Promise<string> {
  const text = await FileSystem.readAsStringAsync(uri);
  if (text.includes("\ufffd")) {
    const raw = await FileSystem.readAsStringAsync(uri, { encoding: "base64" as FileSystem.EncodingType });
    if (BASE64_SHAPE.test(raw)) {
      const bytes = base64ToBytes(raw);
      // Un UTF-8 correcto puede llevar ese signo escrito de verdad: ese se queda como está.
      if (!validUtf8(bytes)) return decodeLegacyText(bytes);
    }
  }
  // La marca del principio no es texto, y con ella un JSON no se abre.
  return text.replace(/^\ufeff/, "");
}

function validUtf8(b: Uint8Array): boolean {
  for (let i = 0; i < b.length; ) {
    const c = b[i]!;
    const more = c < 0x80 ? 0 : c >= 0xc2 && c < 0xe0 ? 1 : c >= 0xe0 && c < 0xf0 ? 2 : c >= 0xf0 && c < 0xf5 ? 3 : -1;
    if (more < 0 || i + more >= b.length) return false;
    for (let k = 1; k <= more; k++) if ((b[i + k]! & 0xc0) !== 0x80) return false;
    i += more + 1;
  }
  return true;
}

const BASE64_SHAPE = /^[A-Za-z0-9+/=\s]+$/;

function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let o = 0;
  for (let i = 0; i + 4 <= clean.length; i += 4) {
    const n =
      (BASE64_ALPHABET.indexOf(clean[i]) << 18) |
      (BASE64_ALPHABET.indexOf(clean[i + 1]) << 12) |
      (BASE64_ALPHABET.indexOf(clean[i + 2]) << 6) |
      BASE64_ALPHABET.indexOf(clean[i + 3]);
    out[o++] = (n >> 16) & 0xff;
    if (clean[i + 2] !== "=") out[o++] = (n >> 8) & 0xff;
    if (clean[i + 3] !== "=") out[o++] = n & 0xff;
  }
  return out.slice(0, o);
}

const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * Los primeros bytes de un fichero, para clasificarlo por su magia
 * (attachmentPolicy) cuando la extensión no lo despacha. Un lector
 * que ignora las opciones de rango (el de las pruebas) devuelve el
 * texto tal cual: sus primeros bytes sirven igual.
 */
async function readKindSample(uri: string): Promise<Uint8Array | null> {
  try {
    const raw = await FileSystem.readAsStringAsync(uri, {
      encoding: "base64" as FileSystem.EncodingType,
      position: 0,
      length: KIND_SAMPLE_BYTES * 2,
    });
    if (!BASE64_SHAPE.test(raw.trim())) {
      return new TextEncoder().encode(raw.slice(0, KIND_SAMPLE_BYTES));
    }
    return base64ToBytes(raw).slice(0, KIND_SAMPLE_BYTES);
  } catch {
    return null;
  }
}

/**
 * PDFs are binary - reading them with readAsStringAsync (used for every
 * other format) would just return garbage, so extraction has its own path
 * via the native module rather than going through the raw-text branches
 * below. Password-protected PDFs surface a clear message instead of the
 * native module's raw PASSWORD_REQUIRED/INCORRECT_PASSWORD error code -
 * this importer has no password-prompt UI, so there's nothing useful to do
 * with an encrypted PDF beyond telling the user why it was skipped.
 */
async function extractPdf(uri: string, filename: string, maxChars: number): Promise<string> {
  try {
    // Auditoría 2026-10-29: el módulo nativo se para en `maxChars` (lo que
    // aún cabe en el tope de trozos) y rechaza PDFs con demasiadas páginas,
    // antes de que el texto llegue entero a la memoria.
    return await extractPdfTextCapped(uri, maxChars, MAX_IMPORT_PDF_PAGES);
  } catch (e) {
    const code = e instanceof PdfTextError ? e.code : "PDF_EXTRACTION_ERROR";
    if (code === "PASSWORD_REQUIRED") {
      throw new DocImportError("pdfPassword", `"${filename}" is password-protected - password-protected PDFs aren't supported.`, { name: filename });
    }
    if (code === "TEXT_TOO_LARGE" || code === "TOO_MANY_PAGES") {
      throw tooManyChunks(MAX_IMPORT_CHUNKS + 1);
    }
    throw new DocImportError("pdfUnreadable", `Couldn't read "${filename}": ${e instanceof Error ? e.message : String(e)}`, { name: filename });
  }
}

/**
 * El error de una importación que no dio ningún texto: si algún PDF
 * entró vacío (escaneado, sin capa de texto) y esta versión no trae
 * OCR, el error lo nombra (scannedNoOcr); si no, el genérico de
 * siempre. Pura, para probarla sin el importador entero.
 */
export function emptyImportErrorCode(emptyPdfNames: string[], ocrAvailable: boolean): DocImportErrorCode {
  return emptyPdfNames.length > 0 && !ocrAvailable ? "scannedNoOcr" : "noText";
}

/**
 * T-03 de la 0.1.99 (m-62): el tamaño real de un asset cuando el
 * selector no lo declara. Sin esto, la ruta de texto leía el fichero
 * ENTERO para comprobar el tope después de tenerlo en memoria (un
 * .txt enorme sin tamaño era un OOM en aparatos justos, no un error
 * limpio) y la de imagen entraba al OCR sin cota previa. Los assets
 * del selector se copian a la caché local (pickDocuments usa
 * copyToCacheDirectory), así que el tamaño existe en el sistema de
 * ficheros aunque el selector no lo haya reportado. Si ni así se
 * puede saber, devuelve null y manda la segunda red de siempre (la
 * comprobación tras leer, en la ruta de texto).
 */
async function pickerAssetSizeBytes(
  file: DocumentPicker.DocumentPickerAsset
): Promise<number | null> {
  if (file.size != null) return file.size;
  try {
    const info = await FileSystem.getInfoAsync(file.uri);
    return info.exists && typeof info.size === "number" ? info.size : null;
  } catch {
    return null;
  }
}

async function parseFileContent(
  file: DocumentPicker.DocumentPickerAsset,
  fallbackTitle: string,
  chunksLeft: number = MAX_IMPORT_CHUNKS,
  sink?: ImportSink,
  env?: ImportEnv
): Promise<ParsedDoc[]> {
  const filename = file.name;
  const ext = filename.toLowerCase().split(".").pop() ?? "";

  // El despacho lo decide la extensión conocida o, si no, los
  // propios bytes del fichero (attachmentPolicy): una imagen
  // llamada .bin o un PDF llamado .data van por su camino.
  // Auditoría completa (F-2): la 0.1.68 prometió que el tipo lo
  // deciden los bytes y no el nombre, pero una extensión conocida
  // mandaba sin mirarlos: un PDF llamado «.txt» se indexaba como
  // texto basura, y una foto llamada «.pdf» fallaba como PDF
  // ilegible. Ahora la magia fuerte (%PDF-, JPEG, PNG, WEBP, GIF,
  // HEIF) manda siempre; sin ella, la extensión conocida, y si no,
  // la clasificación entera de los bytes.
  const sample = await readKindSample(file.uri);
  // Cura del ZIP: la decisión ENTERA del clasificador (tipo y
  // razón), no solo el tipo — la razón del veredicto
  // «unsupported» viaja hasta el aviso y el error.
  const decision = sample ? attachmentKind(filename, sample) : null;
  const byBytes = decision?.kind ?? null;
  let kind: "pdf" | "image" | "text" | "unsupported" | null = null;
  if (byBytes === "pdf" || byBytes === "image") kind = byBytes;
  else if (ext === "pdf") kind = "pdf";
  else if (IMAGE_EXTENSIONS.has(ext)) kind = "image";
  else if (TEXT_DISPATCH_EXTENSIONS.has(ext)) kind = "text";
  else kind = byBytes;

  // m-62: el tamaño que gobierna las cotas es el declarado por el
  // selector o, si no lo declara, el real del fichero — resuelto
  // aquí, antes de leer ni de pasar por OCR.
  const sizeBytes = await pickerAssetSizeBytes(file);

  if (kind === "image") {
    if (sizeBytes != null && sizeBytes > MAX_IMPORT_TEXT_FILE_BYTES) {
      throw new DocImportError("tooLarge", `"${filename}" is too large (${sizeBytes} bytes).`, {
        name: filename,
        max: String(Math.round(MAX_IMPORT_TEXT_FILE_BYTES / (1024 * 1024))),
      });
    }
    // Una imagen entra por su texto impreso, leído en el aparato.
    // Sin el módulo en esta versión, se anota para nombrarla si la
    // importación entera queda vacía (error imageNoOcr).
    if (!env?.ocrAvailable) {
      sink?.noOcrImageNames.push(filename);
      return [{ title: fallbackTitle, source: filename, body: "" }];
    }
    env.onProgress?.({ stage: "ocr" });
    try {
      const text = await recognizeImageText(file.uri, env.lang);
      return [{ title: fallbackTitle, source: filename, body: text, ocr: true }];
    } catch (e) {
      noteOcrFailure(sink, filename, e);
      return [{ title: fallbackTitle, source: filename, body: "" }];
    }
  }

  const limit = kind === "pdf" ? MAX_IMPORT_PDF_FILE_BYTES : MAX_IMPORT_TEXT_FILE_BYTES;
  if (sizeBytes != null && sizeBytes > limit) {
    throw new DocImportError("tooLarge", `"${filename}" is too large (${sizeBytes} bytes).`, {
      name: filename,
      max: String(Math.round(limit / (1024 * 1024))),
    });
  }

  if (kind === "pdf") {
    const text = await extractPdf(file.uri, filename, maxCharsForChunks(chunksLeft) + OVERLAP_CHARS);
    // Un PDF sin capa de texto (escaneado) extrae vacío: se anota
    // para que una importación sin nada importable lo nombre
    // (emptyImportErrorCode), no para fallar aquí — en una
    // importación mixta los demás ficheros siguen entrando.
    if (text.trim().length === 0) sink?.emptyPdfNames.push(filename);
    // Auditoría 2026-10-29 (bomba de descompresión): el tamaño del archivo
    // no dice cuánto texto sale. Se mide aquí, antes de trocear nada.
    const estimated = estimateChunkCount(text.trim().length);
    if (estimated > MAX_IMPORT_CHUNKS) throw tooManyChunks(estimated);
    const docs: ParsedDoc[] = [{ title: fallbackTitle, source: filename, body: text }];
    // Las páginas escaneadas del PDF (todas si no hay capa de
    // texto; las sueltas si es mixto) pasan por OCR cuando la
    // versión trae el módulo, y el texto reconocido entra como
    // documento propio, con su procedencia marcada al trocear.
    if (env?.ocrAvailable) {
      env.onProgress?.({ stage: "ocr" });
      try {
        const ocr = await recognizeScannedPdfPages(file.uri, env.lang);
        if (ocr !== null && ocr.scannedTotal !== null && ocr.scannedTotal > MAX_OCR_PAGES) {
          // L-14: el corte se anota haya vuelto el OCR con
          // texto o vacío: son dos hechos y el aviso de
          // truncación nace en su propio suelo, como en PC.
          sink?.ocrTruncatedByName.set(filename, {
            read: ocr.pagesRead,
            total: ocr.scannedTotal,
          });
        }
        const ocrText = ocr === null ? null : ocr.text;
        if (ocrText === null) {
          // Auditoría completa, F-1: el PDF no tiene páginas
          // escaneadas; no hay nada que avisar.
        } else if (ocrText.trim().length > 0) {
          docs.push({ title: fallbackTitle, source: filename, body: ocrText, ocr: true });
        } else {
          // Adversaria H-01: la vía OCR de este fichero corrió y
          // volvió sin texto — se anota SIEMPRE, aporte lo que
          // aporte la capa de texto. La condición anterior (solo
          // sin capa) dejaba el PDF mixto en silencio: la portada
          // daba su chunk y las páginas escaneadas que no se
          // leyeron no se nombraban en ninguna parte. Desde la
          // auditoría completa (F-1) la costura distingue «no hay
          // páginas escaneadas» (null, sin aviso) de «las hay y el
          // motor no leyó nada» («», este aviso).
          sink?.ocrEmptyNames.push(filename);
        }
      } catch (e) {
        // El texto de la capa (si lo hay) sigue valiendo; si no lo
        // hay, el nombre y la huella del rechazo quedan anotados
        // para el error de vacío y para los avisos.
        noteOcrFailure(sink, filename, e);
      }
    }
    return docs;
  }

  // Cura del ZIP: el veredicto «unsupported» se cobra AQUÍ, tras
  // la rama de PDF y antes de la lectura como texto (que era la
  // caída: un ZIP o una hoja de cálculo entraban indexados como
  // texto). La colocación deja el tope de tamaño mandando
  // antes — un no soportado gigante sigue muriendo como
  // «tooLarge» — y devuelve el documento vacío de siempre, para
  // que la maquinaria de avisos, el lote mixto y el error de
  // vacío funcionen sin tocarlos, como con la imagen sin OCR.
  if (kind === "unsupported") {
    sink?.rejectedUnsupportedByName.set(filename, decision?.reason ?? "unknown");
    return [{ title: fallbackTitle, source: filename, body: "" }];
  }

  const raw = await readTextFile(file.uri);
  // The picker doesn't always know the size: check what was actually read.
  if (raw.length > MAX_IMPORT_TEXT_FILE_BYTES) {
    throw new DocImportError("tooLarge", `"${filename}" is too large (${raw.length} chars).`, {
      name: filename,
      max: String(Math.round(MAX_IMPORT_TEXT_FILE_BYTES / (1024 * 1024))),
    });
  }

  if (ext === "json") {
    try {
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.every((d) => typeof d?.title === "string" && typeof d?.body === "string")
      ) {
        return parsed.map((d) => ({
          // VA-04: un título hecho solo de caracteres que el saneador
          // descarta (la clase invisible/bidi) sale vacío; el documento
          // entra con el título de reserva, no sin título.
          title: sanitizeUntrustedTitle(d.title) || fallbackTitle,
          source: typeof d.source === "string" ? d.source : filename,
          body: d.body,
        }));
      }
    } catch {
      // not valid JSON, or not the corpus-pack shape - fall through to plain text
    }
    return [{ title: fallbackTitle, source: filename, body: raw }];
  }

  if (ext === "csv") {
    return [{ title: fallbackTitle, source: filename, body: csvToText(raw) }];
  }
  if (ext === "tsv") {
    return [{ title: fallbackTitle, source: filename, body: csvToText(raw, "\t") }];
  }
  if (HTML_EXTENSIONS.has(ext)) {
    return [{ title: fallbackTitle, source: filename, body: htmlToText(raw) }];
  }

  // .md / .txt / anything else we let through the picker filter
  return [{ title: fallbackTitle, source: filename, body: raw }];
}

/** El nombre de una colección cuando la persona no escribe uno: el del primer archivo, y cuántos más van con él. */
export function defaultCollectionName(files: readonly string[]): string {
  const more = files.length > 1 ? ` (+${files.length - 1})` : "";
  const first = (files[0] ?? "").replace(/\.[a-z0-9]{1,5}$/i, "").replace(/\s+/g, " ").trim() || "NIDO";
  return `${Array.from(first).slice(0, 60 - more.length).join("").trim()}${more}`;
}

function slug(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
}


export async function pickDocuments(): Promise<DocumentPicker.DocumentPickerAsset[] | null> {
  const result = await pickFiles({
    type: SUPPORTED_MIME_TYPES,
    multiple: true,
    copyToCacheDirectory: true,
  });
  if (result.canceled) return null;
  return result.assets;
}

/**
 * Colecciones cuya importación está en vuelo en este proceso (carril
 * F-REV): la importación inserta sus trozos antes de crear la fila de
 * la colección, así que durante el vuelo esos trozos parecen huérfanos
 * a la barrida de F3-17. El registro se pasa a la barrida como
 * exclusión para que sea segura en sí misma, llame quien la llame.
 */
const inFlightCollectionIds = new Set<string>();

/** Cadena que serializa las importaciones (ver importDocuments). */
let importChain: Promise<unknown> = Promise.resolve();

/**
 * Imports one or more already-picked files as a single named collection:
 * reads each file, splits into docs (see parseFileContent), chunks each doc,
 * embeds every chunk on-device (sequentially - the shared llama.cpp
 * embedding context can't run concurrent embeddings), and inserts into the
 * FTS5 + vector tables tagged with this collection's id so it can be
 * toggled or deleted as a unit later.
 *
 * Las importaciones van EN SERIE, una tras otra (sonda del carril
 * F-REV): el llamante de la UI no tenía guarda de reentrada y dos
 * importaciones concurrentes dejaban que la barrida inicial de la
 * segunda borrara los trozos en vuelo de la primera, que nacía
 * declarando trozos que no tenía. El epoch de ciclo de vida se
 * captura cuando la importación arranca de verdad, tras la espera.
 */
export function importDocuments(
  files: DocumentPicker.DocumentPickerAsset[],
  collectionName: string,
  onProgress?: (p: ImportProgress) => void,
  opts?: ImportDocumentsOptions
): Promise<ImportedCollection> {
  const run = importChain.then(() => importDocumentsSerial(files, collectionName, onProgress, opts));
  // La cadena nunca muere: el fallo lo recibe el llamante en `run`,
  // no la cadena que ordena a las importaciones siguientes.
  importChain = run.catch(() => {});
  return run;
}

async function importDocumentsSerial(
  files: DocumentPicker.DocumentPickerAsset[],
  collectionName: string,
  onProgress?: (p: ImportProgress) => void,
  opts?: ImportDocumentsOptions
): Promise<ImportedCollection> {
  const collectionId = `custom-${Date.now()}-${slug(collectionName)}`;
  // Token de ciclo de vida de ESTA importación (ver seedCorpus.seedNow): si
  // Clear All Data avanza el ciclo a mitad, los inserts pendientes y la
  // creación de la colección fallan con DbLifecycleEndedError en vez de
  // repoblar la base nueva con documentos del ciclo anterior.
  const runEpoch = getDbEpoch();

  onProgress?.({ stage: "reading" });
  // ADV2-06: los sumideros son POR FICHERO, no uno del lote indexado
  // por nombre. Con un sumidero único, dos ficheros del mismo nombre
  // en un lote heredaban el uno la marca del otro: el «informe.pdf»
  // sano salía avisado ocrFailed con el código y el mensaje del
  // gemelo que sí falló (y escapaba de su propio ocrEmpty). Cada
  // fichero lleva su sumidero y su desenlace viaja con él.
  interface FileOutcome {
    name: string;
    sink: ImportSink;
    docs: ParsedDoc[];
  }
  const outcomes: FileOutcome[] = [];
  // El reconocimiento se prepara una vez por importación: si esta
  // versión no trae el módulo, el idioma ni se lee (el camino sin
  // OCR es exactamente el de siempre). models/settings se importa
  // aquí dentro a propósito: cargarlo arriba arrastraría su
  // superficie de ficheros a los mundos de prueba del importador.
  const ocrAvailable = await isOcrAvailable();
  let lang: OcrLang = "en";
  if (ocrAvailable) {
    lang = (await (await import("../models/settings")).getLanguageId()) as OcrLang;
  }
  const env: ImportEnv = { lang, ocrAvailable, onProgress };
  let estimatedChunks = 0;
  for (const file of files) {
    const fallbackTitle = sanitizeUntrustedTitle(file.name.replace(/\.[^.]+$/, ""));
    const sink: ImportSink = {
      emptyPdfNames: [],
      ocrFailedNames: [],
      ocrEmptyNames: [],
      ocrTruncatedByName: new Map(),
      noOcrImageNames: [],
      ocrErrorByName: new Map(),
      rejectedUnsupportedByName: new Map(),
    };
    const docs = await parseFileContent(file, fallbackTitle, MAX_IMPORT_CHUNKS - estimatedChunks, sink, env);
    // Se corta en cuanto la suma pasa del tope, sin leer los archivos que
    // quedan ni trocear lo leído. (La cuenta es previa a la
    // deduplicación a propósito: conservadora — un lote de puros
    // duplicados enormes se corta aquí aunque luego no entrara nada.)
    for (const d of docs) estimatedChunks += estimateChunkCount(d.body.trim().length);
    if (estimatedChunks > MAX_IMPORT_CHUNKS) throw tooManyChunks(estimatedChunks);
    outcomes.push({ name: file.name, sink, docs });
  }

  // C-06: antes de trocear nada, el registro perezoso de lo ya
  // importado (best-effort) y la detección por huella — lo idéntico
  // no llega ni al embedding.
  await ensureImportFingerprintRegistry({ lifecycleEpoch: runEpoch });
  const force = opts?.forceDuplicates === true;
  interface ParsedEntry {
    fileName: string;
    doc: ParsedDoc;
    fingerprint: string | null;
  }
  const entries: ParsedEntry[] = outcomes.flatMap((o) =>
    o.docs.map((doc) => ({ fileName: o.name, doc, fingerprint: docContentFingerprint(doc.body) }))
  );
  const accepted: ParsedEntry[] = [];
  const dupByFile = new Map<string, { collections: Set<string>; previousName: string }>();
  const similarByFile = new Map<string, { detail: string; previousName: string }>();
  let existingCollections: CustomCollection[] = [];
  if (!force) {
    existingCollections = await listCustomCollections();
    const liveRows = await listAllCollectionDocFingerprints();
    const liveByFp = new Map<string, AllDocFingerprintRow[]>();
    for (const r of liveRows) {
      const arr = liveByFp.get(r.fingerprint);
      if (arr) arr.push(r);
      else liveByFp.set(r.fingerprint, [r]);
    }
    // Candidatos a parecido: los documentos ya presentes, con las
    // huellas de sus trozos reconstruidos (cosidos y sin la nota de
    // procedencia, igual que se trocearía su cuerpo hoy).
    interface SimilarCandidate {
      collectionName: string;
      fileName: string;
      chunkFps: string[];
    }
    const existingSimilar: SimilarCandidate[] = [];
    for (const c of existingCollections) {
      const stored = await listCollectionChunks(c.id);
      const byDoc = new Map<string, typeof stored>();
      for (const ch of stored) {
        const arr = byDoc.get(ch.doc_id);
        if (arr) arr.push(ch);
        else byDoc.set(ch.doc_id, [ch]);
      }
      for (const parts of byDoc.values()) {
        existingSimilar.push({
          collectionName: c.name,
          fileName: parts[0]?.source ?? "",
          chunkFps: chunkText(reconstructDocBody(parts.map((p) => p.body))).map(chunkFingerprint),
        });
      }
    }
    const batchSeen = new Map<string, string>();
    const acceptedSimilar: SimilarCandidate[] = [];
    for (const e of entries) {
      const fp = e.fingerprint;
      if (fp) {
        const liveHits = liveByFp.get(fp);
        const batchHit = batchSeen.get(fp);
        if (liveHits || batchHit) {
          let rec = dupByFile.get(e.fileName);
          if (!rec) {
            rec = {
              collections: new Set<string>(),
              previousName: liveHits?.[0]?.fileName ?? batchHit!,
            };
            dupByFile.set(e.fileName, rec);
          }
          for (const h of liveHits ?? []) rec.collections.add(h.collectionName);
          continue;
        }
        // Parecido (≥ 90 % de trozos idénticos): entra como copia
        // nueva, avisada con el mejor parecido. Borde declarado:
        // un documento de UN solo trozo editado comparte 0 trozos
        // y esta red no lo ve — el idéntico exacto, que es el daño
        // medido de C-06, queda cazado siempre por la huella.
        const chunkFps = chunkText(e.doc.body).map(chunkFingerprint);
        let best: { fraction: number; cand: SimilarCandidate } | null = null;
        for (const cand of [...existingSimilar, ...acceptedSimilar]) {
          const denom = Math.max(chunkFps.length, cand.chunkFps.length);
          if (denom === 0) continue;
          const fraction = sharedChunkCount(chunkFps, cand.chunkFps) / denom;
          if (fraction >= SIMILARITY_THRESHOLD && (!best || fraction > best.fraction)) {
            best = { fraction, cand };
          }
        }
        if (best && !similarByFile.has(e.fileName)) {
          similarByFile.set(e.fileName, {
            detail: best.cand.collectionName,
            previousName: best.cand.fileName,
          });
        }
        batchSeen.set(fp, e.fileName);
        acceptedSimilar.push({ collectionName, fileName: e.fileName, chunkFps });
      }
      accepted.push(e);
    }
  } else {
    accepted.push(...entries);
  }

  // Los avisos del lote, por fichero y en el orden del lote.
  const buildWarnings = (excludeCollectionName?: string): ImportWarning[] => {
    const warnings: ImportWarning[] = [];
    // Los avisos de identidad se emiten UNA vez por nombre: dos
    // outcomes pueden compartir nombre (el mismo fichero dos veces,
    // o gemelos del mismo nombre) y sus duplicados se agregan en un
    // solo registro — emitirlo dos veces duplicaría la fila
    // persistida (y rompería su clave primaria).
    const identityWarned = new Set<string>();
    for (const o of outcomes) {
      // R-06 P5 + Adversaria H-01: el aviso OCR/sin-texto de un
      // fichero nace de DOS suelos — que sus documentos no den ni
      // un trozo (el de R-06 P5) o que su vía OCR haya quedado
      // nombrada en SU sumidero (rechazó o volvió vacía), aporte
      // lo que aporte la capa de texto: sin el segundo suelo, el
      // PDF mixto importaba «con éxito» callando que sus páginas
      // escaneadas no entraron. Un fichero puede aportar chunks Y
      // llevar aviso; la importación no se convierte en fracaso.
      if (
        o.sink.ocrFailedNames.length > 0 ||
        o.sink.ocrEmptyNames.length > 0 ||
        o.docs.every((d) => d.body.trim().length === 0)
      ) {
        warnings.push(importWarningFor(o.name, o.sink));
      }
      // L-14: el aviso de truncación nace en su propio
      // suelo: puede convivir con el de sin-texto (un
      // fichero truncado cuyo OCR volvió vacío lleva los
      // dos, porque son dos hechos). Persistido viaja en
      // el detail como «leídas/total», sin columnas
      // nuevas, y listImportWarnings lo descompone.
      const truncated = o.sink.ocrTruncatedByName.get(o.name);
      if (truncated) {
        warnings.push({
          name: o.name,
          reason: "ocrTruncated",
          pagesRead: truncated.read,
          pagesTotal: truncated.total,
          detail: `${truncated.read}/${truncated.total}`,
        });
      }
      if (!identityWarned.has(o.name)) {
        const dup = dupByFile.get(o.name);
        if (dup) {
          identityWarned.add(o.name);
          const names = [...dup.collections].filter((n) => n !== excludeCollectionName);
          warnings.push({
            name: o.name,
            reason: "alreadyImported",
            ...(names.length > 0 ? { detail: names.join(", ") } : {}),
            previousName: dup.previousName,
          });
        }
        const sim = similarByFile.get(o.name);
        if (sim) {
          identityWarned.add(o.name);
          warnings.push({
            name: o.name,
            reason: "similarImported",
            detail: sim.detail,
            previousName: sim.previousName,
          });
        }
      }
    }
    return warnings;
  };

  // C-06, caso 1 con el lote entero: todo lo que traía contenido ya
  // vivía en la biblioteca. No nace colección ni es un error: los
  // avisos se cuelgan de la colección que ya guarda el primer
  // duplicado y se devuelve ESA colección marcada, para que la
  // tarjeta ofrezca «importar de todos modos» en el momento.
  if (accepted.length === 0 && dupByFile.size > 0) {
    const liveRows = await listAllCollectionDocFingerprints();
    const targetEntry = entries.find(
      (e) => e.fingerprint && liveRows.some((r) => r.fingerprint === e.fingerprint)
    );
    const targetRow = targetEntry
      ? liveRows.find((r) => r.fingerprint === targetEntry.fingerprint)
      : undefined;
    const target = targetRow
      ? existingCollections.find((c) => c.id === targetRow.collectionId)
      : undefined;
    if (targetRow && target) {
      const warnings = buildWarnings(target.name);
      await recordImportWarnings(
        target.id,
        outcomes.map((o) => o.name),
        warnings,
        { lifecycleEpoch: runEpoch }
      );
      return { ...target, importWarnings: warnings, duplicateImport: true };
    }
  }
  const importWarnings = buildWarnings();

  onProgress?.({ stage: "chunking" });
  const chunks: { chunkId: string; docId: string; title: string; body: string; source: string }[] = [];
  const acceptedDocIds: string[] = [];
  accepted.forEach((entry, docIndex) => {
    const doc = entry.doc;
    const docId = `${collectionId}-doc${docIndex}-${slug(doc.title)}`;
    acceptedDocIds.push(docId);
    // El texto reconocido lleva su procedencia DENTRO del cuerpo:
    // viaja con cada trozo y con sus citas (el OCR puede
    // equivocarse; quien lo lea, que lo sepa).
    const body =
      doc.ocr && doc.body.trim().length > 0 ? `${OCR_PROVENANCE_NOTE[env.lang]}\n\n${doc.body}` : doc.body;
    const pieces = chunkText(body);
    pieces.forEach((body, i) => {
      chunks.push({
        chunkId: `${docId}-c${i}`,
        docId,
        title: pieces.length > 1 ? `${doc.title} (part ${i + 1}/${pieces.length})` : doc.title,
        body,
        source: doc.source,
      });
    });
  });

  // Nothing to import (scanned PDF without text, empty file): say so instead
  // of creating an empty collection that looks imported. The error
  // names the cause: an image in a build without OCR, a recognition
  // that failed, a scanned PDF in a build without OCR, or plain
  // no text — in that order.
  if (chunks.length === 0) {
    // ADV2-06: también el error de vacío total lee los desenlaces
    // POR FICHERO en el orden del lote — el primer fichero sin OCR,
    // el primer rechazo con SU código y SU mensaje (nunca los de un
    // gemelo del mismo nombre), los PDF vacíos de todos.
    const firstNoOcrImage = outcomes.find((o) => o.sink.noOcrImageNames.length > 0);
    if (firstNoOcrImage) {
      const name = firstNoOcrImage.sink.noOcrImageNames[0];
      throw new DocImportError(
        "imageNoOcr",
        `"${name}" is an image and this build has no OCR.`,
        { name }
      );
    }
    const firstOcrFailure = outcomes.find((o) => o.sink.ocrFailedNames.length > 0);
    if (firstOcrFailure) {
      const name = firstOcrFailure.sink.ocrFailedNames[0];
      // R-06 P5: el error nombrado conserva la huella del rechazo
      // (código y mensaje acotado del nativo) en sus vars y en su
      // mensaje de registro — es lo que separa «la llamada rechazó»
      // de «resolvió vacía» fuera del aparato.
      const detail = firstOcrFailure.sink.ocrErrorByName.get(name);
      throw new DocImportError(
        "ocrFailed",
        `"${name}" couldn't be read even with OCR${detail ? ` (${detail.code}: ${detail.message})` : ""}.`,
        detail ? { name, ocrCode: detail.code, ocrMessage: detail.message } : { name }
      );
    }
    // Cura del ZIP: si el ÚNICO motivo de vacío del lote es el
    // rechazo por tipo no soportado, el error lo nombra con su
    // código. Si el rechazo convive con otra causa (un PDF
    // vacío, un texto sin nada), manda el código de siempre de
    // emptyImportErrorCode, como hoy.
    const firstRejected = outcomes.find((o) => o.sink.rejectedUnsupportedByName.size > 0);
    if (firstRejected && outcomes.every((o) => o.sink.rejectedUnsupportedByName.has(o.name))) {
      const name = firstRejected.sink.rejectedUnsupportedByName.keys().next().value as string;
      throw new DocImportError(
        "unsupported",
        `"${name}" is a file type NIDO can't import (archives and Office documents aren't documents it can read).`,
        { name }
      );
    }
    const emptyPdfNames = outcomes.flatMap((o) => o.sink.emptyPdfNames);
    const code = emptyImportErrorCode(emptyPdfNames, ocrAvailable);
    throw new DocImportError(
      code,
      code === "scannedNoOcr"
        ? `"${emptyPdfNames[0]}" looks like a scanned PDF and this build has no OCR.`
        : "No text found in the selected files.",
      code === "scannedNoOcr" ? { name: emptyPdfNames[0] } : {}
    );
  }
  if (chunks.length > MAX_IMPORT_CHUNKS) {
    throw new DocImportError("tooManyChunks", `Too much text: ${chunks.length} chunks.`, {
      max: String(MAX_IMPORT_CHUNKS),
    });
  }

  // Desde aquí hay trozos en vuelo sin fila de colección: este id
  // queda registrado para que ninguna barrida lo tome por huérfano
  // (carril F-REV), y se desregistra al salir, nazca o muera la
  // importación — si muere, el catch de abajo ya limpió sus trozos.
  inFlightCollectionIds.add(collectionId);
  try {
    // F3-17: antes de insertar, barrer los trozos huérfanos de una
    // importación anterior muerta a mitad. Best-effort: si la barrida
    // falla, la importación sigue y la próxima lo reintenta.
    await deleteOrphanCollectionChunks({
      lifecycleEpoch: runEpoch,
      excludeCollectionIds: [...inFlightCollectionIds],
    }).catch(() => {});
    for (let i = 0; i < chunks.length; i++) {
      onProgress?.({ stage: "embedding", chunkIndex: i, chunkCount: chunks.length });
      const chunk = chunks[i];
      // F4-2026-10-06: si el JSI de embedding no está disponible, insertar
      // sin embedding (FTS-only) en vez de fallar en duro.
      try {
        const embedding = await embeddingEngine.embedPassageTagged(`${chunk.title}\n${chunk.body}`);
        await insertChunk({ ...chunk, collectionId }, embedding.vector, {
          lifecycleEpoch: runEpoch,
          modelSha256: embedding.modelSha256,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (!/native embedding unavailable/i.test(msg)) throw err;
        await insertChunkWithoutEmbedding({ ...chunk, collectionId }, { lifecycleEpoch: runEpoch });
      }
    }

    // T-03 de la 0.1.99 (M-32): sizeBytes es lo que la colección
    // ocupa en la base (texto + copia FTS + vectores, medido sobre
    // lo recién insertado), no la suma de los ficheros fuente. Si la
    // medida fallara, el respaldo es el texto de los trozos por dos
    // (chunks + FTS) sin vectores: una cota baja honesta, nunca el
    // tamaño del fichero del selector.
    const measured = await measureCollectionStoredBytes(collectionId).catch(() => -1);
    const storedSizeBytes =
      measured >= 0
        ? measured
        : chunks.reduce(
            (sum, c) =>
              sum + 2 * (new TextEncoder().encode(c.title).length + new TextEncoder().encode(c.body).length),
            0
          );
    const collection: Omit<CustomCollection, "active" | "createdAt" | "lastAccessed"> = {
      id: collectionId,
      name: collectionName,
      sourceFilename: files.map((f) => f.name).join(", "),
      docCount: accepted.length,
      chunkCount: chunks.length,
      sizeBytes: storedSizeBytes,
    };
    await createCustomCollection(collection, { lifecycleEpoch: runEpoch });
    // C-06 + H-11: con la colección ya nacida, se registran las
    // huellas de lo que entró y se persisten los avisos del lote —
    // dentro del mismo try: si el ciclo de vida murió a mitad, el
    // catch borra la colección y la cascada se lleva ambas filas.
    const fingerprintRows: DocFingerprintRow[] = [];
    accepted.forEach((entry, i) => {
      if (entry.fingerprint) {
        fingerprintRows.push({
          docId: acceptedDocIds[i],
          fingerprint: entry.fingerprint,
          fileName: entry.fileName,
          kind: force ? "forced" : "import",
        });
      }
    });
    await recordCollectionDocFingerprints(collectionId, fingerprintRows, {
      lifecycleEpoch: runEpoch,
    });
    await recordImportWarnings(
      collectionId,
      outcomes.map((o) => o.name),
      importWarnings,
      { lifecycleEpoch: runEpoch }
    );
  } catch (e) {
    // Half-imported chunks had no collection row: invisible in search but
    // taking space forever. Remove them (best-effort) and report the error.
    await deleteCustomCollection(collectionId).catch(() => {});
    throw e;
  } finally {
    inFlightCollectionIds.delete(collectionId);
  }

  // T-03 de la 0.1.99 (M-32): la cuota de documentos se aplica tras
  // cada importación con éxito — hasta esta versión
  // enforceStorageBudget no tenía ningún llamador y la base de
  // conocimiento crecía sin tope, lote a lote. Best-effort y FUERA
  // del try de arriba a propósito: un fallo al expulsar no debe
  // deshacer una importación ya nacida; la próxima pasada lo
  // reintenta. La colección recién creada va protegida en esta
  // pasada (si ella sola pasara del tope, la expulsará la siguiente
  // ya asentada, no el gesto que la trajo).
  // L-13: la foto id→nombre va ANTES de la pasada (después,
  // las expulsadas ya no están para nombrarlas) y el
  // resultado ya no se descarta: los nombres viajan en el
  // retorno, en el orden de expulsión.
  const namesBefore = new Map(
    (await listCustomCollections()).map((c) => [c.id, c.name] as const),
  );
  const budgetResult = await enforceStorageBudget(DEFAULT_DOC_STORAGE_BUDGET_BYTES, {
    protectIds: [collectionId],
  }).catch(() => null);
  const evictedNames = (budgetResult?.evictedIds ?? []).map(
    (id) => namesBefore.get(id) ?? id,
  );

  const [created] = (await listCustomCollections()).filter((c) => c.id === collectionId);
  return { ...created, importWarnings, evictedNames };
}

export { listCustomCollections, setCustomCollectionActive, deleteCustomCollection };

/**
 * Exports a collection back out as JSON in the same {title, source, body}[]
 * shape as the app's own downloadable corpus packs - portable, small, and
 * re-embeddable by any instance of the app regardless of embedding model
 * version. Not a raw .sqlite/.db export: that would bake in this device's
 * specific embedding vectors, which are meaningless (or wrong-dimension) on
 * a phone running a different embedding model. Hands off to the OS share
 * sheet so the user picks the transport (Bluetooth, Nearby Share, a file
 * manager, etc.) themselves.
 */
/**
 * SEC-04: exportaciones de colección vivas en ESTE proceso. El JSON de
 * exportCollection lleva el texto completo de la colección y vive en la
 * caché; si el proceso muere con la hoja de compartir abierta, su finally
 * no corre y el JSON en claro queda huérfano hasta que Android limpie la
 * caché. El prefijo reservado `nido-export-` hace identificable todo
 * huérfano futuro, este registro protege una exportación en curso, y
 * sweepOrphanedCollectionExports() (abajo) recoge al arrancar lo que un
 * proceso anterior dejó.
 */
const liveCollectionExports = new Set<string>();

export async function exportCollection(collection: CustomCollection): Promise<void> {
  const docs = await getCollectionDocs(collection.id);
  const json = JSON.stringify(docs, null, 2);
  const path = `${FileSystem.cacheDirectory}nido-export-${slug(collection.name)}.json`;
  liveCollectionExports.add(path);
  await FileSystem.writeAsStringAsync(path, json);

  try {
    if (await canShareFiles()) {
      await shareFile(path, {
        mimeType: "application/json",
        dialogTitle: `Share "${collection.name}" knowledge base`,
      });
    } else {
      throw new Error("Sharing isn't available on this device");
    }
  } finally {
    liveCollectionExports.delete(path);
    // El JSON exportado puede contener documentos del usuario: no dejarlo
    // en caché tras compartir (el usuario ya eligió el destino).
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => {});
  }
}

/** Nombres de caché que el barrido conserva siempre (telemetría de ejecución: solo metadatos, por su diseño). */
const CACHE_SWEEP_KEEP = new Set(["execution_telemetry.json"]);

/**
 * SEC-04: barrido de exportaciones huérfanas al arrancar. Borra los *.json
 * de nivel superior de la caché que ningún proceso vivo posee: por el
 * censo cerrado de escritores de caché en release (exportCollection,
 * exportExecutionTelemetry de nombre fijo — conservado — y las copias del
 * selector de documentos, que no son *.json de nivel superior), todo *.json
 * de un proceso anterior es un resto sin dueño: su único dueño era el
 * finally de la exportación que lo escribió. Nunca entra en
 * subdirectorios, respeta el registro de vivas y traga los errores por
 * fichero; una caché ilegible devuelve 0. Devuelve cuántos borró.
 */
export async function sweepOrphanedCollectionExports(): Promise<number> {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) return 0;
  let names: string[];
  try {
    names = await FileSystem.readDirectoryAsync(cacheDir);
  } catch {
    return 0;
  }
  let deleted = 0;
  for (const name of names) {
    if (!name.endsWith(".json") || CACHE_SWEEP_KEEP.has(name)) continue;
    const path = `${cacheDir}${name}`;
    if (liveCollectionExports.has(path)) continue;
    try {
      const info = await FileSystem.getInfoAsync(path);
      if (info.isDirectory) continue;
      await FileSystem.deleteAsync(path, { idempotent: true });
      deleted++;
    } catch {
      // Por fichero: un resto que no se puede borrar no bloquea el resto.
    }
  }
  return deleted;
}
