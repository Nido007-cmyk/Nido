/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Las colecciones de guías de la casa: su orden, su icono y su nombre corto.
 * El nombre del catálogo («NIDO Esencial: primeros auxilios, salud y
 * desastres») es para la tienda de paquetes; aquí se dice de qué tratan.
 */
import type { TFunction } from "i18next";
import type { IconName } from "../components/icons/NidoIcon";
import { catalogName } from "../../models/catalogName";

export const COLLECTIONS: ReadonlyArray<readonly [id: string, icon: IconName]> = [
  ["nido-esencial", "heart-pulse"],
  ["nido-ninos", "user"],
  ["nido-crisis", "chat"],
  ["nido-sin-servicios", "bolt"],
  ["nido-hogar", "nest"],
  ["nido-desastres", "hurricane"],
  ["nido-campo", "sun"],
  ["nido-viaje", "map"],
  ["nido-local", "phone"],
];

/** La variante «-e5» trae las mismas guías para el buscador multilingüe. */
export const baseId = (packId: string): string => packId.replace(/-e5$/, "");

export function collectionIcon(packId: string): IconName {
  return COLLECTIONS.find(([id]) => id === baseId(packId))?.[1] ?? "knowledge";
}

export function collectionName(t: TFunction, packId: string, label?: string): string {
  return t(`library.collections.${baseId(packId)}`, { defaultValue: catalogName(t, { id: packId, label }) });
}

/** Primero las de la casa, en su orden; después, lo demás tal como venga. */
export function inShelfOrder<T extends { packId: string }>(sections: readonly T[]): T[] {
  const rank = (s: T) => {
    const i = COLLECTIONS.findIndex(([id]) => id === baseId(s.packId));
    return i < 0 ? COLLECTIONS.length : i;
  };
  return [...sections].sort((a, b) => rank(a) - rank(b));
}
