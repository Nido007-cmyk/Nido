/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// S5 (barrera): la puerta de rekey de secureDatabase y su cableado.
// La puerta real se ejercita aquí; el comportamiento de la rotación
// con la puerta (una apertura espera detrás del recifrado) vive en
// keyRotation.multidb.test.ts, y el cableado de los gestores se
// fija con sondas de contenido, como hace databaseManager.test.ts
// con getWipeGate().

import { describe, it, expect, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beginRekeyGate, endRekeyGate, getRekeyGate } from "./secureDatabase";
import { at } from "../testing/at";

afterEach(() => {
  endRekeyGate();
});

describe("puerta de rekey (secureDatabase)", () => {
  it("sin rotación no hay puerta: getRekeyGate() es null", () => {
    expect(getRekeyGate()).toBeNull();
  });

  it("begin instala una promesa pendiente y end la resuelve y la retira", async () => {
    beginRekeyGate();
    const gate = getRekeyGate();
    expect(gate).not.toBeNull();
    let settled = false;
    void gate!.then(() => { settled = true; });
    await new Promise((r) => setTimeout(r, 5));
    expect(settled).toBe(false);
    endRekeyGate();
    await gate;
    expect(settled).toBe(true);
    expect(getRekeyGate()).toBeNull();
  });

  it("un segundo begin no sustituye la puerta vigente (manda la rotación exterior)", () => {
    beginRekeyGate();
    const first = getRekeyGate();
    beginRekeyGate();
    expect(getRekeyGate()).toBe(first);
  });

  it("end sin begin es un no-op seguro", () => {
    expect(() => endRekeyGate()).not.toThrow();
    expect(getRekeyGate()).toBeNull();
  });
});

describe("cableado de la barrera de rekey (sondas)", () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), "utf8");

  it("databaseManager consulta getRekeyGate() en la apertura y en la cola de escritura", () => {
    const content = read("./databaseManager.ts");
    expect(content).toContain("getRekeyGate()");
    expect(content.match(/getRekeyGate\(\)/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("rag/db consulta getRekeyGate() en la apertura y en la cola de escritura", () => {
    const content = read("../rag/db.ts");
    expect(content).toContain("getRekeyGate()");
    expect(content.match(/getRekeyGate\(\)/g)!.length).toBeGreaterThanOrEqual(2);
  });

  it("keyRotation sube la puerta antes de cerrar las vivas y la baja en el finally", () => {
    const content = read("./keyRotation.ts");
    expect(content).toContain("beginRekeyGate()");
    expect(content).toContain("endRekeyGate()");
    expect(at(content, "beginRekeyGate()")).toBeLessThan(at(content, "await closeLiveDatabases();"));
    expect(at(content, "endRekeyGate()")).toBeLessThan(at(content, "await reopenLiveDatabases()"));
  });
});
