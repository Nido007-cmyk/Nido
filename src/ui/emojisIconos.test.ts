/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Emojis por iconos (12 de diciembre): los iconos que sustituyen a los
 * emojis existen en el registro y cada superficie los dibuja al lado
 * del texto, no dentro de la cadena traducida.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { residencyIcon } from "./ExecutionTelemetryScreen.pure";
import { OUT_STATUS_ICON } from "./nido/nidoScreenModel";

const UI = __dirname;
const read = (rel: string) => readFileSync(join(UI, rel), "utf8");

function registeredIcons(): Set<string> {
  const src = read("components/icons/iconRegistry.ts");
  const block = src.slice(src.indexOf("export const ICON_NAMES"), src.indexOf("] as const"));
  return new Set([...block.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]));
}

describe("emojis por iconos", () => {
  const icons = registeredIcons();

  it("la residencia del modelo usa copo, cambio y bucle (antes 🧊 🔀 ♻️)", () => {
    expect(residencyIcon("cold")).toBe("snowflake");
    expect(residencyIcon("switched")).toBe("swap");
    expect(residencyIcon("resident")).toBe("loop");
    expect(residencyIcon(undefined)).toBeNull();
    for (const r of ["cold", "switched", "resident"] as const) expect(icons.has(residencyIcon(r)!)).toBe(true);
  });

  it("los estados de los mensajes de NIDO usan iconos registrados", () => {
    for (const name of Object.values(OUT_STATUS_ICON)) expect(icons.has(name)).toBe(true);
  });

  it("cada icono que las pantallas nombran a mano está en el registro", () => {
    const files = [
      "CatalogItemCard.tsx",
      "ProcessingIndicator.tsx",
      "ExecutionTelemetryScreen.tsx",
      "EvaluationScreen.tsx",
      "chat/ChatMessageRow.tsx",
      "chat/chatSend.ts",
      "ChatScreen.tsx",
      "NidoScreen.tsx",
      "nido/ContactsTab.tsx",
      "NegotiationsTab.tsx",
      "components/MarkdownMessage.tsx",
      "components/ThemeSelector.tsx",
      "components/calm/MemoryChip.tsx",
      "emergency/CprPractice.tsx",
    ];
    const missing: string[] = [];
    for (const f of files) {
      const src = read(f);
      const names = [
        ...[...src.matchAll(/name="([a-z-]+)"/g)].map((m) => m[1]),
        ...[...src.matchAll(/\bicon(?:=|: )"([a-z-]+)"/g)].map((m) => m[1]),
        // name={cond ? "a" : "b"}: todos los nombres entre comillas de la expresión.
        ...[...src.matchAll(/name=\{([^}]*)\}/g)].flatMap((m) => [...m[1].matchAll(/"([a-z-]+)"/g)].map((q) => q[1])),
      ];
      for (const n of names) if (!icons.has(n)) missing.push(`${f}: ${n}`);
    }
    expect(missing).toEqual([]);
  });

  it("los botones de descarga, evaluación y borrado ya no llevan el emoji en el texto", () => {
    for (const l of ["es", "en", "pt"]) {
      const d = JSON.parse(read(`../i18n/locales/${l}.json`));
      const texts = [
        d.catalogItemCard.retryDownload,
        d.catalogItemCard.downloadAsset,
        d.catalogItemCard.selectUse,
        d.catalogItemCard.updateAsset,
        d.executionTelemetry.exportJson,
        d.executionTelemetry.exportCsv,
        d.executionTelemetry.clear,
        d.executionTelemetry.runEvaluation,
        d.evaluation.exportJsonl,
        d.evaluation.exportCsv,
        d.evaluation.run,
        d.evaluation.stop,
        d.nido.linkActive,
        d.nido.linkStopped,
        d.nido.copyCode,
      ];
      for (const t of texts) expect(t, `${l}: ${t}`).toMatch(/^[\p{L}\p{N}]/u);
    }
  });
});
