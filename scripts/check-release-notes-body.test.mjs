/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { bodyProblems, composeBody } from "./lib/release-notes-body-lib.mjs";

const NOTES = `# NIDO v0 — Release Notes

> nota

## What is this?

Texto.

## Earlier releases (0.1.1 – 0.1.18)

### Per-version test notes

- **0.1.97 has not been tested on a physical phone yet.** Historia.

## Install and verify

1. <APK_BYTES> <APK_SHA256>

## Known limitations

- Una limitación.
`;
const CH = `# Changelog

## 0.1.200-alpha - 2026-12-20

- Algo nuevo.

## 0.1.199-alpha - 2026-12-19

- Algo viejo.
`;

describe("cuerpo compuesto de la release", () => {
  it("compone la sección de la versión y deja fuera el archivo de versiones antiguas", () => {
    const { body } = composeBody(NOTES, CH, "0.1.200-alpha");
    expect(body).toContain("## What changed in 0.1.200-alpha");
    expect(body).toContain("Algo nuevo.");
    expect(body).not.toContain("Algo viejo.");
    expect(bodyProblems(body)).toEqual([]);
  });
  it("sin sección en el CHANGELOG, error", () => {
    expect(composeBody(NOTES, CH, "0.1.201-alpha").error).toMatch(/no section/);
  });
  it("la frase prohibida en las limitaciones se detecta", () => {
    const notes = NOTES.replace("- Una limitación.", "- **0.1.200 has not been tested on a physical phone yet.**");
    const { body } = composeBody(notes, CH, "0.1.200-alpha");
    expect(bodyProblems(body).map((p) => p.kind)).toEqual(["forbidden"]);
  });
  it("un PENDING o PENDIENTE en el CHANGELOG o en las notas se detecta", () => {
    const { body } = composeBody(NOTES, CH.replace("Algo nuevo.", "Cifras: PENDING."), "0.1.200-alpha");
    expect(bodyProblems(body).map((p) => p.kind)).toEqual(["unfinished"]);
    const b2 = composeBody(NOTES.replace("- Una limitación.", "- huella PENDIENTE"), CH, "0.1.200-alpha").body;
    expect(bodyProblems(b2).map((p) => p.kind)).toEqual(["unfinished"]);
  });
  it("los marcadores <APK_…> de «Install and verify» no cuentan: los rellena el flujo", () => {
    const { body } = composeBody(NOTES, CH, "0.1.200-alpha");
    expect(body).toContain("<APK_SHA256>");
    expect(bodyProblems(body)).toEqual([]);
  });
});
