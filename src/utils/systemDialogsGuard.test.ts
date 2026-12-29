/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Nadie abre una pantalla del sistema por su cuenta. Todo pasa por
 * systemDialogs.ts, que avisa a App.tsx de que es un viaje de ida y vuelta.
 * Sin esto, NIDO se cierra con llave al volver y se pierde lo que se hacía:
 * pasó con el permiso de ubicación, el de micrófono, los documentos, las
 * fotos y los respaldos.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..", "..");

function files(dir: string, ext: RegExp): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "build" || name === "jvm-check") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...files(p, ext));
    else if (ext.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}
const rel = (p: string) => relative(ROOT, p).replace(/\\/g, "/");
/** Sin comentarios: las explicaciones nombran las funciones. */
const code = (p: string) => readFileSync(p, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

const GATE = "src/utils/systemDialogs.ts";
const FORBIDDEN: [RegExp, string][] = [
  [/\bgetDocumentAsync\s*\(/, "pickFiles"],
  [/\blaunch(?:ImageLibrary|Camera)Async\s*\(/, "pickFiles"],
  [/\brequestDirectoryPermissionsAsync\s*\(/, "pickFolder"],
  [/\bshareAsync\s*\(/, "shareFile"],
  [/\bShare\.share\s*\(/, "shareText"],
  [/\bPermissionsAndroid\.request(?:Multiple)?\s*\(/, "askPermissions"],
];

describe("las pantallas del sistema tienen una sola puerta", () => {
  const sources = [join(ROOT, "App.tsx"), ...files(join(ROOT, "src"), /\.tsx?$/)];

  it("nadie llama a los selectores, a compartir ni a los permisos por su cuenta", () => {
    const bad: string[] = [];
    for (const p of sources) {
      if (rel(p) === GATE) continue;
      const s = code(p);
      for (const [re, use] of FORBIDDEN) if (re.test(s)) bad.push(`${rel(p)}: usa ${use} de systemDialogs.ts`);
    }
    expect(bad).toEqual([]);
  });

  it("los ajustes del sistema, el marcador y los mensajes se abren esperando la vuelta", () => {
    const bad: string[] = [];
    for (const p of sources) {
      const s = code(p);
      for (const m of s.matchAll(/Linking\.openSettings\(|Linking\.openURL\(\s*(?:`(?:tel|sms):|tel\b|c\.tel\b)|NidoGeo\.openLocationSettings\(|openExactAlarmSettings\(\)|openBatterySettings\(\)\) throw|\bn\.openAssistantSettings\(\)|\bpinWidget\?\.\(/g)) {
        const before = s.slice(Math.max(0, m.index - 160), m.index);
        if (!before.includes("openAndExpectReturn(")) bad.push(`${rel(p)}: ${m[0]}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("un permiso pedido por un módulo nativo va envuelto", () => {
    const bad: string[] = [];
    for (const p of sources) {
      const s = code(p);
      for (const m of s.matchAll(/\.requestPermissions(?:Async)?\(\)|\bstartCprCamera\s*\(\s*\n/g)) {
        const before = s.slice(Math.max(0, m.index - 200), m.index);
        if (!/withPermissionRequest\(|ensureRuntimePermission\(/.test(before)) bad.push(`${rel(p)}: ${m[0].trim()}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("una parte nativa nueva que abra otra pantalla tiene que pasar por aquí", () => {
    const found: Record<string, number> = {};
    for (const p of files(join(ROOT, "modules"), /\.kt$/)) {
      const n = (code(p).match(/\bstartActivity(?:AndCollapse|ForResult)?\s*\(|\baskForPermissions\s*\(/g) ?? []).length;
      if (n > 0) found[rel(p).split("/").pop() ?? ""] = n;
    }
    // Quién las llama desde TypeScript y con qué:
    //  NidoP2PModule    requestPermissions (withPermissionRequest), openBatterySettings y requestDiscoverable (openAndExpectReturn)
    //  VoiceInputModule el permiso ya está dado: micPermission.ts lo pide antes de escuchar
    //  NidoNotifyModule notifications.ts (withPermissionRequest)
    //  NidoCprCamera    CprPractice.tsx (withPermissionRequest)
    //  NidoGeoModule    openLocationSettings (openAndExpectReturn)
    //  ExactAlarmModule ExactAlarmCard.tsx (openAndExpectReturn)
    //  NidoPhoneModule  turn.ts: cámara, ajustes y reloj (openAndExpectReturn). Abrir una aplicación
    //                   no espera la vuelta: quien se va a YouTube encuentra NIDO con llave al volver.
    //  AskNidoTile      abre NIDO desde los ajustes rápidos; no sale de NIDO
    //  NidoLaunchModule reinicia NIDO tras borrar todo o restaurar (relaunchApp), que no sale de NIDO;
    //                   y la pantalla de elegir asistente (chooseAssistant, openAndExpectReturn)
    //  NidoOcrModule    la cámara de «Explícame este papel» (capturePhoto)
    expect(found).toEqual({
      "NidoOcrModule.kt": 1,
      "NidoP2PModule.kt": 3,
      "VoiceInputModule.kt": 2,
      "NidoNotifyModule.kt": 1,
      "NidoCprCameraModule.kt": 1,
      "NidoGeoModule.kt": 1,
      "ExactAlarmModule.kt": 1,
      "NidoPhoneModule.kt": 1,
      "AskNidoTileService.kt": 2,
      "NidoLaunchModule.kt": 2,
    });
  });
});
