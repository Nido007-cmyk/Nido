/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * systemDialogs.ts: la única puerta para abrir una pantalla de Android encima
 * de NIDO y volver: permisos, elegir ficheros o carpetas y compartir.
 *
 * Por qué existe (tablet emulada, 2026-12-21): esas pantallas son de otra
 * aplicación, así que Android pausa NIDO, y App.tsx cierra con llave cuando
 * NIDO pasa a segundo plano. withPermissionRequest le dice que es un viaje de
 * ida y vuelta, pero solo lo usaban el Bluetooth, los contactos y la bóveda:
 * al dar permiso de ubicación o de micrófono, elegir una foto o un documento,
 * o compartir un respaldo, NIDO se bloqueaba, la pantalla abierta se perdía y
 * el resultado llegaba a una pantalla que ya no estaba.
 *
 * La prueba systemDialogsGuard.test.ts no deja que nadie vuelva a llamar a
 * esas funciones por su cuenta.
 *
 * El tope sigue siendo el de permissionGuard: fuera más de cinco minutos, al
 * volver se pide el desbloqueo como siempre.
 */
import type { DocumentPickerOptions, DocumentPickerResult } from "expo-document-picker";
import type { SharingOptions } from "expo-sharing";
import type { Permission, PermissionStatus } from "react-native";
import { PERMISSION_FLOW_MAX_AWAY_MS, withPermissionRequest } from "../p2p/permissionGuard";

/** El selector de ficheros del sistema. */
export function pickFiles(options: DocumentPickerOptions): Promise<DocumentPickerResult> {
  return withPermissionRequest(async () => {
    const DocumentPicker = await import("expo-document-picker");
    return DocumentPicker.getDocumentAsync(options);
  });
}

/**
 * El selector de carpetas del sistema: dónde guardar. Se abre en Documentos,
 * que se acepta con un toque. Desde Android 11 no se puede dar permiso sobre
 * la raíz del teléfono ni sobre Descargas: abierto en la raíz, lo primero que
 * se leía era «No se puede usar esta carpeta».
 */
export function pickFolder(): Promise<{ granted: true; directoryUri: string } | { granted: false }> {
  return withPermissionRequest(async () => {
    const { StorageAccessFramework: SAF } = await import("expo-file-system/legacy");
    return SAF.requestDirectoryPermissionsAsync(SAF.getUriForDirectoryInRoot("Documents"));
  });
}

/**
 * La cámara del teléfono: hace una foto y la deja en `outputUri` (content://).
 * false: la persona volvió sin foto. El permiso de cámara se pide antes, con
 * askPermissions: como NIDO lo declara (guía de RCP), Android no abre la
 * cámara sin él.
 */
export function capturePhoto(outputUri: string): Promise<boolean> {
  return withPermissionRequest(async () => {
    const { requireOptionalNativeModule } = await import("expo-modules-core");
    const camera = requireOptionalNativeModule<{ takePhoto?: (uri: string) => Promise<boolean> }>("NidoOcr");
    if (!camera?.takePhoto) throw Object.assign(new Error("This build has no camera entry."), { code: "NO_CAMERA" });
    return camera.takePhoto(outputUri);
  });
}

/** ¿Tiene este teléfono la hoja de compartir? */
export async function canShareFiles(): Promise<boolean> {
  const Sharing = await import("expo-sharing");
  return Sharing.isAvailableAsync();
}

/** La hoja de compartir del sistema, con un fichero. */
export function shareFile(uri: string, options?: SharingOptions): Promise<void> {
  return withPermissionRequest(async () => {
    const Sharing = await import("expo-sharing");
    await (options ? Sharing.shareAsync(uri, options) : Sharing.shareAsync(uri));
  });
}

/** Pide permisos de Android. Devuelve el resultado de cada uno. */
export function askPermissions<P extends Permission>(permissions: P[]): Promise<Record<P, PermissionStatus>> {
  return withPermissionRequest(async () => {
    const { PermissionsAndroid } = await import("react-native");
    return PermissionsAndroid.requestMultiple(permissions) as Promise<Record<P, PermissionStatus>>;
  });
}

/** La hoja de compartir del sistema, con un texto. */
export function shareText(message: string): Promise<void> {
  return openAndExpectReturn(async () => {
    const { Share } = await import("react-native");
    await Share.share({ message });
  });
}

/**
 * Abre algo de fuera al que se va para volver enseguida: los ajustes de la app
 * para dar un permiso, o el marcador para llamar a emergencias y seguir
 * leyendo la guía. La promesa se cumple en cuanto se abre (o falla si no se
 * pudo); el viaje sigue contando hasta que la persona vuelve o pasa el tope.
 */
export function openAndExpectReturn(open: () => Promise<unknown> | unknown): Promise<void> {
  return new Promise<void>((opened, failed) => {
    void withPermissionRequest(async () => {
      const back = await watchReturn();
      try {
        await open();
        opened();
        await back?.returned;
      } finally {
        back?.stop();
      }
    }).catch(failed);
  });
}

/**
 * Se cumple cuando la persona sale de NIDO y vuelve, o al pasar el tope. null
 * si no se puede vigilar: abrir el marcador no depende de esto.
 */
async function watchReturn(): Promise<{ returned: Promise<void>; stop: () => void } | null> {
  try {
    const { AppState } = await import("react-native");
    let left = false;
    let isBack: () => void = () => {};
    const returned = new Promise<void>((resolve) => {
      isBack = resolve;
    });
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") left = true;
      else if (left) isBack();
    });
    const timer = setTimeout(isBack, PERMISSION_FLOW_MAX_AWAY_MS);
    return {
      returned,
      stop: () => {
        clearTimeout(timer);
        sub.remove();
      },
    };
  } catch {
    return null; // silencio-justificado: sin vigilante vale la gracia de withPermissionRequest
  }
}
