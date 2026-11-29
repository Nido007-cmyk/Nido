/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * R-06 P5: el fracaso por fichero se nombra. Una importación mixta
 * con éxito devuelve como AVISOS los ficheros que aportaron cero
 * chunks, con la huella del rechazo de OCR (código y mensaje
 * acotado) cuando la llamada rechazó — lo que el catch desnudo del
 * importador tiraba entero. Mundo como el de limits, con la costura
 * de OCR apuntalada (./ocr) y el idioma fijado por ../models/settings.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { OcrError } from "./ocr";

interface World {
  files: Map<string, string>;
  inserted: string[];
  created: string[];
  pdfText: string;
  ocrAvailable: boolean;
  pdfOcrText: string | null;
  pdfOcrError: Error | null;
  /** L-14: el total de páginas escaneadas que la costura cuenta (null = no contado). */
  pdfScannedTotal: number | null;
  /** L-14: los avisos que recordImportWarnings persistió, por colección. */
  persisted: Record<string, unknown[]>;
  imageOcrText: string;
  imageOcrError: Error | null;
}
const world = ((globalThis as Record<string, unknown>).__nidoOcrWarningsWorld ??= {
  files: new Map(),
  inserted: [],
  created: [],
  pdfText: "",
  ocrAvailable: true,
  pdfOcrText: "",
  pdfOcrError: null,
  pdfScannedTotal: null,
  persisted: {},
  imageOcrText: "",
  imageOcrError: null,
}) as World;
const W = () => (globalThis as Record<string, unknown>).__nidoOcrWarningsWorld as World;

vi.mock("expo-document-picker", () => ({ getDocumentAsync: async () => ({ canceled: true }) }));
vi.mock("expo-sharing", () => ({ shareAsync: async () => {} }));
vi.mock("./pdfText", () => {
  class PdfTextError extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
    }
  }
  return {
    PdfTextError,
    extractPdfTextCapped: async () => W().pdfText,
  };
});
vi.mock("./ocr", () => {
  class MockOcrError extends Error {
    constructor(
      readonly code: string,
      message: string,
    ) {
      super(message);
      this.name = "OcrError";
    }
  }
  return {
    OcrError: MockOcrError,
    OCR_PROVENANCE_NOTE: {
      es: "Texto reconocido con OCR (prueba).",
      en: "OCR-recognized text (test).",
      pt: "Texto reconhecido com OCR (teste).",
    },
    isOcrAvailable: async () => W().ocrAvailable,
    recognizeImageText: async () => {
      const w = W();
      if (w.imageOcrError) throw w.imageOcrError;
      return w.imageOcrText;
    },
    recognizeScannedPdfText: async () => {
      const w = W();
      if (w.pdfOcrError) throw w.pdfOcrError;
      return w.pdfOcrText;
    },
    recognizeScannedPdfPages: async () => {
      const w = W();
      if (w.pdfOcrError) throw w.pdfOcrError;
      if (w.pdfOcrText === null) return null;
      // pagesRead como la costura real: las del tope (30 = MAX_OCR_PAGES).
      return {
        text: w.pdfOcrText,
        scannedTotal: w.pdfScannedTotal,
        pagesRead: w.pdfScannedTotal === null ? 0 : Math.min(w.pdfScannedTotal, 30),
      };
    },
  };
});
vi.mock("../models/settings", () => ({ getLanguageId: async () => "es" }));
vi.mock("expo-file-system/legacy", () => ({
  readAsStringAsync: async (uri: string) => W().files.get(uri) ?? "",
  writeAsStringAsync: async () => {},
  cacheDirectory: "file:///cache/",
}));
vi.mock("../rag/embed", () => ({
  embeddingEngine: {
    embedPassageTagged: async () => ({ vector: [0.1], modelSha256: "x" }),
  },
}));
vi.mock("../rag/db", () => ({
  getDbEpoch: () => 1,
  insertChunk: async (c: { chunkId: string }) => {
    W().inserted.push(c.chunkId);
  },
  insertChunkWithoutEmbedding: async (c: { chunkId: string }) => {
    W().inserted.push(c.chunkId);
  },
  deleteOrphanCollectionChunks: async () => 0,
  createCustomCollection: async (c: { id: string }) => {
    W().created.push(c.id);
  },
  measureCollectionStoredBytes: async () => 0,
  deleteCustomCollection: async () => {},
  setCustomCollectionActive: async () => {},
  listCustomCollections: async () => W().created.map((id) => ({ id })),
  getCollectionDocs: async () => [],
  // C-06/H-11: en este mundo el registro ya corrió (meta puesta) y
  // no hay huellas vivas: la deduplicación entre importaciones no
  // actúa; la de dentro del lote sí (viaja en memoria del importador).
  getMetaValue: async () => "1",
  setMetaValue: async () => {},
  listAllCollectionDocFingerprints: async () => [],
  listCollectionChunks: async () => [],
  recordCollectionDocFingerprints: async () => {},
  recordImportWarnings: async (id: string, _names: unknown, warnings: unknown[]) => {
    W().persisted[id] = [...warnings];
  },
  listImportWarnings: async () => W().persisted,
  dismissImportWarnings: async () => {},
}));

type M = typeof import("./documentImporter");
let M: M;
beforeAll(async () => {
  M = await import("./documentImporter");
});
beforeEach(() => {
  world.files.clear();
  world.inserted.length = 0;
  world.created.length = 0;
  world.pdfText = "";
  world.ocrAvailable = true;
  world.pdfOcrText = "";
  world.pdfOcrError = null;
  world.pdfScannedTotal = null;
  world.persisted = {};
  world.imageOcrText = "";
  world.imageOcrError = null;
});

const asset = (name: string, size?: number) => ({ uri: `file:///${name}`, name, size }) as never;

describe("R-06 P5: avisos por fichero sin texto", () => {
  it("imagen buena + PDF cuyo OCR devuelve «»: éxito y aviso que nombra el PDF", async () => {
    world.imageOcrText = "CLINICA SAN RAFAEL. Su cita es el martes.";
    world.pdfText = ""; // sin capa de texto
    world.pdfOcrText = ""; // el OCR corrió y volvió vacío
    const result = await M.importDocuments(
      [asset("foto.png", 1000), asset("documento-prueba-ocr.pdf", 2000)],
      "Mixta",
    );
    expect(world.created).toHaveLength(1);
    expect(world.inserted.length).toBeGreaterThan(0);
    expect(result.importWarnings).toEqual([{ name: "documento-prueba-ocr.pdf", reason: "ocrEmpty" }]);
  });

  it("PDF solo con OCR vacío: el error nombrado sigue siendo noText (resolvió vacío, no rechazó)", async () => {
    world.pdfText = "";
    world.pdfOcrText = "";
    await expect(M.importDocuments([asset("escaneado.pdf", 1000)], "x")).rejects.toMatchObject({
      code: "noText",
    });
    expect(world.created).toEqual([]);
  });

  it("PDF cuyo OCR lanza, solo: ocrFailed conserva el código y el mensaje del nativo", async () => {
    world.pdfText = "";
    world.pdfOcrError = new OcrError("OCR_FAILED", "Couldn't recognize the PDF's pages: native boom");
    const err = await M.importDocuments([asset("malo.pdf", 1000)], "x").catch((e: unknown) => e);
    expect(err).toMatchObject({
      code: "ocrFailed",
      vars: {
        name: "malo.pdf",
        ocrCode: "OCR_FAILED",
        ocrMessage: "Couldn't recognize the PDF's pages: native boom",
      },
    });
    expect((err as Error).message).toContain("Couldn't recognize the PDF's pages");
    expect(world.created).toEqual([]);
  });

  it("PDF cuyo OCR lanza, junto a una imagen buena: éxito y el aviso conserva la huella del rechazo", async () => {
    world.imageOcrText = "Texto impreso de la foto.";
    world.pdfText = "";
    world.pdfOcrError = new OcrError("OCR_FAILED", "Couldn't recognize the PDF's pages: native boom");
    const result = await M.importDocuments([asset("foto.png", 1000), asset("malo.pdf", 2000)], "Mixta");
    expect(world.created).toHaveLength(1);
    expect(result.importWarnings).toEqual([
      {
        name: "malo.pdf",
        reason: "ocrFailed",
        ocrCode: "OCR_FAILED",
        ocrMessage: "Couldn't recognize the PDF's pages: native boom",
      },
    ]);
  });

  it("la huella conserva el mensaje acotado, no el error entero sin fin", async () => {
    world.imageOcrText = "Texto impreso de la foto.";
    world.pdfText = "";
    world.pdfOcrError = new OcrError("OCR_FAILED", "x".repeat(500));
    const result = await M.importDocuments([asset("foto.png", 1000), asset("malo.pdf", 2000)], "Mixta");
    expect(result.importWarnings).toHaveLength(1);
    expect(result.importWarnings[0].ocrMessage).toHaveLength(200);
  });

  it("una importación limpia no devuelve avisos", async () => {
    world.files.set("file:///notas.txt", "palabra ".repeat(50));
    const result = await M.importDocuments([asset("notas.txt", 400)], "Notas");
    expect(result.importWarnings).toEqual([]);
  });

  it("dos ficheros con el mismo contenido en un lote dan 1 chunk: el segundo cae en idéntico (C-06)", async () => {
    // Hasta C-06 este test documentaba lo contrario («no hay
    // deduplicación al importar», con 2 chunks y sin avisos): era el
    // comportamiento asentado y es exactamente el que la tanda
    // cambia. La identidad es el contenido extraído, así que b.txt
    // —mismo cuerpo, otro nombre— no entra y queda avisado.
    const text = "palabra ".repeat(50);
    world.files.set("file:///a.txt", text);
    world.files.set("file:///b.txt", text);
    const result = await M.importDocuments([asset("a.txt", 400), asset("b.txt", 400)], "Gemelos");
    expect(world.inserted).toHaveLength(1);
    expect(result.importWarnings).toEqual([
      { name: "b.txt", reason: "alreadyImported", previousName: "a.txt" },
    ]);
  });
});

describe("Adversaria H-01: la vía OCR se nombra por fichero, aporte lo que aporte la capa", () => {
  it("PDF mixto (capa parcial) cuyo OCR rechaza: éxito, su chunk entra y el aviso nombra el rechazo", async () => {
    world.pdfText = "Portada del informe anual. Ejercicio 2026."; // solo la portada trae capa
    world.pdfOcrError = new OcrError("OCR_FAILED", "Couldn't recognize the PDF's pages: native boom");
    const result = await M.importDocuments([asset("mixto.pdf", 2000)], "Mixto");
    expect(world.created).toHaveLength(1);
    expect(world.inserted).toHaveLength(1); // el chunk de la capa de texto
    expect(result.importWarnings).toEqual([
      {
        name: "mixto.pdf",
        reason: "ocrFailed",
        ocrCode: "OCR_FAILED",
        ocrMessage: "Couldn't recognize the PDF's pages: native boom",
      },
    ]);
  });

  it("PDF mixto cuyo OCR resuelve vacío: éxito y aviso ocrEmpty — las páginas escaneadas no quedan en silencio", async () => {
    world.pdfText = "Portada del informe anual. Ejercicio 2026.";
    world.pdfOcrText = ""; // el OCR corrió y volvió sin texto
    const result = await M.importDocuments([asset("mixto.pdf", 2000)], "Mixto");
    expect(world.created).toHaveLength(1);
    expect(world.inserted).toHaveLength(1);
    expect(result.importWarnings).toEqual([{ name: "mixto.pdf", reason: "ocrEmpty" }]);
  });

  it("PDF mixto cuyo OCR sí lee las páginas escaneadas: entran los dos textos y no hay aviso", async () => {
    world.pdfText = "Portada del informe anual. Ejercicio 2026.";
    world.pdfOcrText = "Página escaneada con el balance del ejercicio.";
    const result = await M.importDocuments([asset("mixto.pdf", 2000)], "Mixto");
    expect(world.inserted).toHaveLength(2);
    expect(result.importWarnings).toEqual([]);
  });

  it("PDF de solo texto en una versión sin OCR: entra por su capa y no gana avisos nuevos", async () => {
    world.ocrAvailable = false;
    world.pdfText = "palabra ".repeat(50);
    const result = await M.importDocuments([asset("informe.pdf", 400)], "Informe");
    expect(world.created).toHaveLength(1);
    expect(result.importWarnings).toEqual([]);
  });

  it("imagen escaneada con OCR bueno: entra su texto y no hay aviso", async () => {
    world.imageOcrText = "CLINICA SAN RAFAEL. Su cita es el martes.";
    const result = await M.importDocuments([asset("foto.png", 1000)], "Foto");
    expect(world.inserted).toHaveLength(1);
    expect(result.importWarnings).toEqual([]);
  });

  it("auditoría completa F-1: PDF de solo texto con OCR disponible — sin páginas escaneadas no hay aviso", async () => {
    // La costura devuelve null cuando el nativo no encuentra páginas
    // escaneadas: no hay nada que reconocer y nada que avisar. Antes
    // volvía «» y todo PDF de texto recibía «el reconocimiento no
    // encontró texto en sus páginas escaneadas».
    world.pdfText = "palabra ".repeat(50);
    world.pdfOcrText = null;
    const result = await M.importDocuments([asset("informe.pdf", 400)], "Informe");
    expect(world.created).toHaveLength(1);
    expect(result.importWarnings).toEqual([]);
  });

  it("auditoría completa F-1, par: el PDF con páginas escaneadas que el motor no lee sigue avisando", async () => {
    world.pdfText = "palabra ".repeat(50);
    world.pdfOcrText = "";
    const result = await M.importDocuments([asset("informe.pdf", 400)], "Informe");
    expect(result.importWarnings).toEqual([{ name: "informe.pdf", reason: "ocrEmpty" }]);
  });
});

describe("auditoría completa F-2: el tipo lo deciden los bytes, no el nombre", () => {
  it("un PDF llamado «.txt» va por la vía PDF, no se indexa como texto basura", async () => {
    // Discriminante: por la vía PDF, un PDF sin capa de texto en una
    // versión sin OCR falla con scannedNoOcr; por la vía de texto, el
    // binario entraría como texto y la importación «tendría éxito».
    world.files.set("file:///informe.txt", "%PDF-1.7\n%âãÏÓ binario");
    world.pdfText = "";
    world.ocrAvailable = false;
    await expect(M.importDocuments([asset("informe.txt", 500)], "Informe")).rejects.toMatchObject({ code: "scannedNoOcr" });
  });

  it("par: un «.txt» de texto de verdad sigue entrando como texto", async () => {
    world.files.set("file:///notas.txt", "Notas de la reunión del martes. ".repeat(20));
    world.pdfText = "";
    const result = await M.importDocuments([asset("notas.txt", 500)], "Notas");
    expect(world.inserted.length).toBeGreaterThan(0);
    expect(result.importWarnings).toEqual([]);
  });
});

describe("cura del ZIP: el veredicto «unsupported» se cobra", () => {
  // El stub cobrado por la prep: una cadena cuyos primeros bytes
  // llevan la magia PK\x03\x04 y el resto es ASCII con texto
  // buscable dentro — íntegramente UTF-8, como el fichero que la
  // pasada dejó entrar como texto.
  const ZIP_STUB =
    "PK\u0003\u0004contenido del archivo comprimido, con la palabra ZORROPLATA dentro, " +
    "y texto de relleno para que parezca un documento de verdad. ".repeat(4);
  // Oficina con nombre neutro: la misma magia ZIP y un cuerpo
  // que no es texto limpio, bajo un nombre que no dice nada.
  const OFFICE_STUB =
    "PK\u0003\u0004\u0000\u0001\u0002\u0003PLANILLA DE CALCULOS DEL TRIMESTRE con numeros y totales ".repeat(4) +
    "\u0013\u0014\u0015";
  // ZIP ordinario con su nombre: magia ZIP y relleno no textual.
  const PLAIN_ZIP =
    "PK\u0003\u0004\u0000\u0001relleno\u0002\u0003copia de seguridad de las fotos del viaje ".repeat(4) + "\u0016\u0017";
  const GOOD_TEXT = "palabra ".repeat(50);

  it("el stub cobrado, solo: rechaza con código «unsupported», sin colección ni trozos", async () => {
    world.files.set("file:///archivo.zip", ZIP_STUB);
    const err = await M.importDocuments([asset("archivo.zip", 900)], "Zip").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(M.DocImportError);
    expect(err).toMatchObject({ code: "unsupported" });
    expect(world.created).toEqual([]);
    expect(world.inserted).toEqual([]);
  });

  it("el stub en lote mixto: el bueno entra y el aviso es exactamente «unsupported»", async () => {
    world.files.set("file:///archivo.zip", ZIP_STUB);
    world.files.set("file:///bueno.txt", GOOD_TEXT);
    const result = await M.importDocuments([asset("archivo.zip", 900), asset("bueno.txt", 400)], "Mixta");
    expect(world.created).toHaveLength(1);
    expect(world.inserted.length).toBeGreaterThan(0);
    expect(result.importWarnings).toEqual([{ name: "archivo.zip", reason: "unsupported" }]);
  });

  it("oficina con nombre neutro, sola: rechaza «unsupported», no entra como texto", async () => {
    world.files.set("file:///datos.bin", OFFICE_STUB);
    const err = await M.importDocuments([asset("datos.bin", 900)], "Datos").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(M.DocImportError);
    expect(err).toMatchObject({ code: "unsupported" });
    expect(world.created).toEqual([]);
    expect(world.inserted).toEqual([]);
  });

  it("oficina con nombre neutro en lote mixto: el aviso es «unsupported»", async () => {
    world.files.set("file:///datos.bin", OFFICE_STUB);
    world.files.set("file:///bueno.txt", GOOD_TEXT);
    const result = await M.importDocuments([asset("datos.bin", 900), asset("bueno.txt", 400)], "Mixta");
    expect(world.created).toHaveLength(1);
    expect(result.importWarnings).toEqual([{ name: "datos.bin", reason: "unsupported" }]);
  });

  it("ZIP ordinario con su nombre: rechazado con el código y el aviso «unsupported»", async () => {
    world.files.set("file:///copia.zip", PLAIN_ZIP);
    const err = await M.importDocuments([asset("copia.zip", 900)], "Copia").catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "unsupported" });
    expect(world.created).toEqual([]);
    // Y en lote mixto, el mismo fichero se nombra en los avisos.
    world.files.set("file:///bueno.txt", GOOD_TEXT);
    const result = await M.importDocuments([asset("copia.zip", 900), asset("bueno.txt", 400)], "Mixta");
    expect(result.importWarnings).toEqual([{ name: "copia.zip", reason: "unsupported" }]);
  });
});

describe("L-14 (gemela de R15 H-3): el tope de páginas escaneadas se avisa", () => {
  it("45 páginas escaneadas: el aviso ocrTruncated nace con leídas/total y sobrevive persistido", async () => {
    world.pdfText = "Portada del informe anual. Ejercicio 2026.";
    world.pdfOcrText = "Página escaneada con el balance del ejercicio.";
    world.pdfScannedTotal = 45;
    const result = await M.importDocuments([asset("largo.pdf", 4000)], "Largo");
    // Hoy el corte de 45 a 30 no deja rastro: el aviso no existe.
    expect(result.importWarnings).toEqual([
      { name: "largo.pdf", reason: "ocrTruncated", pagesRead: 30, pagesTotal: 45, detail: "30/45" },
    ]);
    // Y persistido viaja en el detail «leídas/total», sin
    // columnas nuevas: al leerlo se descompone otra vez.
    const stored = await M.listImportWarnings([result.id]);
    expect(stored[result.id]).toEqual([
      { name: "largo.pdf", reason: "ocrTruncated", pagesRead: 30, pagesTotal: 45, detail: "30/45" },
    ]);
  });

  it("truncado y vacío a la vez: los dos hechos conviven como dos avisos", async () => {
    world.pdfText = "Portada del informe anual. Ejercicio 2026.";
    world.pdfOcrText = ""; // el OCR corrió sobre las 30 y volvió sin texto
    world.pdfScannedTotal = 45;
    const result = await M.importDocuments([asset("largo.pdf", 4000)], "Largo");
    expect(result.importWarnings).toEqual([
      { name: "largo.pdf", reason: "ocrEmpty" },
      { name: "largo.pdf", reason: "ocrTruncated", pagesRead: 30, pagesTotal: 45, detail: "30/45" },
    ]);
  });

  it("12 páginas escaneadas: dentro del tope, ningún aviso de truncación", async () => {
    world.pdfText = "Portada del informe anual. Ejercicio 2026.";
    world.pdfOcrText = "Página escaneada con el balance del ejercicio.";
    world.pdfScannedTotal = 12;
    const result = await M.importDocuments([asset("corto.pdf", 2000)], "Corto");
    expect(result.importWarnings).toEqual([]);
  });
});
