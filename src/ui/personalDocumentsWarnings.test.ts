/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.131 · revisión a fondo, inventario de
 * errores conocidos: la razón «unsupported» no estaba en
 * WARNING_REASON_ORDER y su aviso nunca se enseñaba en la tarjeta
 * de documentos (hallazgo asentado con medición en el cierre del
 * lote 0.1.129, fuera de su alcance entonces; la puerta dura del
 * dueño de este lote, «no publicar con errores que ya conocemos»,
 * lo trae dentro).
 *
 * Medido sobre el candidato: el importador SÍ produce avisos con
 * esa razón (documentImporter.ts, el despacho del ZIP) y la
 * pantalla SÍ tiene su cadena y su rama en warningLine, pero
 * groupWarnings itera solo sobre WARNING_REASON_ORDER: sin la
 * razón en la lista, el grupo nunca se forma y el aviso se pierde
 * en silencio (la persona no sabe que su fichero no entró).
 *
 * La fijación es de completitud, no del caso suelto: TODA razón
 * del tipo ImportWarningReason ha de estar en el orden de la
 * tarjeta, hoy y cuando el tipo crezca.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const importer = readFileSync(join(__dirname, "../services/documentImporter.ts"), "utf8");
const manager = readFileSync(join(__dirname, "PersonalDocumentsManager.tsx"), "utf8");

function unionMembers(source: string): string[] {
  const start = source.indexOf("export type ImportWarningReason =");
  expect(start).toBeGreaterThan(-1);
  // Ventana fija: los comentarios del tipo traen «;» propios, así
  // que el bloque no se corta por el primer punto y coma. En la
  // ventana solo los miembros del tipo van entre comillas dobles.
  const block = source.slice(start, start + 1400);
  return [...block.matchAll(/"([a-zA-Z]+)"/g)].map((m) => m[1]);
}

function orderMembers(source: string): string[] {
  const start = source.indexOf("const WARNING_REASON_ORDER");
  expect(start).toBeGreaterThan(-1);
  const end = source.indexOf("];", start);
  const block = source.slice(start, end);
  return [...block.matchAll(/"([a-zA-Z]+)"/g)].map((m) => m[1]);
}

describe("lote 0.1.131 · toda razón de aviso se enseña en la tarjeta", () => {
  it("el orden de la tarjeta cubre el tipo entero, incluida «unsupported»", () => {
    const reasons = unionMembers(importer);
    const order = orderMembers(manager);
    expect(reasons.length).toBeGreaterThanOrEqual(8);
    expect(reasons).toContain("unsupported");
    for (const reason of reasons) {
      expect(order, `la razón «${reason}» falta en WARNING_REASON_ORDER`).toContain(reason);
    }
    expect(order.length).toBe(reasons.length);
  });

  it("la línea del grupo tiene su rama y su cadena para «unsupported»", () => {
    expect(manager).toContain('case "unsupported":');
    expect(manager).toContain('t("personalDocumentsManager.warningUnsupported"');
  });
});
