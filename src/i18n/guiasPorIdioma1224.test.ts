import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const desc = (l: string): Record<string, string> =>
  JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "locales", `${l}.json`), "utf8")).catalogDescriptions;
const perLang = /\((\d+) (?:en cada idioma|each in|em cada idioma)/;

describe("Paquetes de guías: Ajustes dice cuántas hay en cada idioma, como la Biblioteca", () => {
  for (const l of ["es", "en", "pt"]) {
    it(`${l}: la versión con búsqueda multilingüe da la misma cuenta por idioma`, () => {
      const d = desc(l);
      const ids = Object.keys(d).filter((k) => k.endsWith("-e5") && d[k.slice(0, -3)] && perLang.test(d[k.slice(0, -3)]));
      expect(ids.length).toBeGreaterThanOrEqual(8);
      for (const k of ids) {
        const total = Number(d[k].match(/^(\d+)/)![1]);
        const each = Number(d[k].match(perLang)?.[1]);
        expect(each, k).toBe(Number(d[k.slice(0, -3)].match(perLang)![1]));
        expect(each * 3, k).toBe(total);
      }
    });
  }
});
