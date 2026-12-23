/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

// El PR automático de avisos legales (#745) heredó una rama de pruebas entera
// porque el workflow corría en cualquier rama y crea la suya desde esa punta.
it("los avisos legales se regeneran solo desde main", () => {
  const yml = readFileSync(join(__dirname, "..", "..", ".github/workflows/third-party-notices.yml"), "utf8");
  const on = yml.slice(yml.indexOf("\non:"), yml.indexOf("\nconcurrency:"));
  expect(on).toMatch(/push:\n\s+branches: \[main\]\n/);
  expect(on).not.toMatch(/workflow_dispatch|pull_request/);
  expect(yml).toContain("github.ref == 'refs/heads/main'");
  expect(yml).toContain("git add src/legal/thirdPartyNotices.json THIRD_PARTY_NOTICES.md\n");
});
