/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Los caminos de la guía («Ajustes → Voz → …») llevan a sitios que existen.
 *
 * Ajustes cambió de secciones y la guía se quedó atrás: mandaba a borrar todo
 * dentro de «Respaldos y recuperación», a los fallos dentro de «Acerca de» y a un
 * paquete que ya no se llama «Wikipedia Vital» (2026-12-22). Es también lo que
 * NIDO contesta a «cómo hago un respaldo».
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";

type Locale = Record<string, unknown>;
const LOCALES = { es, en, pt } as unknown as Record<string, Locale>;
const SETTINGS = "$t(chatScreen.drawerItems.settings) → ";
const at = (l: Locale, key: string): unknown => key.split(".").reduce<unknown>((o, k) => (o as Locale | undefined)?.[k], l);

const screen = readFileSync("src/ui/ModelSetupScreen.tsx", "utf8");
/** Lo que se lee en la lista de Ajustes: las secciones y los títulos de grupo. */
const sections = [...screen.matchAll(/<AccordionSection [^\n]*title=\{t\("([^"]+)"\)\}/g)].map((m) => m[1]);
const groups = [...screen.matchAll(/<SettingsGroup heading=\{searching \? null : t\("([^"]+)"\)\}/g)].map((m) => m[1]);

describe.each(Object.entries(LOCALES))("los caminos de la guía en %s", (_lang, locale) => {
  const modules = (locale.guide as { modules: Array<{ lessons: Array<{ id: string; steps?: string[]; tip?: string }> }> }).modules;
  const lines = modules.flatMap((m) => m.lessons.flatMap((l) => [...(l.steps ?? []), l.tip ?? ""].map((text) => ({ id: l.id, text }))));

  it("después de «Ajustes» va una sección o un grupo de Ajustes", () => {
    expect(sections.length).toBeGreaterThan(15);
    expect(groups.length).toBeGreaterThan(5);
    const names = groups.map((k) => at(locale, k));
    const paths = lines.filter((l) => l.text.includes(SETTINGS));
    expect(paths.length).toBeGreaterThan(12);
    for (const { id, text } of paths) {
      const next = text.slice(text.indexOf(SETTINGS) + SETTINGS.length);
      const key = /^\$t\(([^)]+)\)/.exec(next)?.[1];
      const ok = key ? sections.includes(key) || groups.includes(key) : names.some((n) => next.startsWith(`${String(n)} →`));
      expect(ok, `${id}: ${text}`).toBe(true);
    }
  });

  it("cada nombre que se cita existe", () => {
    for (const { id, text } of lines) {
      for (const [, key] of text.matchAll(/\$t\(([^),]+)\)/g)) expect(typeof at(locale, key), `${id}: ${key}`).toBe("string");
    }
  });
});
