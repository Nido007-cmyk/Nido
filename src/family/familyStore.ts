/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * familyStore.ts: dónde vive «Los míos».
 *
 * Todo está en la base cifrada (y por eso viaja en el respaldo). La parte de la
 * ficha que la persona quiso dejar a la vista se copia, y solo esa parte, al
 * almacén cifrado del teléfono, que se puede leer con NIDO bloqueado. Si la
 * ficha se cierra, esa copia se borra; si no se pudo borrar, se dice.
 */
import { readPrivateSetting, writePrivateSetting } from "../privacy/keyManager";
import { getDatabase } from "../security/databaseManager";
import { emptyFamily, openPart, parseFamily, parseOpenCard, type Family, type OpenCard } from "./family";

const ROW = "family_v1";
export const OPEN_CARD_KEY = "nido_private_open_card";

export async function loadFamily(): Promise<Family> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM meta WHERE key = ?;", [ROW]);
  if (!row) return emptyFamily();
  let family: Family;
  try {
    family = parseFamily(JSON.parse(row.value));
  } catch {
    return emptyFamily();
  }
  // Tras restaurar un respaldo la copia abierta no está, o es de antes.
  await syncOpenCard(family);
  return family;
}

/** La copia que se ve sin desbloquear queda igual que la ficha. false: no se pudo. */
async function syncOpenCard(family: Family): Promise<boolean> {
  const open = openPart(family.card);
  const next = open ? JSON.stringify(open) : null;
  const now = await readPrivateSetting(OPEN_CARD_KEY);
  if (now === next || (next === null && now === null)) return true;
  return writePrivateSetting(OPEN_CARD_KEY, next);
}

/**
 * Guarda y devuelve lo guardado. `openCard: false`: lo de la base quedó bien,
 * pero la copia abierta no se pudo cambiar.
 */
export async function saveFamily(next: Family): Promise<{ family: Family; openCard: boolean }> {
  const family = parseFamily(next);
  const db = await getDatabase();
  await db.runAsync("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;", [ROW, JSON.stringify(family)]);
  return { family, openCard: await syncOpenCard(family) };
}

/** Lo que se enseña con NIDO bloqueado. Nunca lanza y nunca abre la base. */
export async function loadOpenCard(): Promise<OpenCard | null> {
  return parseOpenCard(await readPrivateSetting(OPEN_CARD_KEY).catch(() => null)); // silencio-justificado: sin almacén no hay ficha que enseñar, y Emergencia tiene que abrirse igual
}

/** Para el borrado total. */
export async function clearOpenCard(): Promise<void> {
  await writePrivateSetting(OPEN_CARD_KEY, null);
}
/** Lo que no se puede comprobar cuenta como que sigue ahí. */
export async function openCardStillStored(): Promise<boolean> {
  return (await readPrivateSetting(OPEN_CARD_KEY)) !== null;
}
