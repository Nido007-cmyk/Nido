/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { cleanIntro, fold, pickAliases } from "./essentials-lib.mjs";

describe("cleanIntro", () => {
  it.each([
    ["Guadalajara (GWAH-də-lə-HAR-ə; Spanish: [ɡwaðalaˈxaɾa] ) is the capital of Jalisco.", "Guadalajara is the capital of Jalisco."],
    ["Benito Juárez (Spanish: [beˈnito ˈxwaɾes] ; 21 March 1806 – 18 July 1872) was a lawyer.", "Benito Juárez (21 March 1806 – 18 July 1872) was a lawyer."],
    ["Miguel de Cervantes (sur-VAN-teez, -⁠tiz; 29 September 1547 – 22 April 1616) was a writer.", "Miguel de Cervantes (29 September 1547 – 22 April 1616) was a writer."],
    ["A tsunami ((t)soo-NAH-mee, (t)suu-; from Japanese: 津波, lit. 'harbour wave') is a series of waves.", "A tsunami (from Japanese: 津波, lit. 'harbour wave') is a series of waves."],
    ["Muhammad Akbar ((1542-10-15)15 October 1542 – (1605-10-27)27 October 1605) was an emperor.", "Muhammad Akbar (15 October 1542 – 27 October 1605) was an emperor."],
    ["México (/ˈmexiko/  escuchar), oficialmente Estados Unidos Mexicanos,[5]​ es un país.", "México, oficialmente Estados Unidos Mexicanos, es un país."],
    ["Belo Horizonte, también llamada BH (pron. [be.a'ga]), es una ciudad.", "Belo Horizonte, también llamada BH, es una ciudad."],
    ["Alabama (em inglês, ouvir) é um dos 50 estados dos Estados Unidos.", "Alabama é um dos 50 estados dos Estados Unidos."],
    ["Faz fronteira a nordeste;[carece de fontes]? República Centro-Africana a leste.", "Faz fronteira a nordeste; República Centro-Africana a leste."],
    ["Es el profeta del judaísmo\n, libertador del pueblo.", "Es el profeta del judaísmo, libertador del pueblo."],
    ["Virginia (oficialmente Mancomunidad (en inglés: Commonwealth of Virginia), es un estado.", "Virginia (oficialmente Mancomunidad (en inglés: Commonwealth of Virginia)), es un estado."],
    ['The movement for "universal [male] suffrage" began.', 'The movement for "universal male suffrage" began.'],
    ["Argentina (pronunciado em espanhol: [aɾxenˈtina] () oficialmente República Argentina, é o segundo maior país.", "Argentina oficialmente República Argentina, é o segundo maior país."],
    ["Dakota do Norte (em inglês: North Dakota (pronunciado [/nɔːrθ dəˈkoʊtə/] ()) é um dos 50 Estados.", "Dakota do Norte (em inglês: North Dakota) é um dos 50 Estados."],
    ["Fue un [[Prelatura\n|prelado]] católico salvadoreño.", "Fue un prelado católico salvadoreño."],
    ["[[File:QR.png|thumb|280px|Link]]\nCódigo QR é um código de barras.", "Código QR é um código de barras."],
    ["Guillermo del Toro (Guadalajara, 9 de outubro de 1964) é um\ncineasta mexicano.", "Guillermo del Toro (Guadalajara, 9 de outubro de 1964) é um cineasta mexicano."],
    ["Bruxelas (em francês: Bruxelles bʁysɛl; em neerlandês: Brussel) é uma cidade.", "Bruxelas (em francês: Bruxelles; em neerlandês: Brussel) é uma cidade."],
    ["La horchata puede denominarse:", "La horchata puede denominarse."],
  ])("%s", (raw, clean) => expect(cleanIntro(raw)).toBe(clean));

  it("lo que un paréntesis explica se queda", () => {
    const s = "La viruela (del latín variola: 'pústula pequeña') fue una enfermedad (erradicada en 1980).";
    expect(cleanIntro(s)).toBe(s);
    expect(cleanIntro("Azerbaiyán (en azerí: Azərbaycan), oficialmente República, es un país.")).toBe("Azerbaiyán (en azerí: Azərbaycan), oficialmente República, es un país.");
  });
  it("corta entre frases y no deja una a medias", () => {
    expect(cleanIntro("Uno dos tres. Cuatro cinco seis. Siete ocho.", 32)).toBe("Uno dos tres. Cuatro cinco seis.");
    expect(cleanIntro("La sal es un mineral. Los tipos de sal son:")).toBe("La sal es un mineral.");
    expect(cleanIntro("Nació en el siglo II a. C. en Roma. Murió joven.", 40)).toBe("Nació en el siglo II a. C. en Roma.");
  });
});

describe("pickAliases", () => {
  it("cortos, distintos y con letras latinas", () => {
    expect(pickAliases("VIH/sida", ["Sida", "SIDA", "AIDS", "Lista de X", "Αιδς", "1984"])).toEqual(["AIDS", "Sida"]);
    expect(pickAliases("Flamenco", ["Baile flamenco"], new Set(["baile flamenco"]))).toEqual([]);
  });
  it("fold no distingue acentos ni signos", () => expect(fold("¡Benito  Juárez!")).toBe("benito juarez"));
  it("una frase de crisis no es otro nombre del tema (RN-10)", () => {
    expect(pickAliases("Suicidio", ["Matarse", "Quitarse la vida", "Desearlo con todas tus fuerzas", "Conducta suicida"])).toEqual(["Conducta suicida"]);
    expect(pickAliases("Suicide", ["Kill myself", "Kill oneself", "Self-murder"])).toEqual(["Self-murder"]);
  });
});
