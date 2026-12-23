/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Auditoría 0.1.138 (H-02): una respuesta reabierta trae su procedencia
// guardada pero no sus citas. La línea «de dónde sale cada frase» se pinta
// desde la procedencia sola, en el idioma de la app, y nada si no hay nada
// que contar.
import { jest, describe, it, expect, beforeEach } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

let mockLang = "es";

jest.mock("../theme", () => ({
  useTheme: () => ({
    colors: { text: { secondary: "#ccc" } },
    typography: { ui: { caption: { fontSize: 13, lineHeight: 18 } } },
  }),
}));

jest.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: mockLang } }),
}));

jest.mock("./icons/NidoIcon", () => ({ NidoIcon: () => null }));

import { ProvenanceLine } from "./ProvenanceLine";
import type { SentenceProvenance } from "../../rag/provenance";

const SAVED: SentenceProvenance[] = [
  { text: "Llama al 911.", origin: { kind: "guide", chunkId: "pack:esencial:3" } },
  { text: "Presiona fuerte en el centro del pecho.", origin: { kind: "guide", chunkId: "pack:esencial:4" } },
  { text: "Sigue hasta que llegue ayuda.", origin: { kind: "model", reason: "no-sources" } },
];

describe("ProvenanceLine (respuesta reabierta, sin citas)", () => {
  beforeEach(() => {
    mockLang = "es";
  });

  it("pinta el resumen guardado en español", async () => {
    await render(<ProvenanceLine provenance={SAVED} />);
    expect(screen.getByText("2 frases de la guía · 1 del modelo sin fuente")).toBeTruthy();
  });

  it("en inglés con la app en inglés", async () => {
    mockLang = "en-US";
    await render(<ProvenanceLine provenance={SAVED} />);
    expect(screen.getByTestId("provenance-line")).toBeTruthy();
    expect(screen.queryByText(/frases de la guía/)).toBeNull();
  });

  it("sin procedencia no pinta nada", async () => {
    await render(<ProvenanceLine provenance={[]} />);
    expect(screen.queryByTestId("provenance-line")).toBeNull();
  });
});
