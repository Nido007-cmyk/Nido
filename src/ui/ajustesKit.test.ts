/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * UI común, grupo de ajustes (2026-12-12): Ajustes, memoria, personalidad,
 * voz, tema, copias de seguridad, recuperación de clave y las tarjetas de
 * ajustes pintan con los tokens del kit. Las piezas comunes de
 * theme/surfaces.ts (botón primario, botón de peligro, notas, avisos y
 * campos) también, así que todas las pantallas que las usan heredan el
 * botón primario legible en los dos temas. Los controles táctiles miden
 * al menos 48. Se lee el código fuente porque vitest no importa
 * react-native.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "..", "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf-8");

const FILES = [
  "src/ui/ModelSetupScreen.tsx",
  "src/ui/MemorySettings.tsx",
  "src/ui/PersonalitySettings.tsx",
  "src/ui/VoiceSettings.tsx",
  "src/ui/components/ThemeSelector.tsx",
  "src/ui/components/LanguageSelector.tsx",
  "src/ui/CorpusSettingsTab.tsx",
  "src/ui/MemoryManagerScreen.tsx",
  "src/ui/MemoryExportCard.tsx",
  "src/ui/BackupScreen.tsx",
  "src/ui/BackupKeyModal.tsx",
  "src/ui/KeyLossRecoveryScreen.tsx",
  "src/ui/SecurityStatusCard.tsx",
  "src/ui/AgentPermissionsCard.tsx",
  "src/ui/ScheduledTasksCard.tsx",
  "src/ui/AccordionSection.tsx",
  "src/ui/RelayCard.tsx",
  "src/ui/RemoteTasksCard.tsx",
  "src/ui/DailySummaryCard.tsx",
  "src/ui/theme/surfaces.ts",
];

const OLD = /colors\.(emerald|crimson|amber|cyan)\b|text\.(accentEmerald|accentCyan|inverse)\b/;

describe("ajustes con el kit", () => {
  it("ningún fichero del grupo usa la paleta vieja", () => {
    for (const f of FILES) expect(read(f), f).not.toMatch(OLD);
  });

  it("ningún control del grupo baja de 48", () => {
    for (const f of FILES) expect(read(f), f).not.toMatch(/min(Height|Width): (3\d|4[0-7])\b/);
  });

  it("las piezas comunes usan el botón primario y el de peligro del kit", () => {
    const s = read("src/ui/theme/surfaces.ts");
    expect(s).toContain("const k = kitColors(colors.id);");
    expect(s).toContain("backgroundColor: k.buttonPrimaryBg,");
    expect(s).toContain("primaryButtonText: { ...buttonText, color: k.buttonPrimaryText }");
    expect(s).toContain("dangerButtonText: { ...buttonText, color: k.dangerText }");
    expect(s).toContain("borderColor: k.fieldBorder,");
    expect(s).toContain("topBarAction: {\n      minHeight: MIN_TOUCH,");
  });

  it("los botones de peligro llevan su texto de peligro", () => {
    const m = read("src/ui/ModelSetupScreen.tsx");
    expect(m).toContain("modalDangerText: { ...ui.primaryButtonText, color: k.buttonDangerText }");
    expect(m).toContain('<Text style={styles.modalDangerText}>{t("modelSetupScreen.dangerModal.confirmButton")}</Text>');
    const r = read("src/ui/KeyLossRecoveryScreen.tsx");
    expect(r).toContain("{ backgroundColor: kc.buttonDangerBg }");
    expect(r).toContain("{ color: kc.buttonDangerText }]}>{t(vm.copy.confirmButton)}");
  });

  it("las píldoras y los días elegidos usan el botón primario con su texto", () => {
    expect(read("src/ui/MemorySettings.tsx")).toContain("pillSelected: { backgroundColor: k.buttonPrimaryBg }");
    expect(read("src/ui/PersonalitySettings.tsx")).toContain("tokenPillSelected: { backgroundColor: k.buttonPrimaryBg }");
    expect(read("src/ui/ScheduledTasksCard.tsx")).toContain("dayOn: { backgroundColor: k.buttonPrimaryBg }");
  });

  it("la vista previa del tema no lleva guion largo en ningún idioma", () => {
    for (const l of ["es", "en", "pt"]) {
      const j = JSON.parse(read(`src/i18n/locales/${l}.json`));
      const flat = JSON.stringify(j);
      const at = flat.indexOf('"previewBody":"');
      expect(at, l).toBeGreaterThan(0);
      expect(flat.slice(at, flat.indexOf('",', at)), l).not.toContain("—");
    }
  });
});
