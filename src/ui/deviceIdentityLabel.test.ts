/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.151 (el dueño: «verifica que NIDO lee bien todos los datos técnicos
 * del equipo»): la ficha dice lo que el sistema informa, tal cual.
 */
import { describe, it, expect, vi } from "vitest";

// accelGate → ramBudget importa el módulo nativo; aquí no hace falta.
vi.mock("ram-monitor", () => ({
  getAvailableMemory: () => null,
  getDeviceTotalRamBytes: () => 0,
  getMemoryInfo: () => ({ rssBytes: 0, totalPssBytes: 0 }),
  getProcessorCount: () => null,
}));
import { abiLabel, acceleratorLabels, androidLabel, chipLabel, deviceLabel } from "./deviceIdentityLabel";
import { cpuClusters, formatCpuClusters } from "../inference/cpuTopology";

const tab = {
  manufacturer: "samsung",
  model: "SM-X210",
  socManufacturer: "QTI",
  socModel: "SM6375",
  hardware: "qcom",
  androidRelease: "14",
  sdkInt: 34,
  abis: ["arm64-v8a", "armeabi-v7a", "armeabi"],
};

describe("ficha del equipo", () => {
  it("Galaxy Tab A9+ (SM-X210, Snapdragon 695 = SM6375)", () => {
    expect(deviceLabel(tab)).toBe("Samsung SM-X210");
    expect(chipLabel(tab)).toBe("QTI SM6375");
    expect(androidLabel(tab)).toBe("14 (API 34)");
    expect(abiLabel(tab)).toBe("arm64-v8a");
  });
  it("sin repetir la marca, y sin chip antes de Android 12 usa el hardware", () => {
    expect(deviceLabel({ ...tab, manufacturer: "Google", model: "Google Pixel 3" })).toBe("Google Pixel 3");
    expect(chipLabel({ ...tab, socManufacturer: null, socModel: null, hardware: "exynos9810" })).toBe("exynos9810");
    expect(chipLabel({ ...tab, socManufacturer: "Mediatek", socModel: "MediaTek MT6789" })).toBe("MediaTek MT6789");
    expect(chipLabel({ ...tab, socManufacturer: null, socModel: null, hardware: "" })).toBeNull();
  });
  it("los ocho núcleos del Snapdragon 695 con dos apagados ya no salen como seis", () => {
    // Lo que el nativo da ahora: la frecuencia de la política para los apagados.
    const freqs = [1804800, 1804800, 1804800, 1804800, 1804800, 1804800, 2208000, 2208000];
    expect(formatCpuClusters(cpuClusters(freqs), ",")).toBe("2 × 2,2 GHz + 6 × 1,8 GHz");
  });
});

describe("aceleradores", () => {
  const t = (k: string) => k;
  it("la Adreno 619 de la Tab A9+ se ve, y se dice que NIDO no la usa", () => {
    const out = acceleratorLabels(
      [
        { backend: "CPU", type: "cpu", deviceName: "CPU" },
        { backend: "OpenCL", type: "gpu", deviceName: "QUALCOMM Adreno(TM) 619" },
      ],
      t,
    );
    expect(out).toEqual(["QUALCOMM Adreno(TM) 619 · usageStats.accelNotUsed"]);
  });
  it("una Adreno 740 y un HTP son compatibles", () => {
    const out = acceleratorLabels(
      [
        { backend: "OpenCL", type: "gpu", deviceName: "QUALCOMM Adreno(TM) 740" },
        { backend: "HTP", type: "accel", deviceName: "HTP0" },
      ],
      t,
    );
    expect(out).toEqual(["QUALCOMM Adreno(TM) 740 · usageStats.accelUsable", "HTP0 · usageStats.accelUsable"]);
  });
});
