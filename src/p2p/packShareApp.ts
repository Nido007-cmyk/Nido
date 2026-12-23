/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * packShareApp.ts — 0.1.55: conecta packShareService con la app real
 * (archivos de expo-file-system, packs de rag/packs y el messenger).
 * La lógica que importa (qué se comparte y qué se instala) vive en
 * packShareWiring.ts, probada sin teléfono.
 */
import * as FileSystem from "expo-file-system/legacy";
import { packShareService } from "./packShareService";
import { isAcceptableOffer, makePackDataProvider, makePackImporter, offerLabelFor, shareablePack, type PackShareDeps } from "./packShareWiring";
import { fileShareable, makePackFileStore, matchFileOffer, sweepStaleParts, type PackFileDeps } from "./packShareFiles";
import { isFileOffer } from "./packSharing";
import { mapPacks } from "../maps/mapPacks";
import { oneVariantEach } from "../rag/packVariants";
import type { CatalogModel } from "../models/manifest";

/** Lo mínimo del messenger que hace falta (NidoMessenger.sendPackShare). */
export interface PackShareMessenger {
  sendPackShare(
    peerPkHex: string,
    action: "OFFER" | "ACCEPT" | "DECLINE" | "CHUNK" | "CHUNK_ACK" | "COMPLETE" | "CANCEL",
    sessionId: string,
    data: Record<string, unknown>,
  ): Promise<boolean>;
}

/** Último catálogo leído, para el filtro de ofertas (que es síncrono). */
let packsSnapshot: CatalogModel[] = [];

function appDeps(): PackShareDeps {
  return {
    listPacks: async () => {
      const { knowledgePacks } = await import("../rag/packs");
      packsSnapshot = await knowledgePacks();
      return packsSnapshot;
    },
    docDir: FileSystem.documentDirectory ?? "",
    readBase64: (path) => FileSystem.readAsStringAsync(path, { encoding: FileSystem.EncodingType.Base64 }),
    writeBase64: async (path, data) => {
      // Quien nunca descargó un pack no tiene aún la carpeta corpus/.
      const dir = path.slice(0, path.lastIndexOf("/") + 1);
      await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
      await FileSystem.writeAsStringAsync(path, data, { encoding: FileSystem.EncodingType.Base64 });
    },
    move: (from, to) => FileSystem.moveAsync({ from, to }),
    remove: (path) => FileSystem.deleteAsync(path, { idempotent: true }),
    closePack: async (id) => {
      const { closePack } = await import("../rag/packs");
      await closePack(id);
    },
    afterImport: async () => {
      // Igual que tras una descarga: preparar el índice de búsqueda del pack.
      const { prepareVectorIndexes } = await import("../rag/packs");
      const { embeddingEngine } = await import("../rag/embed");
      void prepareVectorIndexes(embeddingEngine.loadedModelSha256, embeddingEngine.profile);
    },
  };
}

/** Mapas y paquetes: lo que puede viajar como fichero. */
function fileEntries(): CatalogModel[] {
  return [...mapPacks(), ...packsSnapshot];
}

function appFileDeps(): PackFileDeps {
  const root = FileSystem.documentDirectory ?? "";
  const pathOf = (e: CatalogModel) => `${root}${e.filename}`;
  return {
    listEntries: async () => fileEntries(),
    partsDir: `${root}p2p-parts/`,
    pathOf,
    isCurrent: async (e) => (await (await import("../models/modelTrust")).packFileState(e)) === "current",
    sizeOf: async (path) => {
      const info = await FileSystem.getInfoAsync(path);
      return info.exists && !info.isDirectory ? info.size : null;
    },
    modifiedAt: async (path) => {
      const info = await FileSystem.getInfoAsync(path);
      return info.exists ? info.modificationTime * 1000 : null;
    },
    readAt: (path, offset, length) =>
      FileSystem.readAsStringAsync(path, { encoding: FileSystem.EncodingType.Base64, position: offset, length }),
    // El API clásico solo sabe añadir al final; aquí hace falta escribir en un
    // punto exacto, para rehacer un trozo que quedó a medias.
    writeAt: async (path, offset, base64) => {
      const { File, FileMode } = await import("expo-file-system");
      const { decodeBase64 } = await import("./base64");
      const file = new File(path);
      if (!file.exists) file.create();
      const handle = file.open(FileMode.ReadWrite);
      try {
        handle.offset = offset;
        handle.writeBytes(decodeBase64(base64) as Uint8Array<ArrayBuffer>);
      } finally {
        handle.close();
      }
    },
    ensureDir: async (path) => {
      const info = await FileSystem.getInfoAsync(path);
      if (!info.exists) await FileSystem.makeDirectoryAsync(path, { intermediates: true });
    },
    listDir: async (path) => ((await FileSystem.getInfoAsync(path)).exists ? FileSystem.readDirectoryAsync(path) : []),
    remove: (path) => FileSystem.deleteAsync(path, { idempotent: true }),
    freeBytes: () => FileSystem.getFreeDiskStorageAsync().catch(() => null), // silencio-justificado: sin lectura de espacio se intenta; si no cabe, la escritura falla y se dice
    sha256: async (path) => (await import("../models/modelTrust")).sha256OfFile(path),
    install: async (entry, verified) => {
      const target = pathOf(entry);
      const { promoteVerified } = await import("../models/promoteVerified");
      const { recordInstall } = await import("../models/installState");
      if (entry.format === "sqlite-pack") await (await import("../rag/packs")).closePack(entry.id).catch(() => {}); // silencio-justificado: si no estaba abierto no hay nada que cerrar
      await FileSystem.makeDirectoryAsync(target.slice(0, target.lastIndexOf("/") + 1), { intermediates: true }).catch(() => {}); // silencio-justificado: la carpeta puede existir ya; si no se puede crear, la promoción falla en voz alta
      await promoteVerified(verified, target);
      const placed = await FileSystem.getInfoAsync(target);
      await recordInstall(entry.id, {
        status: "installed",
        sizeBytes: entry.sizeBytes,
        sha256: entry.sha256,
        ...(placed.exists ? { mtimeMs: placed.modificationTime * 1000 } : {}),
      }).catch(() => {}); // silencio-justificado: sin asiento en el diario, la primera apertura verifica el fichero entero
      if (entry.format === "sqlite-pack") await appDeps().afterImport?.(entry);
    },
  };
}

/**
 * Lo que este teléfono puede compartir ahora: solo lo que tiene, y cada
 * colección una vez. La lista enseñaba los dos ficheros de cada colección
 * (uno por modelo de búsqueda), y el que no estaba aquí fallaba al ofrecerlo.
 * Mira solo el tamaño; la prueba contra el catálogo se hace al ofrecer (leer
 * 400 MB para pintar una lista sería absurdo).
 */
export async function packsToShare(): Promise<CatalogModel[]> {
  const files = appFileDeps();
  const list = await appDeps().listPacks();
  const here: CatalogModel[] = [];
  for (const e of fileEntries()) {
    if (!fileShareable([e], e.id) && !shareablePack(list, e.id)) continue;
    if ((await files.sizeOf(files.pathOf(e)).catch(() => null)) === e.sizeBytes) here.push(e); // silencio-justificado: un fichero que no se puede mirar no se ofrece
  }
  const { activeEmbeddingModel } = await import("../rag/embeddingSwitch");
  return oneVariantEach(here, (await activeEmbeddingModel()).id);
}

/**
 * Deja el servicio listo: identidad, envío por la sesión P2P, bytes de los
 * packs instalados, importador verificado y filtro de ofertas.
 */
export async function wirePackShare(messenger: PackShareMessenger, myPkHex: string): Promise<void> {
  const deps = appDeps();
  await deps.listPacks().catch(() => []);
  packShareService.setLocalIdentity(myPkHex);
  packShareService.setSendFunction(async (peerPkHex, action, sessionId, data) => {
    const sent = await messenger.sendPackShare(peerPkHex, action, sessionId, data);
    // La oferta es lo único que la pantalla espera en el momento: si no
    // salió (contacto sin conexión), se dice. El resto lo cubren los
    // tiempos de espera del servicio.
    if (!sent && action === "OFFER") throw new Error("Sin conexión con el contacto");
  });
  packShareService.setDataProvider(makePackDataProvider(deps));
  packShareService.setImporter(makePackImporter(deps));
  const fileDeps = appFileDeps();
  packShareService.setFileStore(makePackFileStore(fileDeps));
  void sweepStaleParts(fileDeps).catch(() => {}); // silencio-justificado: limpieza de sobras; se repite en el próximo arranque
  packShareService.setOfferFilter((adv) =>
    isFileOffer(adv) ? matchFileOffer(fileEntries(), adv) !== null : isAcceptableOffer(packsSnapshot, adv),
  );
  // VA-03: la tarjeta de decisión enseña la etiqueta del catálogo de
  // la misma foto que alimenta el filtro, no el nombre del anuncio.
  packShareService.setOfferLabelResolver((adv) =>
    isFileOffer(adv) ? matchFileOffer(fileEntries(), adv)?.label ?? null : offerLabelFor(packsSnapshot, adv),
  );
  // T-13 (M-23): una oferta solo entra si la huella de ese contacto ya se
  // comparó. La puerta lee el store en el momento de la oferta (el filtro
  // de arriba es síncrono y no puede).
  packShareService.setOfferGate(async (senderPkHex) => {
    const { findContactByPk } = await import("./store");
    const contact = await findContactByPk(senderPkHex);
    return contact?.verified === true;
  });
}
