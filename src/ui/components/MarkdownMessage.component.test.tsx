/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Programa bounty, tanda 1: los marcadores [n] de la respuesta se
// tiñen con el color de su fuente cuando la pantalla pasa la lista de
// colores; sin lista, el texto se pinta como siempre.
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("../theme", () => ({
  useTheme: () => ({
    colors: {
      bg: { surface: "#000", cardElevated: "#111", subtle: "#222", terminal: "#333" },
      text: { heading: "#fff", primary: "#eee", secondary: "#ccc", muted: "#888", accentCyan: "#0ff", accentEmerald: "#0f0" },
      border: { default: "#444" },
      emerald: { 400: "#3ECF6F" },
      cyan: { border: "#0aa" },
    },
    typography: {
      ui: {
        body: { fontSize: 16, lineHeight: 22 },
        bodyLg: { fontSize: 17, lineHeight: 24 },
        titleSm: { fontSize: 15, lineHeight: 20 },
        title: { fontSize: 20, lineHeight: 26 },
        titleLg: { fontSize: 24, lineHeight: 30 },
      },
      mono: { xs: { fontSize: 11, lineHeight: 14 }, sm: { fontSize: 12, lineHeight: 16 } },
    },
  }),
}));

jest.mock("../../services/haptics", () => ({ impact: jest.fn(), ImpactFeedbackStyle: { Light: "light" } }));

const { MarkdownMessage } = require("./MarkdownMessage");

function flatStyle(el: any) {
  const s = el.props.style;
  return Object.assign({}, ...(Array.isArray(s) ? s : [s]));
}

describe("MarkdownMessage: color por fuente en los marcadores", () => {
  it("cada [n] lleva el color de su fuente", async () => {
    await render(
      <MarkdownMessage content="Se fundó en 1804 [1] y creció después [2]." citationColors={["#AA0000", "#00AA00"]} />,
    );
    expect(flatStyle(screen.getByText("[1]")).color).toBe("#AA0000");
    expect(flatStyle(screen.getByText("[2]")).color).toBe("#00AA00");
  });

  it("sin lista de colores, el marcador va en el color del texto", async () => {
    await render(<MarkdownMessage content="Se fundó en 1804 [1]." />);
    expect(flatStyle(screen.getByText("[1]")).color).toBe("#eee");
    expect(screen.getByText(/Se fundó en 1804/)).toBeTruthy();
  });

  it("un [n] fuera de la lista no se tiñe ni se pierde", async () => {
    await render(<MarkdownMessage content="Dato [9] sin fuente en la lista." citationColors={["#AA0000"]} />);
    expect(flatStyle(screen.getByText("[9]")).color).toBe("#eee");
    expect(screen.getByText(/Dato/)).toBeTruthy();
  });
});

describe("MarkdownMessage: citas literales en el párrafo (T-17)", () => {
  const SPAN = "El teléfono de la clínica es 520-555-0147 [1].";

  function backgroundOf(el: any) {
    let node = el;
    while (node) {
      const s = flatStyle(node);
      if (s && s.backgroundColor) return s.backgroundColor;
      node = node.parent;
    }
    return undefined;
  }

  it("un tramo de cita va entre comillas y con el fondo sutil del color de su fuente", async () => {
    await render(
      <MarkdownMessage
        content={`${SPAN} Y una frase del modelo.`}
        citationColors={["#AA0000"]}
        verbatimSpans={[{ text: SPAN, n: 1 }]}
      />,
    );
    expect(screen.getAllByText("«")).toHaveLength(1);
    expect(screen.getAllByText("»")).toHaveLength(1);
    expect(backgroundOf(screen.getByText(/520-555-0147/))).toBe("#AA000026");
    // La frase del modelo, fuera del tramo, no lleva ese fondo.
    expect(backgroundOf(screen.getByText(/frase del modelo/))).toBeUndefined();
  });

  it("un tramo de guía (sin número) usa el fondo sutil del tema", async () => {
    await render(
      <MarkdownMessage
        content="Enfriar pronto una quemadura con agua. Luego el modelo sigue."
        verbatimSpans={[{ text: "Enfriar pronto una quemadura con agua." }]}
      />,
    );
    expect(screen.getByText("«")).toBeTruthy();
    expect(backgroundOf(screen.getByText(/Enfriar pronto/))).toBe("#222");
  });

  it("sin la prop no hay comilla ni fondo: el render es el de siempre", async () => {
    await render(<MarkdownMessage content={SPAN} citationColors={["#AA0000"]} />);
    expect(screen.queryByText("«")).toBeNull();
    expect(backgroundOf(screen.getByText(/520-555-0147/))).toBeUndefined();
  });

  it("un tramo que no está en el texto no se marca", async () => {
    await render(
      <MarkdownMessage
        content="Otra cosa distinta por completo."
        citationColors={["#AA0000"]}
        verbatimSpans={[{ text: SPAN, n: 1 }]}
      />,
    );
    expect(screen.queryByText("«")).toBeNull();
    expect(screen.getByText(/Otra cosa distinta/)).toBeTruthy();
  });
});

describe("MarkdownMessage: pasos y apartados", () => {
  it("el número va en su columna y el título se anuncia como encabezado", async () => {
    await render(<MarkdownMessage content={"### Pasos\n1. Enciéndelo.\n12) Pega los **parches**."} />);
    expect(screen.getByRole("header")).toHaveTextContent("Pasos");
    expect(screen.getByText("1.")).toBeTruthy();
    expect(screen.getByText("Enciéndelo.")).toBeTruthy();
    expect(screen.getByText("12)")).toBeTruthy();
    expect(screen.getByText("parches")).toBeTruthy();
  });

  it("una cita que empieza en el número del paso se sigue marcando", async () => {
    await render(<MarkdownMessage content={"1. Aleja a la persona. Y espera."} verbatimSpans={[{ text: "1. Aleja a la persona." }]} />);
    expect(screen.getByText("Aleja a la persona.")).toBeTruthy();
    expect(screen.getByText("«")).toBeTruthy();
  });

  it("2024 no es un paso", async () => {
    await render(<MarkdownMessage content={"2024. Un año largo."} />);
    expect(screen.getByText("2024. Un año largo.")).toBeTruthy();
  });
});
