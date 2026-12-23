/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría de UI 2026-12-15: los permisos del agente y su historial
// enseñaban «save_note» y la descripción para el modelo, solo en español,
// a todo el mundo. Cada herramienta del manifiesto tiene nombre y
// descripción para personas en en/es/pt, y la tarjeta los usa.
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { LOCAL_TOOLS } from "../agent/tools/manifest";
import { AGENT_SWITCHES, agentToolLabel } from "./agentToolLabels";

type Tools = Record<string, { label: string; description: string }>;
const LOCALES = { en, es, pt } as const;

describe("nombres de las herramientas del agente", () => {
  for (const [lang, loc] of Object.entries(LOCALES)) {
    const tools = (loc as unknown as { agentPermissions: { tools: Tools } }).agentPermissions.tools;
    it(`${lang}: cada herramienta tiene nombre y descripción, y no son internos`, () => {
      for (const name of AGENT_SWITCHES) {
        const entry = tools[name];
        expect(entry, `${lang} ${name}`).toBeDefined();
        expect(entry.label.trim().length).toBeGreaterThan(0);
        expect(entry.description.trim().length).toBeGreaterThan(0);
        expect(entry.label).not.toContain("_");
        expect(entry.description).not.toBe(LOCAL_TOOLS.find((t) => t.name === name)?.description);
      }
      // Sin entradas huérfanas: lo que no está en el manifiesto sobra.
      expect(Object.keys(tools).sort()).toEqual([...AGENT_SWITCHES].sort());
    });
  }

  it("una herramienta que ya no existe (historial viejo) cae en su nombre", () => {
    const t = (_k: string, o?: Record<string, unknown>) => String(o?.defaultValue ?? "");
    expect(agentToolLabel(t, "vieja_herramienta")).toBe("vieja_herramienta");
  });

  it("la tarjeta no pinta el nombre interno ni la descripción del modelo", () => {
    const src = fs.readFileSync(path.join(__dirname, "AgentPermissionsCard.tsx"), "utf8");
    expect(src).not.toMatch(/>\{e\.tool\}</);
    expect(src).not.toMatch(/>\{name\}</);
    expect(src).not.toMatch(/\{tool\.description\}/);
    expect(src).not.toMatch(/\{ tool: (e\.tool|tool\.name) \}/);
  });
});
