/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const calls = vi.hoisted(() => [] as string[]);
vi.mock("../inference/LlamaEngine", () => ({ llamaEngine: { unload: async () => void calls.push("modelo") } }));
vi.mock("../rag/embed", () => ({ embeddingEngine: { unload: async () => Promise.reject(new Error("ya estaba fuera")) } }));

import { holdLaunchActions, parseLaunchAction, relaunchApp, takeLaunchAction } from "./launchActions";

describe("parseLaunchAction", () => {
  it("acepta solo las acciones conocidas", () => {
    expect(parseLaunchAction({ action: "new_chat" })).toEqual({ action: "new_chat" });
    expect(parseLaunchAction({ action: "p2p" })).toEqual({ action: "p2p" });
    expect(parseLaunchAction({ action: "delete_all" })).toBeNull();
    expect(parseLaunchAction({ action: "send_sms", text: "x" })).toBeNull();
    expect(parseLaunchAction(null)).toBeNull();
    expect(parseLaunchAction("new_chat")).toBeNull();
  });

  it("texto compartido: se limpia, se recorta y nunca vacío", () => {
    expect(parseLaunchAction({ action: "share", text: "  hola\u0007 mundo \n" })).toEqual({
      action: "share",
      text: "hola mundo",
    });
    expect(parseLaunchAction({ action: "share", text: "   " })).toBeNull();
    expect(parseLaunchAction({ action: "share" })).toBeNull();
    const long = "a".repeat(10_000);
    expect((parseLaunchAction({ action: "share", text: long }) as { text: string }).text).toHaveLength(4000);
  });

  it("con NIDO detrás no se recoge nada; con el chat de vuelta, sí", () => {
    const got = { action: "new_chat" };
    let asked = 0;
    const from = { getPendingAction: () => (asked++, got) };
    holdLaunchActions(true);
    expect(takeLaunchAction(from)).toBeNull();
    expect(asked).toBe(0);
    holdLaunchActions(false);
    expect(takeLaunchAction(from)).toEqual(got);
  });

  it("sin módulo nativo (tests, builds viejas) no lanza", () => {
    expect(takeLaunchAction()).toBeNull();
  });
});

describe("relaunchApp", () => {
  it("suelta los modelos antes de reiniciar, y un fallo al soltarlos no lo para", async () => {
    const restart = () => {
      calls.push("reinicio");
      return true;
    };
    expect(await relaunchApp({ restart })).toBe(true);
    expect(calls).toEqual(["modelo", "reinicio"]);
  });

  it("si no se puede, lo dice y no lanza", async () => {
    expect(await relaunchApp(null)).toBe(false);
    expect(await relaunchApp({ restart: () => false })).toBe(false);
    vi.spyOn(console, "warn").mockImplementationOnce(() => {});
    expect(
      await relaunchApp({
        restart: () => {
          throw new Error("sin actividad");
        },
      }),
    ).toBe(false);
  });

  it("en Android sale con exit: un kill se apuntaría como caída de NIDO", () => {
    const kt = readFileSync("modules/nido-launch/android/src/main/java/expo/modules/nidolaunch/NidoLaunchModule.kt", "utf8");
    const body = kt.slice(kt.indexOf('Function("restart")'), kt.indexOf('Function("setShortcuts")'));
    expect(body).toMatch(/startActivity\(Intent\.makeRestartActivityTask\(launcher\)[\s\S]*Runtime\.getRuntime\(\)\.exit\(0\)/);
    expect(body).not.toMatch(/killProcess\(/);
  });
});
