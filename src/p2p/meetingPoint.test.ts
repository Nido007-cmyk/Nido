/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { meetingPointIn, meetingPointMessage } from "./meetingPoint";

describe("un punto de encuentro en un mensaje", () => {
  it("va y vuelve, con tildes, paréntesis y espacios en el nombre", () => {
    for (const name of ["Banner University Medical Center", "Peñasco (norte) 50 %", "नमस्ते", "", "a&b=c?d#e"]) {
      const text = meetingPointMessage(`Nos vemos aquí: ${name}`, { lat: 32.2405123, lon: -110.9459, name });
      const p = meetingPointIn(text)!;
      expect(p).not.toBeNull();
      expect(p.name).toBe(name);
      expect(p.lat).toBeCloseTo(32.240512, 6);
      expect(p.lon).toBeCloseTo(-110.9459, 6);
      expect(p.note).toBe(`Nos vemos aquí: ${name}`.trim());
    }
  });

  it("se lee en una versión que no sabe de puntos, y es un enlace geo: normal", () => {
    expect(meetingPointMessage("Nos vemos aquí: Banner", { lat: 32.2405, lon: -110.9459, name: "Banner" })).toBe(
      "Nos vemos aquí: Banner\ngeo:32.240500,-110.945900?q=32.240500,-110.945900(Banner)",
    );
  });

  it("entiende un geo: escrito a mano o de otra app, y conserva el resto del texto", () => {
    expect(meetingPointIn("geo:32.5,-117")).toEqual({ lat: 32.5, lon: -117, name: "", note: "" });
    expect(meetingPointIn("en el parque geo:32.5,-117.1 a las 5")).toEqual({ lat: 32.5, lon: -117.1, name: "", note: "en el parque a las 5" });
  });

  it("un mensaje normal, o un punto que no existe, no es un punto", () => {
    for (const t of ["hola", "geo:", "geo:91,0", "geo:0,181", "geo:1,2,3", "geo:abc,def", "xgeo:1,2", "geo:1e5,2", "geo:NaN,1", "https://x.y/geo:1,2z"]) {
      expect(meetingPointIn(t)).toBeNull();
    }
  });

  it("un nombre con trampas llega limpio y con tope; uno mal codificado no tumba nada", () => {
    const evil = `Casa\u202e\u0000\n\u2066 de${"a".repeat(500)}`;
    const p = meetingPointIn(meetingPointMessage("x", { lat: 1, lon: 2, name: evil }))!;
    expect(p.name).not.toMatch(/[\u202e\u0000\n\u2066]/);
    expect([...p.name].length).toBeLessThanOrEqual(80);
    expect(meetingPointIn("geo:1,2?q=1,2(%E0%A4%A)")).toMatchObject({ lat: 1, lon: 2, name: "" });
    // El más largo que cabe (cuatro bytes por letra), y media letra suelta.
    const at = { lat: 1, lon: 2 };
    expect(meetingPointIn(meetingPointMessage("x", { ...at, name: "🏥".repeat(90) }))?.name).toBe("🏥".repeat(80));
    expect(meetingPointIn(meetingPointMessage("x", { ...at, name: "La plaza\ud83c" }))?.name).toBe("La plaza");
  });

  it("un texto hostil no atasca el teléfono", () => {
    const t0 = performance.now();
    for (const t of [`geo:${"1".repeat(4000)}`, `geo:1,2?q=${"1,".repeat(2000)}`, `geo:1,2?q=1,2(${"a".repeat(3900)}`, "geo:".repeat(1000), " geo:1,".repeat(600)]) meetingPointIn(t);
    expect(performance.now() - t0).toBeLessThan(200);
  });
});
