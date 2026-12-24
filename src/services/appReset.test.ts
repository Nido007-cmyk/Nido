/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * appReset.test.ts — verificación del "Clear All Data" completo (TD-1).
 *
 * Estrategia: Filesystem en memoria (expo-file-system y
 * expo-file-system/legacy), expo-sqlite falso que borra del FS en memoria,
 * motores nativos simulados; el resto es código REAL: appReset,
 * rag/db.resetDatabase, memoryStore.clearMemoryDb, keyManager con backend
 * en memoria y settings.clearSettings.
 *
 * Estos tests FALLAN contra el resetAllAppData anterior al fix: aquel no
 * llamaba a clearMemoryDb() ni borraba ninguna clave del Keystore, así que
 * las aserciones de destrucción de nido_memory.db y de las claves no se
 * cumplían. El test "comportamiento anterior" lo caracteriza explícitamente.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// Todo lo que las factorías vi.mock necesitan vive en este bloque hoisted:
// las factorías se ejecutan antes de que exista cualquier variable de nivel
// superior del fichero, así que no pueden referenciar nada fuera de aquí.
const fsx = vi.hoisted(() => {
  const files = new Map<string, string>();
  /** Rutas que deleteAsync finge borrar pero conserva (sabotaje para el test de verificación). */
  const noDelete = new Set<string>();
  /** Si true, getInfoAsync falla: simula E/S rota para probar fail-closed. */
  let failInfo = false;
  const DOC = "file:///docs/";
  const CACHE = "file:///cache/";
  const norm = (p: string) => (p.endsWith("/") && p.length > 1 ? p.slice(0, -1) : p);
  function fsExists(path: string): boolean {
    const n = norm(path);
    if (files.has(path) || files.has(n)) return true;
    for (const f of files.keys()) if (f.startsWith(n + "/")) return true;
    return false;
  }
  async function fsDelete(path: string): Promise<void> {
    const n = norm(path);
    if (noDelete.has(n)) return; // sabotaje: resuelve sin borrar
    for (const f of [...files.keys()]) {
      if (f === path || f === n || f.startsWith(n + "/")) files.delete(f);
    }
  }
  return {
    DOC,
    CACHE,
    files,
    noDelete,
    norm,
    fsExists,
    fsDelete,
    setFailInfo: (v: boolean) => {
      failInfo = v;
    },
    fsInfo: async (path: string) => {
      if (failInfo) throw new Error("EIO simulado en getInfoAsync");
      const inside = [...files.keys()].some((f) => f.startsWith(norm(path) + "/"));
      // Como Android: la carpeta de caché vuelve a existir en cuanto se pregunta por ella.
      return { exists: fsExists(path) || norm(path) === norm(CACHE), isDirectory: inside || norm(path) === norm(CACHE) };
    },
  };
});

const usb = vi.hoisted(() => ({ files: [] as string[], withClear: true }));
const packsInUse = vi.hoisted(() => ({ forgetPlacedPacks: vi.fn() }));
vi.mock("./packsInUse", () => packsInUse);
vi.mock("../../modules/bundled-assets/usbImport", () => ({
  // Fiel al nativo (UsbImportModule.kt + UsbFolderCore.kt): remove() solo
  // acepta nombres de catálogo (BundledAssetsCore.plainName); clear() vacía
  // la carpeta con cualquier nombre (DN-2). withClear=false: un build sin ella.
  usbFolder: {
    list: async () => usb.files.map((name) => ({ name, size: 1 })),
    remove: async (n: string) => {
      if (!(/^[A-Za-z0-9][A-Za-z0-9._-]{0,150}$/.test(n) && !n.includes(".."))) throw new Error("not a file name");
      return !!usb.files.splice(usb.files.indexOf(n), 1);
    },
    get clear() {
      return usb.withClear ? async () => void usb.files.splice(0) : undefined;
    },
  },
}));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fsx.DOC,
  cacheDirectory: fsx.CACHE,
  getInfoAsync: async (path: string) => fsx.fsInfo(path),
  deleteAsync: async (path: string) => {
    await fsx.fsDelete(path);
  },
  writeAsStringAsync: async (path: string, content: string) => {
    fsx.files.set(path, content);
  },
  readAsStringAsync: async (path: string) => {
    const c = fsx.files.get(path);
    if (c === undefined) throw new Error(`no existe: ${path}`);
    return c;
  },
  makeDirectoryAsync: async () => {},
  // Lista los hijos directos del directorio a partir de los archivos simulados.
  readDirectoryAsync: async (dir: string) => {
    const base = dir.endsWith("/") ? dir : `${dir}/`;
    const names = new Set<string>();
    for (const f of fsx.files.keys()) {
      if (f.startsWith(base)) names.add(f.slice(base.length).split("/")[0]);
    }
    return [...names];
  },
}));
vi.mock("expo-sqlite", () => ({
  deleteDatabaseAsync: async (name: string) => {
    // Sabotaje R13: finge un fallo inesperado de borrado (p. ej. E/S) para
    // simular un wipe interrumpido a mitad.
    if (dbx.failDeleteUnexpected) throw new Error("EIO simulado: fallo de borrado");
    await fsx.fsDelete(`${fsx.DOC}SQLite/${name}`);
  },
}));
// Estado hoisted para el sabotaje del borrado (las factorías vi.mock no ven
// variables normales del fichero).
const dbx = vi.hoisted(() => ({ failDeleteUnexpected: false }));
// NOTA: no se simula "expo-file-system" (sin /legacy): secureDatabase lo
// requiere perezosamente dentro de prodDriver(), y ese require tardío no
// pasa por el registro de vi.mock. En su lugar se inyecta el driver falso
// con setSecureDbTestDriver (el seam previsto para tests), que ejercita el
// código REAL de deleteManagedDatabase/removeWithSidecars.
vi.mock("../inference/LlamaEngine", () => ({ llamaEngine: { unload: async () => {} } }));
vi.mock("../rag/embed", () => ({ embeddingEngine: { unload: async () => {} } }));
vi.mock("../rag/packs", () => ({ closeAllPacks: async () => {} }));
vi.mock("./downloadManager", () => ({ resetDownloadState: () => {}, cancelAllDownloads: async () => {} }));
// R6/R13: se usa el nidoMessenger REAL (sin mocks): begin/completeP2PDataReset
// son JS puro y el transporte por defecto en tests es el stub que falla
// explícito; destroy() lo tolera (best-effort). Así se prueba el bloqueo
// del singleton de verdad.
// Módulo de notificaciones del SO: lista programada y lista presentada (bandeja)
// en memoria, como estados SEPARADOS. N1 nació de la ceguera del mock (y
// del wipe): el mock solo modelaba programadas. El wipe real cancela las
// programadas vía cancelAllScheduledNotificationsAsync y despide las
// presentadas vía dismissAllNotificationsAsync; los flags de sabotaje
// permiten caracterizar los fallos de cada clase por separado.
const notifx = vi.hoisted(() => {
  return {
    scheduled: new Set<string>(),
    presented: new Set<string>(),
    sabotageCancel: false,
    sabotageDismiss: false,
    /** Presentadas que el SO no pudo despedir: dismiss resuelve pero quedan. */
    stuckPresented: new Set<string>(),
    /** Si true, getPresentedNotificationsAsync lanza: estado no verificable. */
    failPresentedInfo: false,
  };
});
vi.mock("nido-notify", () => ({
  cancelAllScheduledNotificationsAsync: async () => {
    if (!notifx.sabotageCancel) notifx.scheduled.clear();
  },
  getAllScheduledNotificationsAsync: async () =>
    [...notifx.scheduled].map((identifier) => ({ identifier })),
  dismissAllNotificationsAsync: async () => {
    if (!notifx.sabotageDismiss) {
      // Las "stuck" simulan una notificación que el SO no pudo despedir:
      // el dismiss resuelve pero la bandeja la sigue mostrando.
      notifx.presented = new Set(
        [...notifx.presented].filter((id) => notifx.stuckPresented.has(id)),
      );
    }
  },
  getPresentedNotificationsAsync: async () => {
    if (notifx.failPresentedInfo)
      throw new Error("EIO simulado en getPresentedNotificationsAsync");
    return [...notifx.presented].map((identifier) => ({ identifier }));
  },
}));

import { resetAllAppData, WipeVerificationError, wipeInterrupted, recoverInterruptedWipe } from "./appReset";
import { installStatePath } from "../models/installState";
import {
  completeP2PDataReset,
  getSharedNidoMessenger,
  isP2PDataResetInProgress,
} from "./nidoMessenger";
import { resetDatabase } from "../rag/db";
import { clearSettings } from "../models/settings";
import { setSecureDbTestDriver } from "../security/secureDatabase";
import {
  createMemorySecureBackend,
  deleteDatabaseKey,
  getDatabaseKeyHex,
  loadP2PPrivateKey,
  loadP2PSigningKey,
  peekDatabaseKey,
  setTestRandomBytes,
  setTestSecureBackend,
  storeP2PPrivateKey,
  storeP2PSigningKey,
} from "../privacy/keyManager";

const { DOC, CACHE, norm, fsExists } = fsx;
const DB_SUFFIXES = ["", "-wal", "-shm", "-journal", ".migtmp", ".sqlcipher"];

/** Siembra un "dispositivo" completo: bases, sidecars, ajustes, modelos, corpus, eval y caché. */
function seedFullDevice(): void {
  // Se siembran ambos nombres de la base de conocimiento: el actual y el
  // heredado pre-rebrand (por si la migración de fichero nunca se ejecutó).
  for (const db of ["nido_knowledge.db", "aoair_knowledge.db", "nido_memory.db"]) {
    for (const s of DB_SUFFIXES) fsx.files.set(`${DOC}SQLite/${db}${s}`, "datos");
  }
  fsx.files.set(`${DOC}settings.json`, "{}");
  fsx.files.set(`${DOC}models/llm.gguf`, "modelo");
  fsx.files.set(`${DOC}models/embedding.gguf`, "modelo");
  fsx.files.set(`${DOC}corpus/pack.sqlite`, "corpus");
  // M-4 (auditoría en solo lectura, 2026-12-16): los mapas descargados.
  fsx.files.set(`${DOC}maps/map-tucson.mbtiles`, "mapa");
  fsx.files.set(`${DOC}eval/run-1.jsonl`, "eval");
  fsx.files.set(`${CACHE}export.json`, "temporal");
  // 0.1.122: la caché del prompt en disco (solo texto público) vive aquí.
  fsx.files.set(`${CACHE}prompt-cache/qwen.gguf-2048-cpu-1a2b3c4d-0011223344556677.bin`, "estado");
}

/** Crea las tres claves del Keystore como lo haría la app en uso real. */
async function seedKeys(): Promise<void> {
  await getDatabaseKeyHex(); // genera y guarda nido_db_key
  await storeP2PPrivateKey("ab".repeat(32)); // nido_p2p_sk
  await storeP2PSigningKey("cd".repeat(32)); // nido_p2p_sign_sk
}

beforeEach(() => {
  usb.files.length = 0;
  usb.withClear = true;
  fsx.files.clear();
  fsx.noDelete.clear();
  fsx.setFailInfo(false);
  notifx.scheduled.clear();
  notifx.presented.clear();
  notifx.stuckPresented.clear();
  notifx.sabotageCancel = false;
  notifx.sabotageDismiss = false;
  notifx.failPresentedInfo = false;
  dbx.failDeleteUnexpected = false;
  // R6: ningún test debe heredar el bloqueo P2P de un wipe fallido anterior.
  completeP2PDataReset();
  setTestSecureBackend(createMemorySecureBackend());
  // Driver falso para secureDatabase.deleteManagedDatabase: código real de
  // borrado (principal + sidecars + temporal + marcador) sobre el FS en memoria.
  setSecureDbTestDriver({
    dbDir: () => `${DOC}SQLite/`,
    openDb: async () => {
      throw new Error("el wipe no debe abrir bases de datos");
    },
    exists: async (path: string) => fsx.fsExists(path),
    remove: async (path: string) => {
      await fsx.fsDelete(path);
    },
    rename: async () => {
      throw new Error("el wipe no debe renombrar ficheros");
    },
    writeFile: async (path: string, content: string) => {
      fsx.files.set(path, content);
    },
  });
  let n = 0;
  setTestRandomBytes(async (len: number) => {
    n += 1;
    const b = new Uint8Array(len);
    b[0] = n;
    b[1] = 0xab;
    return b;
  });
});

afterEach(() => {
  setSecureDbTestDriver(null);
});

describe("DN-2: nombres «raros» en la carpeta USB no dejan el borrado a medias", () => {
  const raros = ["modelo (1).gguf", "guía.sqlite", ".DS_Store", "._wiki-vital5.sqlite", "wiki-vital5 - copia.sqlite", "x".repeat(200)];

  it("«Borrar todo» vacía la carpeta con cualquier nombre y termina: sin marcador, sin ajustes", async () => {
    usb.withClear = true;
    await seedKeys();
    seedFullDevice();
    usb.files.push("import.json", ...raros);
    await resetAllAppData();
    expect(usb.files).toEqual([]);
    expect(fsExists(`${DOC}settings.json`)).toBe(false);
    expect(await wipeInterrupted()).toBe(false);
  });

  it("un borrado que se cortó antes con esos nombres se completa al arrancar (no se queda en wipe-blocked)", async () => {
    usb.withClear = true;
    await seedKeys();
    seedFullDevice();
    usb.files.push(...raros);
    // El marcador de un borrado a medias, como lo dejaba el fallo.
    usb.withClear = false;
    await expect(resetAllAppData()).rejects.toThrow();
    expect(await wipeInterrupted()).toBe(true);
    usb.withClear = true;
    await recoverInterruptedWipe();
    expect(await wipeInterrupted()).toBe(false);
    expect(usb.files).toEqual([]);
  });

  it("con un build sin clear(), el primer nombre raro ya no corta el borrado: el resto se borra y la verificación lo dice", async () => {
    usb.withClear = false;
    await seedKeys();
    seedFullDevice();
    usb.files.push("import.json", "modelo (1).gguf");
    await expect(resetAllAppData()).rejects.toBeInstanceOf(WipeVerificationError);
    // Antes se paraba en el paso 3 y los ajustes seguían ahí.
    expect(fsExists(`${DOC}settings.json`)).toBe(false);
    expect(usb.files).toEqual(["modelo (1).gguf"]);
  });
});

describe("resetAllAppData (Clear All Data)", () => {
  it("vacía lo que llegó por USB y no se guardó: la app recién borrada no lo vuelve a instalar", async () => {
    await seedKeys();
    seedFullDevice();
    fsx.files.set(`${DOC}usb-import-put-off`, "t1");
    usb.files.push("import.json", "status.json", "wiki-vital5.sqlite");
    await resetAllAppData();
    expect(usb.files).toEqual([]);
    expect(fsx.files.has(`${DOC}usb-import-put-off`)).toBe(false);
  });

  it("destruye las dos bases con sidecars y marcadores", async () => {
    await seedKeys();
    seedFullDevice();
    await resetAllAppData();
    // El wipe debe eliminar también el fichero heredado pre-rebrand aunque
    // la migración nunca se ejecutara.
    for (const db of ["nido_knowledge.db", "aoair_knowledge.db", "nido_memory.db"]) {
      for (const s of DB_SUFFIXES) {
        expect(fsExists(`${DOC}SQLite/${db}${s}`), `${db}${s} debe haber desaparecido`).toBe(false);
      }
    }
  });

  it("destruye ajustes, modelos, corpus, mapas, eval y caché", async () => {
    await seedKeys();
    seedFullDevice();
    await resetAllAppData();
    for (const p of [
      `${DOC}settings.json`,
      `${DOC}models`,
      `${DOC}corpus`,
      `${DOC}maps`,
      `${DOC}eval`,
      CACHE,
    ]) {
      expect(fsExists(p), `${p} debe haber desaparecido`).toBe(false);
    }
  });

  it("SN-6: borra lo recibido a medias de otro teléfono (p2p-parts)", async () => {
    await seedKeys();
    seedFullDevice();
    const part = `${DOC}p2p-parts/${"ab".repeat(32)}.part`;
    fsx.files.set(part, "medio mapa");
    await resetAllAppData();
    expect(fsExists(part)).toBe(false);
    expect(fsExists(`${DOC}p2p-parts`)).toBe(false);
  });

  it("SN-6: si p2p-parts sobrevive, el borrado no declara éxito", async () => {
    await seedKeys();
    seedFullDevice();
    fsx.files.set(`${DOC}p2p-parts/${"cd".repeat(32)}.part`, "medio mapa");
    fsx.noDelete.add(norm(`${DOC}p2p-parts`));
    const err = await resetAllAppData().catch((e: unknown) => e);
    fsx.noDelete.delete(norm(`${DOC}p2p-parts`));
    expect(err).toBeInstanceOf(WipeVerificationError);
    expect((err as WipeVerificationError).survivors.some((x) => x.includes("p2p-parts"))).toBe(true);
  });

  it("destruye las tres claves del Keystore (DEK + identidad P2P)", async () => {
    await seedKeys();
    seedFullDevice();
    expect(await peekDatabaseKey()).not.toBeNull();
    expect(await loadP2PPrivateKey()).not.toBeNull();
    expect(await loadP2PSigningKey()).not.toBeNull();
    await resetAllAppData();
    expect(await peekDatabaseKey()).toBeNull();
    expect(await loadP2PPrivateKey()).toBeNull();
    expect(await loadP2PSigningKey()).toBeNull();
  });

  it("rota la DEK: tras el borrado se genera una clave nueva, no se reutiliza la vieja", async () => {
    const k1 = await getDatabaseKeyHex();
    await resetAllAppData();
    expect(await peekDatabaseKey()).toBeNull();
    const k2 = await getDatabaseKeyHex();
    expect(k2).toMatch(/^[0-9a-f]{64}$/);
    expect(k2).not.toBe(k1);
  });

  it("0.1.47: borra respaldos locales, copia de restauración, revocados e interruptores", async () => {
    await seedKeys();
    seedFullDevice();
    const leftovers = [
      `${DOC}nido-backup-2026-10-22T05-00-00.db`,
      `${DOC}nido-backup-2026-10-22T05-00-00.db.manifest.json`,
      `${DOC}nido-backup-2026-10-22T05-00-00.db.knowledge.db`,
      `${DOC}nido-backup-2026-10-22T05-00-00.nidobackup.json`,
      `${DOC}restored.db`,
      `${DOC}revoked-peers.json`,
      `${DOC}feature-flags.json`,
      `${DOC}rekey-staging.json`,
      `${DOC}SQLite/nido_memory.db.pre-restore-2026-10-22T05-00-00-000Z`,
      `${DOC}SQLite/nido-restore-123.db`,
    ];
    for (const f of leftovers) fsx.files.set(f, "x");
    await resetAllAppData();
    for (const f of leftovers) expect(fsExists(f), `${f} debe haber desaparecido`).toBe(false);
  });

  it("auditoría 2026-10-31 (F2-04): borra también los .tmp de settings y del journal", async () => {
    await seedKeys();
    seedFullDevice();
    const tmps = [`${DOC}settings.json.tmp`, `${DOC}nido-install-state.json.tmp`];
    for (const f of tmps) fsx.files.set(f, "x");
    await resetAllAppData();
    for (const f of tmps) expect(fsExists(f), `${f} debe haber desaparecido`).toBe(false);
  });

  it("revisión 0.1.67 (F-REV-1): el .tmp de feature-flags tampoco puede sobrevivir al borrado", async () => {
    await seedKeys();
    seedFullDevice();
    // featureFlags.ts escribe `${path}.tmp` antes de renombrar (F3-11):
    // una muerte del proceso en esa ventana deja esta copia completa de
    // los interruptores. Era la sonda de la revisión adversaria de la
    // 0.1.67, asentada como prueba permanente por el carril F-REV.
    fsx.files.set(`${DOC}feature-flags.json.tmp`, "{\"panic\":true}");
    await resetAllAppData();
    expect(fsExists(`${DOC}feature-flags.json.tmp`), "feature-flags.json.tmp debe haber desaparecido").toBe(false);
  });

  it("revisión 0.1.67 (F-REV-2): el marcador settings-recovered.json tampoco puede sobrevivir al borrado", async () => {
    await seedKeys();
    seedFullDevice();
    // Si el marcador (F3-10) sobreviviera, la app recién borrada
    // abriría con el aviso falso de «tus ajustes estaban dañados».
    // Era la segunda sonda de la revisión, asentada como permanente.
    fsx.files.set(`${DOC}settings-recovered.json`, "{\"at\":1760000000000}");
    await resetAllAppData();
    expect(fsExists(`${DOC}settings-recovered.json`), "settings-recovered.json debe haber desaparecido").toBe(false);
  });

  it("carril F-REV (censo completo): crash-guard, traza nativa y acompañantes restored también mueren", async () => {
    await seedKeys();
    seedFullDevice();
    // El censo de productores del carril F-REV encontró, más allá de
    // los dos fallos de la revisión: el registro del CrashGuard del
    // motor, la traza del último crash del módulo nativo ram-monitor
    // y las formas del acompañante de conocimiento de una extracción
    // (knowledgeBackupUriFor sustituye el sufijo .db: ni la forma
    // heredada restored.knowledge.db ni la única casan con el antiguo
    // prefijo restored.db a secas).
    const family = [
      `${DOC}nido-crash-guard.json`,
      `${DOC}nido-last-crash.txt`,
      `${DOC}restored.knowledge.db`,
      `${DOC}restored.db-m1abc-zz9.knowledge.db`,
      `${DOC}restored.db-m1abc-zz9.tmp-m1abc-zz9`,
    ];
    for (const f of family) fsx.files.set(f, "x");
    await resetAllAppData();
    for (const f of family) expect(fsExists(f), `${f} debe haber desaparecido`).toBe(false);
  });

  it("auditoría 2026-10-31 (F2-02): la marca del último respaldo (puerta D9) muere con el borrado", async () => {
    await seedKeys();
    seedFullDevice();
    const { recordBackupMade, LAST_BACKUP_KEY } = await import("../security/vaultBackupGate");
    const { readVaultSetting } = await import("../privacy/keyManager");
    await recordBackupMade();
    expect(await readVaultSetting(LAST_BACKUP_KEY)).not.toBeNull();
    await resetAllAppData();
    // Si la marca sobreviviera, la bóveda podría activarse en el
    // teléfono recién borrado como si hubiera un respaldo reciente.
    expect(await readVaultSetting(LAST_BACKUP_KEY)).toBeNull();
  });

  it("auditoría 2026-10-31 (F2-06): la llave de sellado del staging de rotación muere con el borrado", async () => {
    await seedKeys();
    seedFullDevice();
    const { secureStagingKeyStore } = await import("../security/stagingSeal");
    await secureStagingKeyStore.set("ab".repeat(32));
    expect(await secureStagingKeyStore.get()).not.toBeNull();
    await resetAllAppData();
    expect(await secureStagingKeyStore.get()).toBeNull();
  });

  it("auditoría 2026-12-15 (MS9): la llave que cifra la lista de revocados muere con el borrado", async () => {
    await seedKeys();
    seedFullDevice();
    const { secureRevokedKeyStore } = await import("../p2p/revokedSeal");
    expect(await secureRevokedKeyStore.set("cd".repeat(32))).toBe(true);
    expect(await secureRevokedKeyStore.get()).not.toBeNull();
    await resetAllAppData();
    expect(await secureRevokedKeyStore.get()).toBeNull();
  });

  it("auditoría 2026-10-31 (F2-01): si la KEK de hardware no se borra, el wipe falla en voz alta", async () => {
    await seedKeys();
    seedFullDevice();
    const { setKeyVaultNativeForTests } = await import("../security/keyVault");
    const state = { kek: true };
    setKeyVaultNativeForTests({
      getStatus: async () => ({ supported: true, kekExists: state.kek, securityLevel: "tee", apiLevel: 34 }),
      ensureKek: async () => ({ supported: true, kekExists: true, securityLevel: "tee", apiLevel: 34 }),
      wrapWithAuth: async (b: string) => b,
      unwrapWithAuth: async (b: string) => b,
      // Sabotaje: el borrado nativo «funciona» pero la KEK sigue ahí,
      // como cuando deleteKek falla y deleteVaultKek traga el error.
      deleteKek: async () => {},
      terminateProcess: async () => {},
    });
    try {
      await expect(resetAllAppData()).rejects.toThrow("KEK de hardware");
    } finally {
      setKeyVaultNativeForTests(undefined);
    }
  });

  it("auditoría 2026-10-31 (F2-01): con la KEK borrada de verdad, el wipe pasa", async () => {
    await seedKeys();
    seedFullDevice();
    const { setKeyVaultNativeForTests } = await import("../security/keyVault");
    const state = { kek: true };
    setKeyVaultNativeForTests({
      getStatus: async () => ({ supported: true, kekExists: state.kek, securityLevel: "tee", apiLevel: 34 }),
      ensureKek: async () => ({ supported: true, kekExists: true, securityLevel: "tee", apiLevel: 34 }),
      wrapWithAuth: async (b: string) => b,
      unwrapWithAuth: async (b: string) => b,
      deleteKek: async () => {
        state.kek = false;
      },
      terminateProcess: async () => {},
    });
    try {
      await expect(resetAllAppData()).resolves.toBeUndefined();
      expect(state.kek).toBe(false);
    } finally {
      setKeyVaultNativeForTests(undefined);
    }
  });

  it("auditoría 2026-10-31 (F2-03): el prompt privado no sobrevive al borrado", async () => {
    await seedKeys();
    seedFullDevice();
    const { setCustomSystemPrompt, getCustomSystemPrompt, customPromptStillStored } =
      await import("../models/settings");
    await setCustomSystemPrompt("prompt privado de prueba");
    expect(await customPromptStillStored()).toBe(true);
    await resetAllAppData();
    expect(await customPromptStillStored()).toBe(false);
    expect(await getCustomSystemPrompt()).toBe("");
  });

  it("0.1.47: si un respaldo local sobrevive, el wipe falla en voz alta", async () => {
    await seedKeys();
    seedFullDevice();
    const f = `${DOC}nido-backup-2026-10-22T05-00-00.db`;
    fsx.files.set(f, "x");
    fsx.noDelete.add(norm(f));
    await expect(resetAllAppData()).rejects.toThrow("nido-backup-");
  });

  it("no falla en un dispositivo ya vacío", async () => {
    await expect(resetAllAppData()).resolves.toBeUndefined();
  });

  it("olvida que las guías de la app ya estaban puestas", async () => {
    packsInUse.forgetPlacedPacks.mockClear();
    await seedKeys();
    seedFullDevice();
    await resetAllAppData();
    expect(packsInUse.forgetPlacedPacks).toHaveBeenCalledTimes(1);
  });

  it("la carpeta de caché vuelve a existir, y vacía no cuenta como resto", async () => {
    await seedKeys();
    seedFullDevice();
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect((await fsx.fsInfo(CACHE)).exists).toBe(true);
    expect(await wipeInterrupted()).toBe(false);
  });

  it("un fichero que queda en la caché, por hondo que esté, sí cuenta", async () => {
    await seedKeys();
    seedFullDevice();
    const left = `${CACHE}DocumentPicker/uno/dos/informe.pdf`;
    fsx.files.set(left, "privado");
    fsx.noDelete.add(fsx.norm(CACHE));
    const err = await resetAllAppData().catch((e: unknown) => e);
    fsx.noDelete.delete(fsx.norm(CACHE));
    expect((err as WipeVerificationError).survivors).toContain(left);
    expect(await wipeInterrupted()).toBe(true);
  });

  it("falla en voz alta si algo sobrevive: WipeVerificationError lista los supervivientes", async () => {
    await seedKeys();
    seedFullDevice();
    // Sabotaje: el borrado de settings.json "tiene éxito" pero el fichero sigue ahí.
    fsx.noDelete.add(norm(`${DOC}settings.json`));
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WipeVerificationError);
    const survivors = (err as WipeVerificationError).survivors;
    expect(survivors.some((s) => s.includes("settings.json"))).toBe(true);
    // …y el mensaje no es silencioso: nombra al superviviente.
    expect((err as Error).message).toMatch(/settings\.json/);
  });

  it("cancela las notificaciones programadas del SO (no sobreviven al wipe)", async () => {
    seedFullDevice();
    notifx.scheduled.add("nido-reminder-1");
    notifx.scheduled.add("nido-daily-briefing");
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect(notifx.scheduled.size).toBe(0);
  });

  it("falla en voz alta si las notificaciones no se pudieron cancelar", async () => {
    seedFullDevice();
    notifx.scheduled.add("nido-reminder-1");
    notifx.sabotageCancel = true; // la cancelación "tiene éxito" pero no borra
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WipeVerificationError);
    expect(
      (err as WipeVerificationError).survivors.some((s) => s.includes("notificaciones")),
    ).toBe(true);
  });

  it("el comportamiento ANTERIOR dejaba la base de memoria y las claves (caracterización del bug TD-1)", async () => {
    // Secuencia que ejecutaba el resetAllAppData previo al fix: borraba la
    // base de conocimiento, modelos, corpus y ajustes, pero NI la base de
    // memoria NI ninguna clave del Keystore.
    await seedKeys();
    seedFullDevice();
    await resetDatabase();
    await fsx.fsDelete(`${DOC}models`);
    await fsx.fsDelete(`${DOC}corpus`);
    await clearSettings();

    // …y por eso la memoria del agente y la identidad P2P sobrevivían:
    expect(fsExists(`${DOC}SQLite/nido_memory.db`)).toBe(true);
    expect(fsExists(`${DOC}SQLite/nido_memory.db.sqlcipher`)).toBe(true);
    expect(await peekDatabaseKey()).not.toBeNull();
    expect(await loadP2PPrivateKey()).not.toBeNull();
    expect(await loadP2PSigningKey()).not.toBeNull();
  });
});

describe("W-F1 — el journal de instalación no sobrevive al Clear All Data", () => {
  it("journal presente → borrado y verificado ausente: el wipe declara éxito", async () => {
    await seedKeys();
    seedFullDevice();
    fsx.files.set(installStatePath(), JSON.stringify({ version: 1, records: {} }));
    // Con el path canónico: si la ruta cambiara en installState.ts, este
    // test seguiría al wipe real en vez de seguir a un literal obsoleto.
    expect(installStatePath()).toBe(`${DOC}nido-install-state.json`);
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect(fsExists(installStatePath()), "el journal debe haber desaparecido").toBe(false);
  });

  it("journal ausente → el wipe sigue declarando éxito (sin regresión)", async () => {
    await seedKeys();
    seedFullDevice();
    expect(fsExists(installStatePath())).toBe(false);
    await expect(resetAllAppData()).resolves.toBeUndefined();
  });

  it("fallo de borrado del journal → el wipe NO declara éxito (fail-closed)", async () => {
    await seedKeys();
    seedFullDevice();
    fsx.files.set(installStatePath(), JSON.stringify({ version: 1, records: {} }));
    // Sabotaje: el borrado "tiene éxito" pero el fichero sigue ahí.
    fsx.noDelete.add(norm(installStatePath()));
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WipeVerificationError);
    const survivors = (err as WipeVerificationError).survivors;
    expect(survivors.some((s) => s.includes("nido-install-state.json"))).toBe(true);
    // Fail-closed: el marcador queda y el runtime P2P sigue bloqueado; el
    // próximo arranque reanuda con recoverInterruptedWipe().
    expect(await wipeInterrupted()).toBe(true);
    expect(isP2PDataResetInProgress()).toBe(true);
    expect(() => getSharedNidoMessenger()).toThrow(/Clear All Data en curso/);

    // Sin sabotaje, la recuperación completa y el journal desaparece.
    fsx.noDelete.clear();
    await expect(recoverInterruptedWipe()).resolves.toBeUndefined();
    expect(fsExists(installStatePath())).toBe(false);
    expect(await wipeInterrupted()).toBe(false);
  });

  it("checkGone no verificable para el journal → fallo honesto, nunca éxito", async () => {
    await seedKeys();
    seedFullDevice();
    fsx.files.set(installStatePath(), JSON.stringify({ version: 1, records: {} }));
    fsx.setFailInfo(true); // getInfoAsync falla: nada es verificable
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    fsx.setFailInfo(false);
    expect(err).toBeInstanceOf(WipeVerificationError);
    expect(
      (err as WipeVerificationError).survivors.some((s) => s.includes("nido-install-state.json")),
    ).toBe(true);
  });

  it("con journal sembrado, el resto del inventario sigue borrándose igual", async () => {
    await seedKeys();
    seedFullDevice();
    fsx.files.set(installStatePath(), JSON.stringify({ version: 1, records: {} }));
    await resetAllAppData();
    // Bases + sidecars, ajustes, modelos, corpus, eval, caché y claves: sin cambios.
    for (const db of ["nido_knowledge.db", "aoair_knowledge.db", "nido_memory.db"]) {
      for (const s of DB_SUFFIXES) {
        expect(fsExists(`${DOC}SQLite/${db}${s}`), `${db}${s} debe haber desaparecido`).toBe(false);
      }
    }
    for (const p of [`${DOC}settings.json`, `${DOC}models`, `${DOC}corpus`, `${DOC}eval`, CACHE]) {
      expect(fsExists(p), `${p} debe haber desaparecido`).toBe(false);
    }
    // 0.1.122: el borrado (y el pánico, que llama a lo mismo) se lleva la caché del prompt.
    expect(fsExists(`${CACHE}prompt-cache/qwen.gguf-2048-cpu-1a2b3c4d-0011223344556677.bin`)).toBe(false);
    expect(fsExists(installStatePath())).toBe(false);
    expect(await peekDatabaseKey()).toBeNull();
    expect(await loadP2PPrivateKey()).toBeNull();
    expect(await loadP2PSigningKey()).toBeNull();
  });
});

describe("N1 — las notificaciones ya entregadas no sobreviven al Clear All Data", () => {
  it("solo programadas → el wipe cancela y declara éxito", async () => {
    seedFullDevice();
    notifx.scheduled.add("nido-reminder-1");
    notifx.scheduled.add("nido-daily-briefing");
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect(notifx.scheduled.size).toBe(0);
    expect(notifx.presented.size).toBe(0);
  });

  it("solo presentadas (bandeja) → el wipe las despide y declara éxito", async () => {
    seedFullDevice();
    notifx.presented.add("nido-reminder-1");
    notifx.presented.add("nido-daily-briefing");
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect(notifx.presented.size, "la bandeja debe quedar vacía").toBe(0);
  });

  it("programadas + presentadas → ambas desaparecen y el wipe declara éxito", async () => {
    seedFullDevice();
    notifx.scheduled.add("nido-reminder-1");
    notifx.presented.add("nido-daily-briefing");
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect(notifx.scheduled.size).toBe(0);
    expect(notifx.presented.size).toBe(0);
  });

  it("sin notificaciones → el wipe sigue declarando éxito (idempotente, sin regresión)", async () => {
    seedFullDevice();
    await expect(resetAllAppData()).resolves.toBeUndefined();
    await expect(resetAllAppData()).resolves.toBeUndefined();
  });

  it("falla en voz alta si el dismiss no despidió las presentadas", async () => {
    seedFullDevice();
    notifx.presented.add("nido-reminder-1");
    notifx.sabotageDismiss = true; // el dismiss "tiene éxito" pero no despide
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WipeVerificationError);
    const survivors = (err as WipeVerificationError).survivors;
    expect(survivors.some((s) => s.includes("presentadas"))).toBe(true);
  });

  it("falla en voz alta si la verificación aún encuentra una notificación en la bandeja", async () => {
    seedFullDevice();
    notifx.presented.add("nido-reminder-1");
    // El dismiss resuelve pero la notificación queda pegada en el SO: la
    // verificación debe atraparla, no fiarse del dismiss.
    notifx.stuckPresented.add("nido-reminder-1");
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WipeVerificationError);
    expect(
      (err as WipeVerificationError).survivors.some((s) => s.includes("presentadas")),
    ).toBe(true);
  });

  it("estado de bandeja no verificable → fallo honesto, nunca éxito silencioso", async () => {
    seedFullDevice();
    notifx.presented.add("nido-reminder-1");
    notifx.failPresentedInfo = true; // getPresentedNotificationsAsync lanza
    let err: unknown;
    try {
      await resetAllAppData();
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WipeVerificationError);
    expect(
      (err as WipeVerificationError).survivors.some((s) => s.includes("presentadas")),
    ).toBe(true);
  });

  it("interrupción con bandeja presente → recoverInterruptedWipe() despide y completa", async () => {
    seedFullDevice();
    notifx.presented.add("nido-reminder-1");
    notifx.sabotageDismiss = true;
    await expect(resetAllAppData()).rejects.toBeInstanceOf(WipeVerificationError);
    // Fail-closed: marcador presente; la bandeja sigue sucia.
    expect(await wipeInterrupted()).toBe(true);
    expect(notifx.presented.size).toBe(1);

    // Sin sabotaje, la recuperación despide la bandeja y declara éxito.
    notifx.sabotageDismiss = false;
    await expect(recoverInterruptedWipe()).resolves.toBeUndefined();
    expect(notifx.presented.size).toBe(0);
    expect(await wipeInterrupted()).toBe(false);
  });

  it("ejecución repetida es idempotente: bandeja ya vacía → éxito, sin efectos", async () => {
    seedFullDevice();
    notifx.presented.add("nido-reminder-1");
    await expect(resetAllAppData()).resolves.toBeUndefined();
    expect(notifx.presented.size).toBe(0);
    // Segunda pasada con todo ya limpio: éxito y sin cambios.
    await expect(resetAllAppData()).resolves.toBeUndefined();
    await expect(recoverInterruptedWipe()).resolves.toBeUndefined();
    expect(await wipeInterrupted()).toBe(false);
  });

  it("el comportamiento ANTERIOR dejaba las presentadas en la bandeja (caracterización del bug N1)", async () => {
    // Secuencia que ejecutaba el resetAllAppData previo al fix: cancelaba
    // las programadas pero jamás despedía las ya entregadas.
    notifx.scheduled.add("nido-reminder-1");
    notifx.presented.add("nido-daily-briefing");
    await (await import("nido-notify")).cancelAllScheduledNotificationsAsync();
    // …y por eso la bandeja del SO seguía mostrando el contenido sensible
    // después del wipe:
    expect(notifx.scheduled.size).toBe(0);
    expect(notifx.presented.size).toBe(1);
  });
});

describe("keyManager: borrado de la DEK", () => {
  it("deleteDatabaseKey elimina nido_db_key y peekDatabaseKey no la regenera", async () => {
    const k1 = await getDatabaseKeyHex();
    expect(await peekDatabaseKey()).toBe(k1);
    await deleteDatabaseKey();
    expect(await peekDatabaseKey()).toBeNull();
    // peek es no generador: sigue en null hasta que algo pida la clave de verdad.
    expect(await peekDatabaseKey()).toBeNull();
  });
});

describe("R13 — wipe interrumpido / recuperación", () => {
  it("el marcador se escribe antes de la primera operación destructiva y se retira tras el éxito", async () => {
    await seedKeys();
    seedFullDevice();
    expect(await wipeInterrupted()).toBe(false);
    // Sabotaje: el borrado de la base falla de forma inesperada a mitad del
    // wipe (simula el kill-mid-wipe: el proceso "muere" aquí).
    dbx.failDeleteUnexpected = true;
    await expect(resetAllAppData()).rejects.toThrow("EIO simulado");
    // El marcador sobrevivió: el próximo arranque sabe que hubo un wipe.
    expect(await wipeInterrupted()).toBe(true);
    // …y el runtime P2P quedó bloqueado (fail closed): ningún messenger
    // nuevo puede nacer a mitad del wipe.
    expect(isP2PDataResetInProgress()).toBe(true);
    expect(() => getSharedNidoMessenger()).toThrow(/Clear All Data en curso/);

    // Recuperación: sin sabotaje, el wipe reanuda idempotentemente y
    // termina verificado.
    dbx.failDeleteUnexpected = false;
    await recoverInterruptedWipe();
    expect(await wipeInterrupted()).toBe(false);
    expect(isP2PDataResetInProgress()).toBe(false);
    // El dispositivo quedó limpio de verdad (nada a medias).
    for (const db of ["nido_knowledge.db", "aoair_knowledge.db", "nido_memory.db"]) {
      for (const s of DB_SUFFIXES) {
        expect(fsExists(`${DOC}SQLite/${db}${s}`), `${db}${s} debe haber desaparecido`).toBe(false);
      }
    }
    expect(await peekDatabaseKey()).toBeNull();
    expect(await loadP2PPrivateKey()).toBeNull();
    expect(await loadP2PSigningKey()).toBeNull();
  });

  it("borrado criptográfico primero: si el wipe muere al borrar las bases, la DEK y las claves P2P ya no existen", async () => {
    // Reddit, 2026-11-12: con el reparto de escrituras de la flash, los
    // bloques viejos de las bases pueden sobrevivir al borrado de ficheros.
    // El borrado de verdad es destruir la clave, y tiene que ir antes que
    // nada. Antes la DEK moría DESPUÉS de borrar las bases: un wipe que
    // moría en ese borrado dejaba la clave viva junto a los bloques.
    await seedKeys();
    seedFullDevice();
    expect(await peekDatabaseKey()).not.toBeNull();
    dbx.failDeleteUnexpected = true;
    await expect(resetAllAppData()).rejects.toThrow("EIO simulado");
    // Las bases siguen en disco (el borrado falló)…
    expect(fsExists(`${DOC}SQLite/nido_knowledge.db`)).toBe(true);
    // …pero ya son ilegibles: la DEK y las claves P2P murieron antes.
    expect(await peekDatabaseKey()).toBeNull();
    expect(await loadP2PPrivateKey()).toBeNull();
    expect(await loadP2PSigningKey()).toBeNull();
    // El marcador sigue: el próximo arranque termina el trabajo.
    expect(await wipeInterrupted()).toBe(true);
    dbx.failDeleteUnexpected = false;
    await recoverInterruptedWipe();
    expect(await wipeInterrupted()).toBe(false);
    expect(fsExists(`${DOC}SQLite/nido_knowledge.db`)).toBe(false);
  });

  it("la recuperación es idempotente: reejecutar el wipe completo no falla", async () => {
    await seedKeys();
    seedFullDevice();
    await resetAllAppData();
    expect(await wipeInterrupted()).toBe(false);
    await expect(recoverInterruptedWipe()).resolves.toBeUndefined();
    expect(await wipeInterrupted()).toBe(false);
  });

  it("tras una recuperación exitosa nace un messenger fresco del ciclo nuevo", async () => {
    await seedKeys();
    seedFullDevice();
    dbx.failDeleteUnexpected = true;
    await expect(resetAllAppData()).rejects.toThrow("EIO simulado");
    dbx.failDeleteUnexpected = false;
    await recoverInterruptedWipe();
    // El singleton bloqueado se libera y la instancia nueva es operativa
    // (aquí basta con que se pueda crear: la identidad se genera bajo demanda).
    const m = getSharedNidoMessenger();
    expect(m).toBe(getSharedNidoMessenger()); // mismo singleton del ciclo nuevo
    expect(isP2PDataResetInProgress()).toBe(false);
  });

  it("si la recuperación vuelve a fallar, el marcador queda y la app sigue en fail-closed", async () => {
    seedFullDevice();
    dbx.failDeleteUnexpected = true;
    await expect(resetAllAppData()).rejects.toThrow("EIO simulado");
    // La recuperación también falla: ni marcador retirado ni P2P desbloqueado.
    await expect(recoverInterruptedWipe()).rejects.toThrow("EIO simulado");
    expect(await wipeInterrupted()).toBe(true);
    expect(isP2PDataResetInProgress()).toBe(true);
    expect(() => getSharedNidoMessenger()).toThrow(/Clear All Data en curso/);
  });

  it("wipeInterrupted es fail-closed: si el marcador no se puede comprobar, no se asume limpio", async () => {
    seedFullDevice();
    // Sin marcador y con E/S sana: no interrumpido.
    expect(await wipeInterrupted()).toBe(false);
    // Con E/S rota: propaga el error en vez de devolver false. El arranque
    // debe mostrar bloqueo, nunca la UI normal con un wipe quizá a medias.
    fsx.setFailInfo(true);
    await expect(wipeInterrupted()).rejects.toThrow("EIO simulado");
    fsx.setFailInfo(false);
    expect(await wipeInterrupted()).toBe(false);
  });

  it("si el marcador no se puede retirar, el wipe falla honesto y el P2P sigue bloqueado", async () => {
    await seedKeys();
    seedFullDevice();
    // Sabotaje: el borrado del marcador finge éxito pero lo conserva.
    fsx.noDelete.add(fsx.norm(`${DOC}.nido-wipe-in-progress`));
    await expect(resetAllAppData()).rejects.toThrow(WipeVerificationError);
    // Fail-closed: marcador presente y runtime P2P bloqueado. La próxima
    // recuperación reintentará retirar el marcador.
    expect(await wipeInterrupted()).toBe(true);
    expect(isP2PDataResetInProgress()).toBe(true);
    expect(() => getSharedNidoMessenger()).toThrow(/Clear All Data en curso/);
    // Sin sabotaje, la recuperación completa y desbloquea.
    fsx.noDelete.clear();
    await recoverInterruptedWipe();
    expect(await wipeInterrupted()).toBe(false);
    expect(isP2PDataResetInProgress()).toBe(false);
  });
});
