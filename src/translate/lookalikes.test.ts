/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
/** Auditoría 2026-12-31: una medida, un plazo o un alimento por el de al lado, con los números bien. */
import { describe, expect, it } from "vitest";
import { phrasePair } from "../agent/instant/phrases";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";
import { CONTEXT_CASES } from "./contextCases";
import { FINAL_CASES } from "./finalCases";
import { FRESH_CASES } from "./freshCases";
import { lookalikeChanged } from "./lookalikes";
import { SAFETY_CASES } from "./safetyCases";
import { TALK_CASES } from "./talkCases";
import { doubtsOf, type TalkLang } from "./translate";
import { URGENT_PHRASES } from "./urgentPhrases";

type Three = Record<TalkLang, string>;
const row = (e: string, n: string, p: string): Three => ({ es: e, en: n, pt: p });
const WAYS: readonly [TalkLang, TalkLang][] = [["es", "en"], ["es", "pt"], ["en", "es"], ["en", "pt"], ["pt", "es"], ["pt", "en"]];

/** Parejas que solo se distinguen en la palabra que importa. */
const PAIRS: readonly [string, Three, Three][] = [
  ["semana / mes", row("Vuelva en dos semanas.", "Come back in two weeks.", "Volte em duas semanas."), row("Vuelva en dos meses.", "Come back in two months.", "Volte em dois meses.")],
  ["hora / día", row("Una cada 8 horas.", "One every 8 hours.", "Um a cada 8 horas."), row("Una cada 8 días.", "One every 8 days.", "Um a cada 8 dias.")],
  ["cucharadita / cucharada", row("Dele una cucharadita.", "Give him one teaspoon.", "Dê uma colher de chá."), row("Dele una cucharada.", "Give him one tablespoon.", "Dê uma colher de sopa.")],
  ["mg / g", row("Tome 5 mg.", "Take 5 mg.", "Tome 5 mg."), row("Tome 5 gramos.", "Take 5 grams.", "Tome 5 gramas.")],
  ["ml / l", row("Beba 200 ml.", "Drink 200 ml.", "Beba 200 ml."), row("Beba 200 litros.", "Drink 200 liters.", "Beba 200 litros.")],
  ["mañana / noche", row("Tómela por la mañana.", "Take it in the morning.", "Tome de manhã."), row("Tómela por la noche.", "Take it at night.", "Tome à noite.")],
  ["antes / después", row("Tómela antes de comer.", "Take it before eating.", "Tome antes de comer."), row("Tómela después de comer.", "Take it after eating.", "Tome depois de comer.")],
  ["cacahuate / almendra", row("Es alérgico al cacahuate.", "He is allergic to peanuts.", "Ele é alérgico a amendoim."), row("Es alérgico a la almendra.", "He is allergic to almonds.", "Ele é alérgico a amêndoas.")],
  ["leche / huevo", row("Es alérgica a la leche.", "She is allergic to milk.", "Ela é alérgica a leite."), row("Es alérgica al huevo.", "She is allergic to eggs.", "Ela é alérgica a ovos.")],
  ["abierto / cerrado", row("Está abierto.", "It is open.", "Está aberto."), row("Está cerrado.", "It is closed.", "Está fechado.")],
];

describe("una palabra por la de al lado", () => {
  for (const [name, a, b] of PAIRS) {
    it.each(WAYS)(`${name}: %s → %s`, (from, to) => {
      expect(doubtsOf(a[from], b[to], from, to)).toContain("word");
      expect(doubtsOf(b[from], a[to], from, to)).toContain("word");
      expect(doubtsOf(a[from], a[to], from, to)).not.toContain("word");
      expect(doubtsOf(b[from], b[to], from, to)).not.toContain("word");
    });
  }

  it("ninguna de las frases bien traducidas del banco levanta esta duda", () => {
    const texts: Three[] = [...SAFETY_CASES, ...FINAL_CASES, ...FRESH_CASES, ...CONTEXT_CASES, ...TALK_CASES, ...URGENT_PHRASES]
      .map((c) => (c as { text?: unknown }).text)
      .filter((x): x is Three => typeof x === "object" && x !== null && ["es", "en", "pt"].every((l) => typeof (x as Record<string, unknown>)[l] === "string"));
    expect(texts.length).toBeGreaterThan(150);
    const wrong = texts.flatMap((x) => WAYS.filter(([f, t]) => lookalikeChanged(x[f], x[t], f, t)).map(([f, t]) => `${x[f]} → ${x[t]}`));
    expect(wrong).toEqual([]);
  });

  it("la hora no es una duración, y nombrar dos no es cambiarlas", () => {
    expect(lookalikeChanged("Às 3 horas da tarde, por 2 dias.", "At 3 in the afternoon, for 2 days.", "pt", "en")).toBe(false);
    expect(lookalikeChanged("Antes y después de comer.", "After eating.", "es", "en")).toBe(false);
    expect(phrasePair("gracias", "es", "en")).toBeTruthy();
  });

  it("la duda se dice en los tres idiomas", () => {
    for (const l of [es, en, pt]) expect(l.translate.doubts.word.length).toBeGreaterThan(20);
  });
});
