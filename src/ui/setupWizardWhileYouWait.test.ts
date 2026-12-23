/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * setupWizardWhileYouWait.test.ts — pulido 2026-12-08 (P1, primer minuto).
 *
 * INVARIANTE: el paso 3 del asistente (la descarga del modelo) invita de
 * forma explícita a abrir Emergencia y la biblioteca de guías, que ya
 * funcionan sin modelo desde la 0.1.95. La invitación no añade capacidad:
 * las capas viven en App (no montan ChatScreen ni cargan el modelo) y el
 * asistente solo recibe dos salidas opcionales que App cablea a los
 * mismos estados que su barra inferior. Sin las salidas, la tarjeta no
 * se pinta. La puerta del chat (`requiredModelsPresent`) no se toca.
 *
 * App.tsx y el asistente no se renderizan en esta batería (misma
 * restricción que featureFlagsStartupWiring.test.ts), así que la prueba
 * fija el cableado y los textos sobre el código fuente y los locales.
 */
import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";

const repoRoot = path.resolve(__dirname, "..", "..");
const wizardSrc = fs.readFileSync(path.join(repoRoot, "src", "ui", "SetupWizardScreen.tsx"), "utf-8");
const setupSrc = fs.readFileSync(path.join(repoRoot, "src", "ui", "ModelSetupScreen.tsx"), "utf-8");
const appSrc = fs.readFileSync(path.join(repoRoot, "App.tsx"), "utf-8");

function step3Body(): string {
  const start = wizardSrc.indexOf("const renderStep3 = () =>");
  const end = wizardSrc.indexOf("const renderStep4 = () =>");
  expect(start).toBeGreaterThanOrEqual(0);
  expect(end).toBeGreaterThan(start);
  return wizardSrc.slice(start, end);
}

describe("P1: la tarjeta de invitación del paso 3", () => {
  it("se pinta solo si App prestó alguna de las dos salidas", () => {
    const body = step3Body();
    expect(body).toContain("(onOpenEmergency || onOpenLibrary) && (");
    expect(body).toContain('t("setupWizard.step3.whileYouWaitTitle")');
    expect(body).toContain('t("setupWizard.step3.whileYouWaitText")');
  });

  it("cada botón llama a su salida y reusa la etiqueta de la barra de App", () => {
    const body = step3Body();
    expect(body).toContain('testID="setup-step3-open-emergency"');
    expect(body).toContain("onPress={onOpenEmergency}");
    expect(body).toContain('t("emergency.title")');
    expect(body).toContain('testID="setup-step3-open-library"');
    expect(body).toContain("onPress={onOpenLibrary}");
    expect(body).toContain('t("guideLibrary.open")');
  });

  it("el asistente no conoce la puerta de modelos: la invitación no la toca", () => {
    expect(wizardSrc).not.toContain("requiredModelsPresent");
  });
});

describe("P1: el cableado App → ModelSetupScreen → asistente", () => {
  it("las salidas son props opcionales del asistente", () => {
    expect(wizardSrc).toContain("onOpenEmergency?: () => void;");
    expect(wizardSrc).toContain("onOpenLibrary?: () => void;");
  });

  it("ModelSetupScreen las declara en el modo requerido y las reenvía", () => {
    expect(setupSrc).toContain("onOpenEmergency?: () => void;");
    expect(setupSrc).toContain("onOpenLibrary?: () => void;");
    expect(setupSrc).toContain("onOpenEmergency={p.onOpenEmergency}");
    expect(setupSrc).toContain("onOpenLibrary={p.onOpenLibrary}");
  });

  it("App las cablea a los mismos estados que su barra inferior, que se conserva", () => {
    expect(appSrc).toContain("onOpenEmergency={() => setEmergencyOpen(true)}");
    expect(appSrc).toContain('onOpenLibrary={() => setLibraryOpen("all")}');
    expect(appSrc).toContain('testID="setup-open-emergency"');
  });
});

describe("P1: los textos en los tres idiomas", () => {
  const step3 = (loc: typeof es) => (loc as any).setupWizard.step3;

  it("las dos claves nuevas existen y no están vacías en es, en y pt", () => {
    for (const loc of [es, en, pt]) {
      expect(step3(loc).whileYouWaitTitle.length).toBeGreaterThan(0);
      expect(step3(loc).whileYouWaitText.length).toBeGreaterThan(0);
    }
  });

  it("cada idioma nombra la Emergencia en su lengua (nada de copias)", () => {
    expect(step3(es).whileYouWaitText).toContain("Emergencia");
    expect(step3(en).whileYouWaitText).toContain("Emergency");
    expect(step3(pt).whileYouWaitText).toContain("Emergência");
  });
});
