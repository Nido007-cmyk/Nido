/**
 * Revisión de los textos del 29 de diciembre: lo que se corrigió leyendo las
 * 3.145 frases de cada idioma y que ninguna otra guarda vigilaba.
 */
import { describe, expect, it } from "vitest";
import en from "./locales/en.json";
import es from "./locales/es.json";
import pt from "./locales/pt.json";

type Arbol = { [k: string]: string | Arbol };

function hojas(a: Arbol, ruta = ""): [string, string][] {
  return Object.entries(a).flatMap(([k, v]) =>
    typeof v === "string" ? [[ruta + k, v] as [string, string]] : hojas(v, `${ruta}${k}.`)
  );
}

const TODOS = { es: hojas(es as unknown as Arbol), en: hojas(en as unknown as Arbol), pt: hojas(pt as unknown as Arbol) };
const conRegla = (l: keyof typeof TODOS, r: RegExp) => TODOS[l].filter(([, v]) => r.test(v)).map(([k, v]) => `${k}: ${v}`);

describe("frases revisadas el 29 de diciembre", () => {
  it("el español no trata a nadie de vosotros", () => {
    expect(conRegla("es", /\b(vosotr[oa]s|vuestr[oa]s?|hablad|tenéis|podéis|queréis|lleváis|estáis|sois|habéis|haced|elegid|encontraros|acordadlo)\b/i)).toEqual([]);
  });

  it("el nombre se escribe NIDO, nunca «Nido», salvo en la dirección de GitHub", () => {
    for (const l of ["es", "en", "pt"] as const) {
      expect(TODOS[l].filter(([, v]) => /\bNido\b/.test(v.replace(/Nido007-cmyk\/Nido/g, ""))).map(([k]) => k)).toEqual([]);
    }
  });

  it("el inglés usa una sola ortografía, la de Estados Unidos", () => {
    expect(conRegla("en", /\b(practis\w+|analys(e|ed|es|ing)|organis\w+|recognis\w+|catalogues?|licences?|colours?|metres?|centre)\b/i)).toEqual([]);
  });

  it("el portugués es el de Brasil: no «eliminação» ni «a + infinitivo» al trabajar", () => {
    expect(conRegla("pt", /\beliminaç(ão|ões)\b|^A \w+(ar|er|ir) .*…$/)).toEqual([]);
  });

  it("lo que hay que contestar al emparejar se pide en el idioma de la persona", () => {
    for (const l of ["es", "pt"] as const) {
      const pide = TODOS[l].filter(([k]) => k.startsWith("agentConfirm.pairAmbiguousAsk"));
      expect(pide).toHaveLength(2);
      for (const [, v] of pide) expect(v).not.toMatch(/replace|different person|«cancel»|“cancel”/);
    }
  });

  it("la privacidad de Mensajes dice las dos vías: Bluetooth y Wi-Fi local", () => {
    for (const l of [es, en, pt]) expect(l.nido.privacyBody).toMatch(/Bluetooth[\s\S]*Wi-Fi|Wi-Fi[\s\S]*Bluetooth/);
  });
});
