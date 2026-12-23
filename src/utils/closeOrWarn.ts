/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cierra sin tumbar a quien llama. Con una consulta a medias SQLite se niega a
 * cerrar: el fallo no para lo que venga después, pero queda en el registro.
 */
export async function closeOrWarn(db: { closeAsync(): Promise<void> }, what: string): Promise<void> {
  try {
    await db.closeAsync();
  } catch (e) {
    console.warn(`[sqlite] ${what} no se cerró:`, e instanceof Error ? e.message : String(e));
  }
}
