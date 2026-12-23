/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Guarda de la zona táctil (auditoría de la casa sobre la 0.1.146, D-01).
 *
 * La app promete en público controles de al menos 48. La casa encontró
 * siete de 44 (Emergencia, RCP, «ir al final») y emergenciaKit.test.ts
 * solo miraba un archivo. Esta guarda recorre TODO src/ui con el árbol
 * sintáctico de TypeScript: cada Pressable/Touchable*, y cada TextInput,
 * con un estilo de alto o ancho fijo debe medir 48 o más, contando su
 * hitSlop. Las constantes de toque (TOUCH, MIN_TOUCH) valen 48 y se
 * resuelven las sumas y restas simples. Un hitSlop que no se puede
 * evaluar (calculado en tiempo de ejecución) se acepta: alguien lo
 * calculó a propósito.
 */
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const UI = join(__dirname);
const MIN = 48;
const CONSTS: Record<string, number> = { TOUCH: 48, MIN_TOUCH: 48 };
const TARGETS = new Set(["Pressable", "RNPressable", "TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback", "TextInput", "PrivateTextInput"]);
const DIMS = ["height", "minHeight", "width", "minWidth"] as const;
type Dims = Partial<Record<(typeof DIMS)[number], number>>;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) out.push(p);
  }
  return out;
}

function num(e: ts.Expression | undefined, sf: ts.SourceFile): number | null {
  if (!e) return null;
  if (ts.isNumericLiteral(e)) return Number(e.text);
  if (ts.isParenthesizedExpression(e)) return num(e.expression, sf);
  if (ts.isIdentifier(e) && e.text in CONSTS) return CONSTS[e.text];
  if (ts.isBinaryExpression(e)) {
    const l = num(e.left, sf);
    const r = num(e.right, sf);
    if (l === null || r === null) return null;
    if (e.operatorToken.kind === ts.SyntaxKind.PlusToken) return l + r;
    if (e.operatorToken.kind === ts.SyntaxKind.MinusToken) return l - r;
    if (e.operatorToken.kind === ts.SyntaxKind.SlashToken) return l / r;
    if (e.operatorToken.kind === ts.SyntaxKind.AsteriskToken) return l * r;
  }
  return null;
}

function dimsOf(obj: ts.ObjectLiteralExpression, sf: ts.SourceFile): Dims {
  const d: Dims = {};
  for (const p of obj.properties) {
    if (!ts.isPropertyAssignment(p)) continue;
    const k = p.name.getText(sf) as (typeof DIMS)[number];
    if (!DIMS.includes(k)) continue;
    const v = num(p.initializer, sf);
    if (v !== null) d[k] = v;
  }
  return d;
}

/** Los problemas de un archivo: «línea: alto/ancho + hitSlop < 48». */
export function scanTouchTargets(fileName: string, text: string): string[] {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const defs = new Map<string, Dims>();
  const collectDefs = (n: ts.Node) => {
    if (ts.isPropertyAssignment(n) && ts.isObjectLiteralExpression(n.initializer)) {
      const name = n.name.getText(sf);
      defs.set(name, { ...(defs.get(name) ?? {}), ...dimsOf(n.initializer, sf) });
    }
    ts.forEachChild(n, collectDefs);
  };
  collectDefs(sf);
  const problems: string[] = [];
  const visit = (n: ts.Node) => {
    if ((ts.isJsxOpeningElement(n) || ts.isJsxSelfClosingElement(n)) && TARGETS.has(n.tagName.getText(sf))) {
      const attr = (k: string) =>
        n.attributes.properties.find((a): a is ts.JsxAttribute => ts.isJsxAttribute(a) && a.name.getText(sf) === k);
      const dims: Dims = {};
      const collect = (e: ts.Expression | undefined) => {
        if (!e) return;
        if (ts.isPropertyAccessExpression(e)) Object.assign(dims, defs.get(e.name.getText(sf)) ?? {});
        else if (ts.isArrayLiteralExpression(e)) e.elements.forEach((x) => collect(x as ts.Expression));
        else if (ts.isObjectLiteralExpression(e)) Object.assign(dims, dimsOf(e, sf));
        else if (ts.isBinaryExpression(e)) {
          collect(e.left);
          collect(e.right);
        } else if (ts.isConditionalExpression(e)) {
          collect(e.whenTrue);
          collect(e.whenFalse);
        } else if (ts.isParenthesizedExpression(e)) collect(e.expression);
      };
      const st = attr("style")?.initializer;
      if (st && ts.isJsxExpression(st)) collect(st.expression);
      let slopV = 0;
      let slopH = 0;
      let unknown = false;
      const hs = attr("hitSlop")?.initializer;
      if (hs && ts.isJsxExpression(hs) && hs.expression) {
        const e = hs.expression;
        const n1 = num(e, sf);
        if (n1 !== null) slopV = slopH = 2 * n1;
        else if (ts.isObjectLiteralExpression(e)) {
          const side = (k: string) => {
            const p = e.properties.find((q) => ts.isPropertyAssignment(q) && q.name.getText(sf) === k) as ts.PropertyAssignment | undefined;
            if (!p) return 0;
            const v = num(p.initializer, sf);
            if (v === null) unknown = true;
            return v ?? 0;
          };
          slopV = side("top") + side("bottom");
          slopH = side("left") + side("right");
        } else unknown = true;
      }
      if (!unknown) {
        const h = dims.height ?? dims.minHeight;
        const w = dims.width;
        const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
        if (h !== undefined && h + slopV < MIN) problems.push(`${line + 1}: alto ${h} + hitSlop ${slopV} < ${MIN}`);
        if (w !== undefined && w + slopH < MIN) problems.push(`${line + 1}: ancho ${w} + hitSlop ${slopH} < ${MIN}`);
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return problems;
}

describe("zona táctil de 48 en toda la interfaz (D-01)", () => {
  it("ningún control de src/ui mide menos de 48, contando su hitSlop", () => {
    const all: string[] = [];
    for (const f of files(UI)) {
      for (const p of scanTouchTargets(f, readFileSync(f, "utf8"))) all.push(`${relative(UI, f)}:${p}`);
    }
    expect(all).toEqual([]);
  });

  it("la guarda detecta los casos que encontró la casa", () => {
    const src = `
      const s = StyleSheet.create({ a: { minHeight: 44 }, b: { width: 44, height: 44 }, c: { height: 32 }, d: { minHeight: TOUCH - 4 } });
      const x = <>
        <Pressable style={s.a} />
        <Pressable style={[s.b, { opacity: 1 }]} />
        <Pressable style={s.c} hitSlop={6} />
        <Pressable style={s.d} />
        <TextInput style={s.a} />
      </>;`;
    const p = scanTouchTargets("x.tsx", src);
    expect(p.length).toBe(6);
  });

  it("con el hitSlop justo, o con 48, pasa", () => {
    const src = `
      const s = StyleSheet.create({ a: { minHeight: 44 }, c: { height: 32 }, e: { minHeight: MIN_TOUCH } });
      const x = <>
        <Pressable style={s.a} hitSlop={2} />
        <Pressable style={s.c} hitSlop={{ top: 8, bottom: 8 }} />
        <Pressable style={s.e} />
        <Pressable style={s.a} hitSlop={slopFor(s.a)} />
      </>;`;
    expect(scanTouchTargets("y.tsx", src)).toEqual([]);
  });
});
