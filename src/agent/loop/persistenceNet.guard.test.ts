/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Guarda de clase (auditoría de la casa sobre la 0.1.146, A-03): en las
 * vías deterministas del agente, toda escritura en la memoria cifrada
 * (saveReminder, saveFact, savePerson…) va dentro de un try o por
 * saveReminderSafely. La 0.1.146 tenía dos ramas sin red: un fallo de la
 * base salía del turno como excepción después de haber guardado parte
 * de lo pedido, y la persona veía un error y repetía (duplicando).
 *
 * El escáner usa el compilador de TypeScript: recorre el árbol del
 * fichero y, por cada `await` de una escritura de memoria, sube por sus
 * padres buscando el bloque `try` de una sentencia try. Un escáner de
 * texto se confundía con los literales de expresiones regulares.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const here = path.dirname(fileURLToPath(import.meta.url));
const FILES = ["agentLoop.ts"];
const WRITE_NAMES = new Set([
  "saveReminder",
  "saveFact",
  "savePerson",
  "saveNote",
  "updateReminder",
  "deleteReminder",
  "deleteFact",
  "deletePerson",
]);

function insideTryBlock(node: ts.Node): boolean {
  let child: ts.Node = node;
  let parent = node.parent;
  while (parent) {
    if (ts.isTryStatement(parent) && parent.tryBlock === child) return true;
    // Una función anidada corta la búsqueda: su try no protege al llamador.
    if (ts.isFunctionLike(parent)) return false;
    child = parent;
    parent = parent.parent;
  }
  return false;
}

function unprotectedWrites(src: string): string[] {
  const sf = ts.createSourceFile("f.ts", src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const found: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isAwaitExpression(node) && ts.isCallExpression(node.expression)) {
      const callee = node.expression.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : null;
      if (name && WRITE_NAMES.has(name) && !insideTryBlock(node)) {
        const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf));
        found.push(`línea ${line + 1}: ${name}`);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return found;
}

describe("las escrituras de memoria del agente llevan red (A-03)", () => {
  for (const f of FILES) {
    it(`${f}: ninguna escritura fuera de un try`, () => {
      const src = readFileSync(path.join(here, f), "utf8");
      expect(unprotectedWrites(src)).toEqual([]);
    });
  }

  it("el escáner caza una escritura sin red y deja pasar una con red", () => {
    expect(unprotectedWrites("async function f(){ const r = await saveReminder({}); }")).toEqual(["línea 1: saveReminder"]);
    expect(unprotectedWrites("async function f(){ try { await saveFact({}); } catch {} }")).toEqual([]);
    expect(unprotectedWrites("// await saveFact(x)\nconst s = \"await savePerson(\";")).toEqual([]);
  });
});
