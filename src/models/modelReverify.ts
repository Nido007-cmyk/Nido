/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Re-verificación rotatoria de los archivos instalados (mejora propuesta
 * por la auditoría de la casa sobre la 0.1.146, junto a C-02).
 *
 * El atajo de checkModelTrust da por buenos unos bytes verificados antes
 * si el tamaño y la fecha de modificación no cambiaron. Es correcto para
 * lo que pretende (ninguna reescritura pasa sin re-hash), pero no ve un
 * daño que no toque la fecha: un sector que se estropea en la memoria del
 * teléfono. Aquí se vuelve a hashear entero, de vez en cuando, UN archivo
 * instalado: el que lleve más tiempo sin re-hash completo.
 *
 * Solo corre cuando molesta poco: con el teléfono cargando y sin una
 * respuesta en curso. Si los bytes ya no son los del catálogo, el archivo
 * se borra y su registro se limpia, igual que en la puerta de carga
 * (falla cerrado); la pantalla de modelos lo enseñará como no instalado.
 */
import * as FileSystem from "expo-file-system/legacy";
import type { CatalogModel } from "./manifest";
import { assetPath, currentMtimeMs, sameSha, sha256OfFile } from "./modelTrust";
import { clearInstallRecord, loadInstallState, recordInstall, type InstallRecord } from "./installState";

/** No se re-hashea un archivo hasta pasada una semana desde su último re-hash completo. */
export const REVERIFY_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** El siguiente archivo instalado que toca re-hashear, o null. Puro. */
export function pickNextForReverify(
  catalog: readonly CatalogModel[],
  records: Readonly<Record<string, InstallRecord | undefined>>,
  now: number,
): CatalogModel | null {
  let best: { asset: CatalogModel; at: number } | null = null;
  for (const asset of catalog) {
    const rec = records[asset.id];
    if (!rec || rec.status !== "installed" || !asset.sha256) continue;
    if (!sameSha(rec.sha256, asset.sha256) || rec.sizeBytes !== asset.sizeBytes) continue;
    // D-15: la rotación ordena por el último INTENTO (éxito o ilegible),
    // no solo por la última verificación buena.
    const at = Math.max(rec.lastFullVerifyAt ?? 0, rec.lastReverifyAttemptAt ?? 0);
    if (now - at < REVERIFY_MIN_AGE_MS) continue;
    if (!best || at < best.at) best = { asset, at };
  }
  return best?.asset ?? null;
}

export type ReverifyOutcome =
  | { kind: "skipped"; reason: "not-charging" | "busy" | "nothing-due" }
  | { kind: "ok"; assetId: string }
  | { kind: "corrupt"; assetId: string }
  | { kind: "unreadable"; assetId: string };

export interface ReverifyDeps {
  catalog: readonly CatalogModel[];
  /** ¿Está cargando? Sin lectura de batería: no corre. */
  charging: () => boolean;
  /** ¿Hay una respuesta en curso? */
  busy: () => boolean;
  now?: () => number;
  signal?: AbortSignal;
}

export async function reverifyOneInstalled(deps: ReverifyDeps): Promise<ReverifyOutcome> {
  if (!deps.charging()) return { kind: "skipped", reason: "not-charging" };
  if (deps.busy()) return { kind: "skipped", reason: "busy" };
  const now = deps.now?.() ?? Date.now();
  const state = await loadInstallState();
  const asset = pickNextForReverify(deps.catalog, state.records, now);
  if (!asset) return { kind: "skipped", reason: "nothing-due" };
  const path = assetPath(asset);
  let digest: string;
  try {
    digest = await sha256OfFile(path, { assetId: asset.id, filename: asset.filename, signal: deps.signal });
  } catch (e) {
    // No se pudo leer (o se canceló): no es prueba de daño. El fichero se
    // deja como está y la puerta de carga sigue decidiendo; pero el
    // intento queda marcado (D-15, sin tocar lastFullVerifyAt: no se
    // verificó nada) para que la rotación avance al siguiente fichero
    // en vez de reelegir este en cada pasada y no avanzar nunca.
    console.warn(`[modelReverify] ${asset.id}: no se pudo leer para re-hashear:`, e instanceof Error ? e.message : String(e));
    const rec = state.records[asset.id];
    if (rec) {
      await recordInstall(asset.id, {
        status: "installed",
        sizeBytes: rec.sizeBytes,
        sha256: rec.sha256,
        mtimeMs: rec.mtimeMs,
        lastReverifyAttemptAt: now,
      });
    }
    return { kind: "unreadable", assetId: asset.id };
  }
  if (!sameSha(digest, asset.sha256)) {
    console.warn(`[modelReverify] ${asset.id}: los bytes ya no son los del catálogo; se borra (falla cerrado)`);
    await FileSystem.deleteAsync(path, { idempotent: true }).catch(() => undefined);
    await clearInstallRecord(asset.id);
    return { kind: "corrupt", assetId: asset.id };
  }
  const mtime = await currentMtimeMs(path).catch(() => null);
  const rec = state.records[asset.id]!;
  await recordInstall(asset.id, {
    status: "installed",
    sizeBytes: rec.sizeBytes,
    sha256: rec.sha256,
    mtimeMs: mtime ?? rec.mtimeMs,
    lastFullVerifyAt: now,
    lastReverifyAttemptAt: now,
  });
  return { kind: "ok", assetId: asset.id };
}
