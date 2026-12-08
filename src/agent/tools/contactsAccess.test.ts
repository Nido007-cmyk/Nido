/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Guarda del asentamiento de contactos (cierre Play, tanda 2, 2026-12-07).
 *
 * READ_CONTACTS se conserva SOLO para la búsqueda conversacional por
 * nombre del asistente: el único lector de la agenda del teléfono es
 * `searchPhoneContacts` (handlers.ts), consumido por la herramienta
 * find_contact y por el pre-router determinista de contactos de
 * ChatScreen. El selector de contactos del sistema (elección visual de
 * un solo contacto) no puede servir una búsqueda por nombre pedida por
 * voz o texto, y ningún otro flujo de la app lee la agenda (el
 * emparejamiento NIDO va por código QR).
 *
 * Esta guarda fija ese hecho en CI: si cualquier otro fichero de src/
 * importa expo-contacts, el acceso amplio deja de ser el asentado y la
 * justificación del censo de permisos (scripts/permissions-census.json)
 * queda falsa. Quien añada un segundo lector tiene que reabrir la
 * decisión, no colarla.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = join(__dirname, "..", "..");

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      walk(p, out);
    } else if (
      (p.endsWith(".ts") || p.endsWith(".tsx")) &&
      !p.includes(".test.") &&
      !p.endsWith("vitest.setup.mts")
    ) {
      out.push(p);
    }
  }
  return out;
}

describe("acceso a la agenda: un solo lector asentado", () => {
  it("expo-contacts solo se importa desde handlers.ts en todo src/", () => {
    const files = walk(SRC_ROOT, []);
    // Solo importaciones reales (estáticas o dinámicas): una mención en un
    // comentario no lee la agenda.
    const importRe = /(?:from\s+["']expo-contacts["']|import\s*\(\s*["']expo-contacts["']|require\s*\(\s*["']expo-contacts["'])/;
    const consumers = files
      .filter((f) => importRe.test(readFileSync(f, "utf8")))
      .map((f) => relative(SRC_ROOT, f).split("\\").join("/"));
    expect(consumers).toEqual(["agent/tools/handlers.ts"]);
  });

  it("el censo de permisos asienta READ_CONTACTS con este único lector", () => {
    const census = JSON.parse(
      readFileSync(join(SRC_ROOT, "..", "scripts", "permissions-census.json"), "utf8"),
    ) as { permissions: Array<{ name: string; source: string }> };
    const entry = census.permissions.find(
      (p) => p.name === "android.permission.READ_CONTACTS",
    );
    expect(entry).toBeTruthy();
    expect(entry!.source).toContain("handlers.ts");
  });
});
