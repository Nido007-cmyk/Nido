/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect, vi } from "vitest";

vi.mock("expo-speech", () => ({
  speak: vi.fn(),
  stop: vi.fn().mockResolvedValue(undefined),
  getAvailableVoicesAsync: vi.fn().mockResolvedValue([]),
}));
vi.mock("../i18n", () => ({ default: { language: "es" } }));

import * as Speech from "expo-speech";
import {
  chooseVoice,
  cleanForSpeech,
  speechLocaleFor,
  splitForSpeech,
  speakAloud,
  stopSpeaking,
  MAX_SPOKEN_CHARS,
  __resetVoiceCacheForTests,
  __setKokoroForTests,
} from "./tts";

// Las pruebas de la voz del sistema corren sin Kokoro (como un teléfono
// que no lo ha descargado); las de Kokoro ponen su propio doble.
const noKokoro = { speak: vi.fn(async () => ({ started: false as const, reason: "no-model" as const })), stop: vi.fn(async () => {}) };
__setKokoroForTests(noKokoro);

describe("speechLocaleFor (F1 M-3)", () => {
  it("cada idioma de la app lee con su variante regional", () => {
    expect(speechLocaleFor("es")).toBe("es-MX");
    expect(speechLocaleFor("en")).toBe("en-US");
    expect(speechLocaleFor("pt")).toBe("pt-BR");
    expect(speechLocaleFor("pt-BR")).toBe("pt-BR");
    expect(speechLocaleFor("de")).toBe("en-US");
    expect(speechLocaleFor(undefined)).toBe("en-US");
  });
});

describe("cleanForSpeech", () => {
  it("elimina bloques de código", () => {
    const out = cleanForSpeech("Mira:\n```js\nconst x = 1;\n```\nListo.");
    expect(out).not.toContain("const x");
    expect(out).toContain("Mira");
    expect(out).toContain("Listo");
  });

  it("limpia markdown en línea", () => {
    expect(cleanForSpeech("**negrita** y *cursiva*")).toBe("negrita y cursiva");
    expect(cleanForSpeech("[NIDO](https://ejemplo.com)")).toBe("NIDO");
    expect(cleanForSpeech("`código` inline")).toBe("código inline");
  });

  it("auditoría 2026-12-15 (MF13): ya no corta a 2000; solo un tope de seguridad", () => {
    expect(cleanForSpeech("a ".repeat(3000)).length).toBeGreaterThan(5000);
    expect(cleanForSpeech("a".repeat(30_000)).length).toBe(MAX_SPOKEN_CHARS);
  });

  it("devuelve vacío si no hay texto útil", () => {
    expect(cleanForSpeech("   ")).toBe("");
    expect(cleanForSpeech("```\n```")).toBe("");
  });
});

describe("cleanForSpeech: el razonamiento no se lee (auditoría 0.1.93)", () => {
  it("lee solo la respuesta de un turno que razonó", () => {
    const out = cleanForSpeech("<think>\nOkay, 3 boxes of 12 is 36, minus 7 is 29.\n</think>\n\nMe quedan 29 huevos.");
    expect(out).toBe("Me quedan 29 huevos.");
  });

  it("plantillas que abren el bloque en el prompt: solo llega el cierre", () => {
    expect(cleanForSpeech("3 x 12 = 36; 36 - 7 = 29.</think>Quedan 29.")).toBe("Quedan 29.");
  });

  it("un razonamiento que no terminó no se lee", () => {
    expect(cleanForSpeech("<think>\nLet me see, the user asks")).toBe("");
  });

  it("una respuesta sin razonamiento se lee igual que antes", () => {
    expect(cleanForSpeech("Hola. **Todo** bien.")).toBe("Hola. Todo bien.");
  });
});


describe("bloque 3 (0.1.112): chooseVoice descarta las voces de red y prefiere las locales", () => {
  const V = (identifier: string, language: string, name = identifier) => ({ identifier, name, language });

  it("con las dos variantes del motor de Google elige la local", () => {
    const voices = [V("es-us-x-esd-network", "es-US"), V("es-us-x-esd-local", "es-US"), V("en-us-x-sfg-network", "en-US")];
    expect(chooseVoice(voices, "es-MX")).toBe("es-us-x-esd-local");
  });

  it("nunca elige una voz marcada de red, aunque sea la del locale exacto", () => {
    const voices = [V("pt-br-x-afs-network", "pt-BR"), V("pt-pt-x-sfs-local", "pt-PT")];
    expect(chooseVoice(voices, "pt-BR")).toBe("pt-pt-x-sfs-local");
  });

  it("si todas las del idioma son de red, no pasa voz (null)", () => {
    expect(chooseVoice([V("en-us-x-iom-network", "en-US")], "en-US")).toBeNull();
  });

  it("un motor sin marca (otro fabricante) sigue eligiendo por idioma, como antes", () => {
    const voices = [V("SMTl01", "es-ES"), V("SMTm02", "es-MX")];
    expect(chooseVoice(voices, "es-MX")).toBe("SMTm02");
  });
});

describe("speakAloud con onEnd (0.1.117, botón «Escuchar»)", () => {
  it("pasa los avisos de fin a expo-speech y llama a onEnd una sola vez", async () => {
    const Speech = await import("expo-speech");
    const { speakAloud } = await import("./tts");
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockClear();
    const onEnd = vi.fn();
    await speakAloud("Hola, esto es una prueba.", onEnd);
    expect(speak).toHaveBeenCalledTimes(1);
    const opts = speak.mock.calls[0][1] as { onDone: () => void; onStopped: () => void; onError: () => void };
    opts.onDone();
    opts.onStopped();
    opts.onError();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("sin nada que leer avisa del fin sin llamar a expo-speech", async () => {
    const Speech = await import("expo-speech");
    const { speakAloud } = await import("./tts");
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockClear();
    const onEnd = vi.fn();
    await speakAloud("```\ncódigo\n```", onEnd);
    expect(speak).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("auditoría 2026-12-15 (MF13): una respuesta larga se lee entera", () => {
  it("parte en trozos de hasta 3500 en final de frase, sin perder texto", () => {
    const sentence = "Esta es una frase de prueba bastante normal. ";
    const text = sentence.repeat(200).trim();
    const parts = splitForSpeech(text);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.every((p) => p.length <= 3500)).toBe(true);
    expect(parts.every((p) => p.endsWith("."))).toBe(true);
    expect(parts.join(" ").replace(/\s+/g, " ")).toBe(text.replace(/\s+/g, " "));
  });

  it("un texto sin espacios se corta igual, sin bucle", () => {
    const parts = splitForSpeech("x".repeat(8000));
    expect(parts.map((p) => p.length)).toEqual([3500, 3500, 1000]);
  });

  it("speakAloud encadena los trozos y avisa del final una sola vez", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation((_t: string, o: { onDone: () => void }) => o.onDone());
    const onEnd = vi.fn();
    await speakAloud("Frase corta de prueba. ".repeat(400), onEnd);
    expect(speak.mock.calls.length).toBeGreaterThan(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("parar en el primer trozo no sigue con los demás", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation((_t: string, o: { onStopped: () => void }) => o.onStopped());
    const onEnd = vi.fn();
    await speakAloud("Frase corta de prueba. ".repeat(400), onEnd);
    expect(speak).toHaveBeenCalledTimes(1);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("auditoría 2026-12-15 (MF14): una lista de voces vacía no se queda guardada", () => {
  it("si al principio no hay voces y luego sí, la segunda lectura usa la voz local", async () => {
    __resetVoiceCacheForTests();
    const voices = Speech.getAvailableVoicesAsync as unknown as ReturnType<typeof vi.fn>;
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation((_t: string, o: { onDone: () => void }) => o.onDone());
    voices.mockResolvedValueOnce([]);
    await speakAloud("Hola.");
    voices.mockResolvedValueOnce([{ identifier: "es-mx-local", language: "es-MX", name: "local", quality: "Default" }]);
    await speakAloud("Hola otra vez.");
    expect(speak.mock.calls[1][1].voice).toBe("es-mx-local");
  });
});

describe("voz Kokoro primero, la del sistema de respaldo", () => {
  it("con la lengua ya sabida (traductor cara a cara) no la adivina por el texto", async () => {
    const kokoro = { speak: vi.fn(async (_t: string, _l: unknown) => ({ started: true as const })), stop: vi.fn(async () => {}) };
    __setKokoroForTests(kokoro);
    await speakAloud("No.", undefined, { language: "en" });
    expect(kokoro.speak.mock.calls[0][1]).toBe("en");
    __setKokoroForTests(noKokoro);
  });

  it("con Kokoro listo, lee con Kokoro en el idioma de la app y no toca la voz del sistema", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    let finish: () => void = () => {};
    const kokoro = {
      speak: vi.fn(async (_t: string, _l: unknown, onEnd: () => void) => {
        finish = onEnd;
        return { started: true as const };
      }),
      stop: vi.fn(async () => {}),
    };
    __setKokoroForTests(kokoro);
    const onEnd = vi.fn();
    await speakAloud("**Hola**, esto es una prueba.", onEnd);
    expect(kokoro.speak).toHaveBeenCalledTimes(1);
    expect(kokoro.speak.mock.calls[0][0]).toBe("Hola, esto es una prueba.");
    expect(kokoro.speak.mock.calls[0][1]).toBe("es");
    expect(speak).not.toHaveBeenCalled();
    finish();
    finish();
    expect(onEnd).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });

  it("si Kokoro no puede (falta, no cabe o falla), lee la voz del sistema", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    for (const kokoro of [
      { speak: vi.fn(async () => ({ started: false as const, reason: "no-memory" as const })), stop: vi.fn(async () => {}) },
      { speak: vi.fn(async () => Promise.reject(new Error("roto"))), stop: vi.fn(async () => {}) },
    ]) {
      __setKokoroForTests(kokoro);
      await speakAloud("Hola.", () => {});
    }
    expect(speak).toHaveBeenCalledTimes(2);
    __setKokoroForTests(noKokoro);
  });

  it("parar mientras Kokoro prepara la lectura: no suena ninguna voz y onEnd llega una vez", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    let release: () => void = () => {};
    const kokoro = {
      speak: vi.fn(
        () =>
          new Promise<{ started: false; reason: "cancelled" }>((r) => {
            release = () => r({ started: false, reason: "cancelled" });
          }),
      ),
      stop: vi.fn(async () => {}),
    };
    __setKokoroForTests(kokoro);
    const onEnd = vi.fn();
    const pending = speakAloud("Una respuesta larga.", onEnd);
    await new Promise((r) => setTimeout(r, 0));
    stopSpeaking();
    release();
    await pending;
    expect(speak).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });

  it("parar mientras se elige la voz del sistema: tampoco suena", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    const kokoro = {
      speak: vi.fn(async () => {
        stopSpeaking();
        return { started: false as const, reason: "no-model" as const };
      }),
      stop: vi.fn(async () => {}),
    };
    __setKokoroForTests(kokoro);
    const onEnd = vi.fn();
    await speakAloud("Hola.", onEnd);
    expect(speak).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });

  it("la práctica de RCP lee siempre con la voz del sistema", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    const kokoro = { speak: vi.fn(async () => ({ started: true as const })), stop: vi.fn(async () => {}) };
    __setKokoroForTests(kokoro);
    await speakAloud("Uno, dos, tres.", undefined, { systemVoiceOnly: true });
    expect(kokoro.speak).not.toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });

  it("parar corta las dos voces", () => {
    const stop = Speech.stop as unknown as ReturnType<typeof vi.fn>;
    stop.mockClear();
    const kokoro = { speak: vi.fn(), stop: vi.fn(async () => {}) };
    __setKokoroForTests(kokoro as never);
    stopSpeaking();
    expect(stop).toHaveBeenCalled();
    expect(kokoro.stop).toHaveBeenCalled();
    __setKokoroForTests(noKokoro);
  });
});

describe("Kokoro falla antes de sonar (pasada como usuario, 2026-12-16)", () => {
  it("la lectura sigue con la voz del sistema en vez de quedarse muda", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    let finish: (e: unknown) => void = () => {};
    const kokoro = {
      speak: vi.fn(async (_t: string, _l: unknown, onEnd: (e: unknown) => void) => {
        finish = onEnd;
        return { started: true as const };
      }),
      stop: vi.fn(async () => {}),
    };
    __setKokoroForTests(kokoro);
    const onEnd = vi.fn();
    await speakAloud("Hola, esto es una prueba.", onEnd);
    expect(speak).not.toHaveBeenCalled();
    finish({ outcome: "error", played: false });
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
    expect(speak.mock.calls[0][0]).toBe("Hola, esto es una prueba.");
    expect(onEnd).not.toHaveBeenCalled();
    speak.mock.calls[0][1].onDone();
    expect(onEnd).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });

  it("si ya sonó algo, o si se paró, no se lee otra vez", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    for (const end of [{ outcome: "error", played: true }, { outcome: "stopped", played: true }]) {
      speak.mockReset();
      let finish: (e: unknown) => void = () => {};
      __setKokoroForTests({
        speak: vi.fn(async (_t: string, _l: unknown, onEnd: (e: unknown) => void) => {
          finish = onEnd;
          return { started: true as const };
        }),
        stop: vi.fn(async () => {}),
      });
      const onEnd = vi.fn();
      await speakAloud("Hola.", onEnd);
      finish(end);
      await new Promise((r) => setTimeout(r, 0));
      expect(speak).not.toHaveBeenCalled();
      expect(onEnd).toHaveBeenCalledTimes(1);
    }
    __setKokoroForTests(noKokoro);
  });

  it("si se pidió parar antes del fallo, no suena la voz del sistema", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    let finish: (e: unknown) => void = () => {};
    __setKokoroForTests({
      speak: vi.fn(async (_t: string, _l: unknown, onEnd: (e: unknown) => void) => {
        finish = onEnd;
        return { started: true as const };
      }),
      stop: vi.fn(async () => {}),
    });
    const onEnd = vi.fn();
    await speakAloud("Hola.", onEnd);
    stopSpeaking();
    finish({ outcome: "error", played: false });
    await new Promise((r) => setTimeout(r, 0));
    expect(speak).not.toHaveBeenCalled();
    expect(onEnd).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });
});

describe("Kokoro falla a media lectura (auditoría en solo lectura, K-2)", () => {
  it("la voz del sistema sigue con el texto que faltaba, no desde el principio", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    let finish: (e: unknown) => void = () => {};
    __setKokoroForTests({
      speak: vi.fn(async (_t: string, _l: unknown, onEnd: (e: unknown) => void) => {
        finish = onEnd;
        return { started: true as const };
      }),
      stop: vi.fn(async () => {}),
    });
    const onEnd = vi.fn();
    await speakAloud("Primera frase. Segunda frase.", onEnd);
    finish({ outcome: "error", played: true, remainingText: "Segunda frase." });
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
    expect(speak.mock.calls[0][0]).toBe("Segunda frase.");
    speak.mock.calls[0][1].onDone();
    expect(onEnd).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });

  it("si el motor se soltó mientras se abría, lee la voz del sistema", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    __setKokoroForTests({ speak: vi.fn(async () => ({ started: false as const, reason: "unloaded" as const })), stop: vi.fn(async () => {}) });
    await speakAloud("Hola.", () => {});
    expect(speak).toHaveBeenCalledTimes(1);
    __setKokoroForTests(noKokoro);
  });
});

describe("0.1.151: se lee en el idioma del texto, no siempre en el de la app", () => {
  it("readingLanguage: el texto manda si se distingue; si no, la app", async () => {
    const { readingLanguage } = await import("./tts");
    expect(readingLanguage("The water is safe to drink after you boil it for one minute.", "es")).toBe("en");
    expect(readingLanguage("El agua se puede beber después de hervirla durante un minuto.", "en")).toBe("es");
    expect(readingLanguage("A água pode ser bebida depois de fervida por um minuto.", "en")).toBe("pt");
    // Corto o ambiguo: el idioma de la app.
    expect(readingLanguage("OK.", "pt")).toBe("pt");
  });

  it("con la app en español, una respuesta en inglés va a Kokoro en inglés y avisa de la voz usada", async () => {
    const kokoro = {
      speak: vi.fn(async (_t: string, _l: unknown, _onEnd: () => void) => ({ started: true as const })),
      stop: vi.fn(async () => {}),
    };
    __setKokoroForTests(kokoro);
    const onVoice = vi.fn();
    await speakAloud("The water is safe to drink after you boil it for one minute.", () => {}, { onVoice });
    expect(kokoro.speak.mock.calls[0][1]).toBe("en");
    expect(onVoice).toHaveBeenCalledWith({ engine: "kokoro", lang: "en" });
    __setKokoroForTests(noKokoro);
  });

  it("si Kokoro no cabe, la voz del sistema lee en el idioma del texto y dice por qué", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    __setKokoroForTests({ speak: vi.fn(async () => ({ started: false as const, reason: "no-memory" as const })), stop: vi.fn(async () => {}) });
    const onVoice = vi.fn();
    await speakAloud("The water is safe to drink after you boil it for one minute.", () => {}, { onVoice });
    await new Promise((r) => setTimeout(r, 0));
    expect(onVoice).toHaveBeenCalledWith({ engine: "system", reason: "no-memory", lang: "en" });
    expect(speak.mock.calls[0][1].language).toBe(speechLocaleFor("en"));
    __setKokoroForTests(noKokoro);
  });

  it("un onVoice que lanza no corta la lectura", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    await speakAloud("Hola, esto es una prueba corta.", () => {}, {
      onVoice: () => {
        throw new Error("x");
      },
    });
    await new Promise((r) => setTimeout(r, 0));
    expect(speak).toHaveBeenCalled();
  });
});

describe("V-3: generación de lectura y espera al reposo", () => {
  it("el fin de una lectura cortada no marca reposo; el de la vigente, sí", async () => {
    const { speakGeneration, whenSpeechIdle } = await import("./tts");
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation(() => {});
    stopSpeaking();
    let endA = 0;
    let endB = 0;
    await speakAloud("Primera lectura de prueba.", () => endA++);
    const genA = speakGeneration();
    let idle = false;
    const idleP = whenSpeechIdle().then(() => {
      idle = true;
    });
    await speakAloud("Segunda lectura de prueba.", () => endB++);
    expect(speakGeneration()).toBeGreaterThan(genA);
    // La primera lectura es cortada por la segunda: su onStopped
    // salta, pero el reposo no llega mientras la segunda suena.
    const optsA = speak.mock.calls[0][1] as { onStopped: () => void };
    optsA.onStopped();
    expect(endA).toBe(1);
    await new Promise((r) => setTimeout(r, 10));
    expect(idle).toBe(false);
    const optsB = speak.mock.calls[1][1] as { onDone: () => void };
    optsB.onDone();
    await idleP;
    expect(idle).toBe(true);
    expect(endB).toBe(1);
  });

  it("stopSpeaking libera a los que esperan el reposo", async () => {
    const { whenSpeechIdle } = await import("./tts");
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation(() => {});
    await speakAloud("Lectura que se para a mano.", () => {});
    let idle = false;
    const idleP = whenSpeechIdle().then(() => {
      idle = true;
    });
    stopSpeaking();
    await idleP;
    expect(idle).toBe(true);
  });
});

describe("V-10: vigilante de la voz del sistema", () => {
  it("el plazo es holgado y crece con el trozo", async () => {
    const { systemChunkWatchdogMs } = await import("./tts");
    expect(systemChunkWatchdogMs(0)).toBe(20_000);
    expect(systemChunkWatchdogMs(100)).toBe(40_000);
    expect(systemChunkWatchdogMs(400)).toBeGreaterThan(90_000);
  });

  it("si el motor de voz nunca avisa, la lectura termina igual", async () => {
    vi.useFakeTimers();
    try {
      const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
      speak.mockReset();
      speak.mockImplementation(() => {});
      const onEnd = vi.fn();
      await speakAloud("Una lectura que el motor nunca termina de avisar.", onEnd);
      expect(speak).toHaveBeenCalled();
      expect(onEnd).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200_000);
      expect(onEnd).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("V-15: una respuesta mezclada se lee párrafo a párrafo en su idioma", () => {
  it("speechSegments separa los idiomas y junta los párrafos del mismo", async () => {
    const { speechSegments } = await import("./tts");
    const mixed =
      "El zorro marrón rápido salta sobre el perro perezoso y sigue corriendo por el campo verde.\n\nThe quick brown fox jumps over the lazy dog and keeps running through the green field.";
    const segs = speechSegments(mixed, "es");
    expect(segs.map((s) => s.lang)).toEqual(["es", "en"]);
    const oneLang =
      "El zorro marrón rápido salta sobre el perro perezoso y sigue corriendo.\n\nEl perro perezoso duerme bajo el árbol grande del campo verde.";
    expect(speechSegments(oneLang, "en")).toHaveLength(1);
    expect(speechSegments("Texto corto sin párrafos.", "pt")).toEqual([{ text: "Texto corto sin párrafos.", lang: "pt" }]);
  });

  it("cada párrafo suena con su variante: es-MX y luego en-US, con un solo fin", async () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation((_t: string, o: { onDone: () => void }) => o.onDone());
    const onEnd = vi.fn();
    await speakAloud(
      "El zorro marrón rápido salta sobre el perro perezoso y sigue corriendo por el campo verde.\n\nThe quick brown fox jumps over the lazy dog and keeps running through the green field.",
      onEnd,
    );
    const locales = speak.mock.calls.map((c) => (c[1] as { language: string }).language);
    expect(locales).toEqual(["es-MX", "en-US"]);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
  it("V-3 + V-15: el hueco entre párrafos no es reposo; el reposo llega al acabar la cadena", async () => {
    const { whenSpeechIdle } = await import("./tts");
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation(() => {});
    stopSpeaking();
    const onEnd = vi.fn();
    const chainP = speakAloud(
      "El zorro marrón rápido salta sobre el perro perezoso y sigue corriendo por el campo verde.\n\nThe quick brown fox jumps over the lazy dog and keeps running through the green field.",
      onEnd,
    );
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(1));
    let idle = false;
    void whenSpeechIdle().then(() => {
      idle = true;
    });
    // Termina el primer párrafo: el segundo aún no ha sonado.
    (speak.mock.calls[0][1] as { onDone: () => void }).onDone();
    await vi.waitFor(() => expect(speak).toHaveBeenCalledTimes(2));
    await Promise.resolve();
    expect(idle).toBe(false);
    (speak.mock.calls[1][1] as { onDone: () => void }).onDone();
    await chainP;
    await vi.waitFor(() => expect(idle).toBe(true));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });
});

describe("cleanForSpeech: las direcciones web", () => {
  it("se ven, pero no se deletrean: el crédito de Wikipedia se lee sin su enlace", () => {
    // Auditoría del 23 dic: un párrafo que acaba en «…» ya no gana otro punto.
    expect(cleanForSpeech("La inflación es…\n\nWikipedia, 22 de diciembre de 2026 (CC BY-SA 4.0)\nhttps://es.wikipedia.org/wiki/Inflación")).toBe("La inflación es… Wikipedia, 22 de diciembre de 2026 (CC BY-SA 4.0)");
    expect(cleanForSpeech("Mira [la guía](https://a.b/c) y ya")).toBe("Mira la guía y ya");
  });
});

describe("auditoría del 23 dic: lo que la voz no debe leer y cómo le llegan las cifras", () => {
  const speakMock = () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation((_t: string, o: { onDone: () => void }) => o.onDone());
    return speak;
  };
  const said = (speak: ReturnType<typeof vi.fn>) => speak.mock.calls.map((c) => c[0] as string).join(" | ");

  it("VN-9: el razonamiento de varios párrafos no se lee aunque la respuesta mezcle idiomas", async () => {
    __setKokoroForTests(noKokoro);
    const speak = speakMock();
    const text =
      "<think>\nThe user is asking about a burn and I should be careful here.\n\nI will not mention the secret internal policy number and I will keep the answer short and simple.\n\nOk, answer now.\n</think>\n\nEnfría la quemadura con agua corriente durante veinte minutos y no pongas hielo ni pasta de dientes encima.";
    await speakAloud(text);
    expect(said(speak)).not.toMatch(/secret internal policy|careful here|answer now/);
    expect(said(speak)).toMatch(/Enfría la quemadura/);
  });

  it("VN-9: un bloque de código de varios párrafos no se lee, cerrado o sin cerrar, en uno o en dos idiomas", async () => {
    __setKokoroForTests(noKokoro);
    let speak = speakMock();
    await speakAloud(
      "Para guardar la lista usa este comando que te dejo aquí abajo, es muy sencillo de copiar.\n\n```\nfirst line\n\nrm -rf the whole folder now please\n\nlast\n```\n\nThe command above saves the list of supplies to the file and you can open it later.",
    );
    expect(said(speak)).not.toMatch(/rm -rf|first line|last/);
    expect(said(speak)).toMatch(/The command above/);
    speak = speakMock();
    await speakAloud("Copia esto en la terminal del ordenador para guardar la lista de provisiones.\n\n```\nlinea uno\n\nborra todo ahora");
    expect(said(speak)).not.toMatch(/linea uno|borra todo/);
    speak = speakMock();
    await speakAloud("<think>Primero pienso esto.\n\nY luego esto otro.</think>\n\nRespuesta en español.\n\n<think>Otra vez pienso.</think>\n\nY sigo.");
    expect(said(speak)).not.toMatch(/pienso|esto otro/);
  });

  it("VN-10: una dirección web no se lee, ni entre paréntesis ni sin «https://»", () => {
    expect(cleanForSpeech("Más en la web de la Cruz Roja (https://www.cruzroja.es/principal/web/cruz-roja/inicio).")).toBe("Más en la web de la Cruz Roja.");
    expect(cleanForSpeech("Más en www.cdc.gov/disasters/index.html hoy")).toBe("Más en hoy");
    expect(cleanForSpeech("Más en cdc.gov/disasters hoy")).toBe("Más en hoy");
    expect(cleanForSpeech("Veja <https://www.gov.br/saude> agora")).toBe("Veja agora");
    expect(cleanForSpeech("Lee «https://ejemplo.org/x» y ya")).toBe("Lee y ya");
  });

  it("VN-3: «>» y «~» ante una cifra no son Markdown y llegan a la voz del sistema con palabras", async () => {
    expect(cleanForSpeech("Si la fiebre es > 39 °C, llama.")).toBe("Si la fiebre es > 39 °C, llama.");
    expect(cleanForSpeech("Toma ~5 mg cada día.")).toBe("Toma ~5 mg cada día.");
    expect(cleanForSpeech("> Una cita\n~~tachado~~ y #23-45")).toBe("Una cita\ntachado y #23-45");
    __setKokoroForTests(noKokoro);
    const speak = speakMock();
    await speakAloud("Si la fiebre es > 39 °C o el niño tiene < 2 años, llama. Tome ½ comprimido.");
    expect(said(speak)).toBe("Si la fiebre es más de 39 °C o el niño tiene menos de 2 años, llama. Tome medio comprimido.");
  });

  it("VN-5: con la voz del sistema, las líneas de crisis se dicen cifra a cifra", async () => {
    __setKokoroForTests(noKokoro);
    const speak = speakMock();
    await speakAloud("Hay líneas de apoyo:\n- Estados Unidos: 988, por llamada o mensaje de texto.\n- México: Línea de la Vida, 800 911 2000.\n- España: 024.\n- Brasil: CVV, 188.");
    const out = said(speak);
    expect(out).toContain("9 8 8");
    expect(out).toContain("8 0 0, 9 1 1, 2 0 0 0");
    expect(out).toContain("0 2 4");
    expect(out).toContain("1 8 8");
  });

  it("V-12: el árabe y el hebreo van a la voz del sistema con su locale, no con es-MX, y se avisa", async () => {
    // Con la voz NIDO instalada: no se le pide (no lee esa escritura).
    const kokoroSpeak = vi.fn(async () => ({ started: true as const }));
    __setKokoroForTests({ speak: kokoroSpeak, stop: vi.fn(async () => {}) });
    let speak = speakMock();
    // El simulacro del motor no da voces: también llega el aviso de «sin voz del sistema»; aquí se mira el de la escritura.
    let voice: unknown[] = [];
    await speakAloud("مرحبا بك في نيدو، كيف حالك اليوم؟", undefined, { onVoice: (v) => voice.push(v) });
    expect(kokoroSpeak).not.toHaveBeenCalled();
    expect((speak.mock.calls[0][1] as { language: string }).language).toBe("ar");
    expect(voice).toContainEqual({ engine: "system", reason: "other-script", lang: "ar" });
    // Sin la voz NIDO, igual.
    __setKokoroForTests(noKokoro);
    voice = [];
    speak = speakMock();
    await speakAloud("שלום, מה שלומך היום?", undefined, { onVoice: (v) => voice.push(v) });
    expect((speak.mock.calls[0][1] as { language: string }).language).toBe("he-IL");
    expect(voice).toContainEqual({ engine: "system", reason: "other-script", lang: "he-IL" });
    // Una palabra citada en otra escritura no cambia el idioma de la lectura.
    speak = speakMock();
    await speakAloud("La palabra «شكرا» quiere decir gracias en árabe, y se usa mucho.", undefined, { onVoice: (v) => voice.push(v) });
    expect((speak.mock.calls[0][1] as { language: string }).language).toBe("es-MX");
  });
});

describe("pruebas de tableta (2026-12-24): el teléfono sin voz lista para leer", () => {
  const speakMock = () => {
    const speak = Speech.speak as unknown as ReturnType<typeof vi.fn>;
    speak.mockReset();
    speak.mockImplementation((_t: string, o: { onDone: () => void }) => o.onDone());
    return speak;
  };
  it("sin ninguna voz del motor, avisa «no-system-voice» y aun así intenta leer", async () => {
    __setKokoroForTests(noKokoro);
    __resetVoiceCacheForTests();
    const voices = Speech.getAvailableVoicesAsync as unknown as ReturnType<typeof vi.fn>;
    voices.mockResolvedValueOnce([]);
    const speak = speakMock();
    const got: unknown[] = [];
    await speakAloud("Hola, ¿qué tal?", undefined, { onVoice: (v) => got.push(v) });
    expect(got).toContainEqual({ engine: "system", reason: "no-system-voice", lang: "es" });
    expect(speak).toHaveBeenCalled();
  });
  it("con voces en el motor, no hay ese aviso", async () => {
    __setKokoroForTests(noKokoro);
    __resetVoiceCacheForTests();
    const voices = Speech.getAvailableVoicesAsync as unknown as ReturnType<typeof vi.fn>;
    voices.mockResolvedValueOnce([{ identifier: "es-mx-x-local", language: "es-MX", name: "es-mx-x-local", quality: "Default" }]);
    speakMock();
    const got: Array<{ reason?: string }> = [];
    await speakAloud("Hola otra vez, ¿qué tal?", undefined, { onVoice: (v) => got.push(v) });
    expect(got.some((v) => v.reason === "no-system-voice")).toBe(false);
  });
});
