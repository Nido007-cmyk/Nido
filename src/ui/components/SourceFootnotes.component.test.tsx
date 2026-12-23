/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// 0.1.61: the provenance line under an answer's sources ("3 frases de la
// guía · 1 del modelo sin fuente") is real text on screen, in the app's
// language, and only appears when there is something to count.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

let mockLang = "es";

jest.mock("../theme", () => ({
  useTheme: () => ({
    colors: {
      bg: { surface: "#000", cardElevated: "#111", subtle: "#222", card: "#111", terminal: "#333" },
      text: { heading: "#fff", primary: "#fff", secondary: "#ccc", dim: "#999", muted: "#888", accentCyan: "#0ff", accentEmerald: "#0f0", inverse: "#000" },
      border: { default: "#444", subtle: "#555", elevated: "#666" },
      emerald: { 400: "#3ECF6F", 500: "#2F9E44", 600: "#227A35", bgSubtle: "rgba(47,158,68,0.10)" },
      amber: { 600: "#B07C2A" },
      crimson: { 500: "#B3442F" },
      cyan: { 400: "#22D3EE", 500: "#06B6D4", bgSubtle: "rgba(6,182,212,0.10)" },
    },
    typography: {
      ui: {
        body: { fontSize: 16, lineHeight: 22 },
        caption: { fontSize: 13, lineHeight: 18 },
        headline: { fontSize: 20, lineHeight: 26 },
        micro: { fontSize: 11, lineHeight: 14 },
        title: { fontSize: 24, lineHeight: 30 },
      },
      mono: { xs: { fontSize: 11, lineHeight: 14 }, sm: { fontSize: 12, lineHeight: 16 } },
    },
  }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: mockLang } }),
}));

jest.mock("../../services/haptics", () => ({ impact: jest.fn(), ImpactFeedbackStyle: { Light: "light" } }));
jest.mock("./SourceReader", () => ({ SourceReader: () => null }));
jest.mock("./icons/NidoIcon", () => ({ NidoIcon: () => null }));

const { SourceFootnotes } = require("./SourceFootnotes");

const citations = [
  { chunkId: "pack:nido-esencial:12", docId: "d1", title: "Quemaduras", body: "Enfriar pronto…", score: 1, rawScore: 0.88, matchType: "semantic" },
];
const provenance = [
  { text: "Guía «Quemaduras» de NIDO Esencial…", origin: { kind: "fixed" } },
  { text: "Enfriar pronto una quemadura con agua.", origin: { kind: "guide" } },
  { text: "Es lo más importante.", origin: { kind: "guide" } },
  { text: "Aleja a la persona del calor.", origin: { kind: "guide" } },
];

describe("SourceFootnotes: provenance line", () => {
  beforeEach(() => {
    mockLang = "es";
  });

  it("shows the count of where the sentences come from, in Spanish", async () => {
    await render(<SourceFootnotes citations={citations} grounding="grounded" provenance={provenance} />);
    expect(screen.getByText("3 frases de la guía · 1 de un texto fijo de NIDO")).toBeTruthy();
  });

  it("follows the app language (English, Portuguese)", async () => {
    mockLang = "en-US";
    await render(<SourceFootnotes citations={citations} provenance={provenance} />);
    expect(screen.getByText("3 sentences from the guide · 1 from a fixed NIDO text")).toBeTruthy();
    mockLang = "pt";
    await render(<SourceFootnotes citations={citations} provenance={provenance} />);
    expect(screen.getByText("3 frases do guia · 1 de um texto fixo do NIDO")).toBeTruthy();
  });

  it("names a model sentence with no source as such", async () => {
    const p = [
      { text: "A.", origin: { kind: "source", n: 1, support: 1 } },
      { text: "B.", origin: { kind: "model", reason: "too-short-to-check" } },
    ];
    await render(<SourceFootnotes citations={citations} provenance={p} />);
    expect(screen.getByText("1 de las fuentes · 1 del modelo sin fuente")).toBeTruthy();
  });

  it("no provenance: the sources still show, with no count line", async () => {
    await render(<SourceFootnotes citations={citations} grounding="grounded" />);
    expect(screen.getByText("Quemaduras")).toBeTruthy();
    expect(screen.queryByText(/frases|fuente ·/)).toBeNull();
  });

  it("no sources: nothing is drawn", async () => {
    const { toJSON } = await render(<SourceFootnotes citations={[]} provenance={provenance} />);
    expect(toJSON()).toBeNull();
  });
});

describe("SourceFootnotes: color por fuente (bounty, tanda 1)", () => {
  const two = [
    citations[0],
    { chunkId: "pack:nido-esencial:13", docId: "d2", title: "Fiebre", body: "Medir la temperatura…", score: 1, rawScore: 0.7, matchType: "semantic" },
  ];

  function flatStyle(el: any) {
    const s = el.props.style;
    return Object.assign({}, ...(Array.isArray(s) ? s : [s]));
  }

  it("cada píldora lleva el acento de su fuente, distinto del de la otra", async () => {
    await render(<SourceFootnotes citations={two} grounding="grounded" />);
    const one = flatStyle(screen.getByText("1"));
    const twos = screen.getAllByText("2").map(flatStyle);
    // La píldora de la fuente 1: esmeralda del mock; la de la 2: ámbar.
    expect(one.color).toBe("#227A35");
    expect(twos.some((st) => st.color === "#B07C2A")).toBe(true);
  });
});

describe("SourceFootnotes: caja de comprobación (bounty, tanda 8)", () => {
  it("con conflictos, la nota de la caja sale bajo la respuesta", async () => {
    await render(
      <SourceFootnotes
        citations={citations}
        grounding="unverified"
        numberConflicts={[{ unit: "km", sourceSentence: "El telescopio Hubble orbita a unos 600 km." }]}
      />
    );
    expect(screen.getByText("sourceFootnotes.numberConflict")).toBeTruthy();
  });

  it("sin conflictos, ninguna nota de la caja", async () => {
    await render(<SourceFootnotes citations={citations} grounding="unverified" />);
    expect(screen.queryByText("sourceFootnotes.numberConflict")).toBeNull();
  });
});

// 0.1.117 (UI nueva): las fuentes van en una fila de tarjetas; al tocar
// una, su extracto se abre debajo con «Leer la guía entera», y al tocarla
// otra vez se cierra. Las mismas opciones que la lista de antes.
describe("SourceFootnotes: fila de tarjetas (0.1.117)", () => {
  const { fireEvent } = require("@testing-library/react-native");
  const two = [
    citations[0],
    { chunkId: "pack:nido-esencial:13", docId: "d2", title: "Fiebre", body: "Medir la temperatura con termómetro.", score: 1, rawScore: 0.7, matchType: "semantic" },
  ];

  it("todas las fuentes salen en la fila y el extracto se abre y se cierra", async () => {
    await render(<SourceFootnotes citations={two} grounding="grounded" />);
    expect(screen.getByTestId("source-cards-row")).toBeTruthy();
    expect(screen.getByText("Fiebre")).toBeTruthy();
    expect(screen.queryByText("Medir la temperatura con termómetro.")).toBeNull();
    await fireEvent.press(screen.getByText("Fiebre"));
    expect(screen.getByText("Medir la temperatura con termómetro.")).toBeTruthy();
    expect(screen.getByLabelText("sourceFootnotes.readWhole")).toBeTruthy();
    await fireEvent.press(screen.getByText("Fiebre"));
    expect(screen.queryByText("Medir la temperatura con termómetro.")).toBeNull();
  });
});

describe("L-16 (gemela de R15 H-5): la cita nombra su colección al colisionar títulos", () => {
  const base = { docId: "d", body: "texto", score: 1, rawScore: 0.5, matchType: "lexical" as const };

  it("dos «Informe» de colecciones distintas: cada tarjeta nombra la suya", async () => {
    const cites = [
      { ...base, chunkId: "c1", title: "Informe", collectionId: "col-1", collectionName: "Clínica" },
      { ...base, chunkId: "c2", title: "Informe", collectionId: "col-2", collectionName: "Casa" },
    ];
    await render(<SourceFootnotes citations={cites} grounding="grounded" provenance={[]} />);
    // Hoy las dos tarjetas dicen «Informe» a secas y no hay
    // forma de saber qué cita es de qué colección.
    expect(screen.getByText("Informe · Clínica")).toBeTruthy();
    expect(screen.getByText("Informe · Casa")).toBeTruthy();
  });

  it("dos «Informe» de la MISMA colección: la etiqueta queda como hoy, sin sufijo", async () => {
    const cites = [
      { ...base, chunkId: "c1", title: "Informe", collectionId: "col-1", collectionName: "Clínica" },
      { ...base, chunkId: "c2", title: "Informe", collectionId: "col-1", collectionName: "Clínica" },
    ];
    await render(<SourceFootnotes citations={cites} grounding="grounded" provenance={[]} />);
    expect(screen.queryByText(/· Clínica/)).toBeNull();
    expect(screen.getAllByText("Informe")).toHaveLength(2);
  });

  it("títulos distintos: ninguna etiqueta gana sufijo", async () => {
    const cites = [
      { ...base, chunkId: "c1", title: "Informe", collectionId: "col-1", collectionName: "Clínica" },
      { ...base, chunkId: "c2", title: "Receta", collectionId: "col-2", collectionName: "Casa" },
    ];
    await render(<SourceFootnotes citations={cites} grounding="grounded" provenance={[]} />);
    expect(screen.queryByText(/· Clínica|· Casa/)).toBeNull();
  });
});

// 0.1.151 (foto del dueño, Tab A9+ con letra grande): el título de la
// tarjeta compartía fila con el número, el porcentaje y la flecha en 220 px
// fijos, y Android lo partía a mitad de palabra («Severe b / leeding:..»).
describe("SourceFootnotes: el título de la tarjeta va entero, por palabras (0.1.151)", () => {
  const { sourceChipWidth } = require("./SourceFootnotes");
  it("la tarjeta crece con la letra del sistema y la de NIDO, con tope", () => {
    expect(sourceChipWidth(1, 1)).toBe(220);
    expect(sourceChipWidth(1.3, 1)).toBe(286);
    expect(sourceChipWidth(1.3, 1.2)).toBe(340);
    expect(sourceChipWidth(0.85, 1)).toBe(220);
    expect(sourceChipWidth(NaN, 1)).toBe(220);
  });

  it("el título va en su propia fila, a todo el ancho, hasta tres líneas", async () => {
    await render(
      <SourceFootnotes
        citations={[{ ...citations[0], title: "Severe bleeding: how to stop it" }]}
        grounding="grounded"
      />,
    );
    const title = await screen.findByText("Severe bleeding: how to stop it");
    expect(title.props.numberOfLines).toBe(3);
    const style = Object.assign({}, ...[title.props.style].flat(3));
    expect(style.flex).toBeUndefined();
    // El porcentaje no es hermano del título: va en la fila de arriba.
    const siblings = (title.parent?.children ?? []) as any[];
    expect(siblings.some((c) => c?.props?.children?.[1] === "%" || /%$/.test(String(c?.props?.children ?? "")))).toBe(false);
    expect(screen.getByText("88%")).toBeTruthy();
  });
});

// Una tablet emulada, 2026-12-23: «explícame cómo se forma un arcoíris» acababa
// con «Basada en estas fuentes · 2», y la segunda era una guía de duelo que la
// respuesta no usaba.
describe("SourceFootnotes: solo las fuentes de las que sale la respuesta", () => {
  const two = [
    { chunkId: "wiki:1", docId: "w", title: "Arcoíris", body: "La luz se descompone…", score: 1, rawScore: 0.89, matchType: "semantic" },
    { chunkId: "pack:nido-crisis:7", docId: "c", title: "Duelo", body: "Acompañar…", score: 0.4, matchType: "lexical" },
  ];
  const from = (n: number) => [
    { text: "Una frase.", origin: { kind: "source", n, support: 0.9 } },
    { text: "(Quité 1 frase.)", origin: { kind: "fixed" } },
  ];
  const titles = async (provenance?: unknown, answer?: string) => {
    await render(<SourceFootnotes citations={two} grounding="partial" provenance={provenance} answer={answer} />);
    return screen.getAllByRole("button").length;
  };

  it("la que nadie cita no sale, y la cuenta lo dice", async () => {
    expect(await titles(from(1))).toBe(1);
    expect(screen.getByText("Arcoíris")).toBeTruthy();
    expect(screen.queryByText("Duelo")).toBeNull();
    // El número de su tarjeta y la cuenta.
    expect(screen.getAllByText("1").length).toBe(2);
  });

  it("cada una conserva el número con el que la cita el texto", async () => {
    expect(await titles(from(2))).toBe(1);
    expect(screen.getByText("Duelo")).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("la que el texto cita con su número sale, aunque la frase cuente como de otra", async () => {
    expect(await titles(from(1), "La luz se descompone [1][2].")).toBe(2);
  });

  it("si ninguna frase dice de cuál sale, o es una guía entera, van todas", async () => {
    expect(await titles([])).toBe(2);
    expect(await titles([{ text: "Tal cual.", origin: { kind: "guide", chunkId: "wiki:1" } }])).toBe(2);
    // Un número que no está en la lista no esconde nada.
    expect(await titles(from(9))).toBe(2);
  });
});
