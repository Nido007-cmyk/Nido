/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * dekKeyStringLifetime.test.ts — CPC-2 (auditoría completa 2026-12-06).
 *
 * El móvil no tiene el `db.key(Buffer)` de PC: expo-sqlite solo acepta SQL
 * en texto, así que la cadena del `PRAGMA key`/`PRAGMA rekey` existe en el
 * instante de ejecutarlo. La cura posible en esta plataforma es la vida
 * mínima de esa cadena, y esta batería la fija:
 *
 * 1. Ningún fichero del camino de apertura/migración/rotación/respaldo
 *    declara una variable de MÓDULO (columna 0) que retenga una clave:
 *    la DEK solo vive en locales de función que mueren al volver.
 * 2. La única excepción con nombre es `unlockedDekHex` de keyManager (la
 *    DEK desenvuelta de la bóveda de hardware, nivel A, diseño declarado):
 *    vive solo ahí, y los caminos de bloqueo/borrado la ponen a null.
 * 3. Censo cerrado de sitios que construyen el texto del PRAGMA con la
 *    clave interpolada: un sitio nuevo no puede aparecer en silencio.
 */
import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { isDatabaseKeyUnlocked, setUnlockedDatabaseKey } from "../privacy/keyManager";

const repoRoot = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(repoRoot, rel), "utf-8");

const OPEN_PATH_FILES = [
  "src/security/secureDatabase.ts",
  "src/security/keyRotation.ts",
  "src/security/backup.ts",
  "src/security/databaseManager.ts",
  "src/security/keyVault.ts",
  "src/rag/db.ts",
];

/** Declaraciones de módulo (columna 0) cuyo nombre sugiere material de clave. */
function moduleLevelKeyHolders(src: string): string[] {
  return src
    .split("\n")
    .filter((l) => /^(let|var|const)\s+\w*(dek|keyhex|currentkey|backupkey)\w*\s*[:=]/i.test(l));
}

describe("CPC-2: vida mínima de la cadena con la DEK", () => {
  it("ningún fichero del camino de apertura retiene la clave en una variable de módulo", () => {
    for (const rel of OPEN_PATH_FILES) {
      expect(moduleLevelKeyHolders(read(rel)), rel).toEqual([]);
    }
  });

  it("las únicas retenciones de módulo están en keyManager, y ambas se sueltan solas o al bloquear", () => {
    const km = read("src/privacy/keyManager.ts");
    expect(moduleLevelKeyHolders(km)).toEqual([
      "let unlockedDekHex: string | null = null;",
      "let dekInFlight: Promise<string | null> | null = null;",
    ]);
    // dekInFlight es la resolución en curso de getDatabaseKeyHex: se
    // auto-limpia en su finally al asentarse, no sobrevive a la apertura.
    expect(km).toContain("dekInFlight = resolveDatabaseKeyHex(backend).finally(() => {");
    expect(km).toContain("dekInFlight = null;");
    // deleteDatabaseKey la pone a null; la bóveda la suelta al bloquear.
    const del = km.slice(km.indexOf("export async function deleteDatabaseKey"));
    expect(del.slice(0, 600)).toContain("unlockedDekHex = null;");
    expect(read("src/security/keyVault.ts")).toContain("setUnlockedDatabaseKey(null)");
  });

  it("la caché de la bóveda se puede soltar de verdad (null → no desbloqueada)", () => {
    setUnlockedDatabaseKey("ab".repeat(32));
    expect(isDatabaseKeyUnlocked()).toBe(true);
    setUnlockedDatabaseKey(null);
    expect(isDatabaseKeyUnlocked()).toBe(false);
  });

  it("censo cerrado de sitios que interpolan la clave en un PRAGMA", () => {
    const found: Record<string, number> = {};
    const walk = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.(ts|tsx)$/.test(e.name)) {
          // Auditoría 0.1.138 (H-07): el censo contaba un comentario
          // (la cabecera de secureDatabase.ts) y no veía el ATTACH con
          // clave, cuyo alias va interpolado (`AS ${SQLCIPHER_EXPORT_ALIAS}
          // KEY "x'…`). Ahora se quitan los comentarios y se cuenta toda
          // cadena SQL que ponga una clave cruda: PRAGMA key, PRAGMA rekey
          // y cualquier `KEY "x'` (ATTACH).
          const code = fs
            .readFileSync(p, "utf-8")
            .split("\n")
            .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l))
            .join("\n");
          const n = (code.match(/(?:PRAGMA (?:re)?key = |\bKEY )"x'/gi) ?? []).length;
          if (n > 0) found[path.relative(repoRoot, p)] = n;
        }
      }
    };
    walk(path.join(repoRoot, "src"));
    expect(found).toEqual({
      "src/privacy/keyManager.ts": 1, // applyDatabaseKey: punto de uso al abrir
      "src/security/secureDatabase.ts": 2, // buildKeyPragmaSql + buildAttachEncryptedSql
      "src/security/keyRotation.ts": 3, // rekey, reversión y convergencia del recovery
      "src/security/backup.ts": 1, // rekey de la copia al restaurar con otra clave
    });
  });
});
