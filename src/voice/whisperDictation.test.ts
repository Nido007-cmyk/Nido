/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fs = vi.hoisted(() => ({ deleted: [] as string[] }));
vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: "file:///docs/",
  deleteAsync: async (p: string) => {
    fs.deleted.push(p);
  },
}));
const trust = vi.hoisted(() => ({ fail: false, checked: [] as string[] }));
vi.mock("../models/modelTrust", () => ({
  assertTrustedModelFile: async (a: { id: string }) => {
    trust.checked.push(a.id);
    if (trust.fail) throw new Error("untrusted");
  },
}));

import {
  WHISPER_BASE_MEMORY_BYTES,
  WHISPER_LIVE_MARGIN_BYTES,
  cleanWhisperText,
  dictationWavPath,
  transcribeWithWhisper,
  closestLang, coolWhisper,
  warmWhisper,
  warmWhisperId,
  WHISPER_ECHO_MAX_PEAK,
  WHISPER_GUIDE,
  whisperAssets,
  whisperToUse,
  WHISPER_SMALL_MEMORY_BYTES,
  whisperFitsNow,
  isParakeet,
  whisperLanguageFor,
  WHISPER_BEAM,
  WHISPER_MAX_TRANSCRIBE_MS,
  type WhisperRuntime,
} from "./whisperDictation";

const MiB = 1024 * 1024;
const [small, base] = whisperAssets().filter((m) => !isParakeet(m));

beforeEach(() => {
  fs.deleted.length = 0;
  trust.fail = false;
  trust.checked.length = 0;
});

describe("0.1.125 — dictado con Whisper (piezas)", () => {
  it("el catálogo trae el modelo de voz multilingüe base, opcional", () => {
    const a = base;
    expect(a?.id).toBe("whisper-base");
    expect(a?.kind).toBe("speech");
    expect(a?.required).toBe(false);
    // Multilingüe (no «.en»): entiende es/en/pt.
    expect(a?.sourceUrl).toMatch(/ggml-base\.bin$/);
  });

  it("solo se intenta si cabe en la memoria de AHORA (cifra publicada de whisper.cpp base)", () => {
    const need = WHISPER_BASE_MEMORY_BYTES + WHISPER_LIVE_MARGIN_BYTES;
    const snap = (avail: number) => ({ totalRamBytes: 3416 * MiB, rssBytes: 0, availBytes: avail, lowMemThresholdBytes: 216 * MiB });
    expect(whisperFitsNow(snap(need + 216 * MiB), base)).toBe(true);
    expect(whisperFitsNow(snap(need + 216 * MiB - 1), base)).toBe(false);
    // Sin lectura de memoria no se arriesga.
    expect(whisperFitsNow(null, base)).toBe(false);
    expect(whisperFitsNow({ totalRamBytes: 1, rssBytes: 0 }, base)).toBe(false);
  });

  it("el preciso, si está y cabe; si no cabe, el normal; si nada cabe, el reconocedor de Android", () => {
    expect([small.id, base.id, small.required]).toEqual(["whisper-small-q5", "whisper-base", false]);
    const snap = (works: number) => ({ totalRamBytes: 8192 * MiB, rssBytes: 0, availBytes: works + WHISPER_LIVE_MARGIN_BYTES + 216 * MiB, lowMemThresholdBytes: 216 * MiB });
    expect(whisperToUse([small, base], snap(WHISPER_SMALL_MEMORY_BYTES))?.id).toBe("whisper-small-q5");
    expect(whisperToUse([small, base], snap(WHISPER_SMALL_MEMORY_BYTES - 1))?.id).toBe("whisper-base");
    expect(whisperToUse([base], snap(WHISPER_SMALL_MEMORY_BYTES))?.id).toBe("whisper-base");
    expect(whisperToUse([small, base], snap(WHISPER_BASE_MEMORY_BYTES - 1))).toBeNull();
    expect(whisperToUse([small, base], null)).toBeNull();
    // Teléfono modesto: el ligero, aunque el preciso esté y quepa.
    const modest = { ...snap(WHISPER_SMALL_MEMORY_BYTES), totalRamBytes: 3800 * MiB };
    expect(whisperToUse([small, base], modest)?.id).toBe("whisper-base");
  });

  it("idioma según la interfaz; el resto, autodetección", () => {
    expect(whisperLanguageFor("es-MX")).toBe("es");
    expect(whisperLanguageFor("en")).toBe("en");
    expect(whisperLanguageFor("pt-BR")).toBe("pt");
    expect(whisperLanguageFor("fr")).toBe("auto");
    expect(whisperLanguageFor(undefined)).toBe("auto");
  });

  it("limpia las marcas de no-habla de Whisper", () => {
    expect(cleanWhisperText(" Hola, ¿qué tal? ")).toBe("Hola, ¿qué tal?");
    expect(cleanWhisperText("[BLANK_AUDIO]")).toBe("");
    expect(cleanWhisperText("(música) Recuérdame llamar [Música]")).toBe("Recuérdame llamar");
    expect(cleanWhisperText(null)).toBe("");
  });

  it("V-11: el texto fantasma conocido, entero, se descarta; dentro de un dictado, no", () => {
    expect(cleanWhisperText("Thank you for watching.")).toBe("");
    expect(cleanWhisperText("¡Gracias por ver!")).toBe("");
    expect(cleanWhisperText("Obrigado por assistir ao vídeo")).toBe("");
    expect(cleanWhisperText("Subtitles by the Amara.org community")).toBe("");
    expect(cleanWhisperText("Di gracias por ver el video ayer")).toBe("Di gracias por ver el video ayer");
    expect(cleanWhisperText("Thank you for watching, dijo el presentador")).toBe("Thank you for watching, dijo el presentador");
  });

  it("el WAV temporal vive en la caché", () => {
    expect(dictationWavPath("file:///cache/", 42)).toBe("file:///cache/dictation-42.wav");
  });
});

describe("la frase guía", () => {
  it("sin voz, lo que Whisper repite de ella no se escribe", () => {
    // VN-11: «sin voz» es una grabación que no pasó de −30 dBFS.
    const quiet = { peak: WHISPER_ECHO_MAX_PEAK - 1 };
    for (const g of Object.values(WHISPER_GUIDE)) {
      // La guía entera, o tres frases seguidas, nadie las dicta: eco con voz o sin ella.
      expect(cleanWhisperText(g)).toBe("");
      expect(cleanWhisperText(g, { peak: 20_000 })).toBe("");
      const sentences = g.split(/(?<=[.?]) /);
      expect(cleanWhisperText(sentences.slice(4, 7).join(" "), { peak: 20_000 })).toBe("");
      for (const s of sentences) expect(cleanWhisperText(s, quiet), s).toBe("");
      expect(cleanWhisperText(sentences.slice(2, 4).join(" "), quiet)).toBe("");
    }
  });

  it("VN-11: una frase de la guía dicha de verdad, con voz, se escribe", () => {
    for (const said of [
      "Hola, NIDO.",
      "Hola Nido",
      "¿Cómo se hace el arroz con leche?",
      "Enciende la luz del patio.",
      "Hello, NIDO.",
      "Turn on the patio light.",
      "Show me Sunday's reminders.",
      "How do I make rice pudding?",
      "Olá, NIDO.",
      "Como se faz arroz-doce?",
      "Hola, NIDO. Recuérdame pagar la luz el viernes a las 9 y 20.",
    ]) {
      expect(cleanWhisperText(said, { peak: 12_000 }), said).toBe(said);
      // Sin saber cuánta voz hubo (un módulo nativo viejo), no se borra.
      expect(cleanWhisperText(said), said).toBe(said);
    }
  });

  it("lo que alguien sí dicta, aunque se parezca, se escribe", () => {
    for (const s of ["Avísame en una hora.", "Enciende la luz.", "Baja el volumen.", "Abre Telegram", "Turn on the light.", "Call my aunt.", "Ligue a luz.", "Hola", "Hola, NIDO, ¿qué hora es?"]) expect(cleanWhisperText(s)).toBe(s);
  });

  it("«recuerda me» es recuérdame", () => {
    expect(cleanWhisperText("Recuerda me llamar a mamá mañana a las 5 de la tarde.")).toBe("Recuérdame llamar a mamá mañana a las 5 de la tarde.");
    expect(cleanWhisperText("cuerda, me comprar pan")).toBe("recuérdame comprar pan");
    expect(cleanWhisperText("¿Qué me recuerda? Me gusta el mar")).toBe("¿Qué me recuerda? Me gusta el mar");
    // VN-12: «cuerda» es una palabra, y «recuerda, me duele» es un síntoma.
    expect(cleanWhisperText("Con la cuerda me hice un torniquete")).toBe("Con la cuerda me hice un torniquete");
    expect(cleanWhisperText("Ata la cuerda, me parece mejor")).toBe("Ata la cuerda, me parece mejor");
    expect(cleanWhisperText("Recuerda, me duele el pecho desde ayer")).toBe("Recuerda, me duele el pecho desde ayer");
    expect(cleanWhisperText("Recuerda me que mañana hay cita")).toBe("Recuérdame que mañana hay cita");
  });

  it("cabe en lo que Whisper lee antes: 223 fichas", () => {
    // A tres letras por ficha, de sobra: en español salen a unas cuatro.
    for (const g of Object.values(WHISPER_GUIDE)) expect(g.length / 3).toBeLessThan(223);
  });

  it("ninguna de sus frases es de las que miden el dictado", () => {
    const measured = Object.values(JSON.parse(readFileSync("eval/dictation/phrases.json", "utf8")) as Record<string, { phrases: string[] }>).flatMap((l) => l.phrases ?? []);
    expect(measured.length).toBe(120);
    const guide = Object.values(WHISPER_GUIDE).join(" ").toLowerCase();
    for (const p of measured) expect(guide, p).not.toContain(p.toLowerCase().replace(/[¿?¡!.]/g, ""));
  });
});

describe("0.1.125 — transcribeWithWhisper", () => {
  const runtime = (result: string | Error) => {
    const calls: { path: string; opts: Record<string, unknown> }[] = [];
    let released = 0;
    const rt: WhisperRuntime = {
      initWhisper: async () => ({
        transcribe: (path, opts) => {
          calls.push({ path, opts });
          return { stop: async () => {}, promise: result instanceof Error ? Promise.reject(result) : Promise.resolve({ result }) };
        },
        release: async () => {
          released++;
        },
      }),
    };
    return { rt, calls, released: () => released };
  };

  it("pasa por la puerta de confianza, transcribe en el idioma de la interfaz, libera y BORRA el audio", async () => {
    const r = runtime(" Recuérdame comprar pan ");
    await expect(transcribeWithWhisper("file:///cache/d.wav", base, { uiLanguage: "es", runtime: r.rt })).resolves.toBe(
      "Recuérdame comprar pan",
    );
    expect(trust.checked).toEqual(["whisper-base"]);
    expect(r.calls[0].opts).toMatchObject({ language: "es", translate: false, prompt: WHISPER_GUIDE.es, beamSize: 5 });
    // whisper.cpp recibe una ruta del sistema de ficheros, sin «file://».
    expect(r.calls[0].path).toBe("/cache/d.wav");
    expect(r.released()).toBe(1);
    expect(fs.deleted).toEqual(["file:///cache/d.wav"]);
  });

  it("el ancho de la búsqueda es el que mejor midió en cada idioma", async () => {
    for (const lang of ["es", "en", "pt"] as const) {
      const r = runtime("ok");
      await transcribeWithWhisper("file:///cache/d.wav", base, { uiLanguage: lang, runtime: r.rt });
      // Sin `beamSize`, whisper.rn se queda siempre con la palabra más probable.
      expect(r.calls[0].opts.beamSize, lang).toBe(WHISPER_BEAM[lang] > 1 ? WHISPER_BEAM[lang] : undefined);
    }
  });

  it("si Whisper falla, lanza, libera y también borra el audio", async () => {
    const r = runtime(new Error("boom"));
    await expect(transcribeWithWhisper("file:///cache/e.wav", base, { runtime: r.rt })).rejects.toThrow("boom");
    expect(r.released()).toBe(1);
    expect(fs.deleted).toEqual(["file:///cache/e.wav"]);
  });

  describe("en una charla", () => {
    /** Un Whisper que oye `heard` cuando se le deja elegir la lengua. */
    const ears = (heard: string) => {
      const log: string[] = [];
      const rt: WhisperRuntime = {
        initWhisper: async () => {
          log.push("abre");
          return {
            transcribe: (_p, o) => (log.push(`oye ${String(o.language)}`), { stop: async () => {}, promise: Promise.resolve({ result: `en ${String(o.language)}`, language: heard }) }),
            release: async () => void log.push("suelta"),
          };
        },
      };
      return { rt, log };
    };
    it("el modelo queda abierto de una frase a la siguiente, y se suelta al acabar", async () => {
      const w = ears("es");
      warmWhisper(base, w.rt);
      expect(warmWhisperId()).toBe(base.id);
      for (const n of [1, 2]) await transcribeWithWhisper(`file:///cache/${n}.wav`, base, { uiLanguage: "es", runtime: w.rt });
      expect(w.log).toEqual(["abre", "oye es", "oye es"]);
      await coolWhisper();
      expect(w.log.at(-1)).toBe("suelta");
      expect(warmWhisperId()).toBeNull();
    });
    it("dice cuál de las lenguas oyó, sin volver a oír", async () => {
      const w = ears("en");
      const said: string[] = [];
      await expect(transcribeWithWhisper("file:///cache/a.wav", base, { uiLanguage: "es", among: ["es", "en"], onLanguage: (l) => said.push(l), runtime: w.rt })).resolves.toBe("en auto");
      expect([said, w.log]).toEqual([["en"], ["abre", "oye auto", "suelta"]]);
    });
    it("si oye otra que no está en la charla, vuelve a oír en la de siempre", async () => {
      const w = ears("gl");
      const said: string[] = [];
      await expect(transcribeWithWhisper("file:///cache/a.wav", base, { uiLanguage: "es", among: ["es", "en"], onLanguage: (l) => said.push(l), runtime: w.rt })).resolves.toBe("en es");
      expect(said).toEqual(["es"]);
    });
    it("entre inglés y español, lo que le suena a gallego es español aunque NIDO esté en inglés", async () => {
      const w = ears("gl");
      const said: string[] = [];
      await expect(transcribeWithWhisper("file:///cache/a.wav", base, { uiLanguage: "en", among: ["en", "es"], onLanguage: (l) => said.push(l), runtime: w.rt })).resolves.toBe("en es");
      expect(said).toEqual(["es"]);
      expect([closestLang("de", ["en", "pt"]), closestLang("gl", ["es", "pt"]), closestLang("", ["en", "es"])]).toEqual(["en", null, null]);
    });
    it("Parakeet no pide lengua ni guía, y la lengua se sabe por lo que escribió", async () => {
      const parakeet = { ...base, id: "parakeet-v3-q4", filename: "models/parakeet.bin" };
      const asked: Record<string, unknown>[] = [];
      const said: string[] = [];
      let text = "Where does it hurt?";
      const rt: WhisperRuntime = {
        initWhisper: async () => {
          throw new Error("no es Whisper");
        },
        initParakeet: async () => ({ transcribe: (_p, o) => (asked.push(o), { stop: async () => {}, promise: Promise.resolve({ result: text }) }), release: async () => {} }),
      };
      const hear = () => transcribeWithWhisper("file:///cache/a.wav", parakeet, { uiLanguage: "es", among: ["es", "en"], onLanguage: (l) => said.push(l), runtime: rt });
      await expect(hear()).resolves.toBe("Where does it hurt?");
      text = "No.";
      await expect(hear()).resolves.toBe("No.");
      expect(said).toEqual(["en"]);
      expect(asked[0]).toEqual({ maxThreads: 4 });
      // Escribe los números con letras, y «to day»: se ven y se traducen mejor en cifras.
      text = "I need you to pay me to day, four hundred dollars.";
      await expect(hear()).resolves.toBe("I need you to pay me today, 400 dollars.");
    });
    it("uno que falla no se guarda para la frase siguiente", async () => {
      const r = runtime(new Error("boom"));
      warmWhisper(base, r.rt);
      await expect(transcribeWithWhisper("file:///cache/a.wav", base, { runtime: r.rt })).rejects.toThrow("boom");
      expect(warmWhisperId()).toBeNull();
      expect(r.released()).toBe(1);
    });
  });

  describe("nunca se queda transcribiendo para siempre", () => {
    /** Un Whisper que solo acaba cuando se le pide parar; `deaf`, ni así. */
    const endless = (deaf = false) => {
      const log: string[] = [];
      const rt: WhisperRuntime = {
        initWhisper: async () => ({
          transcribe: () => {
            log.push("transcribe");
            let end = (_: { result: string }) => {};
            const promise = new Promise<{ result: string }>((r) => (end = r));
            return {
              promise,
              stop: async () => {
                log.push("para");
                if (!deaf) end({ result: "a medias" });
              },
            };
          },
          release: async () => {
            log.push("suelta");
            if (deaf) await new Promise(() => {});
          },
        }),
      };
      return { rt, log };
    };
    beforeEach(() => void vi.useFakeTimers());
    afterEach(() => void vi.useRealTimers());

    it.each([false, true])("pasado el tope la para y falla, y el audio se borra (no responde: %s)", async (deaf) => {
      const w = endless(deaf);
      const p = transcribeWithWhisper("file:///cache/g.wav", base, { runtime: w.rt });
      const failed = expect(p).rejects.toThrow("not finished after 90 s");
      await vi.advanceTimersByTimeAsync(WHISPER_MAX_TRANSCRIBE_MS - 1);
      expect(w.log).toEqual(["transcribe"]);
      await vi.advanceTimersByTimeAsync(11_000);
      await failed;
      expect(w.log).toEqual(["transcribe", "para", "suelta"]);
      expect(fs.deleted).toEqual(["file:///cache/g.wav"]);
    });

    it("si la persona la corta, para al momento y no escribe lo que llevaba", async () => {
      const w = endless();
      const cut = new AbortController();
      const p = transcribeWithWhisper("file:///cache/h.wav", base, { runtime: w.rt, signal: cut.signal });
      await vi.advanceTimersByTimeAsync(2_000);
      cut.abort();
      await expect(p).resolves.toBe("");
      expect(w.log).toEqual(["transcribe", "para", "suelta"]);
      expect(fs.deleted).toEqual(["file:///cache/h.wav"]);
      expect(vi.getTimerCount()).toBe(0);
    });

    it("cortada antes de empezar, no transcribe", async () => {
      const w = endless();
      const cut = new AbortController();
      cut.abort();
      await expect(transcribeWithWhisper("file:///cache/i.wav", base, { runtime: w.rt, signal: cut.signal })).resolves.toBe("");
      expect(w.log).toEqual(["suelta"]);
    });
  });

  it("una ruta desnuda también se borra, como URI file:// (deleteAsync solo acepta URIs)", async () => {
    const r = runtime("hola");
    await transcribeWithWhisper("/data/user/0/team.nido.app/cache/dictation-9.wav", base, { runtime: r.rt });
    expect(fs.deleted).toEqual(["file:///data/user/0/team.nido.app/cache/dictation-9.wav"]);
  });

  it("un modelo que no pasa la puerta de confianza no se abre, y el audio se borra igual", async () => {
    trust.fail = true;
    const r = runtime("x");
    await expect(transcribeWithWhisper("file:///cache/f.wav", base, { runtime: r.rt })).rejects.toThrow("untrusted");
    expect(r.calls).toHaveLength(0);
    expect(fs.deleted).toEqual(["file:///cache/f.wav"]);
  });
});
