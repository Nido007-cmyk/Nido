/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría profesional 2026-12-15: accesibilidad y tamaño de letra del
 * móvil. Pruebas de lectura del código para lo que vitest no puede pintar
 * (las pruebas de componentes de jest cubren el resto).
 */
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const UI = __dirname;
const read = (p: string) => readFileSync(join(UI, p), "utf8");

function files(dir: string): string[] {
  const out: string[] = [];
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) out.push(p);
  }
  return out;
}

describe("letra (tamaño elegido en NIDO)", () => {
  it("ningún estilo fija un fontSize numérico: pasa por scaledFont o por la tipografía", () => {
    // El tema define las escalas; el punto del micrófono es un glifo, no texto.
    const allowed = new Set(["theme/typography.ts", "theme/scaledFont.ts", "theme/calm.ts", "VoiceInputButton.tsx"]);
    const bad: string[] = [];
    for (const f of files(UI)) {
      const rel = relative(UI, f).replace(/\\/g, "/");
      if (allowed.has(rel)) continue;
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((l, i) => {
          if (/\bfontSize:\s*\d/.test(l)) bad.push(`${rel}:${i + 1}`);
        });
    }
    expect(bad).toEqual([]);
  });

  it("ningún estilo queda sin usar en su archivo", () => {
    const unused: string[] = [];
    const tsxSources = files(UI)
      .filter((f) => f.endsWith(".tsx"))
      .map((f) => readFileSync(f, "utf8"));
    for (const f of files(UI)) {
      const src = readFileSync(f, "utf8");
      const m = /StyleSheet\.create\(\{/.exec(src);
      if (!m) continue;
      const body = src.slice(m.index + m[0].length);
      let depth = 1;
      const keys: string[] = [];
      const re = /[{}]|^\s*([A-Za-z_]\w*)\s*:/gm;
      let t: RegExpExecArray | null;
      while ((t = re.exec(body))) {
        if (t[0] === "{") depth++;
        else if (t[0] === "}") {
          depth--;
          if (depth === 0) break;
        } else if (depth === 1 && t[1]) keys.push(t[1]);
      }
      const users = f.endsWith(".styles.ts") ? tsxSources : [src];
      for (const k of keys) {
        const use = new RegExp(`styles\\??\\.${k}\\b|s\\.${k}\\b|\\["${k}"\\]`);
        if (!users.some((u) => use.test(u))) unused.push(`${relative(UI, f)}: ${k}`);
      }
    }
    expect(unused).toEqual([]);
  });
});

describe("lector de pantalla", () => {
  it("MA6: la respuesta de NIDO no es un botón; la burbuja de la persona ofrece su acción con nombre", () => {
    const src = read("chat/ChatMessageRow.tsx");
    expect(src).toMatch(/accessibilityRole=\{item\.role === "user" \? "button" : undefined\}/);
    expect(src).toMatch(/accessibilityActions=\{item\.role === "user" \? \[\{ name: "longpress"/);
    expect(src).toMatch(/accessibilityState=\{\{ expanded: reasoningShown \}\}/);
    const nido = read("NidoScreen.tsx");
    expect(nido).toMatch(/accessibilityActions=\{\[\{ name: "longpress", label: t\("nido\.deleteMessageTitle"\) \}\]\}/);
    expect(nido).toMatch(/onAccessibilityAction=/);
  });

  it("MA9: los títulos de pantalla se anuncian como encabezados", () => {
    const titles: [string, string][] = [
      ["BackupScreen.tsx", 't("backup.screenTitle")'],
      ["AboutScreen.tsx", 't("aboutScreen.title")'],
      ["LicensesScreen.tsx", 't("licenses.title")'],
      ["MemoryManagerScreen.tsx", 't("memoryManager.title")'],
      ["GuideLibraryScreen.tsx", 't("guideLibrary.title")'],
      ["EvaluationScreen.tsx", 't("evaluation.title")'],
      ["ExecutionTelemetryScreen.tsx", 't("executionTelemetry.title")'],
      ["NegotiationsTab.tsx", 't("negotiations.activeTitle")'],
    ];
    expect(read("kit/TopBar.tsx")).toMatch(/<Text accessibilityRole="header"/);
    for (const [f, key] of titles) {
      const src = read(f);
      // La barra del kit anuncia su título; un <Text> suelto lo declara él.
      const bar = src.split("<TopBar").slice(1).some((b) => b.slice(0, b.indexOf("/>")).includes(key));
      const line = src.split("\n").find((l) => l.includes(key) && l.includes("<Text"));
      expect(bar || /accessibilityRole="header"/.test(line ?? ""), f).toBe(true);
    }
  });

  it("MA10: las ventanas de Negociaciones se cierran con Atrás", () => {
    const src = read("NegotiationsTab.tsx");
    expect(src).toContain("onRequestClose={() => setShowPropose(false)}");
    expect(src).toContain("onRequestClose={() => setShowTaskModal(false)}");
  });

  it("MA15: aprobar anuncia «aprobando» y el estado ocupado", () => {
    const src = read("components/calm/ApprovalCard.tsx");
    expect(src).toContain('accessibilityLabel={approving ? t("approvalCard.approving") : t("approvalCard.approveOnce")}');
    expect(src).toContain("accessibilityState={{ disabled: approving, busy: approving }}");
  });
});

describe("letra grande sin recortes", () => {
  it("MA11: los discos con número y el botón SOS crecen con la letra", () => {
    expect(read("components/EvidenceFirstCard.tsx")).toMatch(/disc: \{[^}]*minWidth: 20,\s*minHeight: 20/);
    expect(read("components/SourceFootnotes.tsx")).toMatch(/chipIndexPill: \{[^}]*minWidth: 20,\s*minHeight: 20/);
    expect(read("UserGuideScreen.tsx")).toMatch(/stepNum: \{[^}]*minWidth: 24,\s*minHeight: 24/);
    expect(read("ChatHeader.tsx")).toMatch(/sosBtn: \{[^}]*minHeight: 38/);
    expect(read("emergency/CprPractice.tsx")).toMatch(/styles\.beatCount[\s\S]{0,300}adjustsFontSizeToFit/);
  });

  it("MA12: lo que hay que leer entero antes de actuar no se corta", () => {
    expect(read("components/calm/ApprovalCard.tsx")).not.toMatch(/detailValue\} numberOfLines/);
    expect(read("components/EvidenceFirstCard.tsx")).not.toMatch(/styles\.title\} numberOfLines/);
    expect(read("SetupWizardScreen.tsx")).not.toMatch(/failedAssetError\]\} numberOfLines/);
    expect(read("PacksTab.tsx")).not.toMatch(/styles\.pack(Name|Meta)\]\} numberOfLines/);
  });

  it("MA7: los botones pequeños llegan a 48 de zona táctil", () => {
    expect(read("ChatScreen.styles.ts")).toMatch(/footerBtn: \{[\s\S]*?minHeight: TOUCH - 12,\s*minWidth: TOUCH - 12/);
    expect(read("ImportedPacksSection.tsx")).toMatch(/removeBtn: \{[\s\S]*?minHeight: 48/);
    expect(read("MemoryManagerScreen.tsx")).toMatch(/ {4}tab: \{[\s\S]*?minHeight: TOUCH/);
    expect(read("EvaluationScreen.tsx")).toMatch(/actionBtn: \{[\s\S]*?minHeight: TOUCH/);
  });
});
