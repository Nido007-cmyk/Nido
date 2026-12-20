/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * V-7 (auditoría de la casa, 2026-12-19): los avisos de ruta del
 * mapa llamaban a speakAloud sin systemVoiceOnly, así que cada
 * aviso intentaba Kokoro primero; con el reposo de 45 s del
 * motor, entre avisos separados el modelo se soltaba y cada
 * aviso lo reabría, pagando la apertura al avisar. La cura los
 * lee con la voz del sistema, como la práctica de RCP. Prueba
 * por lectura del código de la pantalla.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const map = readFileSync(join(__dirname, "MapScreen.tsx"), "utf8");

describe("V-7: los avisos de ruta se leen con la voz del sistema", () => {
  it("el aviso de navegación pasa systemVoiceOnly", () => {
    expect(map).toContain("void speakAloud(said, undefined, { systemVoiceOnly: true });");
    expect(map).not.toContain("void speakAloud(said);");
  });
});
