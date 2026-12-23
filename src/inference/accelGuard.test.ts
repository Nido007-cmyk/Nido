/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import {
  ACCEL_GUARD_MAX_BARRED,
  clearAccelPending,
  markAccelPending,
  parseAccelGuard,
  settleAccelGuard,
} from "./accelGuard";

describe("accelGuard (0.1.140): un acelerador que tumba la app se veta una vez", () => {
  it("lectura tolerante: vacío, roto o con tipos raros da el registro vacío o lo válido", () => {
    expect(parseAccelGuard(null)).toEqual({ pending: null, barred: [] });
    expect(parseAccelGuard("{roto")).toEqual({ pending: null, barred: [] });
    expect(parseAccelGuard("[]")).toEqual({ pending: null, barred: [] });
    expect(parseAccelGuard(JSON.stringify({ pending: { device: 5, at: 1 }, barred: ["a", 3, "", "a", "b"] }))).toEqual({
      pending: null,
      barred: ["a", "b"],
    });
    const many = Array.from({ length: 20 }, (_, i) => `d${i}`);
    expect(parseAccelGuard(JSON.stringify({ barred: many })).barred).toHaveLength(ACCEL_GUARD_MAX_BARRED);
  });

  it("una anotación en vuelo al arrancar veta su dispositivo y se consume", () => {
    const r = parseAccelGuard(JSON.stringify({ pending: { device: "Adreno 750", at: 7 }, barred: [] }));
    const { record, newlyBarred } = settleAccelGuard(r);
    expect(newlyBarred).toBe("Adreno 750");
    expect(record).toEqual({ pending: null, barred: ["Adreno 750"] });
    // Asentar otra vez no cambia nada (mismo objeto: el llamador no escribe).
    const again = settleAccelGuard(record);
    expect(again.newlyBarred).toBeNull();
    expect(again.record).toBe(record);
  });

  it("vetar dos veces el mismo no lo duplica", () => {
    const { record } = settleAccelGuard({ pending: { device: "HTP0", at: 1 }, barred: ["HTP0"] });
    expect(record.barred).toEqual(["HTP0"]);
  });

  it("anotar y borrar el vuelo conserva los vetados", () => {
    const base = { pending: null, barred: ["HTP0"] };
    const marked = markAccelPending(base, "Adreno 750", 42);
    expect(marked).toEqual({ pending: { device: "Adreno 750", at: 42 }, barred: ["HTP0"] });
    expect(clearAccelPending(marked)).toEqual({ pending: null, barred: ["HTP0"] });
    expect(clearAccelPending(base)).toBe(base);
  });
});
