/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { expect, it } from "vitest";
import { at, atLast } from "./at";

it("encuentran, y fallan si no está", () => {
  expect(at("abcb", "b")).toBe(1);
  expect(at(["x", "y"], "y")).toBe(1);
  expect(atLast("abcb", "b")).toBe(3);
  expect(() => at("abc", "z")).toThrow("No aparece: z");
  expect(() => atLast("abc", "z")).toThrow("No aparece: z");
});
