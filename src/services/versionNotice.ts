/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * versionNotice.ts: trae latest-version.json y decide si se avisa.
 *
 * Solo pregunta cuando la persona toca «Descargar» o «Buscar versión nueva» en
 * Ajustes: nunca al abrir, ni por horario, ni en segundo plano. La petición no
 * lleva nada del teléfono, ni siquiera la versión instalada: se compara aquí.
 * Queda en el registro de red, como las descargas.
 */
import * as FileSystem from "expo-file-system/legacy";
import { isNewer, LATEST_VERSION_MAX_BYTES, LATEST_VERSION_URL, readLatestVersion, type LatestVersion } from "../models/latestVersion";
import { getVersionNotice, setVersionNotice } from "../models/settings";
import { networkAudit, sanitizeEndpoint } from "../privacy/networkAudit";
import { APP_VERSION } from "../security/backup";

const TIMEOUT_MS = 10_000;
const ASSET_ID = "latest-version";

export type VersionCheck = "newer" | "current" | "failed";

const listeners = new Set<() => void>();
export function subscribeVersionNotice(fn: () => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
const tell = () => listeners.forEach((fn) => fn());

/** La versión de la que hay que avisar, o null. No usa la red. */
export async function pendingVersionNotice(installed: string = APP_VERSION): Promise<LatestVersion | null> {
  const { latest, dismissed } = await getVersionNotice();
  if (!latest || !isNewer(latest.latestAppVersion, installed)) return null;
  // Descartada esa versión, el aviso vuelve solo con otra más nueva.
  return dismissed && !isNewer(latest.latestAppVersion, dismissed) ? null : latest;
}

/** La más nueva que se conoce, se haya descartado o no. */
export const knownLatestVersion = async (): Promise<LatestVersion | null> => (await getVersionNotice()).latest;

export async function dismissVersionNotice(version: string): Promise<void> {
  await setVersionNotice({ dismissed: version });
  tell();
}

async function bring(): Promise<LatestVersion | null> {
  const file = `${FileSystem.cacheDirectory}latest-version-${Date.now()}.json`;
  const log = (kind: "download_start" | "download_complete" | "download_failed", bytesReceived: number, error?: string) =>
    networkAudit.log({ kind, endpoint: sanitizeEndpoint(LATEST_VERSION_URL), assetId: ASSET_ID, bytesExpected: 0, bytesReceived, ...(error ? { error } : {}) });
  const job = FileSystem.createDownloadResumable(LATEST_VERSION_URL, file, {}, (p) => {
    if (p.totalBytesWritten > LATEST_VERSION_MAX_BYTES) void job.cancelAsync().catch(() => undefined); // silencio-justificado: cancelar es de mejor esfuerzo; el tamaño se mira otra vez abajo
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  log("download_start", 0);
  try {
    const late = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        void job.cancelAsync().catch(() => undefined); // silencio-justificado: cancelar es de mejor esfuerzo tras el plazo
        resolve(null);
      }, TIMEOUT_MS);
    });
    const res = await Promise.race([job.downloadAsync(), late]);
    if (!res || res.status !== 200) throw new Error(res ? `HTTP ${res.status}` : "no answer");
    const info = await FileSystem.getInfoAsync(file);
    const size = info.exists ? ((info as { size?: number }).size ?? 0) : 0;
    if (size === 0 || size > LATEST_VERSION_MAX_BYTES) throw new Error(`unexpected size ${size}`);
    const latest = readLatestVersion(await FileSystem.readAsStringAsync(file));
    log("download_complete", size);
    return latest;
  } catch (e) {
    log("download_failed", 0, e instanceof Error ? e.message : String(e));
    return null;
  } finally {
    clearTimeout(timer);
    await FileSystem.deleteAsync(file, { idempotent: true }).catch(() => undefined); // silencio-justificado: un resto de dos líneas en la caché lo borra Android
  }
}

let running: Promise<VersionCheck> | null = null;

/** Pregunta una vez. Solo la llama un toque de la persona. Nunca falla hacia fuera. */
export function checkLatestVersion(installed: string = APP_VERSION): Promise<VersionCheck> {
  running ??= (async (): Promise<VersionCheck> => {
    try {
      const latest = await bring();
      if (!latest) return "failed";
      await setVersionNotice({ latest });
      tell();
      return isNewer(latest.latestAppVersion, installed) ? "newer" : "current";
    } catch (e) {
      console.warn("[versionNotice]", e instanceof Error ? e.message : String(e));
      return "failed";
    } finally {
      running = null;
    }
  })();
  return running;
}
