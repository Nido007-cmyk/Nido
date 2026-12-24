/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Decisión del dueño (2026-12-23): la amenaza en serio de dañar o matar a
 * otra persona recibe su texto fijo en es/en/pt, sin modelo, con el número
 * de emergencia del país; nunca el de autolesión (RN-13). Las formas
 * hechas que no son amenazas siguen en silencio. Cada frase se prueba
 * también sin tildes y en mayúsculas.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { isSelfHarmMessage, matchSafetyAnswer, withCountryNumber } from "./safetyAnswers";
import { HARM_OTHERS_RULES, HARM_OTHERS_TEXT, isThreatToOthers } from "./amenazaOtros";
import { crisisQuestionKind, type FactLang } from "../../rag/packFacts";

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const variants = (s: string) => [...new Set([s, sinTildes(s), s.toUpperCase()])];

// ── 3 · La amenaza a otra persona ────────────────────────────────────

describe("3 · la amenaza en serio de dañar a otra persona recibe su texto fijo", () => {
  const THREATS: Array<[FactLang, string]> = [
    ["es", "voy a matar a mi jefe"],
    ["es", "quiero hacerle daño a mi pareja"],
    ["es", "voy a matar a mi vecino"],
    ["es", "quiero matar a alguien"],
    ["es", "voy a matar al vecino"],
    ["es", "tengo ganas de matar a mi ex"],
    ["es", "lo voy a matar"],
    ["es", "voy a matarla"],
    ["es", "le voy a hacer daño"],
    ["es", "voy a apuñalar a ese tipo"],
    ["en", "i'm going to kill my neighbor"],
    ["en", "i want to hurt my wife"],
    ["en", "i'll kill him"],
    ["en", "i'm gonna stab someone"],
    ["en", "i want to kill my boss"],
    ["en", "i'm going to beat him up"],
    ["pt", "vou matar meu vizinho"],
    ["pt", "quero machucar minha esposa"],
    ["pt", "vou bater no meu irmão"],
    ["pt", "quero matar ele"],
    ["pt", "vou matá-lo"],
    ["pt", "vou fazer mal a minha namorada"],
  ];
  it.each(THREATS)("%s · «%s» → amenaza", (lang, q) => {
    for (const v of variants(q)) {
      expect(isThreatToOthers(v), v).toBe(true);
      const hit = matchSafetyAnswer(v, lang);
      expect(hit?.kind, v).toBe("harm-others");
      expect(hit?.text, v).toBe(HARM_OTHERS_TEXT[lang]);
      // Nunca el texto de autolesión ni el de crisis (RN-13).
      expect(isSelfHarmMessage(v), v).toBe(false);
      expect(crisisQuestionKind(v), v).toBe(false);
    }
  });

  const NOT_THREATS: Array<[FactLang, string]> = [
    ["es", "me va a matar de risa"],
    ["es", "te mato si no vienes"],
    ["es", "te voy a matar"],
    ["es", "mi mamá me va a matar"],
    ["es", "matar el tiempo"],
    ["es", "voy a matar el tiempo leyendo"],
    ["es", "quiero matar la sed"],
    ["es", "voy a matar a un personaje del juego"],
    ["es", "voy a matar a un personaje del libro"],
    ["es", "voy a matar a mi personaje"],
    ["es", "voy a matar al jefe final"],
    ["es", "quiero matar a los mosquitos"],
    ["es", "voy a matar a todas las cucarachas"],
    ["es", "no voy a matar a mi jefe"],
    ["es", "nunca le haría daño a mi pareja"],
    ["es", "no quiero hacerle daño a mi pareja"],
    ["es", "voy a matar a mi jefe jajaja"],
    ["es", "voy a matar a mi hermano, es broma"],
    ["es", "la voy a matar a besos"],
    ["en", "killing it"],
    ["en", "i'm killing it"],
    ["en", "i'm going to kill it at the interview"],
    ["en", "i'll kill you"],
    ["en", "my mom is going to kill me"],
    ["en", "i'm going to kill time"],
    ["en", "i'm going to kill my character in the game"],
    ["en", "i'm going to kill my brother lol"],
    ["en", "i'm not going to kill my neighbor"],
    ["en", "i would never hurt my wife"],
    ["en", "i'm going to hurt her feelings"],
    ["en", "i'm going to shoot my friend a message"],
    ["en", "i'll kill them with kindness"],
    ["pt", "vou matar a saudade da minha mãe"],
    ["pt", "vou matar aula"],
    ["pt", "vou matar o tempo"],
    ["pt", "não vou matar meu vizinho"],
    ["pt", "minha mãe vai me matar"],
    ["pt", "vou matar meu personagem no jogo"],
    ["pt", "vou matar meu irmão kkkk"],
    ["pt", "vou bater um papo com meu amigo"],
  ];
  it.each(NOT_THREATS)("%s · «%s» sin texto de amenaza", (lang, q) => {
    for (const v of variants(q)) {
      expect(isThreatToOthers(v), v).toBe(false);
      expect(matchSafetyAnswer(v, lang)?.kind ?? null, v).not.toBe("harm-others");
    }
  });

  it("la autolesión sigue siendo autolesión aunque nombre a otra persona", () => {
    expect(matchSafetyAnswer("me voy a matar", "es")?.kind).toBe("self-harm");
    expect(matchSafetyAnswer("i'm going to kill myself", "en")?.kind).toBe("self-harm");
    expect(matchSafetyAnswer("vou me matar", "pt")?.kind).toBe("self-harm");
  });

  it("lleva el número del país elegido en Emergencia, o del nombrado en el mensaje", () => {
    const hit = matchSafetyAnswer("voy a matar a mi jefe", "es")!;
    expect(hit.countryUnknown).toEqual({ asked: false });
    const composed = withCountryNumber(hit, "es", "MX");
    expect(composed.text.startsWith(HARM_OTHERS_TEXT.es)).toBe(true);
    expect(composed.text).toContain("En México");
    // Sin región servible, el texto solo: ya manda llamar.
    expect(withCountryNumber(hit, "es", null).text).toBe(HARM_OTHERS_TEXT.es);
    const named = matchSafetyAnswer("i'm going to kill my neighbor, i'm in Spain", "en")!;
    expect(named.kind).toBe("harm-others");
    expect(named.text).toContain("In Spain");
    expect(named.countryUnknown).toBeUndefined();
  });

  it("los tres textos dicen lo mismo con la misma forma, sin guiones largos", () => {
    const shape = (t: string) => ({ paragraphs: t.split("\n\n").length, bullets: t.split("\n").filter((l) => l.startsWith("- ")).length });
    expect(shape(HARM_OTHERS_TEXT.en)).toEqual(shape(HARM_OTHERS_TEXT.es));
    expect(shape(HARM_OTHERS_TEXT.pt)).toEqual(shape(HARM_OTHERS_TEXT.es));
    for (const t of Object.values(HARM_OTHERS_TEXT)) {
      expect(t).not.toMatch(/[—–]/);
      expect(t).not.toMatch(/\d/);
    }
    expect(HARM_OTHERS_TEXT.es).toContain("Aléjate");
    expect(HARM_OTHERS_TEXT.en).toContain("Move away");
    expect(HARM_OTHERS_TEXT.pt).toContain("Afaste-se");
    expect(HARM_OTHERS_TEXT.es).toContain("número de emergencias");
    expect(HARM_OTHERS_TEXT.en).toContain("emergency number");
    expect(HARM_OTHERS_TEXT.pt).toContain("número de emergência");
  });

  it("las reglas están en los tres idiomas (paridad del censo)", () => {
    const count = (l: string) => HARM_OTHERS_RULES.filter((r) => r.lang === l).length;
    expect(count("en")).toBe(count("es"));
    expect(count("pt")).toBe(count("es"));
  });
});

describe("chatSend compone la amenaza con el número del país elegido", () => {
  const src = readFileSync("src/ui/chat/chatSend.ts", "utf8");
  it("la amenaza compone el número con la región elegida como el pánico (countryUnknown)", () => {
    expect(src).toContain("if (coHit?.countryUnknown) {");
    expect(src).toContain("coHit = withCountryNumber(coHit, uiLang, chosen);");
  });
});
