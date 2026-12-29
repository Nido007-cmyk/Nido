/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * De qué puede hablar una respuesta sobre un perro o un gato enfermo.
 *
 * 2026-12-29 (teléfono emulado): «my dog is 3 years old and has a cough»
 * contestaba con el artículo de la tos ferina de las personas, con su sello
 * de fuente. Lo que sirve para una persona puede matar a un animal, así que
 * solo quedan las fuentes que hablan de animales y los documentos del dueño.
 */
import { isEssentialsChunk } from "./guideAnswer";
import type { GroundingLang } from "./grounding";
import { foldText } from "./packFacts";
import { parsePackChunkId } from "./packSource";
import type { RetrievedChunk } from "./retrieve.types";

const PET_WORD = "(?:perr[oa]s?|perrit[oa]s?|gat[oa]s?|gatit[oa]s?|mascotas?|cachorr[oa]s?|caes|cao|dogs?|pupp(?:y|ies)|cats?|kittens?|pets?|canis|felis)";
/** «Canine distemper», «hospital veterinario»: solo se dicen de un animal. («Canino» también es un diente.) */
const VET = / (?:veterinar[a-z]*|canine (?!tooth|teeth)|feline|felin[oa]s?|moquillo|cinomose|kennel) ?/;
const IN_TITLE = new RegExp(` ${PET_WORD} `);
const IN_BODY = new RegExp(`(?<= )${PET_WORD}(?= )`, "g");

/** El título de la guía de NIDO Campo para ellos, y con lo que se busca cuando la pregunta no la trae. */
export const PET_GUIDE_SEARCH: Record<GroundingLang, string> = {
  es: "primeros auxilios para perros y gatos",
  en: "first aid for dogs and cats",
  pt: "primeiros socorros para cães e gatos",
};

const PET_GUIDE_TITLES = Object.values(PET_GUIDE_SEARCH).map(foldText);

export function isPetGuideChunk(c: RetrievedChunk): boolean {
  if (!/^nido-campo(?:-e5)?$/.test(parsePackChunkId(c.chunkId)?.packId ?? "")) return false;
  const title = foldText(c.title);
  return PET_GUIDE_TITLES.some((t) => title.startsWith(t));
}

const noHotDogs = (t: string): string => t.replace(/ (?:hot dogs?|perr(?:o|ito)s? calientes?|cachorros? quentes?)(?= )/g, "");

/** Una mención suelta no basta: el artículo de la amoxicilina también nombra a los veterinarios. */
export function talksAboutPets(c: RetrievedChunk): boolean {
  if (isPetGuideChunk(c) || c.sourceKind === "user") return true;
  if (isEssentialsChunk(c.chunkId)) return false;
  const title = noHotDogs(foldText(c.title));
  const body = noHotDogs(foldText(c.body));
  return IN_TITLE.test(title) || VET.test(title) || (body.match(IN_BODY)?.length ?? 0) >= 3;
}

/** Las fuentes de esa respuesta: primero la guía de perros y gatos, si está; luego lo demás que hable de animales. */
export async function sourcesForPet(
  found: readonly RetrievedChunk[],
  search: (query: string) => Promise<RetrievedChunk[]>,
  lang: GroundingLang,
  max: number,
): Promise<RetrievedChunk[]> {
  const own = found.filter(talksAboutPets);
  // Sin esa búsqueda se contesta con lo que ya había; una guía de menos no deja a nadie sin respuesta.
  const again = own.some(isPetGuideChunk) ? [] : await search(PET_GUIDE_SEARCH[lang]).catch(() => []); // silencio-justificado: lo de la línea de arriba
  const guide = again.filter(isPetGuideChunk);
  return [...guide.slice(0, 2), ...own].slice(0, max);
}
