/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * B-20 (auditoría del 19 dic): el manifiesto de nido-geo llevaba
 * `package=`, que el plugin de Android 8 ya no lee (el nombre va en
 * `namespace` de build.gradle) y que avisa en cada compilación.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const DIR = "modules/nido-geo/android";

describe("nido-geo en Android", () => {
  it("el manifiesto no lleva package= y el nombre va en namespace", () => {
    const manifest = readFileSync(`${DIR}/src/main/AndroidManifest.xml`, "utf8").replace(/<!--[\s\S]*?-->/g, "");
    expect(manifest).toMatch(/<manifest\b/);
    expect(manifest).not.toMatch(/\bpackage\s*=/);
    expect(readFileSync(`${DIR}/build.gradle`, "utf8")).toMatch(/namespace\s+"expo\.modules\.nidogeo"/);
  });
});
