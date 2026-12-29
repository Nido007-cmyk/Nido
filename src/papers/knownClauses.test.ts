/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { knownClauses } from "./knownClauses";
import { PAPER_CASES } from "./paperCases";
import { readPaper } from "./readPaper";

const now = new Date(2027, 0, 13);
const read = (text: string, lang: "es" | "en" | "pt" = "en") => knownClauses(readPaper(text, lang, now));

describe("lo importante de un papel conocido", () => {
  it.each(PAPER_CASES.map((c) => [c.id, c] as const))("%s: dice lo que el papel dice, y nada que no diga", (_id, c) => {
    const reading = readPaper(c.text, c.lang, now);
    const clauses = knownClauses(reading);
    const ids = clauses.map((x) => x.id);
    expect(reading.kind).toBe(c.kind);
    expect(ids).toEqual(expect.arrayContaining(c.says));
    expect(ids.filter((i) => c.never?.includes(i))).toEqual([]);
    expect(clauses.find((x) => x.id === "pay")?.amount ?? null).toBe(c.amount);
  });

  it("en el desalojo, se paga a quien alquila y puede acabar en el juzgado", () => {
    const clauses = read(PAPER_CASES[0]!.text);
    expect(clauses.find((c) => c.id === "pay")).toMatchObject({ amount: "$1,225.00", payee: "landlord" });
    expect(clauses.find((c) => c.id === "evictionCase")?.grave).toBe(true);
  });

  it("lo que el papel niega no se dice", () => {
    const bill = (l: string) => read(`Example Electric Company\nBill date January 2, 2027\nAmount due: $61.10\n${l}`).map((c) => c.id);
    expect(bill("Your service will be disconnected if you do not pay.")).toContain("shutoff");
    expect(bill("If you do not pay, your service may be shut off.")).toContain("shutoff");
    expect(bill("Your service will not be shut off.")).not.toContain("shutoff");
    expect(bill("We will never disconnect your service without notice.")).not.toContain("shutoff");
  });

  it("cada texto existe en los tres idiomas y habla de tú a quien lo lee", () => {
    for (const [lang, l] of Object.entries({ es, en, pt })) {
      const means = l.paper.means as unknown as Record<string, string | Record<string, string>>;
      const ids = [...new Set(PAPER_CASES.flatMap((c) => c.says))];
      for (const id of ids) expect(means[id], `${lang} ${id}`).toBeTruthy();
      const all = Object.values(means).flatMap((v) => (typeof v === "string" ? [v] : Object.values(v)));
      // El error de la pantalla: «quiere que te pagues». Quien lee paga a otro, nunca a sí mismo.
      for (const s of all) expect(s, `${lang}: ${s}`).not.toMatch(/\bte pagu?es?\b|\bpay you\b|\bte pague\b|\bpagar você\b/i);
      // Ni «usted» mezclado con «tú».
      if (lang === "es") for (const s of all) expect(s).not.toMatch(/\b(?:usted|su|sus)\b/i);
    }
  });
});
