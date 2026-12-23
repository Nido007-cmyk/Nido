/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { portugueseWordToPhonemes } from "./g2pPt";
import { KOKORO_VOCAB } from "./vocab";

// La tilde nasal va como signo aparte (U+0303), que es el que trae la
// tabla de Kokoro; «ẽ» en un solo carácter no existe en la tabla y se
// perdería. Las esperadas se comparan en esa misma forma.
const pt = (w: string) => portugueseWordToPhonemes(w).normalize("NFC");

describe("voz Kokoro: pronunciación del portugués de Brasil", () => {
  it("vocales nasales y diptongos nasales", () => {
    expect(pt("bem")).toBe("bˈẽɪ̃");
    expect(pt("também")).toBe("tɐ̃bˈẽɪ̃");
    expect(pt("mão")).toBe("mˈɐ̃ʊ̃");
    expect(pt("corações")).toBe("koɾasˈõɪ̃s");
  });

  it("todo lo que sale está en la tabla de Kokoro (las nasales, con la tilde aparte)", () => {
    for (const w of ["bem", "também", "mão", "corações", "irmãs", "põe", "mãe", "um"]) {
      for (const ch of portugueseWordToPhonemes(w)) expect(KOKORO_VOCAB[ch], `${w}: ${ch}`).toBeDefined();
    }
  });

  it("t y d delante de i, l final y r fuerte", () => {
    expect(pt("noite")).toBe("nˈojʧi");
    expect(pt("cidade")).toBe("sidˈaʤi");
    expect(pt("Brasil")).toBe("bɾazˈiw");
    expect(pt("rio")).toBe("xˈiʊ");
    expect(pt("carro")).toBe("kˈaxʊ");
  });

  it("lh, nh, s entre vocales y vocales finales átonas", () => {
    expect(pt("trabalho")).toBe("tɾabˈaʎʊ");
    expect(pt("senhora")).toBe("seɲˈoɾɐ");
    expect(pt("casa")).toBe("kˈazɐ");
    expect(pt("sou")).toBe("sˈo");
  });
});
