/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.151 (fotos del dueño, Tab A9+ con letra grande): las letras de la rosa
 * seguían la escala del sistema y se amontonaban en el centro sobre la
 * aguja. La rosa es un dibujo: letras de tamaño fijo, cada una en su caja
 * en el borde, y la aguja nunca llega a las cajas de N y S.
 */
import { jest, describe, it, expect } from "@jest/globals";
import React from "react";
import { render, screen } from "@testing-library/react-native";

jest.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      k.startsWith("mapScreen.cardinal.") ? k.slice(-1).toUpperCase() : o ? `${k}:${JSON.stringify(o)}` : k,
  }),
}));

const { CompassRose, roseGeometry } = require("./CompassRose");

const flat = (style: unknown) => Object.assign({}, ...[style].flat(3).filter(Boolean));

describe("CompassRose: letras en su sitio", () => {
  it("las cuatro letras no escalan con la letra del sistema y van fijadas al borde", async () => {
    await render(<CompassRose headingDeg={220} size={80} />);
    const g = roseGeometry(80);
    for (const l of ["N", "S", "W", "E"]) {
      const text = screen.getByText(l);
      expect(text.props.allowFontScaling).toBe(false);
      expect(flat(text.props.style).fontSize).toBe(g.fontSize);
      let node = text.parent;
      while (node && flat(node.props.style).width !== g.box) node = node.parent;
      const box = flat(node?.props.style);
      expect(box.position).toBe("absolute");
      // Dos coordenadas fijadas: nunca cae al centro.
      const keys = ["top", "bottom", "left", "right"].filter((k) => box[k] !== undefined);
      expect(keys.length).toBe(2);
    }
  });

  it.each([56, 64, 80, 96])("a %ipx la aguja no pisa las letras y todo cabe en el aro", (size) => {
    const g = roseGeometry(size);
    const inset = g.letters.n.top;
    expect(g.needleHalf).toBeGreaterThan(0);
    expect(g.inner / 2 - g.needleHalf).toBeGreaterThanOrEqual(inset + g.box);
    expect(g.fontSize).toBeLessThan(g.box);
    expect(g.letters.w.top * 2 + g.box).toBeCloseTo(g.inner);
  });

  it("el lector de pantalla oye los grados y el punto cardinal", async () => {
    await render(<CompassRose headingDeg={220} />);
    expect(screen.getByLabelText(/mapScreen\.compass\.a11y.*"degrees":220/)).toBeTruthy();
  });

  it("B-4: sin lectura aún, la rosa dice que espera, no que no hay brújula", async () => {
    await render(<CompassRose headingDeg={null} />);
    expect(screen.getByLabelText("mapScreen.compass.waiting")).toBeTruthy();
    expect(screen.queryByLabelText("mapScreen.compass.none")).toBeNull();
  });

  it("B-4: sin sensor, o si no arrancó, lo dice", async () => {
    await render(<CompassRose headingDeg={null} unknown="none" />);
    expect(screen.getByLabelText("mapScreen.compass.none")).toBeTruthy();
    await render(<CompassRose headingDeg={null} unknown="failed" />);
    expect(screen.getByLabelText("mapScreen.compass.failed")).toBeTruthy();
  });
});
