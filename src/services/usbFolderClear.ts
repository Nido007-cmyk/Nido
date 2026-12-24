/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Vaciar la carpeta USB (usb-import/) en «Borrar todo» y en el botón de
 * pánico. DN-2 (auditoría 2026-12-23): se borraba fichero a fichero con
 * remove(), que en el nativo solo acepta nombres de catálogo; el primer
 * «modelo (1).gguf», «guía.sqlite» o «.DS_Store» (copiados a mano o por un
 * Mac) cortaba el borrado a medias y, al abrir, la app se quedaba en
 * «wipe-blocked» con un «Reintentar» que nunca funcionaba.
 */

export interface ClearableUsbFolder {
  list(): Promise<Array<{ name: string }>>;
  remove(name: string): Promise<unknown>;
  /** Vacía la carpeta con cualquier nombre dentro; lanza si queda algo (UsbFolderCore.clear). */
  clear?(): Promise<unknown>;
}

/**
 * Con el clear() nativo, vacía la carpeta entera. Con un build sin él, borra
 * fichero a fichero sin pararse en el que no se deja: lo que quede lo
 * encuentra la verificación del borrado (y lo dice), no un error a mitad.
 */
export async function clearUsbFolder(folder: ClearableUsbFolder | null | undefined): Promise<void> {
  if (!folder) return;
  if (typeof folder.clear === "function") {
    await folder.clear();
    return;
  }
  for (const f of await folder.list()) await folder.remove(f.name).catch(() => false); // silencio-justificado: lo que no se borre sale como superviviente en la verificación del paso 4
}
