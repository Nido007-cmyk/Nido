/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * ESC-M2, segundo tiempo (porte de la cura ESC-P2 de PC): el
 * sondeo de 4 s de la conversación abierta re-asentaba el estado
 * entero en cada vuelta — array nuevo a setMessages y relayFlags
 * reparseando las banderas de cada mensaje — aunque la página no
 * hubiera cambiado. La guarda compara los ids de la página leída
 * con los de la asentada y sale sin tocar el estado si son los
 * mismos. La pantalla no se monta en vitest (patrón de la casa):
 * la guarda se fija por lectura de su código, en su orden.
 */

const src = readFileSync(join(__dirname, "NidoScreen.tsx"), "utf-8");
const start = src.indexOf("const loadConversation = useCallback(async (pkHex: string) => {");
const end = src.indexOf("/**", start);
const body = src.slice(start, end);

describe("ESC-M2 · guarda del sondeo de la conversación", () => {
  it("loadConversation se acota bien", () => {
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
  });

  it("la ref de la página asentada existe en el componente", () => {
    expect(src).toContain("const settledConvRef = useRef<{ pkHex: string; ids: string[] } | null>(null);");
  });

  it("la comparación de ids va ANTES de setMessages y de relayFlags, con salida temprana", () => {
    const compare = body.indexOf("settled.ids.every((id, i) => id === pageIds[i])");
    const earlyReturn = body.indexOf("return;", compare);
    const settle = body.indexOf("settledConvRef.current = { pkHex, ids: pageIds };");
    const setMsg = body.indexOf("setMessages(conv);");
    const relay = body.indexOf("relayFlags(");
    expect(compare, "se comparan los ids de la página").toBeGreaterThan(-1);
    expect(earlyReturn, "si son los mismos ids se sale sin tocar el estado").toBeGreaterThan(compare);
    expect(earlyReturn).toBeLessThan(setMsg);
    expect(settle, "si difieren, la ref se asienta antes de pintar").toBeGreaterThan(compare);
    expect(settle).toBeLessThan(setMsg);
    expect(relay, "relayFlags solo corre en el camino que pinta").toBeGreaterThan(setMsg);
  });

  it("la comparación exige mismo peer, misma longitud y mismo orden", () => {
    expect(body).toContain("settled.pkHex === pkHex");
    expect(body).toContain("settled.ids.length === pageIds.length");
  });
});
