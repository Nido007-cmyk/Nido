/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * V-16 (auditoría de la casa, 2026-12-19): al abrir el modo
 * conversación se apartaban el borrador y sus segmentos, pero
 * no el chip preparado: updateInput lo tira en cuanto entra lo
 * dicho, y al cerrar el modo el borrador volvía y el chip no.
 * La cura lo aparta con el borrador y lo repone con él (al
 * tocarlo, runStaged vuelve a comprobar texto, idioma y modo).
 * Prueba por lectura del código de la pantalla.
 */
import { describe, expect, it } from "vitest";
import { readChatScreenSource } from "./chatScreenSource.testkit";

const chat = readChatScreenSource();

describe("V-16: el chip preparado se aparta y vuelve con el borrador", () => {
  it("el apartado del modo conversación incluye el chip", () => {
    expect(chat).toContain("staged: typeof staged");
    expect(chat).toContain("staged: stagedRef.current");
  });

  it("al cerrar el modo, el chip se repone con su borrador", () => {
    expect(chat).toContain("if (saved.staged) setStaged(saved.staged);");
  });
});
