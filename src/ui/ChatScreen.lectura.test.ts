/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La respuesta se lee desde el principio, se pregunte por donde se pregunte.
 *
 * Desde el chat ya era así; desde la pestaña Emergencia, no: al tocar
 * «Atragantamiento» salía el final de la guía, y el primer paso quedaba arriba,
 * fuera de la vista (tablet emulada, 2026-12-23; también en la 0.1.157). Cómo se
 * queda ahí, en chat/chatScroll.test.ts.
 */
import { describe, expect, it } from "vitest";
import { readChatScreenSource } from "./chatScreenSource.testkit";

const CHAT = readChatScreenSource();

describe("cada forma de preguntar empieza a leer por el principio", () => {
  it("todo envío avisa antes con startAsking", () => {
    const sends = [...CHAT.matchAll(/sendTaskRef\.current = send\(/g)];
    expect(sends.length).toBeGreaterThanOrEqual(5);
    for (const { index } of sends) {
      const before = CHAT.slice(Math.max(0, index - 120), index);
      expect(before, CHAT.slice(index - 160, index + 60)).toMatch(/startAsking\(\);\s*$/);
    }
  });

  it("la lista solo la mueve chatScroll, que sabe si se está escribiendo", () => {
    expect(CHAT).toContain("{...listProps(!generating)}");
    expect(CHAT).toContain("chatScroll.resized(e.nativeEvent.layout.height, keyboardHeight > 0);");
    expect(CHAT).not.toMatch(/scrollToEnd|scrollToIndex|scrollToOffset/);
  });
});

describe("un chat nuevo sale con NIDO", () => {
  it("el hueco del inicio se mide siempre, no solo con el chat vacío", () => {
    // Al escribir la primera pregunta el teclado deja poco sitio; al cerrarse ya hay
    // mensajes. Sin medir entonces, «Nuevo chat» enseñaba el inicio sin la mascota.
    expect(CHAT).toMatch(/\n\s+setHomeRoom\(Math\.floor\(e\.nativeEvent\.layout\.height\)\);/);
    expect(CHAT).not.toMatch(/if \([^)]*\) setHomeRoom/);
  });
});
