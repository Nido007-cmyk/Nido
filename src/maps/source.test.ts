/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it, vi } from "vitest";
import { createSource, derivedSource } from "./source";

describe("source", () => {
  it("avisa solo cuando el valor cambia, y deja de avisar a quien se va", () => {
    const s = createSource(1);
    const heard = vi.fn();
    const off = s.subscribe(heard);
    s.set(1);
    expect(heard).not.toHaveBeenCalled();
    s.set(2);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(s.get()).toBe(2);
    off();
    s.set(3);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("quien se va mientras se avisa no corta el aviso de los demás", () => {
    const s = createSource(0);
    const heard = vi.fn();
    const off = s.subscribe(() => off());
    s.subscribe(heard);
    s.set(1);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("el valor derivado se calcula una vez por cambio y conoce el anterior", () => {
    const s = createSource(1);
    const from = vi.fn((v: number, prev: number | null) => v + (prev ?? 0));
    const total = derivedSource(s, from);
    expect(total.get()).toBe(1);
    expect(total.get()).toBe(1);
    expect(from).toHaveBeenCalledTimes(1);
    s.set(5);
    expect(total.get()).toBe(6);
    expect(total.get()).toBe(6);
    expect(from).toHaveBeenCalledTimes(2);
  });
});
