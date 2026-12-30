/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ rows: new Map<string, string>(), secure: new Map<string, string>(), secureWorks: true, opened: 0 }));
vi.mock("../security/databaseManager", () => ({
  getDatabase: async () => {
    h.opened++;
    return {
      getFirstAsync: async (_sql: string, [key]: string[]) => (h.rows.has(key!) ? { value: h.rows.get(key!) } : null),
      runAsync: async (_sql: string, [key, value]: string[]) => void h.rows.set(key!, value!),
    };
  },
}));
vi.mock("../privacy/keyManager", () => ({
  readPrivateSetting: async (k: string) => h.secure.get(k) ?? null,
  writePrivateSetting: async (k: string, v: string | null) => {
    if (!h.secureWorks) return false;
    if (v === null) h.secure.delete(k);
    else h.secure.set(k, v);
    return true;
  },
}));

import { emptyFamily } from "./family";
import { loadFamily, saveFamily } from "./familyStore";
import { clearOpenCard, loadOpenCard, OPEN_CARD_KEY, openCardStillStored } from "./openCard";

const withCard = (over: object) => ({ ...emptyFamily(), card: { ...emptyFamily().card, name: "Ana", allergies: "Penicilina", conditions: "Asma", ...over } });

beforeEach(() => {
  h.rows.clear();
  h.secure.clear();
  h.secureWorks = true;
  h.opened = 0;
});

describe("familyStore", () => {
  it("fuera de la base solo queda lo que se dejó a la vista, y al cerrar la ficha se borra", async () => {
    await saveFamily(withCard({ open: true, hidden: ["conditions"] }));
    expect(h.secure.get(OPEN_CARD_KEY)).toContain("Penicilina");
    expect(h.secure.get(OPEN_CARD_KEY)).not.toContain("Asma");
    expect((await loadFamily()).card.conditions).toBe("Asma");
    expect((await saveFamily(withCard({ open: false }))).openCard).toBe(true);
    expect(h.secure.has(OPEN_CARD_KEY)).toBe(false);
    expect(await loadOpenCard()).toBeNull();
  });

  it("con NIDO bloqueado se lee la ficha sin abrir la base", async () => {
    await saveFamily(withCard({ open: true }));
    h.opened = 0;
    expect((await loadOpenCard())?.fields.map((f) => f.field)).toEqual(["name", "allergies", "conditions"]);
    expect(h.opened).toBe(0);
  });

  it("si la copia abierta no se pudo borrar, no se da por cerrada", async () => {
    await saveFamily(withCard({ open: true }));
    h.secureWorks = false;
    expect((await saveFamily(withCard({ open: false }))).openCard).toBe(false);
  });

  it("al restaurar un respaldo, la copia abierta se rehace; y el borrado total la quita", async () => {
    await saveFamily(withCard({ open: true }));
    h.secure.clear();
    await loadFamily();
    expect(await openCardStillStored()).toBe(true);
    await clearOpenCard();
    expect(await openCardStillStored()).toBe(false);
  });

  it("lo guardado roto se lee como vacío", async () => {
    h.rows.set("family_v1", "{no");
    expect(await loadFamily()).toEqual(emptyFamily());
  });
});
