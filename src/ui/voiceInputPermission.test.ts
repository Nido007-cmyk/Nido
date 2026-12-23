/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * V-8 (auditoría de la casa, 2026-12-19): ante un error de
 * dictado, y en particular E_PERMISSION_DENIED, el botón de
 * dictado solo hacía setListening(false): sin aviso ni salida a
 * Ajustes, la persona no sabía por qué el micrófono no andaba.
 * La cura enseña el aviso con la salida a los Ajustes de la app,
 * como hace el mapa con el permiso de ubicación. Prueba por
 * lectura del código del botón.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const button = readFileSync(join(__dirname, "VoiceInputButton.tsx"), "utf8");

describe("V-8: el dictado sin permiso avisa y ofrece los Ajustes", () => {
  it("el error E_PERMISSION_DENIED enseña el aviso con salida a Ajustes", () => {
    // Qué código es «sin permiso» lo decide dictationProblem (speechLanguage.test.ts).
    expect(button).toContain("if (problem === \"permission\")");
    expect(button).toContain("voiceInputAlert.micDeniedTitle");
    expect(button).toContain("voiceInputAlert.micDeniedMessage");
    expect(button).toContain("mapScreen.action.openAppSettings");
    expect(button).toContain("Linking.openSettings()");
  });
});
