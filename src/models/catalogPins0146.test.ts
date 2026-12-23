/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Auditoría de la casa sobre la 0.1.146 (E-B2): el catálogo escribe las
 * URL de Hugging Face con /resolve/main/, una rama que se mueve. Lo que
 * se descarga ya era fijo: pinnedSourceUrl cambia la rama por el commit
 * de `revision` y el descargador rechaza una URL de rama sin revisión.
 * Esta prueba lo exige para TODO el catálogo, no solo para un modelo.
 * Reescribir el texto de las URL en manifest.ts necesita volver a firmar
 * el catálogo con la clave del dueño (scripts/sign-manifest.mjs), que no
 * viaja: queda para él.
 */
import { describe, expect, it } from "vitest";
import { MODEL_CATALOG, pinnedSourceUrl } from "./manifest";

describe("toda descarga de Hugging Face va a un commit fijo", () => {
  const hf = MODEL_CATALOG.filter((m) => m.sourceUrl.includes("huggingface.co/"));
  it("el catálogo tiene entradas de Hugging Face", () => {
    expect(hf.length).toBeGreaterThan(0);
  });
  for (const m of hf) {
    it(`${m.id}: revisión de 40 hex y URL descargada sin rama`, () => {
      expect(m.revision).toMatch(/^[0-9a-f]{40}$/);
      const url = pinnedSourceUrl(m);
      expect(url).toContain(`/resolve/${m.revision}/`);
      expect(url).not.toMatch(/\/resolve\/(main|master)\//);
    });
  }
});
