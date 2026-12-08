/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Censo de accesibilidad (revisión senior, 2026-12-08).
 *
 * Lee el JSX de todas las pantallas con el compilador de TypeScript y
 * exige lo que el informe de accesibilidad de la prueba previa al
 * lanzamiento de Google Play y Accessibility Scanner marcan:
 *  - todo Pressable/Touchable declara su rol (TalkBack dice «botón»,
 *    «casilla», «enlace»…);
 *  - un pulsable sin texto dentro (solo un icono) lleva etiqueta;
 *  - todo Switch lleva etiqueta, salvo que esté dentro de un pulsable
 *    que ya la lleva (entonces TalkBack lee el conjunto);
 *  - todo TextInput lleva etiqueta o placeholder;
 *  - un pulsable que se pinta distinto cuando está elegido declara
 *    accessibilityState (idea de la cola BOAR 2.2.0, píldoras que el
 *    lector no anunciaba; regla propia).
 * Un atributo esparcido ({...props}) cuenta como «lo decide quien
 * llama»: no se puede leer aquí.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "..", "..");
const PRESSABLES = new Set(["Pressable", "TouchableOpacity", "TouchableHighlight", "TouchableWithoutFeedback"]);

function sources(): string[] {
  const out: string[] = [path.join(ROOT, "App.tsx")];
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (p.endsWith(".tsx") && !p.includes(".test.")) out.push(p);
    }
  };
  walk(path.join(ROOT, "src"));
  return out;
}

interface Finding {
  where: string;
  what: string;
}

function census(): Finding[] {
  const findings: Finding[] = [];
  for (const file of sources()) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const rel = path.relative(ROOT, file);
    const opening = (n: ts.Node) =>
      ts.isJsxElement(n) ? n.openingElement : ts.isJsxSelfClosingElement(n) ? n : null;
    const attrsOf = (o: ts.JsxOpeningLikeElement) => {
      const names = new Set(
        o.attributes.properties.filter(ts.isJsxAttribute).map((a) => a.name.getText(sf)),
      );
      return { names, spread: o.attributes.properties.some(ts.isJsxSpreadAttribute) };
    };
    const hasTextChild = (el: ts.JsxElement): boolean => {
      let found = false;
      const v = (x: ts.Node) => {
        if (found) return;
        const o = opening(x);
        if (o && /Text$/.test(o.tagName.getText(sf))) found = true;
        else if (ts.isJsxText(x) && x.getText(sf).trim()) found = true;
        else ts.forEachChild(x, v);
      };
      el.children.forEach(v);
      return found;
    };
    const visit = (n: ts.Node, insideLabeledPressable: boolean) => {
      const o = opening(n);
      let labeledHere = insideLabeledPressable;
      if (o) {
        const tag = o.tagName.getText(sf);
        const { names, spread } = attrsOf(o);
        const line = sf.getLineAndCharacterOfPosition(o.getStart(sf)).line + 1;
        const where = `${rel}:${line}`;
        if (PRESSABLES.has(tag) && !spread) {
          if (!names.has("accessibilityRole") && !names.has("role")) findings.push({ where, what: `${tag} sin accessibilityRole` });
          const label = names.has("accessibilityLabel") || names.has("aria-label");
          const text = ts.isJsxElement(n) ? hasTextChild(n) : false;
          if (!label && !text) findings.push({ where, what: `${tag} sin texto ni accessibilityLabel` });
          if (label) labeledHere = true;
          // Un pulsable que se pinta distinto según esté elegido (idioma,
          // tema, valoración…) lo dice también al lector: sin
          // accessibilityState TalkBack no anuncia «seleccionado».
          const styleAttr = o.attributes.properties.find(
            (p): p is ts.JsxAttribute => ts.isJsxAttribute(p) && p.name.getText(sf) === "style"
          );
          const styleText = styleAttr ? styleAttr.getText(sf) : "";
          const selectionStyled =
            /\b(isSelected|selected|isActive|active|picked|checked)\b/.test(styleText) ||
            /\bfeedback\s*===/.test(styleText) ||
            /\b\w+Scope\s*===/.test(styleText);
          if (
            selectionStyled &&
            !names.has("accessibilityState") &&
            !names.has("aria-selected") &&
            !names.has("aria-checked")
          ) {
            findings.push({ where, what: `${tag} con estilo de elegido sin accessibilityState` });
          }
        }
        if (tag === "Switch" && !spread && !insideLabeledPressable && !names.has("accessibilityLabel")) {
          findings.push({ where, what: "Switch sin accessibilityLabel" });
        }
        if (tag === "TextInput" && !spread && !names.has("accessibilityLabel") && !names.has("placeholder")) {
          findings.push({ where, what: "TextInput sin accessibilityLabel ni placeholder" });
        }
      }
      ts.forEachChild(n, (c) => visit(c, labeledHere));
    };
    visit(sf, false);
  }
  return findings;
}

describe("censo de accesibilidad de la interfaz", () => {
  it("todos los pulsables, interruptores y campos se anuncian con rol y nombre", () => {
    const findings = census();
    expect(findings.map((f) => `${f.where} — ${f.what}`)).toEqual([]);
  });

  it("el censo ve las pantallas (no pasa en vacío)", () => {
    const files = sources();
    expect(files.length).toBeGreaterThan(50);
    const text = files.map((f) => fs.readFileSync(f, "utf8")).join("\n");
    expect((text.match(/<Pressable\b/g) ?? []).length).toBeGreaterThan(200);
  });
});
