/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Importar: qué archivos se pueden elegir, y qué nombre toma la colección si no se escribe uno. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-file-system/legacy", () => ({ cacheDirectory: "file:///cache/", documentDirectory: "file:///docs/" }));
vi.mock("../rag/db", () => ({}));
vi.mock("../rag/embed", () => ({ embeddingEngine: {} }));

import { attachmentKind } from "./attachmentPolicy";
import { decodeLegacyText, defaultCollectionName, htmlToText, SUPPORTED_MIME_TYPES } from "./documentImporter";

describe("defaultCollectionName", () => {
  it.each([
    [["notas.txt"], "notas"],
    [["Contrato de renta 2026.pdf"], "Contrato de renta 2026"],
    [["informe.final.md", "b.pdf", "c.pdf"], "informe.final (+2)"],
    [["  doble   espacio .csv"], "doble espacio"],
    [["sin extensión"], "sin extensión"],
    [[".pdf"], "NIDO"],
    [[], "NIDO"],
  ])("%j → %s", (files, name) => {
    expect(defaultCollectionName(files)).toBe(name);
  });

  it("cabe en el tope de 60 del campo, sin partir una letra compuesta, y conserva cuántos van", () => {
    const name = defaultCollectionName([`${"😀".repeat(80)}.txt`, "b.txt"]);
    expect(Array.from(name).length).toBeLessThanOrEqual(60);
    expect(name.endsWith(" (+1)")).toBe(true);
    expect(name).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

describe("lo que el selector de archivos deja elegir", () => {
  it("todo lo que la pantalla promete, con el nombre que Android le da a cada tipo", () => {
    // En Android, un .csv es «text/comma-separated-values» (tablet emulada, 2026-12-22).
    const android: Record<string, string> = {
      ".txt": "text/plain", ".md": "text/markdown", ".csv": "text/comma-separated-values", ".json": "application/json", ".pdf": "application/pdf",
    };
    const texts = Object.values(JSON.parse(readFileSync("src/i18n/locales/es.json", "utf8")) as Record<string, { hint?: unknown }>);
    const promised = texts.map((v) => v?.hint).find((h) => typeof h === "string" && h.includes(".csv"));
    for (const [ext, mime] of Object.entries(android)) {
      expect(promised).toContain(ext);
      expect(SUPPORTED_MIME_TYPES).toContain(mime);
    }
  });
});

describe("IN-8: cada tipo que la app sabe leer se puede elegir", () => {
  it("los nombres que Android da a .html, .xml, .log, .tsv y .md están en la lista del selector", () => {
    // .md y .log, en muchos Android, llegan como «application/octet-stream»: lo que no sea
    // texto lo rechazan sus propios bytes después (attachmentPolicy).
    for (const mime of ["text/html", "text/xml", "application/xml", "text/tab-separated-values", "text/x-log", "text/x-markdown", "application/octet-stream"]) {
      expect(SUPPORTED_MIME_TYPES, mime).toContain(mime);
    }
    const promised = Object.values(JSON.parse(readFileSync("src/i18n/locales/es.json", "utf8")) as Record<string, { hint?: unknown }>)
      .map((v) => v?.hint).find((h) => typeof h === "string" && h.includes(".csv"));
    for (const ext of [".html", ".xml", ".log", ".tsv"]) expect(promised).toContain(ext);
  });

  it("una página web entra por su texto, sin etiquetas, scripts ni estilos", () => {
    const html = `<!DOCTYPE html><html><head><title>Guía</title><style>p{color:red}</style>
      <script>alert("<p>no</p>")</script></head><body><!-- nota --><h1>Agua</h1>
      <p>Hierve el agua &amp; déjala <b>enfriar</b>.</p><table><tr><td>1</td><td>2</td></tr></table>
      <p>Caf&eacute; &#191;s&iacute;? &#x263A; 3 &lt; 4</p></body></html>`;
    const text = htmlToText(html);
    expect(text).not.toMatch(/[<>]\w|color:red|alert|nota/);
    expect(text).toContain("Agua");
    expect(text).toContain("Hierve el agua & déjala enfriar.");
    expect(text).toContain("1 | 2");
    expect(text).toContain("Café ¿sí? ☺ 3 < 4");
  });

  it("HT-1: una etiqueta sin cerrar no corta el resto de la página", () => {
    expect(htmlToText("<p>Uno</p><svg><path d='x'><p>Dos</p><p>Tres</p>")).toMatch(/Uno[\s\S]*Dos[\s\S]*Tres/);
    expect(htmlToText("<p>Uno</p><script>var a = 1;<p>Dos</p>")).toMatch(/Uno[\s\S]*Dos/);
    expect(htmlToText("<p>Uno</p><script>var a = 1;<p>Dos</p>")).not.toContain("var a");
    expect(htmlToText("<p>Uno</p><!-- nota ><p>Dos</p>")).toMatch(/Uno[\s\S]*Dos/);
    expect(htmlToText("<noscript>Activa JavaScript<p>Dos</p>")).toContain("Dos");
  });

  it("un archivo hostil no se vuelve lento: un solo recorrido", () => {
    const hostile = "<script>".repeat(20_000) + "<a".repeat(20_000) + "&#".repeat(20_000);
    for (const text of [hostile, "<svg>".repeat(40_000), "<!-- >".repeat(40_000), "<script><p>".repeat(20_000)]) {
      const t0 = performance.now();
      htmlToText(text);
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});

describe("un texto que no es UTF-8 conserva sus letras", () => {
  const win = (s: string) => Uint8Array.from(Buffer.from(s, "latin1"));
  it("el .txt y el .csv de Windows", () => {
    expect(decodeLegacyText(win("Año;Garantía;Ñandú"))).toBe("Año;Garantía;Ñandú");
    expect(decodeLegacyText(Uint8Array.of(0x80, 0x31, 0x32, 0x93, 0x61, 0x94, 0x85))).toBe("€12“a”…");
  });
  it("UTF-16, como lo guarda el Bloc de notas con «Unicode»", () => {
    const text = "Información médica 😀";
    const le = Uint8Array.from(Buffer.from(`\ufeff${text}`, "utf16le"));
    expect(decodeLegacyText(le)).toBe(text);
    expect(decodeLegacyText(Uint8Array.from(Buffer.from(le).swap16()))).toBe(text);
  });
  it("uno largo sale entero", () => {
    expect(decodeLegacyText(win("ñ".repeat(20_000)))).toBe("ñ".repeat(20_000));
  });
});

describe("una letra partida por el final de la muestra", () => {
  it("sigue siendo texto, caiga donde caiga", () => {
    const bytes = Uint8Array.from(Buffer.from("Información médica: número de teléfono 😀 y más", "utf8"));
    for (let from = 0; from < 30; from++) if ((bytes[from]! & 0xc0) !== 0x80) expect(attachmentKind("nota.sinext", bytes.slice(from, from + 16)), String(from)).toEqual({ kind: "text" });
    expect(attachmentKind("x.bin", Uint8Array.of(0x61, 0xff, 0x62)).kind).toBe("unsupported");
  });
});
