/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, resto de pantallas (2026-12-12): evaluación, telemetría,
 * acerca de, licencias, uso, catálogo, negociaciones, ideas de
 * preguntas, menú lateral, barra de pestañas, avisos breves y las
 * tarjetas de aprobación pintan con los tokens del kit. Los controles táctiles miden al menos 48, también los botones
 * redondos del compositor del chat. Se lee el código fuente porque
 * vitest no importa react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

const FILES = [
  "src/ui/EvaluationScreen.tsx",
  "src/ui/ExecutionTelemetryScreen.tsx",
  "src/ui/ExecutionTelemetryScreen.pure.ts",
  "src/ui/AboutScreen.tsx",
  "src/ui/LicensesScreen.tsx",
  "src/ui/UsageStatsContent.tsx",
  "src/ui/CatalogItemCard.tsx",
  "src/ui/NegotiationsTab.tsx",
  "src/ui/PromptIdeasCarousel.tsx",
  "src/ui/Drawer.tsx",
  "src/ui/DrawerFooterStats.tsx",
  "src/ui/NidoTabBar.tsx",
  "src/ui/Toast.tsx",
  "src/ui/VoiceInputButton.tsx",
  "src/ui/ChatScreen.styles.ts",
  "src/ui/components/PanicButton.tsx",
  "src/ui/components/EvidenceFirstCard.tsx",
  "src/ui/components/calm/PackShareCard.tsx",
  "src/ui/components/calm/NegotiationCard.tsx",
  "src/ui/components/calm/ApprovalCard.tsx",
  "src/ui/components/calm/TaskApprovalCard.tsx",
  "src/ui/components/calm/EmptyState.tsx",
  "src/ui/dev/CharacterPreviewScreen.tsx",
];

const OLD = /colors\.(emerald|crimson|amber|cyan|frontier)\b|text\.(accentEmerald|accentCyan|accentAmber|inverse)\b/;

describe("resto de pantallas con el kit", () => {
  it("ningún fichero del grupo usa la paleta vieja", () => {
    for (const f of FILES) expect(read(f), f).not.toMatch(OLD);
  });

  it("ningún control del grupo baja de 48", () => {
    for (const f of FILES) expect(read(f), f).not.toMatch(/min(Height|Width): (3\d|4[0-7])\b/);
  });

  it("los botones redondos del compositor y el de pánico miden 48", () => {
    const c = read("src/ui/ChatScreen.styles.ts");
    expect(c).toContain('photoBtn: { width: 48, height: 48,');
    expect(c).not.toMatch(/width: 44,\n\s+height: 44,/);
    expect(read("src/ui/components/PanicButton.tsx")).toContain("minWidth: 48,\n          height: 48,");
  });

  it("la aprobación de riesgo alto lleva su texto de peligro sobre el rojo", () => {
    const a = read("src/ui/components/calm/ApprovalCard.tsx");
    expect(a).toContain('request.riskLevel === "high" && styles.approveTextHighRisk');
    expect(a).toContain("approveTextHighRisk: {\n      color: k.buttonDangerText,");
  });

  it("el botón de conversación nueva usa el botón primario del kit", () => {
    const d = read("src/ui/Drawer.tsx");
    expect(d).toContain("backgroundColor: k.buttonPrimaryBg,\n    marginBottom: 16,");
    expect(d).toContain("color={kc.buttonPrimaryText}");
  });

  it("las series del gráfico de almacenamiento se distinguen entre sí", () => {
    const u = read("src/ui/UsageStatsContent.tsx");
    expect(u).toContain("backgroundColor: k.accentGold,");
    expect(u).toContain("backgroundColor: k.textTertiary,");
  });
});
