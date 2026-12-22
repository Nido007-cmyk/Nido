/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../../../${p}`, import.meta.url), "utf8");

/** La lista cerrada de R4, tal como la aprobó el dueño (2026-12-22): cada clase del código y cómo la nombra la regla. */
const APPROVED: Record<string, [string, string]> = {
  openApp: ["open an installed app", "abrir una aplicación instalada"],
  camera: ["the camera", "la cámara"],
  showAlarms: ["the clock's alarms", "las alarmas del reloj"],
  settings: ["a settings screen", "una pantalla de Ajustes"],
  battery: ["the battery", "la batería"],
  storage: ["the free space", "el espacio libre"],
  device: ["the phone's model", "el modelo del teléfono"],
  alarm: ["set an alarm in the clock", "poner una alarma en el reloj"],
  torch: ["the flashlight", "la linterna"],
  volume: ["the volume", "el volumen"],
  media: ["the music", "la música"],
};

it("lo que NIDO hace en el teléfono sin preguntar es la lista de R4, ni una más", () => {
  const src = read("src/agent/instant/phone.ts");
  const type = src.slice(src.indexOf("export type PhoneAction ="), src.indexOf(";\n\n", src.indexOf("export type PhoneAction =")));
  const kinds = [...type.matchAll(/kind: ((?:"\w+"(?: \| )?)+)/g)].flatMap((m) => [...m[1].matchAll(/"(\w+)"/g)].map((k) => k[1]));
  expect(kinds.sort()).toEqual(Object.keys(APPROVED).sort());
  const rule = (p: string) => read(p).split("\n").find((l) => l.startsWith("| R4 |"))!;
  for (const [kind, [en, es]] of Object.entries(APPROVED)) {
    expect(rule("docs/NIDO_CONSTITUTION.md"), kind).toContain(en);
    expect(rule("docs/es/NIDO_CONSTITUTION.md"), kind).toContain(es);
  }
});
