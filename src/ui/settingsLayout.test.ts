/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.55 — nueva interfaz, fase 2: Ajustes agrupado y con buscador. Nada se
 * pierde: cada tarjeta que salió de «Acerca de» está ahora en Ajustes, y
 * cada sección vieja sigue en Ajustes.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import es from "../i18n/locales/es.json";
import en from "../i18n/locales/en.json";
import pt from "../i18n/locales/pt.json";
import { readChatScreenSource } from "./chatScreenSource.testkit";
import { at } from "../testing/at";

const SETTINGS = readFileSync(new URL("./ModelSetupScreen.tsx", import.meta.url), "utf8");
const ABOUT = readFileSync(new URL("./AboutScreen.tsx", import.meta.url), "utf8");
const CHAT = readChatScreenSource();
// L-9 del lote de la casa: la precedencia del turno con foto
// vive en la decisión pura de photoQuestion.ts; ChatScreen
// la compone con sus aciertos nombrados.
const PHOTO_ROUTE = readFileSync(new URL("../vision/photoQuestion.ts", import.meta.url), "utf8");

describe("Ajustes por grupos (0.1.55)", () => {
  it("las tarjetas que estaban en Acerca de viven ahora en Ajustes, una sola vez", () => {
    for (const card of ["SecurityStatusCard", "NetworkAuditCard", "CrashReportCard", "SkillsCard", "ScheduledTasksCard", "AgentPermissionsCard"]) {
      expect(SETTINGS).toContain(`<${card} />`);
      expect(ABOUT).not.toContain(`<${card} />`);
    }
  });

  it("Acerca de conserva el respaldo y las licencias", () => {
    expect(ABOUT).toContain("aboutScreen.backupOpen");
    expect(ABOUT).toContain("aboutScreen.licensesOpen");
  });

  it("cada sección de antes sigue en Ajustes", () => {
    for (const piece of [
      "<HardwareProtectionCard />",
      "settings.sealedHelloTitle",
      "settings.ratchetV5Title",
      "panic.settingTitle",
      "guide.helpButton",
      "<PersonalitySettings />",
      "<CatalogItemCard",
      "<CorpusSettingsTab",
      "<MemorySettings />",
      "<ExactAlarmCard />",
      "<UsageStatsContent />",
      "settings.delegationTitle",
      "<ThemeSelector />",
      "interfaceSettings.hapticFeedbackLabel",
      "<LanguageSelector />",
      "<VoiceSettings",
      "modelSetupScreen.recovery.wizardButton",
      "modelSetupScreen.recovery.dangerButton",
      "backup.createButton",
      "backup.shareButton",
      "backup.saveToDownloads",
      "backup.restoreButton",
      "backup.restoreWithKeyButton",
    ]) {
      expect(SETTINGS).toContain(piece);
    }
  });

  it("nueve grupos con título y buscador", () => {
    for (const g of ["security", "assistant", "models", "memory", "appearance", "backup", "diagnostics", "help", "danger"]) {
      expect(SETTINGS).toContain(`settingsGroups.${g}`);
    }
    expect(SETTINGS).toContain("settingsSearch.placeholder");
    expect(SETTINGS).toContain("settingsSearch.empty");
  });

  it("desde Ajustes se abren Mi memoria, la telemetría, Acerca de y la clave del respaldo", () => {
    expect(SETTINGS).toContain("settingsMore.openMemory");
    expect(SETTINGS).toContain("settingsMore.openTelemetry");
    expect(SETTINGS).toContain("settingsMore.openAbout");
    expect(SETTINGS).toContain("<BackupScreen");
    expect(CHAT).toContain("onOpenMemory={() => setShowMemoryManager(true)}");
    expect(CHAT).toContain("onOpenTelemetry={() => setShowExecutionTelemetry(true)}");
    expect(CHAT).toContain("onOpenAbout={() => setShowAbout(true)}");
    // Las pantallas que se abren desde Ajustes van antes que Ajustes (vuelven a Ajustes al cerrar).
    expect(at(CHAT, "if (showMemoryManager)")).toBeLessThan(at(CHAT, "  if (showSettings) {"));
    expect(at(CHAT, "if (showAbout)")).toBeLessThan(at(CHAT, "  if (showSettings) {"));
    expect(at(CHAT, "if (showExecutionTelemetry)")).toBeLessThan(at(CHAT, "  if (showSettings) {"));
  });

  it("la Biblioteca muestra los paquetes con la misma lógica que Ajustes", () => {
    const LIB = readFileSync(new URL("./LibraryScreen.tsx", import.meta.url), "utf8");
    expect(LIB).toContain('<ModelSetupScreen mode="optional" section="knowledge"');
    expect(SETTINGS).toContain('section === "knowledge"');
  });

  it("la respuesta de números de emergencia trae botones para llamar", () => {
    expect(CHAT).toContain("factsHit?.calls");
    expect(CHAT).toContain("Linking.openURL(c.tel)");
  });

  it("tono e investigación están en el «+» del cuadro de texto, y lo encendido se ve", () => {
    expect(CHAT).toContain("<ComposerMenu");
    expect(CHAT).toContain("chatScreen.more.tone");
    expect(CHAT).toContain("chatScreen.more.research");
    expect(CHAT).toContain('testID="composer-research-on"');
    expect(CHAT).toContain("setDeepResearchMode(next)");
  });
});

describe("pulido 2026-12-08 (P3): el registro de red vive en Diagnóstico y avanzado", () => {
  const heading = (g: string) => at(SETTINGS, `<SettingsGroup heading={searching ? null : t("settingsGroups.${g}")}>`);
  const checkAt = at(SETTINGS, 'match(t("settingsMore.checkSection")');

  it("la sección sigue existiendo una sola vez, con sus dos tarjetas", () => {
    expect(checkAt).toBeGreaterThan(-1);
    expect(SETTINGS.indexOf('match(t("settingsMore.checkSection")', checkAt + 1)).toBe(-1);
    const block = SETTINGS.slice(checkAt, checkAt + 600);
    expect(block).toContain('title={t("settingsMore.checkSection")}');
    expect(block).toContain("<SecurityStatusCard />");
    expect(block).toContain("<NetworkAuditCard />");
  });

  it("ya no está en el grupo de Seguridad: está entre Diagnóstico y Ayuda", () => {
    expect(checkAt).toBeGreaterThan(heading("diagnostics"));
    expect(checkAt).toBeLessThan(heading("help"));
    const enSeguridad = SETTINGS.slice(heading("security"), heading("assistant"));
    expect(enSeguridad).not.toContain("settingsMore.checkSection");
  });

  it("su match la sigue encontrando, también por el nombre del grupo nuevo", () => {
    const matchLine = SETTINGS.slice(checkAt, SETTINGS.indexOf("&& (", checkAt));
    expect(matchLine).toContain('t("settingsMore.checkSection")');
    expect(matchLine).toContain('t("securityStatus.title")');
    expect(matchLine).toContain('t("networkLog.title")');
    expect(matchLine).toContain('t("settingsGroups.diagnostics")');
  });

  it("el grupo se llama «Diagnóstico y avanzado» en los tres idiomas", () => {
    expect(es.settingsGroups.diagnostics).toBe("Diagnóstico y avanzado");
    expect(en.settingsGroups.diagnostics).toBe("Diagnostics and advanced");
    expect(pt.settingsGroups.diagnostics).toBe("Diagnóstico e avançado");
  });
});

describe("auditoría 0.1.55: orden de las respuestas fijas de seguridad", () => {
  it("monóxido primero; números: pack verificado antes que la tabla fija", () => {
    const i = (s: string) => at(CHAT, s);
    // Auditoría 2026-12-15: «let», porque la cara de pánico sin país
    // se compone después con la región elegida.
    expect(i("let coHit")).toBeGreaterThan(-1);
    expect(i("let numberHit")).toBeGreaterThan(-1);
    expect(i("await answerFromPackFacts(query, uiLang)")).toBeLessThan(i("let numberHit"));
    // 0.1.57: the "no lo adivino" text is redone with the packs' countries, still no number.
    expect(i("let numberHit")).toBeLessThan(i("unknownCountryText(uiLang, numberHit.countryUnknown.asked, names)"));
    expect(CHAT).toContain('safetyHit.kind === "emergency-number" && factsHit === null');
    // La cadena en línea que este pin cobraba hasta la
    // 0.1.128 («smallTalkHit?.text ?? factsHit?.text ??
    // numberHit?.text ?? null») se mudó con L-9 a la
    // decisión pura: el orden es el mismo y se cobra en su
    // sede nueva, con ChatScreen componiendo la llamada.
    expect(CHAT).toContain("decidePhotoRoute({");
    expect(CHAT).toContain("smallTalkText: smallTalkHit?.text ?? null");
    expect(CHAT).toContain("factsText: factsHit?.text ?? crisisText ?? guideHit?.text ?? directHit?.text ?? null");
    expect(CHAT).toContain("numberText: numberHit?.text ?? null");
    expect(PHOTO_ROUTE).toContain(
      "hits.guideAnswer ?? hits.smallTalkText ?? hits.factsText ?? hits.numberText ?? null",
    );
  });
});
