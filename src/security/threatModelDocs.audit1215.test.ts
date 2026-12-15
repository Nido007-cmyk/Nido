/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MS7): los documentos de seguridad cuentan lo que
 * hace el código hoy.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isFeatureEnabled } from "../config/featureFlags";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("THREAT_MODEL_SUMMARY y MASVS al día", () => {
  const summary = read("../../docs/THREAT_MODEL_SUMMARY.md");
  const masvs = read("../../docs/security/MASVS_CHECKLIST.md");

  it("ya no dice que nada protege abrir la app (hay bloqueo biométrico)", () => {
    expect(summary).not.toContain("No authentication currently gates");
    expect(summary).toContain("asks for the\n  phone's fingerprint, face or PIN");
  });

  it("cuenta el saludo sellado y el ratchet, que vienen activados", () => {
    expect(isFeatureEnabled("p2p.sealedHandshake")).toBe(true);
    expect(isFeatureEnabled("p2p.ratchetV5")).toBe(true);
    expect(summary).toContain("sealedHandshake.ts");
    expect(summary).toContain("ML-KEM-768");
  });

  it("STORAGE-2 cuenta las notificaciones secretas y las copias del selector", () => {
    expect(masvs).toContain("every notification NIDO posts is marked secret");
    expect(masvs).toContain("Copies the system file picker leaves");
  });
});
