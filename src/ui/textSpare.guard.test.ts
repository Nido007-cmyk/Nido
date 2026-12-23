/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/// <reference types="node" />
/**
 * Un texto que mide lo que miden sus letras lleva un punto de sobra (`SPARE`).
 *
 * En una fila, o centrado, el ancho del texto es el suyo, redondeado a píxeles:
 * en pantallas de 1,75 o 2,6 píxeles por punto a veces queda uno corto, y la
 * última letra o la última palabra pasa a una línea que no se ve. En un Android
 * emulado a tamaño de teléfono «SOS» se leía «SO»; «How can I help today?», sin
 * «today?»; y «Offline · private», sin «private» (2026-12-23).
 *
 * El que solo puede encogerse (`flexShrink`) también se mide solo; el que crece
 * (`flex: 1`) o tiene un ancho puesto, no.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : f.endsWith(".tsx") && !f.includes(".test.") ? [p] : [];
  });

const parse = (path: string, text: string) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

/** Los estilos con nombre del fichero y de los `*.styles` que importa. */
function stylesOf(path: string, source: ts.SourceFile): Map<string, string> {
  const out = new Map<string, string>();
  const collect = (n: ts.Node): void => {
    if (ts.isPropertyAssignment(n) && ts.isIdentifier(n.name) && (ts.isObjectLiteralExpression(n.initializer) || ts.isPropertyAccessExpression(n.initializer))) out.set(n.name.text, n.initializer.getText());
    ts.forEachChild(n, collect);
  };
  collect(source);
  for (const m of source.text.matchAll(/from "(\.[^"]*[sS]tyles)"/g)) {
    const p = join(dirname(path), `${m[1]}.ts`);
    collect(parse(p, readFileSync(p, "utf8")));
  }
  return out;
}

const WIDE = /\bflex(?:Grow|Basis)?:|\bwidth:|alignSelf: "stretch"/;
const LOOSE = /"(?:center|flex-start|flex-end|baseline)"/.source;

/** ¿El ancho de un elemento lo pone su contenido? `chain`: los estilos de los que lo envuelven, y el suyo al final. */
export function hugs(chain: readonly string[]): boolean {
  const own = chain.at(-1)!;
  const parent = chain.at(-2);
  if (WIDE.test(own)) return false;
  if (new RegExp(`alignSelf: ${LOOSE}`).test(own)) return true;
  if (/position: "absolute"/.test(own) && !(/\bleft:/.test(own) && /\bright:/.test(own))) return true;
  if (parent === undefined) return false;
  // En una columna que estira mide lo que ella: hay que mirar más arriba.
  return /flexDirection: "row"/.test(parent) || new RegExp(`alignItems: ${LOOSE}`).test(parent) || hugs(chain.slice(0, -1));
}

/** Los textos de un fichero a los que se les puede perder la última letra. */
export function tight(path: string, text: string): string[] {
  const source = parse(path, text);
  const named = stylesOf(path, source);
  const styleOf = (el: ts.JsxOpeningElement): string => {
    const own = el.attributes.properties.find((p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText() === "style")?.initializer?.getText() ?? "";
    return [own, ...[...own.matchAll(/(?:tyles|\bs)\.(\w+)/g)].map((m) => named.get(m[1]) ?? "")].join(" ");
  };
  const out: string[] = [];
  const visit = (n: ts.Node, around: readonly ts.JsxOpeningElement[]): void => {
    if (ts.isJsxElement(n)) {
      const el = n.openingElement;
      const nested = around.length > 0 && /Text$/.test(around.at(-1)!.tagName.getText());
      if (el.tagName.getText() === "Text" && !nested && hugs([...around, el].map(styleOf))) {
        const spare = /\bSPARE\b|\bui\.(?:primary|secondary)ButtonText\b|padding(?:Right|Horizontal|End)?:/.test(styleOf(el));
        const clipped = /numberOfLines=\{1\}/.test(el.getText()) && /ellipsizeMode="clip"/.test(el.getText());
        if (!spare && !clipped) out.push(`${path}:${source.getLineAndCharacterOfPosition(el.getStart()).line + 1} ${el.getText().replace(/\s+/g, " ").slice(0, 90)}`);
      }
      n.children.forEach((c) => visit(c, [...around, el]));
      return;
    }
    ts.forEachChild(n, (c) => visit(c, around));
  };
  visit(source, []);
  return out;
}

describe("a ningún texto se le pierde la última letra", () => {
  it("todos los que miden lo que miden sus letras llevan su punto de sobra", () => {
    expect(files("src/ui").flatMap((f) => tight(f, readFileSync(f, "utf8")))).toEqual([]);
  });

  it("y el guardián sabe distinguirlos", () => {
    const page = (text: string, box: string, around = "gap: 4") =>
      `const styles = StyleSheet.create({ around: { ${around} }, box: { ${box} }, word: { ${text} } }); const A = () => <View style={styles.around}><View style={styles.box}><Text style={styles.word}>SOS</Text></View></View>;`;
    const lost = (...a: Parameters<typeof page>) => tight("a.tsx", page(...a)).length;
    expect(lost("color: c", 'flexDirection: "row"')).toBe(1);
    expect(lost("color: c", 'alignItems: "center"')).toBe(1);
    expect(lost("flexShrink: 1", 'flexDirection: "row"')).toBe(1);
    expect(lost('alignSelf: "center"', "gap: 4")).toBe(1);
    // Una burbuja o una etiqueta que mide lo que lleva dentro.
    expect(lost("color: c", 'alignSelf: "flex-start"')).toBe(1);
    expect(lost("color: c", "padding: 8", 'flexDirection: "row"')).toBe(1);
    // En una columna que estira, el ancho lo pone la columna.
    expect(lost("color: c", "gap: 4")).toBe(0);
    expect(lost("color: c", "flex: 1", 'flexDirection: "row"')).toBe(0);
    expect(lost("flex: 1", 'flexDirection: "row"')).toBe(0);
    expect(lost("color: c, ...SPARE", 'flexDirection: "row"')).toBe(0);
  });

  it("los botones compartidos y la burbuja de quien pregunta lo llevan", () => {
    const has = (path: string, rx: RegExp) => expect(readFileSync(path, "utf8"), path).toMatch(rx);
    has("src/ui/theme/surfaces.ts", /const buttonText: TextStyle = \{[^}]*\.\.\.SPARE/);
    has("src/ui/ChatScreen.styles.ts", /userText: \{[^}]*\.\.\.SPARE/);
  });
});
