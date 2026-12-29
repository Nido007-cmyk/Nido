/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** De la foto al texto: qué se lee, qué se dice cuando no se puede, y que no queda copia. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  head: "",
  files: new Map<string, number>(),
  deleted: [] as string[],
  permission: "granted",
  camera: async (): Promise<boolean> => true,
  image: async (): Promise<string> => "texto de la foto",
  layer: async (): Promise<string> => "",
  scanned: async (): Promise<unknown> => null,
}));
vi.mock("expo-file-system/legacy", () => ({
  cacheDirectory: "file:///cache/",
  EncodingType: { Base64: "base64" },
  makeDirectoryAsync: async () => {},
  getContentUriAsync: async (u: string) => `content://nido/${u.split("/").pop()}`,
  getInfoAsync: async (u: string) => (h.files.has(u) ? { exists: true, size: h.files.get(u) } : { exists: false }),
  deleteAsync: async (u: string) => void h.deleted.push(u),
  readAsStringAsync: async () => Buffer.from(h.head, "latin1").toString("base64"),
}));
vi.mock("../utils/systemDialogs", () => ({ askPermissions: async (p: string[]) => ({ [p[0]!]: h.permission }), capturePhoto: () => h.camera() }));
vi.mock("../services/ocr", async (orig) => ({ ...(await orig<typeof import("../services/ocr")>()), recognizeImageText: () => h.image(), recognizeScannedPdfPages: () => h.scanned() }));
vi.mock("../services/pdfText", async (orig) => ({ ...(await orig<typeof import("../services/pdfText")>()), extractPdfTextCapped: () => h.layer() }));

import { OcrError } from "../services/ocr";
import { PdfTextError } from "../services/pdfText";
import { discardPaperFile, photographPaper, purgePaperPhotos, readPaperFile } from "./paperSource";

const JPEG = "\xff\xd8\xff\xe0..........";
const PDF = "%PDF-1.7........";
const PHOTO = "file:///cache/papers/papel-7.jpg";
const read = () => readPaperFile({ uri: "file:///cache/DocumentPicker/a", name: "a" }, "es");

beforeEach(() => {
  h.head = JPEG;
  h.files.clear();
  h.deleted.length = 0;
  h.permission = "granted";
  h.camera = async () => (h.files.set(PHOTO, 900), true);
  h.image = async () => "texto de la foto";
  h.layer = async () => "";
  h.scanned = async () => null;
});

describe("leer", () => {
  it("el tipo lo dicen los bytes, no el nombre", async () => {
    expect(await read()).toEqual({ text: "texto de la foto" });
    h.head = "PK\x03\x04............";
    await expect(read()).rejects.toMatchObject({ code: "unsupported" });
  });
  it("un PDF junta su texto y el de sus páginas escaneadas, y dice si no las leyó todas", async () => {
    h.head = PDF;
    h.layer = async () => "portada";
    h.scanned = async () => ({ text: "página dos", scannedTotal: 45, pagesRead: 30 });
    expect(await read()).toEqual({ text: "portada\npágina dos", partial: { read: 30, total: 45 } });
  });
  it("si falla el reconocimiento pero el PDF trae texto, vale el texto", async () => {
    h.head = PDF;
    h.scanned = async () => { throw new OcrError("OCR_FAILED", "x"); };
    h.layer = async () => "carta";
    expect((await read()).text).toBe("carta");
    h.layer = async () => "  ";
    await expect(read()).rejects.toMatchObject({ code: "failed" });
  });
  it("cada motivo sale con su nombre", async () => {
    h.image = async () => { throw new OcrError("UNAVAILABLE", "x"); };
    await expect(read()).rejects.toMatchObject({ code: "noOcr" });
    h.head = PDF;
    for (const [native, code] of [["PASSWORD_REQUIRED", "password"], ["TOO_MANY_PAGES", "tooLong"], ["PDF_LOAD_ERROR", "failed"]] as const) {
      h.layer = async () => { throw new PdfTextError(native, "x"); };
      await expect(read()).rejects.toMatchObject({ code });
    }
  });
});

describe("la cámara", () => {
  it("con foto la devuelve; sin foto o vacía, nada, y no deja el fichero", async () => {
    expect(await photographPaper(7)).toEqual({ uri: PHOTO, name: "" });
    expect(h.deleted).toEqual([]);
    h.camera = async () => false;
    expect(await photographPaper(7)).toBeNull();
    h.files.set(PHOTO, 0);
    h.camera = async () => true;
    expect(await photographPaper(7)).toBeNull();
    expect(h.deleted).toEqual([PHOTO, PHOTO]);
  });
  it("sin permiso no la abre, y distingue «no» de «no preguntes más»", async () => {
    h.camera = vi.fn(async () => true);
    h.permission = "denied";
    await expect(photographPaper(7)).rejects.toMatchObject({ code: "cameraDenied" });
    h.permission = "never_ask_again";
    await expect(photographPaper(7)).rejects.toMatchObject({ code: "cameraBlocked" });
    expect(h.camera).not.toHaveBeenCalled();
  });
  it("sin aplicación de cámara lo dice", async () => {
    h.camera = async () => { throw Object.assign(new Error("x"), { code: "NO_CAMERA" }); };
    await expect(photographPaper(7)).rejects.toMatchObject({ code: "noCamera" });
  });
});

describe("no queda copia", () => {
  it("borra la foto propia y la del selector, y nada más", async () => {
    await discardPaperFile(PHOTO);
    await discardPaperFile("file:///cache/DocumentPicker/a.pdf");
    await discardPaperFile("file:///data/otra-cosa.pdf");
    await discardPaperFile("file:///cache/papers/../secreto");
    expect(h.deleted).toEqual([PHOTO, "file:///cache/DocumentPicker/a.pdf"]);
    await purgePaperPhotos();
    expect(h.deleted.at(-1)).toBe("file:///cache/papers/");
  });
});
