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
import { foldText } from "./packFacts";
import { parsePackChunkId } from "./packSource";
import type { RetrievedChunk } from "./retrieve.types";

const PET_WORD = "(?:perr[oa]s?|perrit[oa]s?|gat[oa]s?|gatit[oa]s?|mascotas?|cachorr[oa]s?|caes|cao|dogs?|pupp(?:y|ies)|cats?|kittens?|pets?|canis|felis)";
/** «Canine distemper», «hospital veterinario»: solo se dicen de un animal. («Canino» también es un diente.) */
const VET = / (?:veterinar[a-z]*|canine (?!tooth|teeth)|feline|felin[oa]s?|moquillo|cinomose|kennel) ?/;
const IN_TITLE = new RegExp(` ${PET_WORD} `);
const IN_BODY = new RegExp(`(?<= )${PET_WORD}(?= )`, "g");

/** La guía de NIDO Campo para ellos: su clave, y su título en cada idioma. */
export const PET_GUIDE_KEY = "campo-mascotas";
const PET_GUIDE_TITLES = ["primeros auxilios para perros y gatos", "first aid for dogs and cats", "primeiros socorros para cães e gatos"].map(foldText);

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

/**
 * Con la guía delante, un artículo solo se queda si trata de enfermedades de
 * animales: el de la especie («Canis familiaris») nombra al perro más que la
 * guía, y la respuesta citaba su definición (teléfono emulado, 2026-12-30).
 */
function helpsASickPet(c: RetrievedChunk): boolean {
  if (isPetGuideChunk(c) || c.sourceKind === "user") return true;
  const title = foldText(c.title);
  return VET.test(title) || (!IN_TITLE.test(title) && / veterinar/.test(foldText(c.body)));
}

/** Las fuentes de esa respuesta: primero la guía de perros y gatos, si está; luego lo demás que hable de animales. */
export async function sourcesForPet(
  found: readonly RetrievedChunk[],
  petGuide: () => Promise<RetrievedChunk[]>,
  max: number,
): Promise<RetrievedChunk[]> {
  const own = found.filter(talksAboutPets);
  if (own.some(isPetGuideChunk)) return own.filter(helpsASickPet).slice(0, max);
  // Sin esa guía se contesta con lo que ya había; una guía de menos no deja a nadie sin respuesta.
  const guide = await petGuide().catch(() => []); // silencio-justificado: lo de la línea de arriba
  return guide.length > 0 ? [...guide, ...own.filter(helpsASickPet)].slice(0, max) : own.slice(0, max);
}
