/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** Papeles de mentira con la forma de los de verdad: lo que se saca y, sobre todo, lo que no se adivina. */
import { describe, expect, it } from "vitest";
import { actionDates, addDays, isPast, mainAmount, moneyValue, paperLang, readPaper, realDay, timeIn } from "./readPaper";

const NOW = new Date(2026, 11, 29, 10);
const read = (text: string, lang: "es" | "en" | "pt" = "es") => readPaper(text, lang, NOW);
const day = (y: number, m: number, d: number) => ({ y, m, d });

const BILL = `TUCSON ELECTRIC POWER
Account number 4418 220 1190
Statement date 12/18/2026 Due date 01/08/2027
Previous balance $96.40
Payment received -$96.40
New charges $142.75
AMOUNT DUE
$142.75
A late fee of $5.00 applies if payment is not received by the due date.
Please return this portion with your payment.
Questions? Call 1-800-555-0142`;

const EVICTION = `FIVE DAY NOTICE TO PAY OR QUIT
Date: December 27, 2026
To: Tenant, 114 E. Example St
You owe rent in the amount of $1,150.00 and late charges of $75.00.
You must pay the total of $1,225.00 within 5 days of
the date of this notice or vacate the property.
Landlord: Desert Rentals LLC (520) 555-0117`;

const CLINIC = `CLÍNICA SANTA ROSA
Fecha: 28 de diciembre de 2026
Estimado paciente:
Su cita con la Dra. Molina es el 12 de enero a las 10:30 a. m.
Debe traer su identificación y su tarjeta del seguro.
Si no puede asistir, llame al (555) 201 8890 con 24 horas de anticipación.`;

describe("una factura", () => {
  const r = read(BILL);
  it("sabe qué es, cuánto y para cuándo", () => {
    expect(r.kind).toBe("bill");
    expect(r.lang).toBe("en");
    expect(mainAmount(r)?.text).toBe("$142.75");
    expect(actionDates(r)[0]).toMatchObject({ role: "due", days: [day(2027, 1, 8)] });
  });
  it("el recargo es recargo, no lo que se debe", () => {
    expect(r.amounts.find((a) => a.value === 5)?.role).toBe("fee");
  });
  it("el número de cuenta no es un teléfono", () => {
    expect(r.phones.map((p) => p.text)).toEqual(["1-800-555-0142"]);
  });
  it("cada dato dice de qué línea sale", () => {
    expect(r.lines[actionDates(r)[0]!.line]).toContain("Due date");
    expect(r.lines[mainAmount(r)!.line]).toContain("142.75");
  });
});

describe("un aviso de desalojo", () => {
  const r = read(EVICTION);
  it("cuenta el plazo desde la fecha del papel y dice que lo contó", () => {
    expect(r.kind).toBe("eviction");
    expect(actionDates(r)[0]).toMatchObject({ role: "due", days: [day(2027, 1, 1)], within: { days: 5, business: false } });
  });
  it("con dos «debe», manda el total", () => {
    expect(mainAmount(r)?.text).toBe("$1,225.00");
  });
  it("copia la frase que pide algo, aunque esté partida en dos líneas", () => {
    expect(r.asks.some((a) => a.text.startsWith("You must pay the total") && a.text.endsWith("vacate the property."))).toBe(true);
  });
});

describe("una cita médica", () => {
  const r = read(CLINIC, "en");
  it("saca el día y la hora, y dice que el año lo puso NIDO", () => {
    expect(r.kind).toBe("medical");
    expect(r.lang).toBe("es");
    expect(actionDates(r)[0]).toMatchObject({ role: "appointment", days: [day(2027, 1, 12)], minutes: 630, yearGuessed: true });
  });
});

describe("lo que no está claro se dice", () => {
  it("03/04 puede ser marzo o abril: salen las dos", () => {
    const d = actionDates(read("Aviso de renovación\nDebe responder antes del 03/04/2027.\nSeguro Social. Beneficios."))[0]!;
    expect(d.days).toEqual([day(2027, 4, 3), day(2027, 3, 4)]);
  });
  it("si otra fecha del papel aclara el orden, sale una", () => {
    const d = actionDates(read("Fecha: 28/12/2026\nDebe responder antes del 03/04/2027 a esta oficina."))[0]!;
    expect(d.days).toEqual([day(2027, 4, 3)]);
  });
  it("días hábiles o sin fecha de la carta: no se calcula", () => {
    for (const text of ["December 20, 2026\nYou must respond within 10 business days of this letter.", "You must respond within 10 days of this letter or lose your benefits."]) {
      const d = actionDates(read(text))[0]!;
      expect(d.within?.days).toBe(10);
      expect(d.days).toEqual([]);
    }
  });
  it("la fecha de nacimiento no es una fecha del trámite", () => {
    const r = read("I-797C, Notice of Action\nNotice Date 12/20/2026\nDate of birth 04/11/1985\nYou must appear for biometrics\n01/14/2027 at 8:00 AM");
    expect(r.kind).toBe("immigration");
    expect(r.dates.flatMap((d) => d.days.map((x) => x.y))).not.toContain(1985);
    expect(actionDates(r)[0]).toMatchObject({ role: "appointment", days: [day(2027, 1, 14)], minutes: 480 });
  });
  it("dos totales igual de claros: ninguno es «el» importe", () => {
    expect(mainAmount(read("Total: $80.00 for January\nTotal: $95.00 for February"))).toBeNull();
  });
  it("sin señales suficientes no dice qué papel es", () => {
    expect(read("Vendo bicicleta en buen estado. Llamar por la tarde, preguntar por Luis.").kind).toBe("other");
  });
  it("con cuatro letras sueltas no se fía", () => {
    expect(read("l1 | . a\n~ xx").poor).toBe(true);
    expect(read("").poor).toBe(true);
    expect(read(BILL).poor).toBe(false);
  });
});

describe("piezas", () => {
  it("los importes con punto o con coma valen lo mismo", () => {
    expect(moneyValue("R$ 1.248,90")).toBe(1248.9);
    expect(moneyValue("$1,248.90")).toBe(1248.9);
    expect(moneyValue("$1,150")).toBe(1150);
  });
  it("una conta de luz en portugués", () => {
    const r = read("COMPANHIA DE ENERGIA\nData de emissão 02/12/2026\nVencimento 25/01/2027\nTotal a pagar R$ 1.248,90\nApós o vencimento será cobrada multa de R$ 24,98", "pt");
    expect(r.kind).toBe("bill");
    expect(mainAmount(r)?.text).toBe("R$ 1.248,90");
    expect(actionDates(r)[0]!.days).toEqual([day(2027, 1, 25)]);
  });
  it("no hay 31 de febrero, y el 29 depende del año", () => {
    expect(realDay(2027, 2, 31)).toBeNull();
    expect(realDay(2027, 2, 29)).toBeNull();
    expect(realDay(2028, 2, 29)).toEqual(day(2028, 2, 29));
  });
  it("sumar días cruza el año", () => {
    expect(addDays(day(2026, 12, 27), 5)).toEqual(day(2027, 1, 1));
  });
  it("las horas", () => {
    expect(timeIn("a las 10:30 a. m.")).toBe(630);
    expect(timeIn("at 12 PM")).toBe(720);
    expect(timeIn("às 14h30")).toBe(870);
    expect(timeIn("cuesta $9:50")).toBeNull();
  });
  it("con dos lecturas, pasó solo si pasaron las dos", () => {
    const base = { role: "due" as const, minutes: null, line: 0 };
    expect(isPast({ ...base, days: [day(2026, 1, 12), day(2026, 12, 1)] }, NOW)).toBe(true);
    expect(isPast({ ...base, days: [day(2026, 2, 1), day(2027, 1, 2)] }, NOW)).toBe(false);
    expect(isPast({ ...base, days: [day(2026, 12, 29)] }, NOW)).toBe(false);
  });
  it("el idioma sale del papel, y con poco texto, de la persona", () => {
    expect(paperLang(["You must pay the total of this bill before the due date"], "es")).toBe("en");
    expect(paperLang(["TOTAL 80"], "pt")).toBe("pt");
  });

  it("la hora partida a la línea de abajo sigue siendo la de la cita", () => {
    const r = readPaper("CLÍNICA SANTA ROSA\nSu cita con la Dra. Molina es el 12 de enero a las\n10:30 a. m.\nDebe traer su identificación.", "es", new Date(2026, 11, 29));
    expect(r.dates[0]).toMatchObject({ role: "appointment", minutes: 630 });
    // Lo de abajo es otra cosa: no se le pega.
    expect(readPaper("Appointment January 12, 2027\nOffice hours 8:00 am to 5:00 pm", "en", new Date(2026, 11, 29)).dates[0]!.minutes).toBeNull();
  });
});
