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

/** El párrafo (o el punto de una lista) que empieza a contar la lista, y solo ese: «la cámara» sale en más sitios. */
function paragraph(p: string, anchor: string): string {
  const parts = read(p).split(/\n(?:\s*\n|(?=- ))/).map(flat);
  const hits = parts.filter((x) => x.includes(anchor));
  expect(hits, `${p}: «${anchor}» tiene que salir en un solo párrafo`).toHaveLength(1);
  return hits[0];
}

it("la persona ve la misma lista, entera, en cada sitio que la dice", () => {
  const short = (s: string) => s.replace(/^(?:open|set|abrir|poner) /, "").toLowerCase();
  const switchText = (l: string) => {
    const hit = read(`src/i18n/locales/${l}.json`).split("\n").filter((x) => /"description": .*(?:flashlight|linterna|lanterna)/.test(x));
    expect(hit).toHaveLength(1);
    return flat(hit[0]);
  };
  const places: Array<["en" | "es" | "pt", string]> = [
    ["en", paragraph("README.md", "the flashlight")],
    ["en", paragraph("docs/PRIVACY_MODEL.md", "the flashlight")],
    ["en", paragraph("docs/DECISIONS.md", "flashlight, the volume")],
    ["es", paragraph("README.es.md", "la linterna")],
    ["es", paragraph("docs/es/PRIVACY_MODEL.md", "la linterna")],
    ["es", paragraph("docs/es/DECISIONS.md", "la linterna")],
    ["en", switchText("en")],
    ["es", switchText("es")],
    ["pt", switchText("pt")],
  ];
  for (const [kind, [en, es]] of Object.entries(APPROVED)) {
    for (const [l, text] of places) expect(text, `${l} ${kind}`).toContain({ en: short(en), es: short(es), pt: PT[kind].toLowerCase() }[l]);
  }
});

it("con el interruptor apagado solo se lee, y la regla lo dice", () => {
  const turn = read("src/agent/instant/turn.ts");
  const off = turn.slice(turn.indexOf("if (isToolDisabled(PHONE_TOOL))"), turn.indexOf('actionLog.record(PHONE_TOOL, "disabled")'));
  expect([...off.matchAll(/a\.kind !== "(\w+)"/g)].map((m) => m[1]).sort()).toEqual(["battery", "device", "storage"]);
  expect(read("docs/NIDO_CONSTITUTION.md")).toContain("are only read, and are still answered with it off");
  expect(read("docs/es/NIDO_CONSTITUTION.md")).toContain("solo se leen, y se siguen contestando con él apagado");
});
