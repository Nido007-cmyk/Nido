/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * index.test.ts (exact-alarm) — H-M7: el contrato TS↔nativo de
 * las alarmas exactas.
 *
 * Lo que la persona vería si esto se rompiera es la tarjeta de
 * alarmas exactas enseñando «sin permiso» cuando en realidad no
 * se sabe: por eso el comportamiento protegido es el null («no
 * se sabe») sin módulo nativo, y que ningún fallo del nativo
 * llegue a la UI como excepción. El módulo se resuelve al
 * USARLO, no al importar (la cabecera de index.ts cuenta cómo
 * eso cerró la app en la 0.1.x): esta batería lo controla por
 * caso y lo fija.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const nat = vi.hoisted(() => {
  const holder: { current: unknown; throws: boolean } = {
    current: null,
    throws: false,
  };
  return { holder };
});

vi.mock("expo-modules-core", () => ({
  requireOptionalNativeModule: () => {
    if (nat.holder.throws) throw new Error("sin parte nativa");
    return nat.holder.current;
  },
}));

import { canScheduleExactAlarms, openExactAlarmSettings } from "./index";

beforeEach(() => {
  nat.holder.current = null;
  nat.holder.throws = false;
});

describe("exact-alarm · contrato TS↔nativo", () => {
  it("1a · sin módulo nativo: no se sabe (null) y no se abre nada (false)", async () => {
    nat.holder.current = null;
    await expect(canScheduleExactAlarms()).resolves.toBeNull();
    await expect(openExactAlarmSettings()).resolves.toBe(false);
  });

  it("1b · la resolución misma lanza: el mismo contrato", async () => {
    nat.holder.throws = true;
    await expect(canScheduleExactAlarms()).resolves.toBeNull();
    await expect(openExactAlarmSettings()).resolves.toBe(false);
  });

  it("2 · módulo presente: su true y su false pasan tal cual", async () => {
    nat.holder.current = {
      canScheduleExactAlarms: () => true,
      openExactAlarmSettings: () => true,
    };
    await expect(canScheduleExactAlarms()).resolves.toBe(true);
    await expect(openExactAlarmSettings()).resolves.toBe(true);
    nat.holder.current = {
      canScheduleExactAlarms: () => false,
      openExactAlarmSettings: () => false,
    };
    await expect(canScheduleExactAlarms()).resolves.toBe(false);
    await expect(openExactAlarmSettings()).resolves.toBe(false);
  });

  it("3 · el nativo lanza: se traduce a estado, nunca a excepción hacia la UI", async () => {
    nat.holder.current = {
      canScheduleExactAlarms: () => {
        throw new Error("nativo roto");
      },
      openExactAlarmSettings: () => {
        throw new Error("nativo roto");
      },
    };
    await expect(canScheduleExactAlarms()).resolves.toBeNull();
    await expect(openExactAlarmSettings()).resolves.toBe(false);
  });

  it("3b · el nativo rechaza (promesa): el mismo contrato", async () => {
    nat.holder.current = {
      canScheduleExactAlarms: async () => {
        throw new Error("nativo roto");
      },
      openExactAlarmSettings: async () => {
        throw new Error("nativo roto");
      },
    };
    await expect(canScheduleExactAlarms()).resolves.toBeNull();
    await expect(openExactAlarmSettings()).resolves.toBe(false);
  });

  it("4 · coerción: un truthy no booleano del nativo sale como true", async () => {
    nat.holder.current = {
      canScheduleExactAlarms: () => 1,
      openExactAlarmSettings: () => 1,
    };
    await expect(canScheduleExactAlarms()).resolves.toBe(true);
    await expect(openExactAlarmSettings()).resolves.toBe(true);
  });
});
