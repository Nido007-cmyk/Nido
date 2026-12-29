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

  // Textos inventados con la forma de los de verdad. El IRS acepta PayPal y Venmo con sus procesadores (irs.gov, 2026-12-29).
  it.each([
    ["es", "Hacienda\nFormas de pago: cheque, tarjeta de débito, PayPal o Venmo.\nDebe pagar antes del 15 de enero de 2027."],
    ["es", "Juzgado Municipal\nPuede pagar la multa por Zelle, en efectivo o por correo."],
    ["es", "Agencia Tributaria\nNo aceptamos tarjetas de regalo ni criptomonedas. Si se las piden, es una estafa."],
    ["es", "Seguro Social\nPuede pagar con Apple Pay en nuestra página."],
    ["en", "Internal Revenue Service\nWays to pay: Direct Pay from your bank account, debit card, or a digital wallet such as PayPal, Venmo or Apple Pay.\nYou must pay by January 15, 2027."],
    ["en", "Municipal Court\nYou must pay the fine by wire transfer, cashier's check or money order."],
    ["en", "Internal Revenue Service\nWe do not accept gift cards or cryptocurrency."],
    ["en", "Department of the Treasury\nBeware: scammers ask for gift cards and Zelle payments."],
    ["pt", "Receita Federal\nPague com boleto, cartão de débito ou transferência bancária até 15 de janeiro de 2027."],
    ["pt", "Tribunal de Justiça\nNunca pedimos pagamento com cartão presente ou criptomoedas."],
  ] as const)("una carta verdadera no da la alarma (%s): %s", (lang, text) => {
    expect(scamLine(readPaper(text, lang, now))).toBeNull();
  });

  it.each([
    ["es", "Policía Federal\nTiene una orden de arresto.\nDebe pagar hoy mismo por Zelle a este número.", 2],
    ["es", "Seguro Social\nSu número está suspendido.\nCompre tarjetas de regalo por 500 dólares y llame con los números.", 2],
    ["es", "Juzgado Federal\nSolo se acepta el pago por Western Union.", 1],
    ["en", "Internal Revenue Service\nYou will be arrested if you do not pay.\nYou must send the money immediately by wire transfer.", 2],
    ["en", "U.S. Immigration Office\nIf you do not pay in Bitcoin today you will be deported.", 1],
    ["en", "County Sheriff\nTo clear the warrant you can only pay through Cash App.", 1],
    ["pt", "Receita Federal\nSeu CPF será bloqueado.\nVocê deve pagar agora por transferência imediata.", 2],
    ["pt", "Polícia Federal\nCompre um cartão presente e mande o código.", 1],
  ] as const)("una falsa, sí (%s): %s", (lang, text, line) => {
    expect(scamLine(readPaper(text, lang, now))).toBe(line);
  });
});
