/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * paperSource.ts: de una foto o un PDF a su texto, para «Explícame este papel».
 *
 * Todo pasa en el teléfono. La foto que se hace aquí y las copias que deja el
 * selector se borran en cuanto se leen: del papel no queda más que el texto en
 * la pantalla, y se va con ella.
 */
import * as FileSystem from "expo-file-system/legacy";
import { attachmentKind, KIND_SAMPLE_BYTES, MAX_OCR_PAGES } from "../services/attachmentPolicy";
import { OcrError, recognizeImageText, recognizeScannedPdfPages, type OcrLang } from "../services/ocr";
import { extractPdfTextCapped, PdfTextError } from "../services/pdfText";
import { discardPickedFiles } from "../services/pickedFileCleanup";
import { decodeBase64 } from "../p2p/base64";
import { askPermissions, capturePhoto } from "../utils/systemDialogs";

/** Un papel, no un libro. */
export const MAX_PAPER_PAGES = 12;
const MAX_PDF_PAGES = 40;
const MAX_TEXT_CHARS = 60_000;

export type PaperSourceErrorCode =
  | "noOcr"
  | "password"
  | "tooLong"
  | "unsupported"
  | "cameraDenied" // dijo que no: se le puede volver a pedir
  | "cameraBlocked" // Android ya no pregunta: se da en los ajustes
  | "noCamera"
  | "failed";

export class PaperSourceError extends Error {
  constructor(readonly code: PaperSourceErrorCode, message = code as string) {
    super(message);
    this.name = "PaperSourceError";
  }
}

export interface PaperFile {
  uri: string;
  name: string;
}

export interface PaperPage {
  text: string;
  /** Un PDF escaneado más largo de lo que NIDO lee de una vez: cuántas páginas leyó y cuántas hay. */
  partial?: { read: number; total: number };
}

const photoDir = (): string | null => (FileSystem.cacheDirectory ? `${FileSystem.cacheDirectory}papers/` : null);

/** Borra las fotos de papeles que quedaran de una vez que NIDO se cerró a medias. Nunca lanza. */
export async function purgePaperPhotos(): Promise<void> {
  const dir = photoDir();
  if (dir) await FileSystem.deleteAsync(dir, { idempotent: true }).catch(() => undefined); // silencio-justificado: limpieza de mejor esfuerzo; se repite en cada arranque
}

/** Borra la copia de un papel ya leído, venga de la cámara o del selector. Nunca lanza. */
export async function discardPaperFile(uri: string): Promise<void> {
  const dir = photoDir();
  if (dir && uri.startsWith(dir) && !uri.includes("/../")) {
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => undefined); // silencio-justificado: el arranque vuelve a barrer
  } else {
    await discardPickedFiles([uri]);
  }
}

/** Abre la cámara del teléfono. null: la persona volvió sin foto. */
export async function photographPaper(now: number = Date.now()): Promise<PaperFile | null> {
  const dir = photoDir();
  if (!dir) throw new PaperSourceError("failed");
  const camera = "android.permission.CAMERA";
  const answer = (await askPermissions([camera]))[camera];
  if (answer !== "granted") throw new PaperSourceError(answer === "never_ask_again" ? "cameraBlocked" : "cameraDenied");
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
  const uri = `${dir}papel-${now}.jpg`;
  try {
    const taken = await capturePhoto(await FileSystem.getContentUriAsync(uri));
    const info = taken ? await FileSystem.getInfoAsync(uri) : null;
    if (!info?.exists || !info.size) {
      await discardPaperFile(uri);
      return null;
    }
    return { uri, name: "" };
  } catch (e) {
    await discardPaperFile(uri);
    throw (e as { code?: unknown })?.code === "NO_CAMERA" ? new PaperSourceError("noCamera") : sourceError(e);
  }
}

function sourceError(e: unknown): PaperSourceError {
  if (e instanceof PaperSourceError) return e;
  const code = e instanceof OcrError || e instanceof PdfTextError ? e.code : "";
  if (code === "UNAVAILABLE" || code === "OCR_UNAVAILABLE") return new PaperSourceError("noOcr");
  if (code === "PASSWORD_REQUIRED") return new PaperSourceError("password");
  if (code === "TEXT_TOO_LARGE" || code === "TOO_MANY_PAGES") return new PaperSourceError("tooLong");
  const why = e instanceof Error ? e.message : String(e);
  console.warn("[papel]", why);
  return new PaperSourceError("failed", why);
}

/** El texto de una foto o de un PDF. No borra el fichero: lo hace quien llama. */
export async function readPaperFile(file: PaperFile, lang: OcrLang): Promise<PaperPage> {
  try {
    const head = await FileSystem.readAsStringAsync(file.uri, { encoding: FileSystem.EncodingType.Base64, length: KIND_SAMPLE_BYTES, position: 0 });
    const { kind } = attachmentKind(file.name, decodeBase64(head));
    if (kind === "image") return { text: await recognizeImageText(file.uri, lang) };
    if (kind !== "pdf") throw new PaperSourceError("unsupported");

    const layer = await extractPdfTextCapped(file.uri, MAX_TEXT_CHARS, MAX_PDF_PAGES);
    let scanned: Awaited<ReturnType<typeof recognizeScannedPdfPages>> = null;
    try {
      scanned = await recognizeScannedPdfPages(file.uri, lang);
    } catch (e) {
      // Con texto propio, el PDF se lee aunque falle el reconocimiento de alguna página.
      if (!layer.trim()) throw e;
    }
    const text = [layer, scanned?.text ?? ""].filter((t) => t.trim()).join("\n");
    const total = scanned?.scannedTotal ?? 0;
    return total > MAX_OCR_PAGES ? { text, partial: { read: scanned!.pagesRead, total } } : { text };
  } catch (e) {
    throw sourceError(e);
  }
}
