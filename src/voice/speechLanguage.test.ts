/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { chooseSpeechLanguage, dictationProblem, LANGUAGE_NOT_INSTALLED } from "./speechLanguage";

describe("chooseSpeechLanguage: el dictado escucha en el idioma de NIDO", () => {
  it("el teléfono en inglés y NIDO en español: escucha español", () => {
    expect(chooseSpeechLanguage("es", "en-US", ["en-US", "es-US"])).toEqual({ tag: "es-US", missing: false });
    expect(chooseSpeechLanguage("es", "en-US", null)).toEqual({ tag: "es-US", missing: false });
  });

  it("la variante del teléfono, si está descargada", () => {
    expect(chooseSpeechLanguage("es", "es-ES", ["es-US", "es-ES"]).tag).toBe("es-ES");
    expect(chooseSpeechLanguage("pt", "pt_PT", ["pt-BR", "pt-PT"]).tag).toBe("pt-PT");
  });

  it("si no está, la habitual; y si tampoco, la que haya del mismo idioma", () => {
    expect(chooseSpeechLanguage("es", "es-MX", ["en-US", "es-ES", "es-US"]).tag).toBe("es-US");
    expect(chooseSpeechLanguage("es", "es-MX", ["en-US", "es-ES"]).tag).toBe("es-ES");
    expect(chooseSpeechLanguage("en", "es-MX", ["en-GB"]).tag).toBe("en-GB");
  });

  it("sin ninguna descargada, lo dice en vez de intentarlo", () => {
    expect(chooseSpeechLanguage("es", "es-MX", ["en-US"])).toEqual({ tag: "es-MX", missing: true });
    expect(chooseSpeechLanguage("es", "es-MX", [])).toEqual({ tag: "es-MX", missing: true });
  });

  it("sin saber qué hay descargado (Android 12 o anterior), pide la preferida", () => {
    expect(chooseSpeechLanguage("es", "es-MX", null)).toEqual({ tag: "es-MX", missing: false });
    expect(chooseSpeechLanguage("pt", "en-US", null)).toEqual({ tag: "pt-BR", missing: false });
  });
});

describe("dictationProblem: ningún fallo se queda sin explicación", () => {
  it.each([
    ["E_PERMISSION_DENIED", "permission"],
    ["9", "permission"],
    ["6", "silence"],
    ["7", "silence"],
    ["12", "language"],
    ["13", "language"],
    [LANGUAGE_NOT_INSTALLED, "language"],
    ["8", "busy"],
    ["1", "failed"],
    ["3", "failed"],
    ["11", "failed"],
    ["E_START_FAILED", "failed"],
    ["un código que aún no existe", "failed"],
  ])("%s → %s", (code, problem) => expect(dictationProblem(code)).toBe(problem));
});
