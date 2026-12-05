/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import { energyFields, energySample } from "./energy.pure";

const INT_MIN = -2147483648;
const bat = (over: Record<string, unknown> = {}) =>
  ({ levelPct: 80, charging: false, powerSave: false, temperatureTenthsC: 312, chargeCounterUah: 3_000_000, ...over }) as any;

describe("energySample", () => {
  it("lee nivel, carga, temperatura en °C, contador y estado térmico", () => {
    expect(energySample(bat(), 2)).toEqual({
      batteryLevelPct: 80, charging: false, batteryTempC: 31.2, chargeCounterUah: 3_000_000, thermalStatus: 2,
    });
  });

  it("lo que el teléfono no reporta queda en null, sin inventar", () => {
    expect(energySample(bat({ levelPct: -1, temperatureTenthsC: INT_MIN, chargeCounterUah: INT_MIN }), -1)).toEqual({
      batteryLevelPct: null, charging: false, batteryTempC: null, chargeCounterUah: null, thermalStatus: null,
    });
    expect(energySample(bat({ chargeCounterUah: 0 }), null).chargeCounterUah).toBeNull();
    expect(energySample(null, null)).toEqual({
      batteryLevelPct: null, charging: null, batteryTempC: null, chargeCounterUah: null, thermalStatus: null,
    });
  });

  it("un build anterior sin los campos nuevos da null en ellos y conserva el resto", () => {
    const s = energySample({ levelPct: 55, charging: true, powerSave: false }, 0);
    expect(s).toMatchObject({ batteryLevelPct: 55, charging: true, batteryTempC: null, chargeCounterUah: null, thermalStatus: 0 });
  });

  it("descarta temperaturas y estados térmicos imposibles", () => {
    expect(energySample(bat({ temperatureTenthsC: 1500 }), 7)).toMatchObject({ batteryTempC: null, thermalStatus: null });
    expect(energySample(bat({ temperatureTenthsC: -50 }), 1.5)).toMatchObject({ batteryTempC: -5, thermalStatus: null });
  });
});

describe("energyFields", () => {
  it("a batería toda la pregunta: calcula los mAh gastados", () => {
    const f = energyFields(energySample(bat(), 1), energySample(bat({ levelPct: 79, temperatureTenthsC: 345, chargeCounterUah: 2_988_000 }), 2));
    expect(f).toEqual({
      batteryLevelStartPct: 80, batteryLevelEndPct: 79, batteryTempStartC: 31.2, batteryTempEndC: 34.5,
      thermalStatusStart: 1, thermalStatusEnd: 2, chargingDuringQuery: false, chargeUsedMah: 12,
    });
  });

  it("enchufado al empezar o al terminar: no hay consumo, porque el contador mide también el cargador", () => {
    const end = energySample(bat({ charging: true, chargeCounterUah: 2_900_000 }), 0);
    const f = energyFields(energySample(bat(), 0), end);
    expect(f.chargingDuringQuery).toBe(true);
    expect(f.chargeUsedMah).toBeUndefined();
  });

  it("un contador que sube a batería es ruido y no se publica como medida", () => {
    const f = energyFields(energySample(bat(), 0), energySample(bat({ chargeCounterUah: 3_001_000 }), 0));
    expect(f.chargingDuringQuery).toBe(false);
    expect(f.chargeUsedMah).toBeUndefined();
  });

  it("sin sonda no añade ni un campo a la fila", () => {
    const none = energySample(null, null);
    expect(energyFields(none, none)).toEqual({});
  });
});
