import { describe, it, expect } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

describe("Voz: la tarjeta no repite el nombre del interruptor", () => {
  it.each([["en", en], ["es", es], ["pt", pt]] as const)("%s", (_l, d) => {
    const v = (d as unknown as { voiceSettings: { title: string; enabledLabel: string } }).voiceSettings;
    expect(v.title.toLowerCase()).not.toBe(v.enabledLabel.toLowerCase());
  });
});

describe("Inglés: sin «&» en etiquetas de la app (salvo el nombre del ajuste de Android)", () => {
  it("ninguna etiqueta corta usa «&»", () => {
    const bad: string[] = [];
    const walk = (o: unknown, p: string) => {
      if (typeof o === "string") {
        if (o.length < 60 && /[A-Za-z] & [A-Za-z]/.test(o) && !o.includes("Alarms & reminders")) bad.push(`${p}: ${o}`);
      } else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k);
    };
    walk(en, "");
    expect(bad).toEqual([]);
  });
});
