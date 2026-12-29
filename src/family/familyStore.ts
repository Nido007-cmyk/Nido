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
import { getDatabase } from "../security/databaseManager";
import { emptyFamily, openPart, parseFamily, type Family } from "./family";
import { writeOpenCard } from "./openCard";

const ROW = "family_v1";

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
  await writeOpenCard(openPart(family.card));
  return family;
}

/**
 * Guarda y devuelve lo guardado. `openCard: false`: lo de la base quedó bien,
 * pero la copia abierta no se pudo cambiar.
 */
export async function saveFamily(next: Family): Promise<{ family: Family; openCard: boolean }> {
  const family = parseFamily(next);
  const db = await getDatabase();
  await db.runAsync("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value;", [ROW, JSON.stringify(family)]);
  return { family, openCard: await writeOpenCard(openPart(family.card)) };
}
