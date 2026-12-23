/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it, vi } from "vitest";
import {
  chunkPhonemes,
  FIRST_BATCH_UTTERANCES,
  FIRST_CHUNK_SOFT_LIMIT,
  splitLongSentence,
  splitSentences,
  TARGET_PHONEMES,
  textToUtterances,
  utteranceSteps,
  WORDS_PER_PIECE,
  YIELD_AFTER_MS,
} from "./phonemize";
import { KOKORO_MAX_PHONEMES, KOKORO_VOCAB, phonemesToIds } from "./vocab";

describe("voz Kokoro: del texto a los números del modelo", () => {
  it("parte en frases y guarda la puntuación", () => {
    expect(splitSentences("Hola. ¿Cómo estás? Bien! Adiós…")).toEqual(["Hola.", "¿Cómo estás?", "Bien!", "Adiós…"]);
    expect(splitSentences("... !!")).toEqual([]);
  });

  it("ningún trozo pasa del tope del modelo; la primera frase se corta antes", () => {
    const long = Array.from({ length: 300 }, (_, i) => (i % 10 === 9 ? "abc," : "abc")).join(" ");
    const first = chunkPhonemes(long, { first: true });
    const later = chunkPhonemes(long);
    for (const c of [...first, ...later]) expect([...c].length).toBeLessThanOrEqual(KOKORO_MAX_PHONEMES);
    expect([...first[0]].length).toBeGreaterThanOrEqual(FIRST_CHUNK_SOFT_LIMIT);
    expect([...first[0]].length).toBeLessThan([...later[0]].length);
    expect([...later[0]].length).toBeLessThanOrEqual(TARGET_PHONEMES);
    // Una «palabra» imposible de larga también se parte.
    for (const c of chunkPhonemes("a".repeat(1200))) expect([...c].length).toBeLessThanOrEqual(KOKORO_MAX_PHONEMES);
  });

  it("los números salen de la tabla del modelo", () => {
    expect(phonemesToIds("hˈola")).toEqual([KOKORO_VOCAB.h, KOKORO_VOCAB["ˈ"], KOKORO_VOCAB.o, KOKORO_VOCAB.l, KOKORO_VOCAB.a]);
    expect(phonemesToIds("a☃b")).toEqual([KOKORO_VOCAB.a, KOKORO_VOCAB.b]);
  });

  it("una respuesta en cada idioma da frases con números válidos", async () => {
    for (const [text, lang] of [
      ["Hola, ¿cómo estás? Llama al 911 si es urgente.", "es"],
      ["Olá, tudo bem? Ligue 192 se for urgente.", "pt"],
      ["Hello, how are you? Call 911 if it is urgent.", "en"],
    ] as const) {
      const utts = await textToUtterances(text, lang);
      expect(utts.length, lang).toBeGreaterThan(0);
      for (const u of utts) {
        // Ningún sonido se pierde por no estar en la tabla del modelo.
        for (const ch of u.phonemes) expect(KOKORO_VOCAB[ch], `${lang}: «${ch}» en ${u.phonemes}`).toBeDefined();
        expect(u.ids.length).toBeGreaterThan(0);
        expect(u.ids.length).toBeLessThanOrEqual(KOKORO_MAX_PHONEMES);
        for (const id of u.ids) {
          expect(id).toBeGreaterThanOrEqual(1);
          expect(id).toBeLessThanOrEqual(177);
        }
      }
    }
    const es = await textToUtterances("Hola, ¿cómo estás? Todo bien.", "es");
    expect(es.map((u) => u.phonemes)).toEqual(["ˈola, kˈomo estˈas?", "tˈoðo bjˈen."]);
  });

  it("solo puntuación no se manda a leer", async () => {
    expect(await textToUtterances("... ¿? !!", "es")).toEqual([]);
  });
});

describe("voz Kokoro: preparar sin congelar la pantalla", () => {
  it("una frase larga se parte en grupos de pocas palabras, mejor tras una coma", () => {
    const words = Array.from({ length: 95 }, (_, i) => `p${i}`);
    words[50] += ",";
    const pieces = splitLongSentence(words.join(" "));
    expect(pieces.every((p) => p.split(" ").length <= WORDS_PER_PIECE)).toBe(true);
    expect(pieces.join(" ")).toBe(words.join(" "));
    expect(pieces[0].endsWith("p29")).toBe(true);
    expect(pieces[1].endsWith("p50,")).toBe(true);
    expect(splitLongSentence("hola qué tal")).toEqual(["hola qué tal"]);
    expect(splitLongSentence("   ")).toEqual([]);
  });

  it("cada tramo trabaja un grupo de palabras: 4.000 palabras seguidas no van de una vez", () => {
    const steps = [...utteranceSteps("casa ".repeat(4000), "es")];
    expect(steps.length).toBeGreaterThan(4000 / WORDS_PER_PIECE);
    for (const u of steps.flat()) expect(u.ids.length).toBeLessThanOrEqual(509);
  });

  it("cede el turno a la interfaz cuando lleva trabajando un rato, y no antes", async () => {
    let clock = 0;
    const pause = vi.fn(async () => {});
    await textToUtterances("Hola. Adiós.", "es", { yieldToUi: pause, now: () => clock });
    expect(pause).not.toHaveBeenCalled();
    const slow = () => (clock += YIELD_AFTER_MS);
    const pause2 = vi.fn(async () => {});
    const utts = await textToUtterances("Hola. Adiós. Hasta luego.", "es", { yieldToUi: pause2, now: slow });
    expect(pause2.mock.calls.length).toBeGreaterThanOrEqual(3);
    expect(utts.map((u) => u.phonemes)).toEqual(["ˈola.", "aðjˈos.", "ˈasta lwˈeɣo."]);
  });

  it("el inglés pide el pronunciador cargado antes de empezar", () => {
    expect(() => [...utteranceSteps("hi", "en")]).toThrow("englishPhonemizerMissing");
    expect([...utteranceSteps("hi", "en", () => "ˈhaɪ")].flat().map((u) => u.phonemes)).toEqual(["hˈI"]);
  });
});

describe("K-11: el principio de la lectura llega antes de preparar el resto", () => {
  it("onFirst recibe los primeros trozos en cuanto están, y son el principio exacto del total", async () => {
    let clock = 0;
    let pauses = 0;
    let pausesAtFirst = -1;
    let first: { ids: number[]; text: string }[] = [];
    const sentence = "El paciente debe beber agua cada hora y descansar a la sombra. ";
    const all = await textToUtterances(sentence.repeat(40), "es", {
      yieldToUi: async () => {
        pauses++;
      },
      now: () => (clock += 10),
      onFirst: (f) => {
        first = f;
        pausesAtFirst = pauses;
      },
    });
    expect(first.length).toBe(FIRST_BATCH_UTTERANCES);
    expect(all.slice(0, first.length)).toEqual(first);
    // Llegó al principio, no al final: quedaban casi todas las pausas.
    expect(pausesAtFirst).toBeGreaterThanOrEqual(0);
    expect(pausesAtFirst).toBeLessThan(pauses / 4);
  });

  it("con menos trozos que el lote, onFirst llega una vez con todos", async () => {
    const onFirst = vi.fn();
    const all = await textToUtterances("Hola.", "es", { onFirst });
    expect(onFirst).toHaveBeenCalledTimes(1);
    expect(onFirst.mock.calls[0][0]).toEqual(all);
  });
});
