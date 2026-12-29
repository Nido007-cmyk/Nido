/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El buscador de Ajustes encuentra cada cosa por su nombre. Cada sección se
 * busca por una lista escrita a mano, y «exportar memoria», «dictado» o
 * «restaurar con la clave» decían «Ningún ajuste coincide» (tablet emulada,
 * 2026-12-22). Aquí se leen del código los nombres que se ven en cada sección.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { matchesSearch } from "./navigation/search";
import { AGENT_SWITCHES } from "./agentToolLabels";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const SETTINGS = read("./ModelSetupScreen.tsx");
const LOCALES = { es, en, pt } as Record<string, unknown>;
const text = (lang: string, key: string): string => {
  const value = key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], LOCALES[lang]);
  return typeof value === "string" ? value : "";
};
const keysIn = (code: string, re: RegExp) => [...new Set([...code.matchAll(re)].map((m) => m[1]))];
const T_KEY = /\bt\("([\w.]+)"\)/g;
/** Las etiquetas de cada interruptor del agente se leen con una clave dinámica (IN-7). */
const AGENT_TOOL_KEYS = AGENT_SWITCHES.map((name) => `agentPermissions.tools.${name}.label`);

/** Lo que solo sale después de tocar otra cosa, o no es un ajuste. */
const NOT_A_SETTING = new Set([
  "common.cancel",
  "agentPermissions.permsRetry",
  "agentPermissions.permsStartAllOff",
  "agentPermissions.undoTitle",
  "crashReport.clear",
  "crashReport.copy",
  "scheduledTasks.daysLabel",
  "scheduledTasks.instructionPlaceholder",
  "scheduledTasks.namePlaceholder",
  "scheduledTasks.save",
  "scheduledTasks.timeLabel",
  "vault.activate",
  "vault.deactivate",
]);

/** Las secciones de Ajustes: por qué palabras se buscan y qué nombres enseñan. */
const sections = (() => {
  const from = SETTINGS.indexOf("{match(");
  const chunks = SETTINGS.slice(from, SETTINGS.indexOf("</ScrollView>", from)).split("{match(").slice(1);
  const component = (name: string): string => {
    const path = new RegExp(`import \\{ ${name} \\} from "(\\./\\w[^"]*)"`).exec(SETTINGS)?.[1];
    return path && !path.startsWith("./kit/") ? read(`${path}.tsx`) : "";
  };
  return chunks.map((chunk) => {
    const cut = chunk.indexOf(" && (\n");
    const body = chunk.slice(cut);
    const words = keysIn(chunk.slice(0, cut), T_KEY);
    if (chunk.slice(0, cut).includes("BACKUP_ACTIONS")) words.push(...keysIn(SETTINGS, /\{ id: "\w+", label: "([\w.]+)" \}/g));
    if (chunk.slice(0, cut).includes("agentToolNames")) words.push(...AGENT_TOOL_KEYS);
    const code = [body, ...keysIn(body, /<([A-Z]\w+)/g).filter((c) => c !== "UsageStatsContent").map(component)];
    if (body.includes("memoryExport.card")) code.push(read("./MemoryExportCard.tsx").split("const layer =")[0]);
    const names = keysIn(code.join("\n"), /\b(?:accessibilityLabel|title|label)=\{t\("([\w.]+)"\)\}/g).filter((k) => !NOT_A_SETTING.has(k));
    if (code.join("\n").includes("agentToolLabel(t, name)")) names.push(...AGENT_TOOL_KEYS);
    return { words, names };
  });
})();

describe("el buscador de Ajustes", () => {
  it("encuentra cada interruptor y cada botón por su nombre, en los tres idiomas", () => {
    expect(sections.length).toBeGreaterThanOrEqual(18);
    expect(sections.reduce((n, s) => n + s.names.length, 0)).toBeGreaterThan(50);
    const lost: string[] = [];
    for (const lang of ["es", "en", "pt"]) {
      for (const { words, names } of sections) {
        const hay = words.map((k) => text(lang, k));
        for (const key of names) if (!matchesSearch(text(lang, key), ...hay)) lost.push(`${lang} ${key}: ${text(lang, key)}`);
      }
    }
    expect(lost).toEqual([]);
  });

  it.each([
    ["es", ["controlar el teléfono", "preparar una llamada", "ver tu calendario", "preparar un sms"]],
    ["en", ["control the phone", "prepare a call", "prepare a text message"]],
    ["pt", ["controlar o telefone", "preparar uma ligação", "preparar um sms"]],
  ])("en %s encuentra cada interruptor del agente por su nombre (IN-7)", (lang, queries) => {
    const agent = sections.find((s) => s.words.includes("settingsSearch.words.agent"));
    expect(agent).toBeDefined();
    expect(agent!.names.length).toBeGreaterThanOrEqual(AGENT_SWITCHES.length);
    for (const key of AGENT_TOOL_KEYS) expect(text(lang, key), key).not.toBe("");
    for (const q of queries) expect(matchesSearch(q, ...agent!.words.map((k) => text(lang, k))), `${lang}: ${q}`).toBe(true);
  });

  it.each([
    ["es", { backup: "exportar memoria|copia de seguridad|restaurar con la clave", voice: "dictado|microfono", security: "huella|contraseña", look: "modo oscuro|tamaño letra", memory: "notificaciones|historial", library: "mapas|enciclopedia", danger: "borrar todo", check: "wifi", about: "versión" }],
    ["en", { backup: "export memory|back up", voice: "dictation|microphone", security: "fingerprint|password", look: "dark mode|text size", memory: "notifications|history", library: "maps|encyclopedia", danger: "delete everything", check: "wifi", about: "version" }],
    ["pt", { backup: "exportar memória|cópia de segurança", voice: "ditado|microfone", security: "digital|senha", look: "modo escuro|tamanho letra", memory: "notificações|histórico", library: "mapas|enciclopédia", danger: "apagar tudo", check: "wifi", about: "versão" }],
  ])("en %s encuentra lo que se escribe de memoria", (lang, wanted) => {
    for (const [id, queries] of Object.entries(wanted)) {
      const section = sections.find((s) => s.words.includes(`settingsSearch.words.${id}`));
      expect(section, id).toBeDefined();
      for (const q of queries.split("|")) {
        expect(matchesSearch(q, ...section!.words.map((k) => text(lang, k))), `${lang}: ${q}`).toBe(true);
      }
    }
  });
});
