/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Energy and heat measured around each evaluation query (2026-12-05).
 *
 * The evaluation already records speed and memory; this adds what the
 * phone reports about its battery and temperature, read once before the
 * query and once after it. Nothing here is estimated: a value the phone
 * doesn't report stays absent from the row, and the battery drawn by a
 * query is only computed when the phone was on battery for the whole
 * query, because a charging phone's counter measures the charger too.
 *
 * Pure (no native module): evalHarness.ts reads the probes and passes
 * the raw readings in.
 */
import type { BatteryStatus } from "ram-monitor";

/** What the phone reported at one instant. Null = no reading. */
export interface EnergySample {
  /** Battery level 0–100. */
  batteryLevelPct: number | null;
  /** Plugged in and charging, or full. */
  charging: boolean | null;
  /** Battery temperature in °C. */
  batteryTempC: number | null;
  /** Remaining charge in µAh, from the battery's charge counter. */
  chargeCounterUah: number | null;
  /** Android thermal status, 0 (none) to 6 (shutdown). */
  thermalStatus: number | null;
}

/** The fields an evaluation row gains. Absent = the phone didn't report it. */
export interface EvalEnergyFields {
  batteryLevelStartPct?: number;
  batteryLevelEndPct?: number;
  batteryTempStartC?: number;
  batteryTempEndC?: number;
  thermalStatusStart?: number;
  thermalStatusEnd?: number;
  /**
   * True if the phone was charging at the start or the end of the query.
   * Then no battery drain is computed for it.
   */
  chargingDuringQuery?: boolean;
  /** Charge drawn during the query in mAh, from the charge counter; only on battery. */
  chargeUsedMah?: number;
}

/**
 * Battery temperatures outside this range (tenths of °C) are not a real
 * reading: Android uses Int.MIN_VALUE or 0-ish garbage on some devices
 * when the sensor is missing.
 */
const MIN_TEMP_TENTHS = -400;
const MAX_TEMP_TENTHS = 1000;

const isFiniteNumber = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);

/** Normalizes the raw probe readings into a sample; anything implausible becomes null. */
export function energySample(battery: BatteryStatus | null, thermal: number | null): EnergySample {
  const level = battery?.levelPct;
  const temp = battery?.temperatureTenthsC;
  const counter = battery?.chargeCounterUah;
  return {
    batteryLevelPct: isFiniteNumber(level) && level >= 0 && level <= 100 ? level : null,
    charging: battery ? battery.charging === true : null,
    batteryTempC:
      isFiniteNumber(temp) && temp >= MIN_TEMP_TENTHS && temp <= MAX_TEMP_TENTHS ? temp / 10 : null,
    chargeCounterUah: isFiniteNumber(counter) && counter > 0 ? counter : null,
    thermalStatus:
      isFiniteNumber(thermal) && Number.isInteger(thermal) && thermal >= 0 && thermal <= 6 ? thermal : null,
  };
}

/** The row fields for one query, from the samples taken before and after it. */
export function energyFields(before: EnergySample, after: EnergySample): EvalEnergyFields {
  const out: EvalEnergyFields = {};
  if (before.batteryLevelPct !== null) out.batteryLevelStartPct = before.batteryLevelPct;
  if (after.batteryLevelPct !== null) out.batteryLevelEndPct = after.batteryLevelPct;
  if (before.batteryTempC !== null) out.batteryTempStartC = before.batteryTempC;
  if (after.batteryTempC !== null) out.batteryTempEndC = after.batteryTempC;
  if (before.thermalStatus !== null) out.thermalStatusStart = before.thermalStatus;
  if (after.thermalStatus !== null) out.thermalStatusEnd = after.thermalStatus;
  if (before.charging !== null || after.charging !== null) {
    out.chargingDuringQuery = before.charging === true || after.charging === true;
  }
  if (
    out.chargingDuringQuery === false &&
    before.chargeCounterUah !== null &&
    after.chargeCounterUah !== null
  ) {
    const drawnUah = before.chargeCounterUah - after.chargeCounterUah;
    // A counter that went up while on battery is noise, not a measurement.
    if (drawnUah >= 0) out.chargeUsedMah = drawnUah / 1000;
  }
  return out;
}

/** Names for Android's thermal status scale, for reports. */
export const THERMAL_STATUS_NAMES = ["none", "light", "moderate", "severe", "critical", "emergency", "shutdown"] as const;
