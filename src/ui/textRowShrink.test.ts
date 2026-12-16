/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15: en React Native un texto dentro de una fila
// no se encoge por defecto (flexShrink 0). Si la frase envuelve, el texto
// ocupa todo el ancho de la fila y el icono de al lado lo empuja fuera de
// la pantalla: es la misma familia que el error de Contactos de la 0.1.147.
// Cada estilo de esta lista es el texto de una fila con icono o botón que
// se salía (o podía salirse) en un teléfono de 360 dp o con letra grande.
// Si alguien quita el flexShrink, esta prueba lo dice con archivo y nombre.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const UI = join(__dirname);

/** Cuerpo del estilo `name: { ... }` en el archivo, con llaves anidadas. */
function styleBody(file: string, name: string): string {
  const src = readFileSync(join(UI, file), "utf8");
  const m = new RegExp(`\\n\\s+${name}: \\{`).exec(src);
  if (!m) throw new Error(`${file}: no encuentro el estilo ${name}`);
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}" && --depth === 0) return src.slice(m.index, i + 1);
  }
  throw new Error(`${file}: el estilo ${name} no cierra`);
}

const SHRINK: Array<[string, string]> = [
  // Chat: franja de investigación profunda, aviso de privacidad y avisos
  // de respuesta detenida, cortada por tiempo o por falta de memoria.
  ["ChatScreen.styles.ts", "deepBannerText"],
  ["ChatScreen.styles.ts", "stoppedTag"],
  ["ChatHeader.tsx", "deepResearchText"],
  // Catálogo: píldora de compatibilidad, notas de estado y descarga.
  ["CatalogItemCard.tsx", "compatPill"],
  ["CatalogItemCard.tsx", "compatGreenText"],
  ["CatalogItemCard.tsx", "compatAmberText"],
  ["CatalogItemCard.tsx", "compatRedText"],
  ["CatalogItemCard.tsx", "activeNote"],
  ["CatalogItemCard.tsx", "downloadBtnText"],
  ["CatalogItemCard.tsx", "downloadStatusTitle"],
  // Ajustes, modelos, uso, evaluación y asistente de arranque.
  ["DrawerFooterStats.tsx", "tokLine"],
  ["EvaluationScreen.tsx", "actionBtnText"],
  ["ModelSetupScreen.tsx", "recoveryTitle"],
  ["PersonalDocumentsManager.tsx", "importBtnText"],
  ["PersonalitySettings.tsx", "title"],
  ["UsageStatsContent.tsx", "cardTitle"],
  ["SetupWizardScreen.tsx", "statusLine"],
  ["components/SourceFootnotes.tsx", "snippetPackTag"],
];

describe("textos en fila que pueden envolver sin salirse", () => {
  it.each(SHRINK)("%s · %s lleva flexShrink: 1", (file, name) => {
    expect(styleBody(file, name)).toMatch(/flexShrink: 1\b/);
  });

  it("el aviso de privacidad del chat se encoge y queda centrado", () => {
    const src = readFileSync(join(UI, "ChatScreen.styles.ts"), "utf8");
    const line = src.split("\n").find((l) => /^\s+privacyHintText:/.test(l)) ?? "";
    expect(line).toMatch(/flexShrink: 1/);
    expect(line).toMatch(/textAlign: "center"/);
  });

  it("Memoria: el título y «Borrar todo el historial» se encogen", () => {
    const src = readFileSync(join(UI, "MemorySettings.tsx"), "utf8");
    const title = src.split("\n").find((l) => /^\s+title: \{/.test(l)) ?? "";
    const clear = src.split("\n").find((l) => /^\s+clearBtnText:/.test(l)) ?? "";
    expect(title).toMatch(/flexShrink: 1/);
    expect(clear).toMatch(/flexShrink: 1/);
  });

  it("Telemetría: la línea de tipo, carga y ruta envuelve", () => {
    const src = readFileSync(join(UI, "ExecutionTelemetryScreen.tsx"), "utf8");
    const line = src.split("\n").find((l) => /^\s+rowMeta:/.test(l)) ?? "";
    expect(line).toMatch(/flexWrap: "wrap"/);
  });
});
