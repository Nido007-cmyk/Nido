// MIT License
// Copyright (c) 2026 NIDO contributors
// See LICENSE file for details.
//
// Una versión nueva de la criptografía no entra mezclada con otras ni sin
// compararse con el código nativo que llevan los teléfonos (#922).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

describe("criptografía en las dependencias", () => {
  it("el cruce con mlkem-native y mldsa-native corre cuando cambia el lockfile, en el PR y en main", () => {
    const on = read(".github/workflows/pqc.yml").split("\npermissions:")[0];
    expect(on.match(/paths: \[.*'package-lock\.json'.*\]/g)).toHaveLength(2);
  });
  it("Dependabot la propone en su propio PR", () => {
    const groups = read(".github/dependabot.yml").split("\n    groups:\n")[1];
    const [crypto, rest] = groups.split("      parches-y-menores:\n");
    const names = /patterns: (\[.*\])/.exec(crypto)[1];
    expect(rest).toContain(`exclude-patterns: ${names}`);
    const deps = Object.keys(JSON.parse(read("package.json")).dependencies).filter((d) => /^@noble\/|nacl/.test(d));
    expect(deps.length).toBeGreaterThan(0);
    for (const d of deps) expect(JSON.parse(names).some((p) => (p.endsWith("*") ? d.startsWith(p.slice(0, -1)) : d === p)), d).toBe(true);
  });
});
