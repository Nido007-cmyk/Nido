/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Chat nuevo» desde el icono, o un texto de otra app, con NIDO cerrado: la
 * última conversación se reabre leyendo la base y llegaba después, así que lo
 * nuevo acababa en la charla de antes (visto en una tableta emulada, 2026-12-29).
 *
 * La pantalla entera no se monta en vitest (patrón de la casa): se lee su código.
 */
import { describe, expect, it } from "vitest";
import { readChatScreenSource } from "./chatScreenSource.testkit";

const chat = readChatScreenSource();
const body = (from: string, to: string) => {
  const start = chat.indexOf(from);
  expect(start).toBeGreaterThan(-1);
  return chat.slice(start, chat.indexOf(to, start));
};

describe("la conversación elegida gana a la que se reabre al arrancar", () => {
  it("la nueva y la del cajón se anotan antes de esperar a nada", () => {
    for (const name of ["resetToNewChat", "selectSession"]) {
      const code = body(`const ${name} = useCallback(`, "\n  }, [");
      const chosen = code.indexOf("chatChosen.current = true");
      expect(chosen).toBeGreaterThan(-1);
      expect(chosen).toBeLessThan(code.indexOf("await "));
    }
  });

  it("al arrancar se mira antes de leer la última y otra vez antes de ponerla", () => {
    const code = body("const ss = await listSessions();\n        const latest", "setActiveSessionId(latest.id)");
    expect(code).toContain("!chatChosen.current ? await getMessagesPage(latest.id)");
    expect(code.lastIndexOf("!chatChosen.current")).toBeGreaterThan(code.indexOf("await getMessagesPage"));
    expect(code.lastIndexOf("!chatChosen.current")).toBeLessThan(code.indexOf("setMessages("));
  });
});
