/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que parte el renglón. El 2026-12-31 se pasaron doce papeles por el mismo
 * motor de fotos de NIDO: la fecha límite se perdía cuando caía entre dos líneas
 * o en una casilla con su rótulo encima.
 */
import { describe, expect, it } from "vitest";
import { knownClauses } from "./knownClauses";
import { actionDates, mainAmount, readPaper } from "./readPaper";

const NOW = new Date(2027, 0, 8, 9);
const read = (text: string, lang: "es" | "en" | "pt") => readPaper(text, lang, NOW);
const due = (text: string, lang: "es" | "en" | "pt") => actionDates(read(text, lang)).map((d) => ({ role: d.role, days: d.days, minutes: d.minutes }));
const day = (y: number, m: number, d: number) => ({ y, m, d });

describe("una fecha partida entre dos líneas", () => {
  it.each([
    ["es", "Debe enviar el formulario de renovación a más tardar el 10 de\nfebrero de 2027.", day(2027, 2, 10)],
    ["en", "You must return the signed form to this office by February\n10, 2027, to keep your benefits.", day(2027, 2, 10)],
    ["pt", "O senhor deve entregar os documentos até o dia 10 de\nfevereiro de 2027.", day(2027, 2, 10)],
    ["en", "Pay the amount shown on this notice no later than January 25,\n2027, to avoid more charges.", day(2027, 1, 25)],
  ] as const)("%s: %s", (lang, text, want) => {
    expect(due(text, lang)).toEqual([{ role: "due", days: [want], minutes: null }]);
  });
  it("la hora de abajo es la de la cita", () => {
    expect(due("Le confirmamos su cita con el Dr. Salas el martes 19 de enero de 2027 a\nlas 10:15 a. m. en el consultorio 7.", "es")).toEqual([{ role: "appointment", days: [day(2027, 1, 19)], minutes: 615 }]);
    expect(due("Su audiencia en el juzgado municipal será el día 19 de\nenero de 2027 a las 2:00 p. m. en la sala 4.", "es")).toEqual([{ role: "appointment", days: [day(2027, 1, 19)], minutes: 840 }]);
  });
  it("no junta lo que no va junto", () => {
    // Un número al final de una línea y otra fecha entera debajo.
    expect(read("Le escribimos desde el apartamento número 12\nMarzo 3, 2027", "es").dates.map((d) => d.days)).toEqual([[day(2027, 3, 3)]]);
    expect(read("Página 10\nfebrero", "es").dates).toEqual([]);
  });
});

describe("una casilla con el rótulo encima", () => {
  it("la fecha de pago, con otra casilla a su izquierda", () => {
    expect(due("Tucson, AZ 85719 $128.47\nDue date\nAccount number 4471 0092 3310 Jan 23, 2027\nStatement date Jan 02, 2027", "en")).toEqual([{ role: "due", days: [day(2027, 1, 23)], minutes: null }]);
  });
  it("la cita y su hora, cada una en su línea", () => {
    expect(due("APPLICATION SUPPORT CENTER DATE AND TIME OF APPOINTMENT\nUSCIS Tucson 02/02/2027\n1835 S. Alvernon Way 11:00 AM", "en")).toEqual([{ role: "appointment", days: [day(2027, 2, 2)], minutes: 660 }]);
  });
});

describe("recibos y avisos", () => {
  it("el recibo de la luz se reconoce por el consumo o el número de servicio", () => {
    expect(read("Energia do Vale S.A.\nMês de referência 12/2026\nVencimento 18/01/2027\nTotal a pagar R$ 187,34\nConsumo 214 kWh", "pt").kind).toBe("bill");
    expect(read("Comisión de Luz del Noroeste\nTOTAL A PAGAR $1,248\nNo. de servicio: 910 870 412 330\nFECHA LÍMITE DE PAGO 21 ENE 27", "es").kind).toBe("bill");
  });
  it("«RS 187,34» es dinero mal leído; «RS 122» es una carretera", () => {
    expect(mainAmount(read("Conta de energia\nTotal a pagar RS 187,34", "pt"))?.value).toBe(187.34);
    expect(read("Rodovia RS 122, km 14", "pt").amounts).toEqual([]);
  });
  it("mandar papeles y pedir una audiencia", () => {
    const r = read("Asistencia Nutricional (SNAP)\nDebe enviar el formulario de renovación y los comprobantes de ingresos.\nSi no está de acuerdo, tiene derecho a pedir una audiencia.", "es");
    expect(knownClauses(r).map((c) => c.id)).toEqual(["appeal", "sendPapers"]);
  });
});
