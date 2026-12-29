/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { daysLeft, emptyFamily, expiryFrom, isDay, kitReminderAt, kitState, MAX_KIT_ITEMS, openPart, parseFamily, parseOpenCard, safeMessage, smsLink, sortKit } from "./family";

const NOW = new Date(2026, 11, 29, 10, 0);

describe("la ficha", () => {
  const card = { ...emptyFamily().card, name: "Ana", allergies: "Penicilina", conditions: "Asma", contacts: [{ name: "Luis", phone: "555 0101" }] };

  it("cerrada no enseña nada; abierta, solo lo que se dejó", () => {
    expect(openPart(card)).toBeNull();
    const shown = openPart({ ...card, open: true, hidden: ["conditions"] });
    expect(shown).toEqual({ fields: [{ field: "name", text: "Ana" }, { field: "allergies", text: "Penicilina" }], contacts: [{ name: "Luis", phone: "555 0101" }] });
    expect(JSON.stringify(shown)).not.toContain("Asma");
    expect(openPart({ ...card, open: true, hidden: ["name", "allergies", "conditions", "contacts"] })).toBeNull();
  });

  it("la copia abierta se lee igual, y una rota no rompe Emergencia", () => {
    const shown = openPart({ ...card, open: true });
    expect(parseOpenCard(JSON.stringify(shown))).toEqual(shown);
    for (const bad of ["{", "null", "[]", '{"fields":[{"field":"otro","text":"x"}]}', null, 7]) expect(parseOpenCard(bad)).toBeNull();
  });
});

describe("lo guardado", () => {
  it("lo raro se queda fuera y nada pasa de su tope", () => {
    expect(parseFamily("x")).toEqual(emptyFamily());
    const f = parseFamily({
      card: { name: "A".repeat(500), open: "sí", hidden: ["name", "otra"], contacts: [{ name: "a", phone: "+1 (520) 555-0100;ext=<b>" }, {}, { name: "b" }, { name: "c" }, { name: "d" }] },
      kit: [...Array.from({ length: 200 }, (_, i) => ({ id: `k${i}`, name: "Agua", expires: "2027-02-31" })), { name: "sin id" }],
      notify: ["ab".repeat(32), "no"],
    });
    expect(f.card.name).toHaveLength(60);
    expect(f.card.open).toBe(false);
    expect(f.card.hidden).toEqual(["name"]);
    expect(f.card.contacts.map((c) => c.name)).toEqual(["a", "b", "c"]);
    expect(f.card.contacts[0]!.phone).toBe("+1 (520) 555-0100");
    expect(f.kit).toHaveLength(MAX_KIT_ITEMS);
    expect(f.kit[0]!.expires).toBe("");
    expect(f.notify).toEqual(["ab".repeat(32)]);
    expect(parseFamily(JSON.parse(JSON.stringify(f)))).toEqual(f);
  });
});

describe("la mochila", () => {
  it("la fecha como viene en el envase", () => {
    expect(expiryFrom("", "2", "2027")).toBe("2027-02-28");
    expect(expiryFrom("", "02", "28")).toBe("2028-02-29");
    expect(expiryFrom("5", "3", "27")).toBe("2027-03-05");
    for (const [d, m, y] of [["31", "2", "2027"], ["", "13", "2027"], ["", "", "2027"], ["", "5", ""], ["x", "5", "2027"], ["0", "5", "2027"], ["", "5", "1999"]] as const) expect(expiryFrom(d, m, y), `${d}/${m}/${y}`).toBeNull();
    expect(isDay("2027-2-1")).toBe(false);
  });

  it("caducado, pronto y bueno, contando días de calendario", () => {
    expect(daysLeft("2026-12-29", NOW)).toBe(0);
    expect(kitState({ expires: "2026-12-28" }, NOW)).toBe("expired");
    expect(kitState({ expires: "2026-12-29" }, NOW)).toBe("soon");
    expect(kitState({ expires: "2027-01-28" }, NOW)).toBe("soon");
    expect(kitState({ expires: "2027-01-29" }, NOW)).toBe("good");
    expect(kitState({ expires: "" }, NOW)).toBe("undated");
    const item = (name: string, expires: string) => ({ id: name, name, amount: "", expires, reminderId: null });
    expect(sortKit([item("c", ""), item("b", "2027-05-01"), item("a", "2026-01-01")]).map((k) => k.name)).toEqual(["a", "b", "c"]);
  });

  it("avisa dos semanas antes; si no da tiempo, el día antes; si tampoco, no promete nada", () => {
    expect(kitReminderAt("2027-03-20", NOW)).toEqual(new Date(2027, 2, 6, 9));
    expect(kitReminderAt("2027-01-05", NOW)).toEqual(new Date(2027, 0, 4, 9));
    expect(kitReminderAt("2026-12-30", NOW)).toBeNull();
    expect(kitReminderAt("2026-12-01", NOW)).toBeNull();
  });
});

describe("«Estoy bien»", () => {
  it("el mensaje, en los tres idiomas y sin añadir nada que no se vea", () => {
    expect(safeMessage("ok", "", "es")).toBe("Estoy bien.");
    expect(safeMessage("ok", "  En casa de Marta\u0007 ", "es")).toBe("Estoy bien. En casa de Marta");
    expect(safeMessage("help", "", "en")).toBe("I need help. Call me or come and get me.");
    expect(safeMessage("ok", "", "pt")).toBe("Estou bem.");
  });

  it("el SMS va a los números, sin repetir y sin nada que marcar por su cuenta", () => {
    const people = [{ name: "a", phone: "+1 (520) 555-0101" }, { name: "b", phone: "520 555 0102" }, { name: "c", phone: "" }, { name: "d", phone: "+15205550101" }, { name: "e", phone: "*#06#" }];
    expect(smsLink(people, "Estoy bien. ¿Y tú?")).toBe("sms:+15205550101,5205550102?body=Estoy%20bien.%20%C2%BFY%20t%C3%BA%3F");
    expect(smsLink([{ name: "x", phone: "" }], "hola")).toBeNull();
  });
});
