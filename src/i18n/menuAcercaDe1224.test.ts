/** 2026-12-24 (pasada en la tablet): el menú decía «Acerca de e información». Se llama como la pantalla que abre. */
import { describe, it, expect } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

describe("la entrada «Acerca de» del menú", () => {
  it.each([["en", en], ["es", es], ["pt", pt]] as const)("%s: se llama como la sección de Ajustes", (_l, d) => {
    const loc = d as unknown as { chatScreen: { drawerItems: { about: string } }; settingsMore: { aboutSection: string } };
    expect(loc.chatScreen.drawerItems.about).toBe(loc.settingsMore.aboutSection);
  });
  it("sin la «e» suelta en español", () => {
    expect((es as unknown as { chatScreen: { drawerItems: { about: string } } }).chatScreen.drawerItems.about).not.toMatch(/ de e /);
  });
});

describe("«Ideas para preguntar»: el menú y la hoja se llaman igual", () => {
  type L = { chatScreen: { drawerItems: { prompts: string } }; promptIdeasCarousel: { title: string; items: Array<{ category: string; prompt: string }> } };
  it.each([["en", en], ["es", es], ["pt", pt]] as const)("%s", (_l, d) => {
    const loc = d as unknown as L;
    expect(loc.promptIdeasCarousel.title).toBe(loc.chatScreen.drawerItems.prompts);
  });
  it.each([["en", en], ["es", es], ["pt", pt]] as const)("%s: la idea de planear la semana se llama por la semana", (_l, d) => {
    const it3 = (d as unknown as L).promptIdeasCarousel.items[3];
    expect(it3.category).toMatch(/week|semana/i);
    expect(it3.prompt).toMatch(/week|semana/i);
  });
});
