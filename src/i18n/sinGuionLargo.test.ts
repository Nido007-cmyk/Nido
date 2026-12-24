/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Textos sin guion largo (2026-12-12): ningún texto de la app en español,
 * inglés o portugués lleva guion largo. Tampoco las respuestas fijas que
 * NIDO escribe sobre sí mismo, las etiquetas de fuentes de la
 * investigación, los avisos de tareas pendientes ni los textos de
 * respaldo de los errores de descarga y de la clave. La raya sola que
 * marca un dato vacío ("—") no es texto y queda fuera.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ts from "typescript";

const root = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

function strings(node: unknown, at = ""): Array<[string, string]> {
  if (typeof node === "string") return [[at, node]];
  if (Array.isArray(node)) return node.flatMap((v, i) => strings(v, `${at}[${i}]`));
  if (node && typeof node === "object") {
    return Object.entries(node as Record<string, unknown>).flatMap(([k, v]) => strings(v, at ? `${at}.${k}` : k));
  }
  return [];
}

describe("textos sin guion largo", () => {
  for (const lang of ["es", "en", "pt"]) {
    it(`ningún texto de ${lang} lleva guion largo`, () => {
      const bad = strings(JSON.parse(read(`src/i18n/locales/${lang}.json`))).filter(([, v]) => v.includes("—"));
      expect(bad.map(([k]) => k)).toEqual([]);
    });
  }

  it("las respuestas fijas y los textos de respaldo tampoco", () => {
    const files = [
      "src/rag/selfKnowledge.ts",
      "src/models/downloadErrors.ts",
      "src/constants/personalities.ts",
      "src/ui/theme/colors.ts",
      "src/ui/chat/chatScreenModel.ts",
    ];
    for (const f of files) {
      const code = read(f)
        .split("\n")
        .filter((l) => !/^\s*(\*|\/\/|\/\*)/.test(l) && !l.includes('"—"') && !l.includes(".replace(/["));
      expect(code.filter((l) => l.includes("—")), f).toEqual([]);
    }
    expect(read("src/services/orchestrator.ts")).toContain("[fuentes: ninguna; generada sin fuentes locales]");
    expect(read("src/agent/tools/handlers.ts")).toContain("Pendiente de tu aprobación: revísala con nido_review_tasks");
    // K-10: los documentos de diseño de la voz tampoco, título incluido.
    for (const doc of ["docs/KOKORO_DESIGN.md", "docs/HANDS_FREE_DESIGN.md"]) {
      expect(read(doc).split("\n").filter((l) => l.includes("—")), doc).toEqual([]);
    }
    expect(read("src/agent/loop/toolRouter.ts")).toContain("/Pendiente de tu aprobación: revísala con nido_review_tasks");
  });
});

/**
 * Auditoría de la casa sobre la 0.1.146 (D-05): la guarda de arriba
 * miraba cinco archivos y la casa encontró un guion largo visible en
 * EvaluationScreen.tsx. Ahora recorre TODO src con el árbol sintáctico:
 * cada cadena, plantilla y texto JSX. Fuera quedan, con su razón:
 * - la raya sola que marca un dato vacío («—» como valor, o como único
 *   hijo de un <Text>): no es texto;
 * - los mensajes solo para desarrollo (console.*, dlog, Error lanzado);
 * - el SQL (sus comentarios no se ven);
 * - las carpetas de evaluación, datos de prueba y herramientas de prueba;
 * - DASH_DATA_FORMAT: código que LEE el separador de los títulos de los
 *   packs («Guía — Apartado», scripts/build-knowledge-pack.mjs). Al
 *   pintarlo, ui/sourceTitle.ts lo cambia por « · ». define.ts lee las rayas
 *   de las fechas de Wikipedia, y essentialIds.ts escribe el origen con el
 *   mismo formato que los packs.
 */

const DASH_DATA_FORMAT = new Set(["src/rag/packSource.ts", "src/rag/grounding.ts", "src/rag/essentialIds.ts", "src/agent/instant/define.ts"]);

function srcFiles(dir: string): string[] {
  const out: string[] = [];
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) {
      if (!/^(eval|__fixtures__|testing|dev)$/.test(f)) out.push(...srcFiles(p));
    } else if (/\.tsx?$/.test(f) && !/\.test\.|\.d\.ts$/.test(f)) out.push(p);
  }
  return out;
}

export function visibleDashes(fileName: string, text: string): string[] {
  if (!text.includes("—")) return [];
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, fileName.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const devOnly = (n: ts.Node) => {
    for (let p = n.parent; p && !ts.isSourceFile(p); p = p.parent) {
      if (ts.isCallExpression(p) && /^(console\.\w+|dlog|log|logger\.\w+|debugLog|devLog|trace)$/.test(p.expression.getText(sf))) return true;
      if (ts.isNewExpression(p) && /(Error|Failure)$/.test(p.expression.getText(sf))) return true;
      if (ts.isThrowStatement(p)) return true;
      if (ts.isFunctionLike(p) || ts.isClassLike(p)) break;
    }
    return false;
  };
  const visit = (n: ts.Node) => {
    let s: string | null = null;
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) s = n.text;
    else if (ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) s = n.text;
    else if (ts.isJsxText(n)) s = n.text;
    if (s !== null && s.includes("—")) {
      const lone = ts.isJsxText(n)
        ? s.trim() === "—" && ts.isJsxElement(n.parent) && n.parent.children.filter((c) => !(ts.isJsxText(c) && c.containsOnlyTriviaWhiteSpaces)).length === 1
        : s === "—";
      const sql = /\b(CREATE (VIRTUAL )?TABLE|PRAGMA|SELECT|INSERT INTO)\b/.test(s);
      if (!lone && !sql && !devOnly(n)) {
        const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
        out.push(`${line + 1}: ${s.trim().slice(0, 60)}`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

describe("guion largo en todo src (D-05)", () => {
  it("ninguna cadena visible de src lleva guion largo", () => {
    const bad: string[] = [];
    for (const f of srcFiles(path.join(root, "src"))) {
      const rel = path.relative(root, f).split(path.sep).join("/");
      if (DASH_DATA_FORMAT.has(rel)) continue;
      for (const b of visibleDashes(f, fs.readFileSync(f, "utf-8"))) bad.push(`${rel}:${b}`);
    }
    expect(bad).toEqual([]);
  });

  it("la guarda ve el caso de la casa y respeta la raya de dato vacío", () => {
    const src = `const a = <Text>{x} — {y}</Text>; const b = <Text>—</Text>; const c = v ?? "—"; const d = "uno — dos"; console.warn("dev — ok"); const e = \`hola — \${n}\`;`;
    expect(visibleDashes("x.tsx", src).length).toBe(3);
  });
});
