/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * 2026-12-21: mientras NIDO contesta, el chat se pinta diez veces por segundo.
 * Lo que no cambia no se repinta: ni las otras burbujas, ni el menú, ni el
 * campo de texto, ni las líneas ya escritas de la propia respuesta.
 */
import { describe, expect, it, jest } from "@jest/globals";
import React from "react";
import { readFileSync } from "fs";
import { join } from "path";
import { act, render, renderHook, screen } from "@testing-library/react-native";
import { Text } from "react-native";

const mockSplits = { count: 0 };
jest.mock("./kit/colors", () => ({
  kitColors: () => {
    mockSplits.count += 1;
    return { accent: "#063", accentText: "#063", bgSunken: "#eee", borderDefault: "#ccc" };
  },
}));
jest.mock("./theme", () => ({
  useTheme: () => ({
    colors: { id: "daylight", bg: {}, text: { primary: "#111", heading: "#000", secondary: "#555" }, border: { default: "#ccc" } },
    typography: { ui: { bodyLg: {}, body: {}, title: {}, titleSm: {}, titleLg: {}, caption: {} }, mono: { sm: {}, xs: {} } },
  }),
}));
jest.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
jest.mock("./components/icons/NidoIcon", () => ({ NidoIcon: () => null }));
jest.mock("../services/haptics", () => ({ impact: () => {}, ImpactFeedbackStyle: { Light: "light" } }));

const { useStable } = require("./useStable");
const { MarkdownMessage } = require("./components/MarkdownMessage");

describe("useStable", () => {
  it("no cambia de identidad y ejecuta siempre lo último", async () => {
    const hook = await renderHook(({ n }: { n: number }) => useStable((add: number) => n + add) as (add: number) => number, { initialProps: { n: 1 } });
    const first = hook.result.current;
    expect(first(10)).toBe(11);
    await hook.rerender({ n: 5 });
    expect(hook.result.current).toBe(first);
    expect(first(10)).toBe(15);
  });

  it("con él, una pieza memorizada no se repinta aunque el padre sí", async () => {
    let paints = 0;
    const Row = React.memo(function Row({ onPress }: { onPress: () => void }) {
      paints++;
      return <Text onPress={onPress}>fila</Text>;
    });
    let say: (s: string) => void = () => undefined;
    const Chat = () => {
      const [text, setText] = React.useState("");
      say = setText;
      return <Row onPress={useStable(() => text)} />;
    };
    await render(<Chat />);
    for (const s of ["ho", "hola", "hola a"]) await act(async () => say(s));
    expect(paints).toBe(1);
  });
});

describe("una respuesta que se está escribiendo", () => {
  it("solo se vuelve a pintar la línea que crece", async () => {
    // Cada viñeta pide su color una vez por pintada: sirve de contador.
    const lines = Array.from({ length: 30 }, (_, i) => `- punto ${i}`);
    const text = lines.join("\n");
    const ui = await render(<MarkdownMessage content={text} />);
    mockSplits.count = 0;
    await ui.rerender(<MarkdownMessage content={`${text} y`} />);
    expect(mockSplits.count).toBeLessThanOrEqual(2);
    expect(screen.getByText("punto 29 y")).toBeTruthy();
    expect(screen.getByText("punto 3")).toBeTruthy();
  });
});

describe("el chat no se repinta entero con cada trozo", () => {
  const chat = readFileSync(join(__dirname, "ChatScreen.tsx"), "utf8");
  const send = readFileSync(join(__dirname, "chat/chatSend.ts"), "utf8");

  it("lo que va en el contexto de las burbujas no depende de los mensajes ni de lo escrito", () => {
    const ctx = /const messageRowCtx = \{([^}]*)\}/.exec(chat)![1];
    const names = ctx.split(",").map((s) => s.trim().split(":")[0]).filter(Boolean);
    expect(names).toContain("retryLastMessage");
    for (const name of names) {
      const from = chat.indexOf(`const ${name} = useCallback(`);
      if (from < 0) continue;
      // Las dependencias: la última lista antes del cierre del useCallback.
      const end = chat.indexOf("\n  const ", from + 10);
      const deps = [...chat.slice(from, end).matchAll(/\[([^\][]*)\]\s*,?\s*\)/g)].at(-1)?.[1] ?? "";
      for (const moving of ["messages", "input", "generating", "send", "speakingId"]) {
        expect(`${name}: ${deps}`).not.toMatch(new RegExp(`\\b${moving}\\b`));
      }
    }
  });

  it("recibir un token no toca más estado que el texto, y ese cada 100 ms", () => {
    const from = send.indexOf("const onToken = (piece: string) => {");
    const body = send.slice(from, send.indexOf("// Buffer de tokens para 5.1.", from));
    const afterFirst = body.slice(body.indexOf("} else {"));
    expect(afterFirst).toContain("flushTokenBuffer()");
    expect(afterFirst).not.toMatch(/\bset[A-Z]\w*\(/);
  });
});
