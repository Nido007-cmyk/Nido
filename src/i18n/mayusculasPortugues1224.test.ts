import { describe, it, expect } from "vitest";
import pt from "./locales/pt.json";

// En portugués la app escribe sus etiquetas como frase («Sua biblioteca»,
// «O que lembro»); nueve iban en mayúsculas de título.
const SMALL = new Set(["de", "do", "da", "dos", "das", "e", "o", "a", "os", "as", "em", "no", "na", "por", "para", "sem", "com", "um", "uma"]);
const PROPER = /NIDO|Kokoro|Whisper|Google|Android|Wikipédia|Gemma|Qwen|Bluetooth|Biblioteca|Tucson|Valência/;

describe("Portugués: etiquetas como frase", () => {
  it("ninguna etiqueta corta va en mayúsculas de título", () => {
    const bad: string[] = [];
    const walk = (o: unknown, p: string) => {
      if (typeof o === "string") {
        const w = o.split(" ");
        const caps = w.filter((x) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ]/.test(x)).length;
        if (w.length >= 2 && w.length <= 6 && o.length < 50 && caps >= 2 && !PROPER.test(o)
          && w.every((x) => /^[A-ZÁÉÍÓÚÂÊÔÃÕÇ][a-záéíóúâêôãõç]+$/.test(x) || SMALL.has(x))) bad.push(`${p}: ${o}`);
      } else if (o && typeof o === "object") for (const [k, v] of Object.entries(o)) walk(v, p ? `${p}.${k}` : k);
    };
    walk(pt, "");
    expect(bad).toEqual([]);
  });
});
