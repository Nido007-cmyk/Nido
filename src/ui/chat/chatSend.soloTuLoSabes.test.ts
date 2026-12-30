/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/** «¿Cuál es mi color favorito?» sin habérselo contado: el turno lo contesta la memoria, salvo que haya documentos propios donde mirar. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const src = readFileSync(join(__dirname, "chatSend.ts"), "utf8");

describe("lo que solo la persona sabe", () => {
  it("va a la memoria solo si no hay un recuerdo que la cite ni documentos propios", () => {
    const hit = src.indexOf("memoryFullCoverageHit(query, snap)");
    const mine = src.indexOf("else if (snap && onlyYouKnow(query) && !(await hasOwnDocuments()))");
    expect(hit).toBeGreaterThan(0);
    expect(mine).toBeGreaterThan(hit);
    expect(src.slice(mine, mine + 600)).toContain('agentIntent = "recordar"');
  });
  it("si no se puede saber si hay documentos, el turno sigue su camino de siempre", () => {
    const at = src.indexOf("async function hasOwnDocuments()");
    expect(src.slice(at, at + 400)).toMatch(/catch \{\s*return true;/);
  });
});
