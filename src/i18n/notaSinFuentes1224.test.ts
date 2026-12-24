import { describe, it, expect } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

// La nota sale cuando la búsqueda no trajo nada y la respuesta es del modelo.
// Antes decía «fuentes relevantes sin conexión», que se leía como «fuentes
// que no tienen conexión» y no decía de dónde salía la respuesta.
describe("Nota sin fuentes: dice que la respuesta es solo del modelo", () => {
  it.each([["en", en, /model/], ["es", es, /modelo/], ["pt", pt, /modelo/]] as const)("%s", (_l, d, re) => {
    const note = (d as unknown as { chatScreen: { noRelevantOfflineSources: string } }).chatScreen.noRelevantOfflineSources;
    expect(note).toMatch(re);
    expect(note).not.toMatch(/sin conexión|sem conexão|offline/);
    expect(note).not.toMatch(/\u2014/);
  });
});
