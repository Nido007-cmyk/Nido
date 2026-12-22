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

// La lista también se le enseña a la persona: en el interruptor, en el README y
// en privacidad se había quedado con seis de las once.
const PT: Record<string, string> = {
  openApp: "um aplicativo instalado", camera: "a câmera", showAlarms: "os alarmes do relógio", settings: "uma tela de Ajustes", battery: "a bateria", storage: "o espaço livre",
  device: "o modelo do celular", alarm: "um alarme no relógio", torch: "lanterna", volume: "volume", media: "música",
};
const flat = (s: string) => s.replace(/\s+/g, " ").toLowerCase();

it("la persona ve la misma lista, entera, en cada sitio que la dice", () => {
  const short = (s: string) => s.replace(/^(?:open|set|abrir|poner) /, "").toLowerCase();
  const switchText = (l: string) => {
    const hit = read(`src/i18n/locales/${l}.json`).split("\n").filter((x) => /"description": .*(?:flashlight|linterna|lanterna)/.test(x));
    expect(hit).toHaveLength(1);
    return hit[0];
  };
  for (const [kind, [en, es]] of Object.entries(APPROVED)) {
    for (const p of ["README.md", "docs/PRIVACY_MODEL.md", "docs/DECISIONS.md"]) expect(flat(read(p)), `${p}: ${kind}`).toContain(short(en));
    for (const p of ["README.es.md", "docs/es/PRIVACY_MODEL.md", "docs/es/DECISIONS.md"]) expect(flat(read(p)), `${p}: ${kind}`).toContain(short(es));
    expect(flat(switchText("en")), kind).toContain(short(en));
    expect(flat(switchText("es")), kind).toContain(short(es));
    expect(flat(switchText("pt")), kind).toContain(PT[kind].toLowerCase());
  }
});

it("con el interruptor apagado solo se lee, y la regla lo dice", () => {
  const turn = read("src/agent/instant/turn.ts");
  const off = turn.slice(turn.indexOf("if (isToolDisabled(PHONE_TOOL))"), turn.indexOf('actionLog.record(PHONE_TOOL, "disabled")'));
  expect([...off.matchAll(/a\.kind !== "(\w+)"/g)].map((m) => m[1]).sort()).toEqual(["battery", "device", "storage"]);
  expect(read("docs/NIDO_CONSTITUTION.md")).toContain("are only read, and are still answered with it off");
  expect(read("docs/es/NIDO_CONSTITUTION.md")).toContain("solo se leen, y se siguen contestando con él apagado");
});
