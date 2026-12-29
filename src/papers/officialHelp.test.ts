/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { officialHelp, scamLine } from "./officialHelp";
import { PAPER_CASES } from "./paperCases";
import { readPaper } from "./readPaper";

const now = new Date(2027, 0, 13);
const paper = (id: string) => readPaper(PAPER_CASES.find((c) => c.id === id)!.text, "es", now);
const ids = (id: string, country: string | null = "US") => officialHelp(paper(id), country).map((h) => h.id);

describe("ayuda oficial", () => {
  it("la de cada papel, y solo en su país", () => {
    expect(ids("desalojo-en")).toEqual(["goToCourt", "hud", "legalAid", "line211"]);
    expect(ids("irs-en")).toEqual(["cp14", "irs", "taxAdvocate"]);
    expect(ids("inmigracion-en")).toEqual(["eoir", "moved"]);
    expect(ids("deuda-en")).toEqual(["debtRights", "legalAid"]);
    expect(ids("deuda-en", "MX")).toEqual(["condusef"]);
    expect(ids("desalojo-es", "MX")).toEqual([]);
    expect(ids("desalojo-en", null)).toEqual([]);
  });

  it("cada ficha tiene texto en los tres idiomas, fuente y día", () => {
    for (const c of PAPER_CASES) for (const country of ["US", "MX", "ES"]) for (const h of officialHelp(readPaper(c.text, c.lang, now), country)) {
      for (const l of [es, en, pt]) expect((l.paper.help as Record<string, string>)[h.id]).toBeTruthy();
      expect(h.source).toMatch(/^[a-z0-9.]+\.[a-z]+/);
      expect(h.read).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  });

  it("estafa: un papel «oficial» que pide pagos raros, y ninguno de los normales", () => {
    const r = (t: string) => scamLine(readPaper(t, "en", now));
    expect(r("Internal Revenue Service\nYou owe taxes\nBuy gift cards and call us with the numbers")).toBe(2);
    expect(r("Policía Federal\nTiene una orden de arresto\nPague la multa en bitcoin hoy mismo")).toBe(2);
    expect(r("Internal Revenue Service\nWe will never ask you to pay with gift cards")).toBeNull();
    expect(r("Garden club\nBring a gift card for the raffle")).toBeNull();
    for (const c of PAPER_CASES) expect(scamLine(readPaper(c.text, c.lang, now)), c.id).toBeNull();
  });
});
