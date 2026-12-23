/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MF2): runChatSend no se monta en vitest (pantalla
 * entera), así que la sonda es estructural, en el patrón de
 * chatScreenStopGuards.test.ts: el bloque final del envío vuelve el turno a
 * reposo en TODAS las salidas y dice el fallo en una burbuja.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { at } from "../../testing/at";

const src = readFileSync(join(__dirname, "chatSend.ts"), "utf8");
const start = src.indexOf("export async function runChatSend(");
const end = src.indexOf("\n}\n", start);
const body = src.slice(start, end);
const outerTail = body.slice(body.lastIndexOf("    } catch (e: any) {"));

describe("I-05 · las lecturas de la puerta se calculan una vez por turno", () => {
  it("isEmergencySituation(query) e isHealthQuestion(query) aparecen una sola vez en el envío: el cálculo del turno", () => {
    expect(body.split("isEmergencySituation(query)").length - 1).toBe(1);
    expect(body.split("isHealthQuestion(query)").length - 1).toBe(1);
    expect(body).toContain("const turnIsEmergency = isEmergencySituation(query);");
    expect(body).toContain("const turnIsHealth = isHealthQuestion(query);");
  });
});

describe("I-09 · si el guardado del turno falla, el borrador vuelve a la caja", () => {
  it("la persistencia va en un try cuyo catch devuelve el texto y relanza", () => {
    const persistAt = body.indexOf("await persistMessage(sessionId, \"user\", shownQuery, userMsg.id);");
    expect(persistAt).toBeGreaterThan(-1);
    const after = body.slice(persistAt, persistAt + 1400);
    expect(after).toContain("if (!override && boxBeforeSend.draft) leaveInBox(boxBeforeSend, updateInput, segmentsRef);");
    expect(after).toContain("throw e;");
    expect(at(after, "leaveInBox(boxBeforeSend")).toBeLessThan(at(after, "throw e;"));
  });

  it("IN-9: vuelve con sus tramos, guardados antes de vaciar la caja (lo pegado sigue cercado)", () => {
    const savedAt = body.indexOf("const boxBeforeSend = { draft: inputValueRef.current || input, segments: segmentsRef.current };");
    expect(savedAt).toBeGreaterThan(-1);
    expect(savedAt).toBeLessThan(body.indexOf("segmentsRef.current = [];"));
    expect(body).not.toContain("updateInput(input, \"typed\")");
  });
});

describe("I-14 · el envío usa la misma decisión de vacío que el botón", () => {
  it("el texto del turno pasa por isBlankMessageText antes de fijarse", () => {
    expect(body).toContain("isBlankMessageText(trimmedInput) ? \"\" : trimmedInput");
    expect(body).toContain("if (!query || generating || !ready) return;");
  });
});

describe("MF2 · el envío nunca deja el chat generando", () => {
  it("el último catch del envío pinta el error en una burbuja", () => {
    expect(outerTail).toContain("userFacingError(t, e, i18n.language)");
    expect(outerTail).toContain("failed: true");
  });

  it("el finally exterior repone el reposo antes de soltar el candado", () => {
    const fin = outerTail.slice(outerTail.indexOf("} finally {"));
    for (const call of ["setGeneratingNow(false)", "setStopping(false)", "setProcessing(null)"]) {
      expect(fin, call).toContain(call);
      expect(at(fin, call), call).toBeLessThan(at(fin, "sendGuardRef.current.release()"));
    }
  });
});
