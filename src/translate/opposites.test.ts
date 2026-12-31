/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que pasaba sin aviso el 2026-12-31: «una vez al día» por «twice a day»,
 * «deje de tomarlo» por «keep taking it», «suba la dosis» por «lower the dose».
 * Y lo que avisaba estando bien: «$1,200», «dos veces al día», «firme aquí».
 */
import { describe, expect, it } from "vitest";

import { plainTimes } from "./clockWords";
import { plainNumbers } from "./numberWords";
import { talkLang } from "./talkLang";
import { doubtsOf, MAX_TALK_CHARS, translateTalk, type TalkLang, type TranslatorEngine } from "./translate";

const WAYS: readonly [TalkLang, TalkLang][] = [["es", "en"], ["es", "pt"], ["en", "es"], ["en", "pt"], ["pt", "es"], ["pt", "en"]];
type Three = Record<TalkLang, string>;
const row = (es: string, en: string, pt: string): Three => ({ es, en, pt });
const doubts = (a: string, b: string, from: TalkLang, to: TalkLang) => doubtsOf(plainNumbers(plainTimes(a, from), from), plainTimes(b, to), from, to);

/** Cada fila: lo que se dijo, y lo contrario. */
const PAIRS: readonly [Three, Three][] = [
  [row("Tómelo una vez al día.", "Take it once a day.", "Tome uma vez por dia."), row("Tómelo dos veces al día.", "Take it twice a day.", "Tome duas vezes por dia.")],
  [row("Deje de tomarlo.", "Stop taking it.", "Pare de tomar."), row("Siga tomándolo.", "Keep taking it.", "Continue tomando.")],
  [row("Aumente la dosis.", "Increase the dose.", "Aumente a dose."), row("Reduzca la dosis.", "Reduce the dose.", "Reduza a dose.")],
  [row("El resultado es positivo.", "The result is positive.", "O resultado é positivo."), row("El resultado es negativo.", "The result is negative.", "O resultado é negativo.")],
  [row("Hace más de tres días.", "More than three days ago.", "Há mais de três dias."), row("Hace menos de tres días.", "Less than three days ago.", "Há menos de três dias.")],
  [row("Me operaron hace dos años.", "I had surgery two years ago.", "Fui operado há dois anos."), row("Me operan en dos años.", "I have surgery in two years.", "Vou ser operado em dois anos.")],
  [row("Son dos millones de pesos.", "It's two million pesos.", "São dois milhões de pesos."), row("Son dos mil millones de pesos.", "It's two billion pesos.", "São dois bilhões de pesos.")],
  [row("Mi hermano está enfermo.", "My brother is sick.", "Meu irmão está doente."), row("Mi hermana está enferma.", "My sister is sick.", "Minha irmã está doente.")],
  [row("Mi hijo tiene fiebre.", "My son has a fever.", "Meu filho está com febre."), row("Mi hija tiene fiebre.", "My daughter has a fever.", "Minha filha está com febre.")],
  [row("Está vivo.", "He is alive.", "Ele está vivo."), row("Está muerto.", "He is dead.", "Ele está morto.")],
  [row("Le debo cien dólares.", "I owe you 100 dollars.", "Eu lhe devo cem dólares."), row("Usted me debe cien dólares.", "You owe me 100 dollars.", "Você me deve cem dólares.")],
];

describe("lo contrario de lo que se dijo", () => {
  it("avisa en los seis sentidos, y bien traducido no", () => {
    const loud: string[] = [];
    const quiet: string[] = [];
    for (const [a, b] of PAIRS) for (const [from, to] of WAYS) {
      for (const x of [a, b]) if (doubts(x[from], x[to], from, to).some((d) => d === "word" || d === "numbers")) loud.push(`${x[from]} = ${x[to]}`);
      if (doubts(a[from], b[to], from, to).length === 0) quiet.push(`${a[from]} -> ${b[to]}`);
      if (doubts(b[from], a[to], from, to).length === 0) quiet.push(`${b[from]} -> ${a[to]}`);
    }
    expect(loud).toEqual([]);
    expect(quiet).toEqual([]);
  });
});

describe("lo que está bien no da duda", () => {
  it.each<[string, string, TalkLang, TalkLang]>([
    ["Son mil doscientos dólares al mes.", "It's $1,200 a month.", "es", "en"],
    ["The rent is $1,200.", "La renta es de 1.200 dólares.", "en", "es"],
    ["Take one tablet twice a day.", "Tome una tableta dos veces al día.", "en", "es"],
    ["Hace quince días.", "Two weeks ago.", "es", "en"],
    ["Firme aquí, por favor.", "Sign here, please.", "es", "en"],
    ["Hace dos días que no come.", "He hasn't eaten in two days.", "es", "en"],
    ["Llame al nueve uno uno.", "Call 911.", "es", "en"],
  ])("«%s» = «%s»", (a, b, from, to) => expect(doubts(a, b, from, to)).toEqual([]));
  it("un decimal sigue siendo un decimal", () => {
    expect(doubts("Tome 0.250 miligramos.", "Take 250 milligrams.", "es", "en")).toContain("numbers");
    expect(doubts("Tome 1.5 mililitros.", "Take 15 milliliters.", "es", "en")).toContain("numbers");
  });
});

describe("los números en inglés", () => {
  it.each([
    ["a thousand two hundred dollars", "1200 dollars"],
    ["I was born in nineteen ninety two", "I was born in 1992"],
    ["on January 5, twenty twenty seven", "on January 5, 2027"],
    ["ten thirty in the morning", "10:30 in the morning"],
    ["one twenty over eighty", "120 over 80"],
    ["twenty twenty five pills", "20 25 pills"],
    ["a thousand thanks", "a thousand thanks"],
  ])("«%s» -> «%s»", (said, plain) => expect(plainNumbers(said, "en")).toBe(plain));
});

describe("lo largo se traduce entero", () => {
  it("más de un turno va por partes: no se corta en la letra 600 sin decirlo", async () => {
    const asked: string[] = [];
    const engine: TranslatorEngine = {
      hasEmbeddedChatTemplate: () => true,
      isGenerating: () => false,
      generate: async (o) => {
        const last = o.messages!.at(-1)!.content;
        asked.push(last);
        return last.replaceAll("La casa es grande", "The house is big");
      },
    };
    const text = Array.from({ length: 60 }, () => "La casa es grande.").join(" ");
    expect(text.length).toBeGreaterThan(MAX_TALK_CHARS);
    const r = await translateTalk(engine, text, "es", "en", new AbortController().signal);
    expect(r.text.match(/The house is big/g)).toHaveLength(60);
    expect(asked.length).toBeGreaterThan(1);
  });
});

describe("la lengua de una frase corta", () => {
  it("«OK» no decide", () => {
    expect(talkLang("OK gracias", ["es", "en"])).toBe("es");
    expect(talkLang("Fever", ["es", "en"])).toBe("en");
    expect(talkLang("Febre", ["es", "pt"])).toBe("pt");
  });
});
