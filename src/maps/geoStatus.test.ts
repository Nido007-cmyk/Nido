/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { geoStatusOf, permissionFromAndroid, rereadPermission, roundedAccuracyM } from "./geoStatus";

const base = { permission: "granted" as const, start: "started" as const, gpsEnabled: true, hasFix: false, fixLive: false };

describe("geoStatusOf", () => {
  it("sin módulo o sin GPS lo dice antes que nada", () => {
    // B-18: sin el módulo nativo no es que el teléfono no tenga GPS.
    expect(geoStatusOf({ ...base, start: "unavailable" })).toBe("unavailable");
    expect(geoStatusOf({ ...base, permission: "unknown", start: "unavailable" })).toBe("unavailable");
    expect(geoStatusOf({ ...base, permission: "denied", start: "no-gps" })).toBe("no-gps");
  });

  it("permisos", () => {
    expect(geoStatusOf({ ...base, permission: "unknown", start: null })).toBe("checking");
    expect(geoStatusOf({ ...base, permission: "denied", start: null })).toBe("need-permission");
    expect(geoStatusOf({ ...base, start: "no-permission" })).toBe("need-permission");
    expect(geoStatusOf({ ...base, permission: "blocked" })).toBe("blocked");
    expect(geoStatusOf({ ...base, permission: "approximate" })).toBe("approximate-only");
    expect(geoStatusOf({ ...base, start: "approximate-only" })).toBe("approximate-only");
  });

  it("GPS apagado, buscando, último conocido y en directo", () => {
    expect(geoStatusOf({ ...base, gpsEnabled: false })).toBe("gps-off");
    expect(geoStatusOf(base)).toBe("searching");
    expect(geoStatusOf({ ...base, hasFix: true })).toBe("last-known");
    expect(geoStatusOf({ ...base, hasFix: true, fixLive: true })).toBe("live");
    expect(geoStatusOf({ ...base, start: "error" })).toBe("error");
  });

  it("un fijo «en directo» pero viejo ya no es en directo (M-1)", () => {
    expect(geoStatusOf({ ...base, hasFix: true, fixLive: true, fixAgeMs: 5_000 })).toBe("live");
    expect(geoStatusOf({ ...base, hasFix: true, fixLive: true, fixAgeMs: 3_600_000 })).toBe("last-known");
  });
});

describe("permissionFromAndroid", () => {
  it("precisa manda; aproximada sola es aproximada", () => {
    expect(permissionFromAndroid("granted", "granted")).toBe("granted");
    expect(permissionFromAndroid("denied", "granted")).toBe("approximate");
    expect(permissionFromAndroid("never_ask_again", "never_ask_again")).toBe("blocked");
    expect(permissionFromAndroid("denied", "denied")).toBe("denied");
    expect(permissionFromAndroid(undefined, undefined)).toBe("denied");
  });
});

describe("rereadPermission (B-6)", () => {
  it("la relectura «denegado» no pisa el «bloqueado»; un permiso dado sí", () => {
    expect(rereadPermission("blocked", "denied")).toBe("blocked");
    expect(rereadPermission("blocked", "granted")).toBe("granted");
    expect(rereadPermission("blocked", "approximate")).toBe("approximate");
    expect(rereadPermission("unknown", "denied")).toBe("denied");
    expect(rereadPermission("granted", "denied")).toBe("denied");
  });
});

describe("roundedAccuracyM", () => {
  it("no promete decimales", () => {
    expect(roundedAccuracyM(3.4)).toBe(3);
    expect(roundedAccuracyM(0.2)).toBe(1);
    expect(roundedAccuracyM(27)).toBe(25);
    expect(roundedAccuracyM(143)).toBe(140);
    expect(Number.isNaN(roundedAccuracyM(-1))).toBe(true);
  });
});
