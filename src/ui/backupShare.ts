/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * backupShare.ts — creación y compartido de backups desde la UI.
 *
 * TESTFIX-2026-10-08 (Fix 6): "Crear backup" escribía a la carpeta privada
 * del app (/data/user/0/...), inalcanzable para el usuario y para el
 * document picker de "Restaurar backup" — el round-trip era imposible
 * (evidencia física). Este módulo añade el compartido vía el share sheet
 * del sistema para que el archivo salga a un lugar accesible.
 *
 * La clave la muestra BackupKeyModal (copiable) en ambas rutas desde
 * 2026-10-12; antes la tarjeta de Ajustes la ponía en una alerta del
 * sistema cuyo texto no se puede copiar.
 */

import * as Sharing from "expo-sharing";
import * as FS from "expo-file-system/legacy";
import { createBackup, exportDatabaseKey, knowledgeBackupUriFor, validateBackup } from "../security/backup";
import { BackupError } from "../security/backupErrors";

/**
 * F6-2 (ROMPER Tanda F): quien recoge un respaldo por nombre lo
 * VALIDA antes de compartirlo o guardarlo. `findLatestBackup` elige
 * por nombre, y un fichero con nombre de respaldo puede ser un
 * parcial de una creación muerta a mitad o un archivo manipulado:
 * compartirlo «como válido» era mentir sobre su contenido. La
 * validación es la completa de backup.ts (EC-5: el mismo camino que
 * usa la restauración).
 */
async function assertBackupValid(sourcePath: string): Promise<void> {
  const v = await validateBackup(sourcePath);
  if (!v.valid) {
    throw new BackupError("invalid", `Backup inválido: ${v.reason ?? "no se pudo verificar"}`, v.reasonCode);
  }
}

export interface CreatedBackup {
  path: string;
  /**
   * La clave en hex, o null si no se exportó. T-03 de la 0.1.99
   * (m-65, decisión del dueño): sin bloqueo del dispositivo la clave
   * no sale — ni se muestra ni se exporta; el respaldo se crea
   * igual. key === null ⇔ noLock === true.
   */
  key: string | null;
  /** 0.1.29 (B-2): el teléfono no tiene PIN; la pantalla debe avisar. */
  noLock: boolean;
}

/** Grupos de respaldo local que se conservan (el más reciente y el anterior). */
export const LOCAL_BACKUPS_KEPT = 2;

/**
 * T-03 de la 0.1.99 (m-64): poda de los respaldos locales. Cada
 * «Crear backup» dejaba un grupo completo (`.db` + `.knowledge.db` +
 * `.manifest.json`: una copia entera de las dos bases) en el
 * directorio de documentos y nada lo borraba jamás fuera del wipe
 * total: N respaldos, N copias. Se conservan los `keep` grupos más
 * recientes y se borran los demás enteros. Best-effort: nunca lanza
 * (una poda fallida no puede tumbar la creación del respaldo).
 * Devuelve cuántos ficheros borró.
 */
export async function pruneLocalBackups(keep: number = LOCAL_BACKUPS_KEPT): Promise<number> {
  try {
    const dir = FS.documentDirectory;
    if (!dir) return 0;
    const names = await FS.readDirectoryAsync(dir).catch(() => [] as string[]);
    const mains = names
      .filter((n) => n.startsWith("nido-backup-") && n.endsWith(".db") && !n.endsWith(".knowledge.db"))
      .sort();
    let deleted = 0;
    for (const main of mains.slice(0, Math.max(0, mains.length - keep))) {
      const group = [main, main.replace(/\.db$/, ".knowledge.db"), `${main}.manifest.json`];
      for (const name of group) {
        if (!names.includes(name)) continue;
        await FS.deleteAsync(`${dir}${name}`, { idempotent: true }).catch(() => {});
        deleted++;
      }
    }
    return deleted;
  } catch {
    return 0;
  }
}

/** Crea el backup y devuelve ruta + clave (o null sin bloqueo, m-65). */
export async function createBackupFile(unlockReason = "Crear backup"): Promise<CreatedBackup> {
  // FIX 2026-10-09 (NEW-CR-2): biométrico obligatorio antes de exponer la DEK.
  // Antes se mostraba sin autenticación en el flujo real.
  const { unlockForSecret } = await import("../security/biometricGate");
  let noLock = false;
  try {
    noLock = (await unlockForSecret(unlockReason)) === "no-lock";
  } catch {
    throw new BackupError("authCancelled", "Autenticación cancelada");
  }
  const timestamp = new Date()
    .toISOString()
    .replace(/[:.]/g, "-")
    .slice(0, 19);
  const dest = `${FS.documentDirectory}nido-backup-${timestamp}.db`;
  await createBackup(dest);
  // m-64: con el respaldo nuevo ya en disco, la poda deja el
  // directorio acotado a los dos grupos más recientes.
  await pruneLocalBackups().catch(() => 0);
  // m-65: sin bloqueo del dispositivo, la clave no se exporta
  // siquiera: no hay nada que mostrar ni que copiar. El respaldo
  // creado queda en disco como siempre.
  const key = noLock ? null : await exportDatabaseKey();
  return { path: dest, key, noLock };
}

/** Ruta del backup más reciente, o null si no hay ninguno. */
export async function findLatestBackup(): Promise<string | null> {
  const files = await FS.readDirectoryAsync(FS.documentDirectory ?? "");
  // T-29 de la 0.1.99: el filtro excluye el `.knowledge.db` con la
  // misma condición que la poda de T-03 usa en este fichero. Sin la
  // exclusión, el orden alfabético ponía el de conocimiento el
  // último y esta función lo devolvía como si fuera el principal:
  // el compartir de ModelSetupScreen empaquetaba la base de
  // conocimiento como principal (createPortableBundle deriva de la
  // ruta el manifest y el propio knowledge). Defecto preexistente
  // (era TESTFIX-2026-10-08) cazado por la re-auditoría de la zona 4.
  const backups = files
    .filter((f) => f.startsWith("nido-backup-") && f.endsWith(".db") && !f.endsWith(".knowledge.db"))
    .sort();
  if (backups.length === 0) return null;
  return `${FS.documentDirectory}${backups[backups.length - 1]}`;
}

/**
 * Copia el backup (y sus acompañantes .manifest.json / .knowledge.db si
 * existen) a una carpeta elegida por el usuario vía SAF (Descargas).
 * Devuelve los nombres copiados, o null si no se concedió el permiso de
 * carpeta. Extraído de BackupScreen (2026-10-12) para que la tarjeta de
 * Ajustes ofrezca exactamente el mismo guardado.
 */
export async function saveBackupToFolder(sourcePath: string): Promise<string[] | null> {
  // F6-2: validar ANTES de pedir la carpeta y de copiar nada; la
  // fecha de bóveda de abajo solo se registra tras esta validación.
  await assertBackupValid(sourcePath);
  const perms = await FS.StorageAccessFramework.requestDirectoryPermissionsAsync();
  if (!perms.granted) return null;
  // FIX 2026-10-09 (C1): copiar los 3 archivos (db + manifest + knowledge).
  // Si no, K1/K2/K3 no protegen el flujo de Descargas.
  // Auditoría completa 2026-10-31 (F3-02): el nombre del acompañante de
  // conocimiento sale de knowledgeBackupUriFor, la única fuente (A2).
  // Aquí se buscaba "X.db.knowledge.db" por concatenación, un fichero
  // que createBackup nunca escribe ("X.knowledge.db"): el guardado en
  // Descargas nunca copiaba el conocimiento, en silencio.
  const filesToCopy = [sourcePath];
  for (const extra of [`${sourcePath}.manifest.json`, knowledgeBackupUriFor(sourcePath)]) {
    try {
      const info = await FS.getInfoAsync(extra);
      if (info.exists) filesToCopy.push(extra);
    } catch { /* noop */ }
  }
  const copied: string[] = [];
  for (const srcUri of filesToCopy) {
    const fileName = srcUri.split("/").pop() ?? "nido-backup.db";
    const destUri = await FS.StorageAccessFramework.createFileAsync(
      perms.directoryUri,
      fileName,
      "application/octet-stream"
    );
    const content = await FS.readAsStringAsync(srcUri, {
      encoding: FS.EncodingType.Base64,
    });
    await FS.writeAsStringAsync(destUri, content, {
      encoding: FS.EncodingType.Base64,
    });
    copied.push(fileName);
  }
  // Auditoría completa 2026-10-31 (F3-09): SOLO aquí se registra la
  // fecha del respaldo para la puerta D9 de la bóveda. Guardar en
  // una carpeta elegida por el usuario es la única salida con
  // confirmación real: crear el fichero en el directorio privado no
  // saca nada del aparato, y la hoja de compartir de Android no
  // avisa de si el destino guardó algo.
  const { recordBackupMade } = await import("../security/vaultBackupGate");
  await recordBackupMade();
  return copied;
}

/**
 * Abre el share sheet del sistema con el backup como bundle portable.
 * FIX 2026-10-09 (CR-1): usa createPortableBundle para incluir db + manifest
 * + knowledge en un solo archivo. Así K1/K2/K3 protegen el flujo real.
 * Lanza si el compartido no está disponible en el dispositivo.
 */
export async function shareBackupFile(path: string): Promise<void> {
  // F6-2: el bundle portable solo se crea sobre un respaldo válido.
  await assertBackupValid(path);
  const available = await Sharing.isAvailableAsync();
  if (!available) {
    throw new Error("sharing-unavailable");
  }
  const { createPortableBundle } = await import("../security/backup");
  const bundleUri = await createPortableBundle(path);
  await Sharing.shareAsync(bundleUri);
}


