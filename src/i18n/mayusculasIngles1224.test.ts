import { describe, it, expect } from "vitest";
import en from "./locales/en.json";

// En inglés la app escribe sus etiquetas como frases («Your library»,
// «Map and compass»). Estas iban en mayúsculas de título y desentonaban.
const KEYS = [
  "modelSetupScreen.sections.models",
  "chatScreen.drawerItems.prompts",
  "chatScreen.drawerItems.myDocuments",
  "chatScreen.drawerItems.memory",
  "promptIdeasCarousel.title",
];
const get = (path: string): string =>
  path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], en) as string;

describe("Inglés: etiquetas en minúscula como el resto de la app", () => {
  it.each(KEYS)("%s", (k) => {
    const v = get(k);
    const words = v.split(" ").slice(1).filter((w) => !/^(AI|NIDO)$/.test(w));
    for (const w of words) expect(w[0], `${k}: ${v}`).toBe(w[0].toLowerCase());
  });
  it("ninguna etiqueta corta del inglés va entera en mayúsculas de título", () => {
    const bad: string[] = [];
    const walk = (o: unknown, p: string) => {
      if (typeof o === "string") {
        if (/^(?:[A-Z][a-z]+ ){1,3}[A-Z][a-z]+$/.test(o) && !/Night Garden|Red Cross|Daylight/.test(o)) bad.push(`${p}: ${o}`);
      } else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k);
    };
    walk(en, "");
    expect(bad).toEqual([]);
  });
});
