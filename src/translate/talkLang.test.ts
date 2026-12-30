/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { FRESH_CASES } from "./freshCases";
import { SAFETY_CASES } from "./safetyCases";
import { TALK_CASES } from "./talkCases";
import { talkLang } from "./talkLang";
import type { TalkLang } from "./translate";
import { URGENT_PHRASES } from "./urgentPhrases";

/** Lo que se contesta en una charla: donde menos hay de donde agarrarse. */
const SHORT: Record<TalkLang, string[]> = {
  es: "Sí.|Sí, gracias.|No.|Claro.|Un momento.|Aquí.|No sé.|Me duele.|¿Cuánto?|¿Dónde?|Mañana.|Está bien.|Dos.|Mucho.|Ahora no.|Buenas tardes.|Perfecto.|De acuerdo.|Espere.|No entiendo.".split("|"),
  en: "Yes.|Yes, thank you.|No.|Sure.|One moment.|Here.|I don't know.|It hurts.|How much?|Where?|Tomorrow.|That's fine.|Two.|A lot.|Not now.|Good afternoon.|Perfect.|Got it.|Wait.|I don't understand.".split("|"),
  pt: "Sim.|Sim, obrigado.|Não.|Claro.|Um momento.|Aqui.|Não sei.|Está doendo.|Quanto?|Onde?|Amanhã.|Está bem.|Dois.|Muito.|Agora não.|Boa tarde.|Perfeito.|Certo.|Espere.|Não entendo.".split("|")
};

describe("en qué lengua de la charla se habló", () => {
  for (const [a, b] of [["es", "en"], ["pt", "en"], ["es", "pt"]] as const)
    it(`${a} y ${b}: casi todas, y sin inventar`, () => {
      const texts = [...TALK_CASES, ...SAFETY_CASES, ...FRESH_CASES, ...URGENT_PHRASES].map((c) => c.text);
      const all = ([a, b] as const).flatMap((l) => [...texts.map((t) => t[l]), ...SHORT[l]].map((s) => ({ l, s })));
      const got = all.map((x) => ({ ...x, d: talkLang(x.s, [a, b]) }));
      const wrong = got.filter((x) => x.d !== null && x.d !== x.l).map((x) => x.s);
      expect(wrong.length, wrong.join(" | ")).toBeLessThanOrEqual(2);
      expect(got.filter((x) => x.d === null).length).toBeLessThanOrEqual(8);
    });
  it("«No.» vale en las dos: no se elige", () => {
    expect(talkLang("No.", ["es", "en"])).toBeNull();
    expect(talkLang("…", ["es", "en"])).toBeNull();
  });
});
