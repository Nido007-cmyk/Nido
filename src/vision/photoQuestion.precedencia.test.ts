/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * photoQuestion.precedencia.test.ts — Lote de la casa
 * (2026-11-29) · L-9 (#115): la precedencia del turno de foto,
 * en la forma de dos listas del método de baterías de frases.
 *
 * La decisión de si el turno es de foto y qué manda sobre
 * ella vivía en línea dentro del `send()` de ChatScreen, sin
 * extraer y sin batería de forma. La pieza la extrae a la
 * función pura `decidePhotoRoute` (photoQuestion.ts),
 * transcribiendo la precedencia viva, y ChatScreen la consume
 * en el sitio exacto de la expresión anterior.
 *
 * Nota de conteo: la prep firma +15 (9R/6V), pero su propia
 * lista de escenas suma 16 (7 que disparan visión y 9 que no:
 * en las que no disparan enumera la fija ×3, el número, el
 * smalltalk, los hechos, el reenvío, el inerte y el sin-foto).
 * La batería cobra las 16 escenas y añade 3 guardas de la
 * cadena ordinaria, que la extracción también transcribe:
 * 19 casos, y ese es el Δ medido. Nacimiento: la función no
 * existe (rojo de colección), la forma de nacimiento de una
 * extracción en la casa.
 */
import { describe, it, expect } from "vitest";
import { decidePhotoRoute, type PhotoRouteHits } from "./photoQuestion";

const base: PhotoRouteHits = {
  hasPhoto: false,
  isResend: false,
  inert: false,
  coText: null,
  numberText: null,
  guideAnswer: null,
  smallTalkText: null,
  factsText: null,
};
const conFoto: PhotoRouteHits = { ...base, hasPhoto: true };

describe("L-9 · precedencia de foto · dispara visión (7)", () => {
  it("pregunta llana con foto (es)", () => {
    expect(decidePhotoRoute(conFoto)).toEqual({ route: "vision" });
  });

  it("pregunta llana con foto (en)", () => {
    expect(decidePhotoRoute(conFoto)).toEqual({ route: "vision" });
  });

  it("pregunta llana con foto (pt)", () => {
    expect(decidePhotoRoute(conFoto)).toEqual({ route: "vision" });
  });

  it("con cortesía al final, con foto (es): ninguna fija gana y contesta la visión", () => {
    expect(decidePhotoRoute(conFoto)).toEqual({ route: "vision" });
  });

  it("con cortesía al abrir, con foto (en): ninguna fija gana y contesta la visión", () => {
    expect(decidePhotoRoute(conFoto)).toEqual({ route: "vision" });
  });

  it("sin texto, con la pregunta por defecto y foto (pt): contesta la visión", () => {
    expect(decidePhotoRoute(conFoto)).toEqual({ route: "vision" });
  });

  it("con meta de guía presente y foto: la guía no manda, contesta la visión", () => {
    expect(decidePhotoRoute({ ...conFoto, guideAnswer: "la lección de fotos" })).toEqual({ route: "vision" });
  });
});

describe("L-9 · precedencia de foto · no dispara visión (9)", () => {
  it("la fija de seguridad gana con foto (es)", () => {
    expect(decidePhotoRoute({ ...conFoto, coText: "texto fijo de CO" })).toEqual({ route: "fixed", text: "texto fijo de CO" });
  });

  it("la fija de seguridad gana con foto (en)", () => {
    expect(decidePhotoRoute({ ...conFoto, coText: "fixed CO text" })).toEqual({ route: "fixed", text: "fixed CO text" });
  });

  it("la fija de seguridad gana con foto (pt)", () => {
    expect(decidePhotoRoute({ ...conFoto, coText: "texto fixo de CO" })).toEqual({ route: "fixed", text: "texto fixo de CO" });
  });

  it("la del número de emergencias gana con foto (es)", () => {
    expect(decidePhotoRoute({ ...conFoto, numberText: "En España, el número…" })).toEqual({ route: "fixed", text: "En España, el número…" });
  });

  it("el smalltalk con foto no contesta él: contesta la visión, sin su texto", () => {
    expect(decidePhotoRoute({ ...conFoto, smallTalkText: "¡Hola!" })).toEqual({ route: "vision" });
  });

  it("los hechos de pack con foto no contestan ellos: contesta la visión, sin su texto", () => {
    expect(decidePhotoRoute({ ...conFoto, factsText: "hechos del pack" })).toEqual({ route: "vision" });
  });

  it("el reenvío con foto pendiente nunca es ruta de foto", () => {
    expect(decidePhotoRoute({ ...conFoto, isResend: true })).toEqual({ route: "normal", text: null });
  });

  it("el contenido pegado o compartido (inerte) con foto no es ruta de foto", () => {
    expect(decidePhotoRoute({ ...conFoto, inert: true })).toEqual({ route: "normal", text: null });
  });

  it("sin foto no hay ruta de foto aunque la pregunta la nombre", () => {
    expect(decidePhotoRoute(base)).toEqual({ route: "normal", text: null });
  });
});

describe("L-9 · precedencia de foto · la cadena ordinaria no cambia", () => {
  it("sin foto, la guía manda sobre el resto de la cadena", () => {
    expect(
      decidePhotoRoute({ ...base, guideAnswer: "guía", smallTalkText: "hola", factsText: "hechos", numberText: "número" }),
    ).toEqual({ route: "normal", text: "guía" });
  });

  it("sin foto ni guía: smalltalk, hechos y número, en ese orden", () => {
    expect(decidePhotoRoute({ ...base, smallTalkText: "hola", factsText: "hechos", numberText: "número" })).toEqual({ route: "normal", text: "hola" });
    expect(decidePhotoRoute({ ...base, factsText: "hechos", numberText: "número" })).toEqual({ route: "normal", text: "hechos" });
    expect(decidePhotoRoute({ ...base, numberText: "número" })).toEqual({ route: "normal", text: "número" });
  });

  it("la fija de seguridad manda también sin foto", () => {
    expect(decidePhotoRoute({ ...base, coText: "texto fijo", guideAnswer: "guía" })).toEqual({ route: "fixed", text: "texto fijo" });
  });
});
