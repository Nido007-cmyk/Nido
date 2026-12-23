/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, expect, it } from "vitest";
import { spanishWordToPhonemes as es } from "./g2pEs";

describe("voz Kokoro: pronunciación española", () => {
  it("acento en la sílaba tónica, por tilde o por regla", () => {
    expect(es("hola")).toBe("ˈola");
    expect(es("rápido")).toBe("rˈapiðo");
    expect(es("ciudad")).toBe("sjuðˈað");
    expect(es("corazón")).toBe("koɾasˈon");
  });

  it("dígrafos y letras que cambian de sonido", () => {
    expect(es("quiero")).toBe("kjˈeɾo");
    expect(es("guerra")).toBe("ɡˈera");
    expect(es("pingüino")).toBe("piŋɡwˈino");
    expect(es("cigüeña")).toBe("siɣwˈeɲa");
    expect(es("llave")).toBe("ʝˈaβe");
    expect(es("año")).toBe("ˈaɲo");
    expect(es("examen")).toBe("eksˈamen");
  });

  it("la x de México suena como j y la de Xochimilco como s", () => {
    expect(es("México")).toBe("mˈexiko");
    expect(es("Xochimilco")).toBe("soʧimˈilko");
  });

  it("b, d y g suaves entre vocales", () => {
    expect(es("caballo")).toBe("kaβˈaʝo");
    expect(es("agua")).toBe("ˈaɣwa");
  });
});
