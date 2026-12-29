/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * starterKit.ts: la lista para empezar la mochila, según cuántos sois.
 *
 * Sale de la lista oficial del gobierno de Estados Unidos (ready.gov/kit, leída
 * el 2026-12-29): agua, un galón por persona y día para beber y asearse, y
 * comida que no se estropea. Ella dice «varios días»; aquí se cuentan tres.
 * Los nombres están en los textos (`family.kit.list`), en las tres lenguas.
 */
export const KIT_SOURCE = { page: "ready.gov/kit", read: "2026-12-29" } as const;
export const KIT_DAYS = 3;
const LITRES_PER_GALLON = 3.785;

const EVERYONE = [
  "water", "food", "opener", "medicines", "firstAid", "flashlight", "batteries", "radio", "charger", "whistle", "documents", "cash",
  "blanket", "clothes", "masks", "wipes", "hygiene", "glasses", "sheeting", "tool", "map", "paper",
] as const;
const BABY = ["formula", "diapers"] as const;
const CHILDREN = ["games"] as const;
const PETS = ["petFood"] as const;

export type StarterItem = (typeof EVERYONE)[number] | (typeof BABY)[number] | (typeof CHILDREN)[number] | (typeof PETS)[number];

export interface Household {
  people: number;
  baby: boolean;
  children: boolean;
  pets: boolean;
}
export const MAX_PEOPLE = 12;

/** Litros para todos y todos los días, hacia arriba. */
export const waterLitres = (people: number): number => Math.ceil(people * KIT_DAYS * LITRES_PER_GALLON);

export interface StarterLine {
  item: StarterItem;
  /** Cuánto, si la fuente da la cantidad: litros, días para tantos, o uno por persona. */
  amount?: { unit: "litres" | "meals" | "each"; n: number };
}

export function starterKit(h: Household): StarterLine[] {
  const n = Math.min(MAX_PEOPLE, Math.max(1, Math.round(h.people)));
  const items: StarterItem[] = [...EVERYONE, ...(h.baby ? BABY : []), ...(h.children ? CHILDREN : []), ...(h.pets ? PETS : [])];
  return items.map((item): StarterLine => {
    if (item === "water") return { item, amount: { unit: "litres", n: waterLitres(n) } };
    if (item === "food") return { item, amount: { unit: "meals", n } };
    if (item === "blanket" || item === "clothes") return { item, amount: { unit: "each", n } };
    return { item };
  });
}
