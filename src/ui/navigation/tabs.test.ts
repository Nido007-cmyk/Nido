/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { MAIN_TABS, TAB_ICON, TAB_LABEL_KEY, isMainTab, tabColors } from "./tabs";
import { nidoTokens } from "../theme/tokens.generated";
import en from "../../i18n/locales/en.json";
import es from "../../i18n/locales/es.json";
import pt from "../../i18n/locales/pt.json";
import { readChatScreenSource } from "../chatScreenSource.testkit";
import { at } from "../../testing/at";

// iconRegistry require()s PNG files, which the test runner can't load: read the names from its source.
const REGISTRY = readFileSync(new URL("../components/icons/iconRegistry.ts", import.meta.url), "utf8");
const ICON_NAMES = [...REGISTRY.slice(REGISTRY.indexOf("ICON_NAMES"), REGISTRY.indexOf("] as const")).matchAll(/"([a-z-]+)"/g)].map((m) => m[1]);

const get = (obj: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), obj);

describe("barra inferior (0.1.55)", () => {
  it("cinco secciones, en este orden, con Emergencia al alcance del pulgar", () => {
    expect(MAIN_TABS).toEqual(["chat", "emergency", "library", "nido", "settings"]);
  });

  it("cada pestaña tiene un icono que existe y su nombre en es, en y pt", () => {
    for (const tab of MAIN_TABS) {
      expect(ICON_NAMES).toContain(TAB_ICON[tab]);
      for (const locale of [en, es, pt]) expect(typeof get(locale, TAB_LABEL_KEY[tab])).toBe("string");
    }
  });

  it("isMainTab solo acepta las cinco", () => {
    expect(isMainTab("emergency")).toBe(true);
    expect(isMainTab("about")).toBe(false);
    expect(isMainTab(undefined)).toBe(false);
  });

  it("el chat conserva todas las entradas del menú lateral (ningún botón se pierde)", () => {
    const src = readChatScreenSource();
    for (const key of ["guide", "prompts", "knowledge", "memory", "settings", "telemetry", "nido", "about"]) {
      expect(src).toContain(`key: "${key}"`);
    }
    // Y la barra aparece en Chat, Emergencia, Biblioteca, NIDO y Ajustes.
    expect(src.match(/withTabs\(/g)?.length ?? 0).toBeGreaterThanOrEqual(4);
    expect(src).toContain("<BottomTabBar active=\"chat\"");
  });

  it("el botón de pánico ya no se llama «SOS» (no se confunde con pedir ayuda)", () => {
    for (const locale of [en, es, pt]) expect(get(locale, "panic.short")).not.toBe("SOS");
  });
});

describe("auditoría 0.1.55: navegación entre pestañas", () => {
  const src = readChatScreenSource();
  const body = (start: string, end: string) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));

  it("«Pruébalo» de la guía lleva al Chat (la guía también se abre desde Biblioteca y Ajustes)", () => {
    expect(body("const tryGuideExample", "}, []);")).toContain('selectTabRef.current?.("chat")');
  });

  it("«Compartir → NIDO» y el atajo de nuevo chat llevan al Chat", () => {
    expect(body("const applyLaunchAction", "}, [resetToNewChat, setToast, t]);")).toContain('selectTabRef.current?.("chat")');
  });

  it("«Atrás» de Android cierra lo abierto y vuelve al Chat en vez de salir", () => {
    expect(src).toContain('BackHandler.addEventListener("hardwareBackPress", () => backActionRef.current())');
    const back = body("backActionRef.current = () => {", "const withTabs");
    expect(back).toContain("setDrawerOpen(false)");
    expect(back).toContain('selectTab("chat")');
    expect(back).toContain("return false;");
  });

  it("«Mis documentos» del menú abre la Biblioteca en Mis documentos", () => {
    const item = body('key: "knowledge"', "},\n");
    expect(at(item, 'openTab("library")')).toBeLessThan(at(item, 'setLibrarySection("documents")'));
    expect(src).toContain("initialSection={librarySection}");
  });
});

// UI común (2026-12-12): la barra se pinta con el kit. Los colores salen de
// tabColors y se miden aquí sobre la superficie de la barra y sobre la
// pastilla de la pestaña elegida, en claro y en oscuro.

function lum(hex: string): number {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = rgb.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
const ratio = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);

describe("barra inferior · colores del kit", () => {
  for (const mode of ["light", "dark"] as const) {
    const c = nidoTokens[mode];
    it(`${mode}: etiqueta 4.5 e icono 3 sobre su fondo, elegida o no`, () => {
      for (const tab of MAIN_TABS) {
        for (const selected of [false, true]) {
          const col = tabColors(tab, selected, c);
          const under = col.pill === "transparent" ? c.bgSurface : col.pill;
          expect(ratio(col.label, c.bgSurface), `${tab} ${selected} etiqueta`).toBeGreaterThanOrEqual(4.5);
          expect(ratio(col.icon, under), `${tab} ${selected} icono`).toBeGreaterThanOrEqual(3);
        }
      }
    });
    it(`${mode}: Emergencia va siempre en rojo y la elegida se distingue`, () => {
      expect(tabColors("emergency", false, c).icon).toBe(c.danger);
      expect(tabColors("emergency", true, c).icon).toBe(c.danger);
      expect(tabColors("chat", true, c).pill).not.toBe(tabColors("chat", false, c).pill);
    });
  }

  it("usa los iconos nuevos: emergencia, biblioteca y nido", () => {
    expect(TAB_ICON.emergency).toBe("emergency");
    expect(TAB_ICON.library).toBe("library");
    expect(TAB_ICON.nido).toBe("nest");
  });
});
