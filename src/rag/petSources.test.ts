/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** 2026-12-29 (teléfono emulado): a un perro con tos se le contestaba con la tos ferina de las personas. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { sourcesForPet, talksAboutPets } from "./petSources";
import type { RetrievedChunk } from "./retrieve.types";

const chunk = (chunkId: string, title: string, body: string, more: Partial<RetrievedChunk> = {}): RetrievedChunk =>
  ({ chunkId, docId: "", title, body, source: "", score: 0.9, rawScore: 0.9, matchType: "semantic", ...more }) as RetrievedChunk;
const article = (lang: string, title: string): RetrievedChunk => {
  const all = JSON.parse(readFileSync(join(__dirname, "..", "..", "assets", "essentials", `${lang}.json`), "utf8")) as Array<{ q: string; t: string; b: string }>;
  const a = all.find((x) => x.t === title)!;
  return chunk(`essentials:${lang}:${a.q}`, a.t, a.b, { sourceKind: "builtin" });
};
const GUIDE = {
  es: chunk("pack:nido-campo-e5:1", "Primeros auxilios para perros y gatos", "Los primeros auxilios no sustituyen al veterinario."),
  en: chunk("pack:nido-campo:1", "First aid for dogs and cats — Suspected poisoning", "Do NOT give any medication."),
  pt: chunk("pack:nido-campo-e5:1", "Primeiros socorros para cães e gatos", "Primeiros socorros não substituem o veterinário."),
};

describe("las fuentes para un perro o un gato enfermo", () => {
  it.each([["en", "Whooping cough"], ["en", "Opioid"], ["en", "Hot dog"], ["pt", "Cachorro-quente"], ["es", "Amoxicilina"], ["es", "Convulsión"], ["pt", "Prednisona"]])("%s: el artículo «%s» no es de animales", (lang, title) => {
    expect(talksAboutPets(article(lang, title))).toBe(false);
  });

  it.each([["en", "Veterinary medicine"], ["en", "Dog"], ["es", "Medicina veterinaria"], ["es", "Canis familiaris"], ["pt", "Medicina veterinária"]])("%s: «%s» habla de animales", (lang, title) => {
    expect(talksAboutPets(article(lang, title))).toBe(true);
  });

  it("los documentos de la persona se quedan, y las guías de primeros auxilios para personas no", () => {
    expect(talksAboutPets(chunk("doc-1", "Cartilla de Luna", "Vacuna en marzo.", { sourceKind: "user" }))).toBe(true);
    expect(talksAboutPets(chunk("pack:nido-esencial-e5:3", "Mordeduras y picaduras", "Un perro, un perro, un gato y un perro."))).toBe(false);
  });

  it.each(["es", "en", "pt"] as const)("%s: si la pregunta no trae la guía de perros y gatos, se pide, y va primero", async (lang) => {
    const vet = article("en", "Veterinary medicine");
    expect(await sourcesForPet([article("en", "Whooping cough"), vet], async () => [GUIDE[lang]], lang, 4)).toEqual([GUIDE[lang], vet]);
  });

  it("con la guía delante, el artículo de la especie sobra; sin ella, es lo que hay", async () => {
    const species = [article("es", "Canis familiaris"), article("es", "Perro")];
    expect(await sourcesForPet(species, async () => [GUIDE.es], "es", 4)).toEqual([GUIDE.es]);
    expect(await sourcesForPet([...species, GUIDE.es], async () => [], "es", 4)).toEqual([GUIDE.es]);
    expect(await sourcesForPet(species, async () => [], "es", 4)).toEqual(species);
  });

  it("la guía va en el idioma de la persona, aunque la búsqueda traiga la de otro", async () => {
    expect(await sourcesForPet([GUIDE.pt], async () => [GUIDE.es], "es", 4)).toEqual([GUIDE.es]);
    expect(await sourcesForPet([GUIDE.pt, GUIDE.es], async () => [], "es", 4)).toEqual([GUIDE.es]);
  });

  it("si ya la trae, no se pide otra vez; y sin nada de animales no queda nada", async () => {
    const petGuide = vi.fn(async (): Promise<RetrievedChunk[]> => []);
    expect(await sourcesForPet([GUIDE.es], petGuide, "es", 4)).toEqual([GUIDE.es]);
    expect(petGuide).not.toHaveBeenCalled();
    expect(await sourcesForPet([article("en", "Whooping cough")], petGuide, "es", 4)).toEqual([]);
    expect(await sourcesForPet([article("en", "Whooping cough")], async () => Promise.reject(new Error("sin paquete")), "es", 4)).toEqual([]);
  });
});
