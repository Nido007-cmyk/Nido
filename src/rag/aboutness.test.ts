/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { dropUnrelated, isEncyclopediaChunk, preferLanguage } from "./aboutness";
import type { RetrievedChunk } from "./retrieve.types";

const art = (id: string, title: string, body: string, keys = ""): RetrievedChunk => ({ chunkId: id, docId: id, title, body, keys, score: 1, matchType: "lexical" }) as RetrievedChunk;
const titles = (query: string, chunks: RetrievedChunk[], lang: string | null = "es") => dropUnrelated(query, chunks, lang).map((c) => c.title);

const GANDHI = art("wiki-es-Q1001", "Mahatma Gandhi", "Gandhi fue el dirigente más destacado del Movimiento de independencia de la India. Vivió de su trabajo de abogado en Sudáfrica. En una entrevista de 1931 habló del impuesto a la sal.");
const ENTREVISTA = art("wiki-es-Q1", "Entrevista de trabajo", "Una entrevista de trabajo es un diálogo en el que un empleador valora a quien aspira a un puesto.");
const TRABAJO = art("wiki-es-Q2", "Trabajo", "El trabajo es el esfuerzo que hacen las personas para producir bienes o servicios.");

describe("¿la fuente habla de lo que se pregunta?", () => {
  it("la entrevista de trabajo ya no cita a Gandhi", () => {
    expect(titles("¿cómo preparo una entrevista de trabajo?", [GANDHI, ENTREVISTA, TRABAJO])).not.toContain("Mahatma Gandhi");
    expect(titles("entrevista de trabajo", [GANDHI, ENTREVISTA, TRABAJO])).toEqual(["Entrevista de trabajo"]);
  });

  it("«hipoteca» no es «hipótesis»", () => {
    const h = art("wiki-es-Q3", "Hipótesis", "Una hipótesis es una suposición hecha a partir de unos datos.");
    expect(titles("¿qué es una hipoteca?", [h])).toEqual([]);
  });

  it("quién descubrió Brasil no lo cuenta el artículo de Harry Potter", () => {
    const potter = art("wiki-pt-Q8337", "Harry Potter", "No primeiro livro, Harry descobriu que é um bruxo. A série foi publicada no Brasil pela Rocco.");
    const cabral = art("wiki-pt-Q5", "Descoberta do Brasil", "A descoberta do Brasil é a chegada de Pedro Álvares Cabral, que descobriu o Brasil em 1500.");
    expect(titles("quem descobriu o Brasil?", [potter, cabral], "pt")).toEqual(["Descoberta do Brasil"]);
  });

  it("los documentos de la persona y las guías pasan tal cual", () => {
    const mine = { ...art("c1:1", "Contrato", "Nada que ver"), collectionId: "c1" } as RetrievedChunk;
    const guide = art("pack:nido-esencial:12", "Quemaduras", "Agua fresca.");
    expect(isEncyclopediaChunk(mine)).toBe(false);
    expect(isEncyclopediaChunk(guide)).toBe(false);
    expect(isEncyclopediaChunk(art("pack:wiki-vital5:9", "Whale", "x"))).toBe(true);
    expect(titles("¿cómo preparo una entrevista de trabajo?", [mine, guide, GANDHI])).toEqual(["Contrato", "Quemaduras"]);
  });

  it("un artículo en otro idioma lo juzga la búsqueda, no las palabras", () => {
    const en = art("pack:wiki-vital5:1", "Job interview", "A job interview is an interview consisting of a conversation between a job applicant and a representative of an employer.");
    expect(titles("¿cómo preparo una entrevista de trabajo?", [en])).toEqual(["Job interview"]);
  });
});

describe("el mismo tema en tres idiomas", () => {
  const rows = ["wiki-es-Q7", "wiki-en-Q7", "wiki-pt-Q7", "pack:nido-local:3"];
  it("se queda el de la pregunta, y lo que no es de la enciclopedia", () => {
    expect(preferLanguage(rows, (r) => r, "pt")).toEqual(["wiki-pt-Q7", "pack:nido-local:3"]);
  });
  it("sin artículos en ese idioma, valen los otros", () => {
    expect(preferLanguage(["wiki-en-Q7"], (r) => r, "es")).toEqual(["wiki-en-Q7"]);
    expect(preferLanguage(rows, (r) => r, null)).toEqual(rows);
  });
});
