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
 * fuera de la vista (tablet emulada, 2026-12-23; también en la 0.1.157).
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

  it("al cerrarse el teclado la lista crece y no se salta al final", () => {
    expect(CHAT).toContain("if (followBottom.current) (keyboardHeight > 0 ? scrollToBottom : followAnswer)();");
    expect(CHAT).not.toContain("if (followBottom.current) scrollToBottom();");
  });
});
