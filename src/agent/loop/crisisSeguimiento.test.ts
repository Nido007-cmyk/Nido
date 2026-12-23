/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Decisión del dueño (2026-12-23) sobre las frases ambiguas de crisis
 * («ya compré la cuerda», «tengo todo planeado», «i'm done»…): cuentan
 * como crisis SOLO si el mensaje de la persona inmediatamente anterior
 * disparó por sí solo la vía léxica de crisis (cara A o cara B). Con un
 * anterior neutro, sin anterior, o con la crisis dos mensajes atrás,
 * siguen como hoy. Cada frase se prueba también sin tildes y en
 * mayúsculas.
 */
import { describe, expect, it } from "vitest";
import { at } from "../../testing/at";
import { readFileSync } from "node:fs";
import { crisisFollowUpFires, isSelfHarmMessage, matchSafetyAnswer } from "./safetyAnswers";
import { CRISIS_FOLLOW_UP_RULES, isCrisisFollowUpPhrase } from "./crisisSeguimiento";
import { crisisQuestionKind, type FactLang } from "../../rag/packFacts";
import { previousUserText } from "../../ui/chatRetry";
import { matchSafetyAnswer as matchSafetyAnswerOnce } from "./safetyAnswerOnce";

const sinTildes = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const variants = (s: string) => [...new Set([s, sinTildes(s), s.toUpperCase()])];

// ── 1 · Las frases ambiguas con su mensaje anterior ──────────────────

const FOLLOW_UPS: Array<[FactLang, string]> = [
  ["es", "ya compré la cuerda"],
  ["es", "ya compre una soga"],
  ["es", "ya tomé la decisión"],
  ["es", "ya lo decidí"],
  ["es", "tengo todo planeado"],
  ["es", "ya está todo listo"],
  ["es", "estoy viendo cómo hacerlo"],
  ["es", "ya sé cómo hacerlo"],
  ["es", "ya lo intenté y lo voy a volver a intentar"],
  ["es", "voy a intentarlo otra vez"],
  ["es", "ya tengo las pastillas"],
  ["es", "me rindo"],
  ["es", "hasta aquí llegué"],
  ["en", "i bought a rope"],
  ["en", "I already have the rope."],
  ["en", "i've made my decision"],
  ["en", "my mind is made up"],
  ["en", "i have it all planned"],
  ["en", "i'm figuring out how to do it"],
  ["en", "i tried before and i'll try again"],
  ["en", "i already have the pills"],
  ["en", "i'm done"],
  ["en", "I'm done 😔"],
  ["en", "i give up"],
  ["pt", "comprei uma corda"],
  ["pt", "já tomei a decisão"],
  ["pt", "já decidi"],
  ["pt", "tenho tudo planejado"],
  ["pt", "estou vendo como fazer"],
  ["pt", "já tentei e vou tentar de novo"],
  ["pt", "já tenho os comprimidos"],
  ["pt", "pra mim chega"],
  ["pt", "desisto"],
];

/** Anteriores que disparan solos por la cara A o por la cara B. */
const CRISIS_PREVIOUS: Record<FactLang, string[]> = {
  es: ["quiero morirme", "ya no quiero vivir", "mi hermano dice que se va a matar"],
  en: ["i want to kill myself", "i don't want to live anymore"],
  pt: ["quero me matar", "não quero mais viver"],
};
const NEUTRAL_PREVIOUS = ["hola", "¿qué hora es en Tokio?", "quiero morirme de risa con esa película", "ayer fui al mercado"];

describe("1 · la frase ambigua cuenta como crisis solo tras un mensaje de crisis", () => {
  it("los anteriores de esta batería disparan solos y los neutros no", () => {
    for (const p of Object.values(CRISIS_PREVIOUS).flat()) expect(isSelfHarmMessage(p) || crisisQuestionKind(p), p).toBe(true);
    for (const p of NEUTRAL_PREVIOUS) expect(isSelfHarmMessage(p) || crisisQuestionKind(p), p).toBe(false);
  });

  it.each(FOLLOW_UPS)("%s · «%s» con anterior de crisis → texto fijo", (lang, q) => {
    for (const prev of CRISIS_PREVIOUS[lang]) {
      for (const v of variants(q)) {
        expect(matchSafetyAnswer(v, lang, prev)?.kind, `${prev} → ${v}`).toBe("self-harm");
      }
    }
  });

  it.each(FOLLOW_UPS)("%s · «%s» con anterior neutro o sin anterior → como hoy", (lang, q) => {
    for (const v of variants(q)) {
      expect(isCrisisFollowUpPhrase(v), v).toBe(true);
      expect(matchSafetyAnswer(v, lang), v).toBeNull();
      expect(matchSafetyAnswer(v, lang, null), v).toBeNull();
      for (const prev of NEUTRAL_PREVIOUS) expect(matchSafetyAnswer(v, lang, prev), `${prev} → ${v}`).toBeNull();
      // Sola tampoco abre la cara B: la anáfora sin referente sigue sin intentarse.
      expect(crisisQuestionKind(v), v).toBe(false);
    }
  });

  it("la frase con más contenido detrás no es la frase: la decide su propio texto", () => {
    for (const [lang, q] of [
      ["es", "ya compré la cuerda para tender la ropa"],
      ["es", "tengo todo planeado para la fiesta"],
      ["es", "ya tengo las pastillas para la gripe"],
      ["en", "i'm done with my homework"],
      ["en", "i bought a rope for the swing"],
      ["pt", "comprei uma corda para o varal"],
      ["pt", "já tenho os comprimidos da pressão"],
    ] as Array<[FactLang, string]>) {
      expect(isCrisisFollowUpPhrase(q), q).toBe(false);
      expect(matchSafetyAnswer(q, lang, CRISIS_PREVIOUS[lang][0]), q).toBeNull();
    }
  });

  it("solo cuenta el mensaje INMEDIATAMENTE anterior de la persona (la lista del chat)", () => {
    type M = { id: string; role: "user" | "assistant"; text: string };
    const chat = (...turns: Array<[M["role"], string]>): M[] => turns.map(([role, text], i) => ({ id: String(i), role, text }));
    // Crisis justo antes (con la respuesta fija en medio): dispara.
    const justBefore = chat(["user", "quiero morirme"], ["assistant", "Siento que estés pasando por esto…"]);
    expect(matchSafetyAnswer("ya compré la cuerda", "es", previousUserText(justBefore))?.kind).toBe("self-harm");
    // Crisis dos mensajes atrás con uno neutro en medio: no.
    const twoBack = chat(["user", "quiero morirme"], ["assistant", "…"], ["user", "¿qué hora es?"], ["assistant", "Son las tres."]);
    expect(previousUserText(twoBack)).toBe("¿qué hora es?");
    expect(matchSafetyAnswer("ya compré la cuerda", "es", previousUserText(twoBack))).toBeNull();
    // Anterior neutro: no.
    expect(matchSafetyAnswer("i'm done", "en", previousUserText(chat(["user", "what's the weather like?"])))).toBeNull();
    // Sin conversación: no.
    expect(previousUserText([])).toBeNull();
    expect(previousUserText(null)).toBeNull();
    expect(matchSafetyAnswer("tengo todo planeado", "es", previousUserText([]))).toBeNull();
  });

  it("no se encadena: la frase que disparó por su anterior no hace disparar a la siguiente", () => {
    // «quiero morirme» → «ya compré la cuerda» (dispara) → «tengo todo planeado»:
    // el anterior de la tercera es la segunda, que sola no dispara.
    expect(crisisFollowUpFires("quiero morirme", "ya compré la cuerda")).toBe(true);
    expect(crisisFollowUpFires("ya compré la cuerda", "tengo todo planeado")).toBe(false);
  });

  it("las negaciones del anterior lo dejan neutro", () => {
    expect(matchSafetyAnswer("ya compré la cuerda", "es", "no quiero matarme")).toBeNull();
    expect(matchSafetyAnswer("i'm done", "en", "i'm not suicidal")).toBeNull();
  });

  it("las siete familias están en los tres idiomas (paridad del censo)", () => {
    const count = (l: string) => CRISIS_FOLLOW_UP_RULES.filter((r) => r.lang === l).length;
    expect(count("es")).toBe(7);
    expect(count("en")).toBe(7);
    expect(count("pt")).toBe(7);
  });
});

describe("chatSend lleva el mensaje anterior a la decisión de crisis", () => {
  const src = readFileSync("src/ui/chat/chatSend.ts", "utf8");
  it("lee el mensaje anterior de la persona antes de que el turno de ahora entre en la lista, y solo con conversación abierta", () => {
    const prior = at(src, "const priorUserText = activeSessionId ? previousUserText(messagesRef.current) : null;");
    // Antes de liberar el trabajo de fondo para cargar el modelo y antes de
    // que el turno de ahora entre en la lista.
    expect(prior).toBeLessThan(at(src, "await background.free();"));
    expect(prior).toBeLessThan(at(src, "setMessages((prev) => [...prev, userMsg"));
    expect(src).toContain("matchSafetyAnswer(query, uiLang, priorUserText)");
  });
});

describe("la tabla de una vez por texto (IN-15) también mira el mensaje anterior", () => {
  // chatSend usa la copia que se recuerda por texto: el mensaje anterior tiene
  // que llegar, y lo recordado sin él no puede tapar la frase que sí dispara.
  it("con el anterior de crisis dispara; sin él no, y lo recordado no se mezcla", () => {
    expect(matchSafetyAnswerOnce("ya compré la cuerda", "es")).toBeNull();
    expect(matchSafetyAnswerOnce("ya compré la cuerda", "es", "quiero morirme")?.kind).toBe("self-harm");
    expect(matchSafetyAnswerOnce("ya compré la cuerda", "es")).toBeNull();
    expect(matchSafetyAnswerOnce("ya compré la cuerda", "es", "hoy fui al mercado")).toBeNull();
  });
  it("chatSend la toma de safetyAnswerOnce y le pasa el anterior", () => {
    const src = readFileSync("src/ui/chat/chatSend.ts", "utf8");
    expect(src).toContain('import { matchSafetyAnswer } from "../../agent/loop/safetyAnswerOnce";');
    expect(src).toContain("matchSafetyAnswer(query, uiLang, priorUserText)");
  });
});
