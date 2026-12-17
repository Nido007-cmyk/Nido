/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import type { DeviceIdentity } from "ram-monitor";
import { selectGpuDevice, selectHexagonDevice, type BackendDeviceLike } from "../inference/accelGate";

/**
 * 0.1.151 (el dueño: «verifica que NIDO lee bien todos los datos técnicos
 * del equipo»): cómo se enseña la ficha del equipo. Se dice lo que el
 * sistema informa, tal cual; no se adivina el nombre comercial del chip.
 */

/** «Samsung SM-X210». Sin repetir la marca si el modelo ya la trae. */
export function deviceLabel(id: DeviceIdentity): string {
  const maker = (id.manufacturer ?? "").trim();
  const model = (id.model ?? "").trim();
  const nice = maker ? maker.charAt(0).toUpperCase() + maker.slice(1) : "";
  if (!model) return nice;
  if (!nice || model.toLowerCase().startsWith(maker.toLowerCase())) return model;
  return `${nice} ${model}`;
}

/** «Qualcomm SM6375»; antes de Android 12, el nombre de hardware; null si no hay nada. */
export function chipLabel(id: DeviceIdentity): string | null {
  const parts = [id.socManufacturer, id.socModel].map((x) => (x ?? "").trim()).filter(Boolean);
  if (parts.length > 0) {
    const [a, b] = parts;
    return b && b.toLowerCase().startsWith(a.toLowerCase()) ? b : parts.join(" ");
  }
  const hw = (id.hardware ?? "").trim();
  return hw ? hw : null;
}

/** «14 (API 34)». */
export function androidLabel(id: DeviceIdentity): string {
  return id.androidRelease ? `${id.androidRelease} (API ${id.sdkInt})` : `API ${id.sdkInt}`;
}

/** «arm64-v8a»: la primera arquitectura es la que usa la app. */
export function abiLabel(id: DeviceIdentity): string | null {
  return id.abis && id.abis.length > 0 ? id.abis[0] : null;
}

/**
 * Los aceleradores que ve el motor (GPU y NPU), con si NIDO puede usarlos
 * según su puerta (accelGate): «Adreno (TM) 619 · no se usa». La CPU no
 * se lista: ya tiene su fila.
 */
export function acceleratorLabels(
  devices: readonly BackendDeviceLike[],
  t: (k: string) => string,
): string[] {
  const gpuOk = selectGpuDevice(devices);
  const npuOk = selectHexagonDevice(devices);
  return devices
    .filter((d) => /gpu|npu|accel/i.test(d.type) || /^HTP/i.test(d.deviceName))
    .map((d) => {
      const usable = d === gpuOk || d === npuOk;
      return `${d.deviceName.trim() || d.backend} · ${t(usable ? "usageStats.accelUsable" : "usageStats.accelNotUsed")}`;
    });
}
