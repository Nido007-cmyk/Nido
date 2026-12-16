/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { englishToPhonemes, ipaToMisaki } from "./g2pEn";

describe("voz Kokoro: pronunciación inglesa", () => {
  it("pasa el IPA a los símbolos de Kokoro y pone el acento delante de la vocal", () => {
    expect(ipaToMisaki("həˈloʊ")).toBe("həlˈO");
    expect(ipaToMisaki("ˈtʃɝtʃ")).toBe("ʧˈɜɹʧ");
    expect(ipaToMisaki("ˈdʒʌdʒ")).toBe("ʤˈʌʤ");
    expect(ipaToMisaki("ˈmaɪ")).toBe("mˈI");
    expect(ipaToMisaki("ˈbɚd")).toBe("bˈəɹd");
  });

  it("con el diccionario de phonemize, en el teléfono y sin red", async () => {
    expect(await englishToPhonemes("Hello, how are you today?")).toBe("həlˈO, hW ɑɹ ju tədˈA?");
  });

  it("se le puede dar otro pasador a fonemas (pruebas, respaldo)", async () => {
    expect(await englishToPhonemes("hi", () => "ˈhaɪ")).toBe("hˈI");
  });
});
