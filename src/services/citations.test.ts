/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { cleanCitations } from "./citations";

describe("cleanCitations", () => {
  it("keeps valid citations untouched", () => {
    const text = "Black holes form when massive stars collapse [1]. They have an event horizon [2].";
    expect(cleanCitations(text, 6)).toBe(text);
  });

  it("removes the literal [n] placeholder", () => {
    expect(cleanCitations("He became Emperor of the French in 1804 [n].", 6)).toBe(
      "He became Emperor of the French in 1804."
    );
  });

  it("removes numbers that don't match a retrieved source", () => {
    expect(cleanCitations("The Industrial Revolution brought economic growth [7].", 6)).toBe(
      "The Industrial Revolution brought economic growth."
    );
    expect(cleanCitations("Resistance develops through mutation [1] and gene transfer [9].", 6)).toBe(
      "Resistance develops through mutation [1] and gene transfer."
    );
  });

  it("removes every number when nothing was retrieved", () => {
    expect(cleanCitations("The train arrives at 6:15 pm [1].", 0)).toBe("The train arrives at 6:15 pm.");
  });

  it("drops a trailing invented reference list", () => {
    const text =
      "The Amazon is a major carbon sink.\n\n\nReference:\n\n1. Amazon Rainforest - National Geographic\n\n2. The Importance of Biodiversity - World Wildlife Fund";
    expect(cleanCitations(text, 6)).toBe("The Amazon is a major carbon sink.");
    expect(cleanCitations("RAM tracks the active parameters.\n\nSources:\n[1], [2], [3]", 6)).toBe(
      "RAM tracks the active parameters."
    );
    expect(cleanCitations("Answer here.\n\n**References:**\n- [1] Vaccine", 6)).toBe("Answer here.");
  });

  it("keeps numbered citations when the source count is unknown (reopened chat)", () => {
    expect(cleanCitations("Vaccines train immunity [1] [n].", undefined)).toBe("Vaccines train immunity [1].");
  });

  it("doesn't touch a text that merely mentions sources mid-answer", () => {
    const text = "Rivers are sources of fresh water. Filter it before drinking.";
    expect(cleanCitations(text, 6)).toBe(text);
  });

  it("shows a repeated marker once, side by side", () => {
    expect(cleanCitations("The menu lists rice [2] [2] and beans.", 6)).toBe("The menu lists rice [2] and beans.");
    expect(cleanCitations("Rice [2] [2].", 6)).toBe("Rice [2].");
  });

  it("shows a repeated marker once, across a full stop", () => {
    expect(cleanCitations("It ended in 1918 [1]. [1] The treaty followed.", 6)).toBe(
      "It ended in 1918 [1]. The treaty followed."
    );
    expect(cleanCitations("It ended in 1918 [1] . [1] The treaty followed.", 6)).toBe(
      "It ended in 1918 [1]. The treaty followed."
    );
    expect(cleanCitations("It ended in 1918 [1]. [1].", 6)).toBe("It ended in 1918 [1].");
  });

  it("never drops markers that are code or index expressions (auditoría 0.1.143)", () => {
    expect(cleanCitations("`m[1][1]`", 6)).toBe("`m[1][1]`");
    expect(cleanCitations("```\nx = m[1][1]\n```", 6)).toBe("```\nx = m[1][1]\n```");
    expect(cleanCitations("arr[2] [2]", 6)).toBe("arr[2] [2]");
    expect(cleanCitations("Use `arr[2] [2]` here", 6)).toBe("Use `arr[2] [2]` here");
  });

  it("leaves code untouched: indexes, indentation and spacing (auditoría de la 0.1.143, segunda vuelta)", () => {
    // An index inside quoted code is never an out-of-range marker.
    expect(cleanCitations("Usa `lista[5]` para el sexto [1].", 2)).toBe("Usa `lista[5]` para el sexto [1].");
    const block = "```python\ndef f(x):\n    return x[3]\n```\nVer [1].";
    expect(cleanCitations(block, 1)).toBe(block);
    // The space tidy never flattens code, with or without sources.
    const spaced = "```\na = 1 ;\nb  =  2\n    c  ,  d\n```";
    expect(cleanCitations(spaced, undefined)).toBe(spaced);
    expect(cleanCitations(spaced, 3)).toBe(spaced);
    expect(cleanCitations("Código `a  ,  b` dato [1].", 1)).toBe("Código `a  ,  b` dato [1].");
    // A fence still open at the end (streaming) is code too.
    const open = "Así:\n```js\nconst  v = arr[9];";
    expect(cleanCitations(open, 1)).toBe(open);
    // Prose around the code is still cleaned.
    expect(cleanCitations("Mira `x[2]` aquí [7] y allí [1] .", 2)).toBe("Mira `x[2]` aquí y allí [1].");
  });

  it("keeps a marker that opens a new paragraph (auditoría 0.1.143)", () => {
    const text = "reposo [1].\n\n[1] También durmió.";
    expect(cleanCitations(text, 6)).toBe(text);
  });

  it("does not dedupe when the source count is unknown (auditoría 0.1.143)", () => {
    const text = "The menu lists rice [2] [2] and beans.";
    expect(cleanCitations(text, undefined)).toBe(text);
  });

  it("keeps different numbers and a lone marker after a number in the text", () => {
    const two = "Growth came first [1]. [2] Jobs followed.";
    expect(cleanCitations(two, 6)).toBe(two);
    const year = "He became Emperor of the French in 1804. [1]";
    expect(cleanCitations(year, 6)).toBe(year);
  });

  it("moves markers stranded after the last full stop inside it", () => {
    expect(cleanCitations("The menu lists rice [3]. [2]", 6)).toBe("The menu lists rice [3][2].");
    expect(cleanCitations("The menu lists rice [3]. [2] ", 6)).toBe("The menu lists rice [3][2].");
  });

  it("does not move trailing markers when the source count is unknown", () => {
    const text = "The menu lists rice [3]. [2]";
    expect(cleanCitations(text, undefined)).toBe(text);
  });
});
