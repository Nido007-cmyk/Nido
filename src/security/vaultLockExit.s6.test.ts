/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * S6 (auditoría de Claude, verificada por la casa 2026-12-19):
 * KEK perdida (E_NO_KEK) o sobre dañado (E_BLOB_CORRUPT) dejaban
 * la pantalla de bloqueo sin salida: unlockVault relanza esos
 * códigos cuando la bóveda está completa (sin DEK legada a la que
 * volver), y el catch de VaultLockScreen solo derivaba a
 * recuperación con E_KEY_INVALIDATED; los otros dos caían en el
 * error genérico cuyo único botón reintenta el mismo desbloqueo
 * imposible. La cura los deriva, como a E_KEY_INVALIDATED, a la
 * pantalla honesta de recuperación de pérdida de clave.
 *
 * App.tsx no se renderiza en esta batería (restricción conocida
 * de la casa): la derivación se fija por lectura de su código y
 * la letra por los tres locales.
 */

const ROOT = join(__dirname, "..", "..");
const appSrc = readFileSync(join(ROOT, "App.tsx"), "utf-8");

function vaultLockCatch(src: string): string {
  const start = src.indexOf("function VaultLockScreen(");
  const end = src.indexOf("useEffect(() => {", start);
  return src.slice(start, end);
}

describe("S6 · la pantalla de bloqueo tiene salida para E_NO_KEK y E_BLOB_CORRUPT", () => {
  it("ambos códigos derivan a onKeyLost con su propio texto, antes del else genérico", () => {
    const body = vaultLockCatch(appSrc);
    const noKek = body.indexOf('code === "E_NO_KEK"');
    const corrupt = body.indexOf('code === "E_BLOB_CORRUPT"');
    const exit = body.indexOf('onKeyLost(t("vault.keyUnusable"))');
    const generic = body.indexOf('setError(t("lockScreen.failed"))');
    expect(noKek, "E_NO_KEK se nombra en el catch").toBeGreaterThan(-1);
    expect(corrupt, "E_BLOB_CORRUPT se nombra en el catch").toBeGreaterThan(-1);
    expect(exit, "la salida es onKeyLost con vault.keyUnusable").toBeGreaterThan(-1);
    expect(generic, "el else genérico sigue existiendo para el resto").toBeGreaterThan(exit);
  });

  it("la salida onKeyLost de App lleva a la pantalla de recuperación (no es un callejón)", () => {
    expect(appSrc).toContain("setScreen(\"key-loss\")");
    expect(appSrc).toContain("<KeyLossRecoveryScreen");
  });

  it("E_KEY_INVALIDATED conserva su derivación y su texto propios", () => {
    const body = vaultLockCatch(appSrc);
    expect(body).toContain('code === "E_KEY_INVALIDATED") onKeyLost(t("vault.keyInvalidated"))');
  });

  it("vault.keyUnusable existe en los tres idiomas, con texto propio", () => {
    for (const lang of ["es", "en", "pt"]) {
      const loc = JSON.parse(readFileSync(join(ROOT, "src", "i18n", "locales", `${lang}.json`), "utf-8"));
      expect(typeof loc.vault.keyUnusable, `${lang}: la clave existe`).toBe("string");
      expect(loc.vault.keyUnusable.length).toBeGreaterThan(20);
      expect(loc.vault.keyUnusable).not.toBe(loc.vault.keyInvalidated);
    }
  });
});
