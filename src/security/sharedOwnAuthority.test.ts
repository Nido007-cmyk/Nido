/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
/**
 * Auditoría 2026-12-31: otra app no puede hacer que NIDO abra lo suyo. Android
 * acepta «0@team.nido.app.files» como el mismo proveedor, y comparar el principio
 * del texto lo dejaba pasar. La regla es de Kotlin: aquí se vigila que siga puesta.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const kt = readFileSync("modules/nido-launch/android/src/main/java/expo/modules/nidolaunch/SharedFiles.kt", "utf8");

it("la autoridad se compara sin el usuario que Android admite delante", () => {
  expect(kt).toContain("ownAuthority(uri.authority.orEmpty(), context.packageName)) continue");
  expect(kt).toMatch(/authority\.substringAfterLast\('@'\)\.trim\(\)\.startsWith\(own, ignoreCase = true\)/);
  expect(kt).not.toMatch(/uri\.authority[^\n]*startsWith/);
});
