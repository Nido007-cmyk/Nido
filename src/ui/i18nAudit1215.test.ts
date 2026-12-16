/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría profesional 2026-12-15, idiomas del móvil (MA8, MA13, MA14,
 * PA17, PA18). Cada bloque falla con el código de antes.
 */
import { describe, expect, it } from "vitest";
import ts from "typescript";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { formatBytes, formatDurationMs, formatGiB } from "../utils/safeFormat";
import { fmtTime } from "./nido/nidoScreenModel";
import { DownloadFailure } from "../models/downloadErrors";

const SRC = join(__dirname, "..");

function files(dir: string, out: string[] = []): string[] {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) files(p, out);
    else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) out.push(p);
  }
  return out;
}

function lookup(dict: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
}

describe("MA8: ningún texto se queda en el idioma de antes", () => {
  it("todo hook que traduce con t lo lleva en sus dependencias (o usa la ref)", () => {
    const offenders: string[] = [];
    for (const f of files(SRC)) {
      const text = readFileSync(f, "utf8");
      if (!text.includes("useTranslation(")) continue;
      const sf = ts.createSourceFile(f, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
      const usesT = (n: ts.Node): boolean => {
        let u = false;
        const v = (x: ts.Node) => {
          if (ts.isCallExpression(x) && ts.isIdentifier(x.expression) && x.expression.text === "t") u = true;
          ts.forEachChild(x, v);
        };
        v(n);
        return u;
      };
      const visit = (n: ts.Node) => {
        if (
          ts.isCallExpression(n) &&
          ts.isIdentifier(n.expression) &&
          ["useCallback", "useEffect", "useMemo", "useLayoutEffect"].includes(n.expression.text) &&
          n.arguments.length === 2 &&
          ts.isArrayLiteralExpression(n.arguments[1])
        ) {
          const deps = n.arguments[1].elements.map((e) => e.getText());
          if (!deps.includes("t") && usesT(n.arguments[0])) {
            const { line } = sf.getLineAndCharacterOfPosition(n.getStart());
            offenders.push(`${relative(SRC, f)}:${line + 1}`);
          }
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(offenders).toEqual([]);
  });
});

describe("MA13: números, tamaños y horas en el formato de cada idioma", () => {
  it("las pantallas no formatean con toFixed (punto fijo)", () => {
    const offenders = files(join(SRC, "ui")).filter((f) => /\.toFixed\(/.test(readFileSync(f, "utf8")));
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
  });

  it("una sola unidad para la misma cuenta: base 1024 con KiB, MiB y GiB", () => {
    const offenders = files(join(SRC, "ui")).filter((f) =>
      /\(1024 \* 1024(?: \* 1024)?\)\)[^\n]*\b(?:GB|MB)\b/.test(readFileSync(f, "utf8")),
    );
    expect(offenders.map((f) => relative(SRC, f))).toEqual([]);
    expect(formatBytes(396705472, "en")).toBe("378 MiB");
    expect(formatBytes(1.5 * 1024 ** 3, "es")).toBe("1,5 GiB");
    expect(formatBytes(1.5 * 1024 ** 3, "en")).toBe("1.5 GiB");
    expect(formatGiB(8 * 1024 ** 3 - 1, "pt", 2)).toBe("8 GiB");
    expect(formatBytes(12.5 * 1024 ** 2, "pt")).toBe("12,5 MiB");
  });

  it("duraciones con la coma del idioma", () => {
    expect(formatDurationMs(850, "es")).toBe("850 ms");
    expect(formatDurationMs(1250, "es", 2)).toBe("1,25 s");
    expect(formatDurationMs(1250, "en", 2)).toBe("1.25 s");
  });

  it("la hora de un mensaje NIDO sale en 12 h en inglés", () => {
    const ts0 = new Date(2026, 11, 15, 14, 5).getTime();
    expect(fmtTime(ts0, "en")).toBe("2:05 PM");
    expect(fmtTime(ts0, "es")).toBe("14:05");
  });

  it("sin dato de espacio libre la descarga no dice «unknown»", () => {
    const f = new DownloadFailure({
      code: "insufficientStorage",
      kind: "resource",
      canResume: false,
      assetId: "a",
      bytesReceived: 0,
      bytesExpected: 2 * 1024 ** 3,
      extraVars: { neededBytes: 2 * 1024 ** 3 },
    });
    expect(f.messageKey()).toBe("downloadErrors.insufficientStorageUnknownFree");
    expect(f.messageVars("es").needed).toBe("2 GiB");
    for (const dict of [en, es, pt]) expect(typeof lookup(dict, f.messageKey())).toBe("string");
    const src = readFileSync(join(SRC, "models", "ModelManager.ts"), "utf8");
    expect(src).not.toContain('"unknown"');
  });
});

describe("MA14: plurales de verdad", () => {
  const KEYS = [
    "agentConfirm.pairAmbiguousAsk",
    "nido.relay.usage",
    "personalDocumentsManager.removeConfirmMessage",
    "catalogItemCard.measuredBasis",
  ];
  it.each(KEYS)("%s tiene forma de uno y de varios en los tres idiomas", (k) => {
    for (const dict of [en, es, pt]) {
      expect(typeof lookup(dict, `${k}_one`)).toBe("string");
      expect(typeof lookup(dict, `${k}_other`)).toBe("string");
      expect(lookup(dict, k)).toBeUndefined();
    }
  });
  it("ningún texto dice «(s)» para hacer de plural", () => {
    for (const dict of [en, es, pt]) expect(JSON.stringify(dict)).not.toMatch(/\((?:s|es|as)\)/);
  });
  it("el emparejamiento ambiguo pasa la cuenta como número (si no, no hay plural)", () => {
    const src = readFileSync(join(SRC, "agent", "tools", "handlers.ts"), "utf8");
    expect(src).not.toMatch(/count: String\((?:collision|e\.candidates)\.length\)/);
  });
});

describe("PA17 y PA18: palabras de la app", () => {
  it("portugués: «emparelhar» siempre, no «parear»", () => {
    expect(JSON.stringify(pt)).not.toMatch(/\b[Pp]are(?:ar|ad[oa]s?|amentos?|ie|ia)\b/);
  });
  it("nadie lee «system prompt»: se dice instrucciones", () => {
    for (const dict of [en, es, pt]) expect(JSON.stringify(dict)).not.toMatch(/system prompt|prompt de sistema/i);
  });
});
