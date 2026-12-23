/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 0.1.128 (auditoría profunda M-3): desde la 0.1.55 el interruptor de las
 * herramientas vive en Ajustes (sección «Permisos y actividad del agente»),
 * no en «Acerca de». Las cinco superficies que mandaban allí dicen ahora la
 * casa real, con la misma letra que asentó el gemelo de PC.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { routerMessage } from "./toolRouter";
import { contactMessage } from "./contactRouter";

const locale = (l: string) => JSON.parse(readFileSync(join(__dirname, "..", "..", "i18n", "locales", `${l}.json`), "utf8"));

describe("M-3: la herramienta apagada manda a Ajustes, no a «Acerca de»", () => {
  const expected = {
    es: "Puedes activarla en Ajustes, en los permisos del agente.",
    en: "You can turn it on in Settings, in the agent permissions.",
    pt: "Você pode ativá-la nos Ajustes, nas permissões do agente.",
  } as const;

  it.each(["es", "en", "pt"] as const)("toolRouter (%s)", (lang) => {
    const msg = routerMessage("disabled", lang, { tool: "X" });
    expect(msg).toContain(expected[lang]);
    expect(msg).not.toMatch(/Acerca de|About|Sobre/);
  });

  it.each(["es", "en", "pt"] as const)("contactRouter (%s)", (lang) => {
    const msg = contactMessage("disabled" as never, lang, { tool: "X" });
    expect(msg).toContain(expected[lang]);
    expect(msg).not.toMatch(/Acerca de|About|Sobre/);
  });

  it("el despachador (cara al modelo) tampoco manda a «Acerca de»", () => {
    const src = readFileSync(join(__dirname, "..", "tools", "dispatcher.ts"), "utf8");
    expect(src).not.toMatch(/activarla en Acerca de/);
    expect(src).toContain("puede activarla en Ajustes, en los permisos del agente.");
  });

  it.each(["es", "en", "pt"])("guide.toolOff (%s) nombra Ajustes → la sección del agente que existe", (l) => {
    const d = locale(l);
    expect(d.guide.toolOff).toContain("$t(chatScreen.drawerItems.settings) → $t(settingsMore.agentSection)");
    expect(d.guide.toolOff).not.toContain("drawerItems.about");
    expect(typeof d.settingsMore.agentSection).toBe("string");
  });

  it("y esa sección de Ajustes es la que contiene la tarjeta de permisos", () => {
    const src = readFileSync(join(__dirname, "..", "..", "ui", "ModelSetupScreen.tsx"), "utf8");
    const i = src.indexOf('title={t("settingsMore.agentSection")}');
    expect(i).toBeGreaterThan(0);
    expect(src.slice(i, i + 200)).toContain("<AgentPermissionsCard />");
  });
});
