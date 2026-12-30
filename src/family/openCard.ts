/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La parte de la ficha que se ve con NIDO bloqueado, en el almacén cifrado del
 * teléfono. Aparte de familyStore.ts a propósito: Emergencia la lee sin cargar
 * nada de la base.
 */
import { readPrivateSetting, writePrivateSetting } from "../privacy/keyManager";
import { parseOpenCard, type OpenCard } from "./family";

export const OPEN_CARD_KEY = "nido_private_open_card";

/** Deja la copia igual que la ficha; null la borra. false: no se pudo. */
export async function writeOpenCard(open: OpenCard | null): Promise<boolean> {
  const next = open ? JSON.stringify(open) : null;
  if ((await readPrivateSetting(OPEN_CARD_KEY)) === next) return true;
  return writePrivateSetting(OPEN_CARD_KEY, next);
}

/** Lo que se enseña con NIDO bloqueado. Nunca lanza y nunca abre la base. */
export async function loadOpenCard(): Promise<OpenCard | null> {
  try {
    return parseOpenCard(await readPrivateSetting(OPEN_CARD_KEY));
  } catch {
    // silencio-justificado: sin almacén no hay ficha que enseñar, y Emergencia tiene que abrirse igual
    return null;
  }
}

/** Para el borrado total. */
export async function clearOpenCard(): Promise<void> {
  await writePrivateSetting(OPEN_CARD_KEY, null);
}
/** Lo que no se puede comprobar cuenta como que sigue ahí. */
export async function openCardStillStored(): Promise<boolean> {
  return (await readPrivateSetting(OPEN_CARD_KEY)) !== null;
}
