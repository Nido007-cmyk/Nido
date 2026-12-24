/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-24 (idea de BOAR, ficha 776): leer en la Biblioteca el texto que
 * NIDO guardó de una importación. Los trozos se guardan con 200 caracteres
 * de solape (500 y 50 «tokens» de 4 caracteres): al leer se cosen sin
 * repetir nada, documento a documento y con el nombre de su archivo.
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", documentDirectory: "file:///docs/" }));
vi.mock("../rag/db", () => ({}));
vi.mock("../rag/embed", () => ({ embeddingEngine: {} }));

import { docsFromChunks } from "./documentImporter";

const CHUNK = 2000;
const OVERLAP = 200;

/** Trocea como el importador: un trozo cada CHUNK − OVERLAP caracteres. */
function pieces(body: string): string[] {
  const out: string[] = [];
  for (let at = 0; ; at += CHUNK - OVERLAP) {
    out.push(body.slice(at, at + CHUNK));
    if (at + CHUNK >= body.length) break;
  }
  return out;
}

describe("docsFromChunks: el texto guardado de una importación", () => {
  it("cose los trozos por su solape y devuelve el texto tal cual, sin repetir", () => {
    const body = Array.from({ length: 4000 }, (_, i) => String.fromCharCode(97 + (i % 26))).join("");
    const rows = pieces(body).map((b, i) => ({ doc_id: "d1", title: "Contrato", body: b, source: "contrato.pdf", chunk: i }));
    expect(rows.length).toBe(3);
    const [doc] = docsFromChunks(rows);
    expect(doc.text).toBe(body);
    expect(doc.name).toBe("contrato.pdf");
  });

  it("separa los documentos de una misma importación, en su orden", () => {
    const rows = [
      { doc_id: "a", title: "Uno", body: "Primer texto.", source: "uno.txt" },
      { doc_id: "b", title: "Dos", body: "Segundo texto.", source: "dos.md" },
    ];
    expect(docsFromChunks(rows)).toEqual([
      { name: "uno.txt", text: "Primer texto." },
      { name: "dos.md", text: "Segundo texto." },
    ]);
  });

  it("sin nombre de archivo, usa el título", () => {
    expect(docsFromChunks([{ doc_id: "x", title: "Notas", body: "Hola.", source: null }])[0].name).toBe("Notas");
  });
});
