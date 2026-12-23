/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { SECRET_CLIPBOARD_TTL_MS, _resetSecretClipboard, copySecretWith, resumePendingSecretClear, type SecretClipboardDeps } from "./secretClipboard";

function fake(native: boolean) {
  const state = { clip: "", t: 0, timers: [] as Array<() => void>, fg: [] as Array<() => void>, sensitive: false, stash: null as { text: string; until: number } | null };
  const deps: SecretClipboardDeps = {
    copySensitive: async (text) => {
      if (!native) return false;
      state.clip = text;
      state.sensitive = true;
      return true;
    },
    clearIfEquals: async (text) => {
      if (!native) return null;
      if (state.clip !== text) return false;
      state.clip = "";
      return true;
    },
    copyPlain: async (text) => {
      state.clip = text;
    },
    readPlain: async () => state.clip,
    now: () => state.t,
    setTimer: (fn) => state.timers.push(fn),
    onForeground: (fn) => {
      state.fg.push(fn);
      return () => {
        state.fg = state.fg.filter((f) => f !== fn);
      };
    },
    savePendingClear: async (text, until) => {
      state.stash = { text, until };
    },
    loadPendingClear: async () => state.stash,
    dropPendingClear: async () => {
      state.stash = null;
    },
  };
  return { state, deps };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => _resetSecretClipboard());

describe("secret clipboard", () => {
  it("native: copied as sensitive and cleared after the TTL", async () => {
    const { state, deps } = fake(true);
    await copySecretWith(deps, "KEY");
    expect(state.sensitive).toBe(true);
    expect(state.clip).toBe("KEY");
    state.t = SECRET_CLIPBOARD_TTL_MS + 100;
    state.timers.forEach((f) => f());
    await flush();
    expect(state.clip).toBe("");
  });

  it("without the native module: plain copy, still cleared", async () => {
    const { state, deps } = fake(false);
    await copySecretWith(deps, "KEY");
    expect(state.sensitive).toBe(false);
    state.t = SECRET_CLIPBOARD_TTL_MS + 1;
    state.timers.forEach((f) => f());
    await flush();
    expect(state.clip).toBe("");
  });

  it("cleared when NIDO comes back after the TTL (timers paused in background)", async () => {
    const { state, deps } = fake(true);
    await copySecretWith(deps, "KEY");
    state.fg.forEach((f) => f()); // too early: stays
    await flush();
    expect(state.clip).toBe("KEY");
    state.t = SECRET_CLIPBOARD_TTL_MS * 5;
    state.fg.forEach((f) => f());
    await flush();
    expect(state.clip).toBe("");
    expect(state.fg).toHaveLength(0);
  });

  it("S18: copiar anota el borrado en la guarda durable y el temporizador la retira al borrar", async () => {
    const { state, deps } = fake(true);
    await copySecretWith(deps, "KEY");
    expect(state.stash).toEqual({ text: "KEY", until: SECRET_CLIPBOARD_TTL_MS });
    state.t = SECRET_CLIPBOARD_TTL_MS + 100;
    state.timers.forEach((f) => f());
    await flush();
    expect(state.clip).toBe("");
    expect(state.stash).toBeNull();
  });

  it("S18: el arranque con el plazo ya pasado borra el secreto que el proceso muerto dejó", async () => {
    const { state, deps } = fake(true);
    state.clip = "KEY";
    state.stash = { text: "KEY", until: 500 };
    state.t = 1_000;
    await resumePendingSecretClear(deps);
    await flush();
    expect(state.clip).toBe("");
    expect(state.stash).toBeNull();
  });

  it("S18: el arranque con plazo vivo no borra aún: rearma y borra al cumplirse", async () => {
    const { state, deps } = fake(true);
    state.clip = "KEY";
    state.stash = { text: "KEY", until: SECRET_CLIPBOARD_TTL_MS };
    state.t = 1_000;
    await resumePendingSecretClear(deps);
    await flush();
    expect(state.clip).toBe("KEY");
    state.t = SECRET_CLIPBOARD_TTL_MS + 1;
    state.timers.forEach((f) => f());
    await flush();
    expect(state.clip).toBe("");
    expect(state.stash).toBeNull();
  });

  it("doesn't erase something else the user copied afterwards", async () => {
    const { state, deps } = fake(false);
    await copySecretWith(deps, "KEY");
    state.clip = "otra cosa";
    state.t = SECRET_CLIPBOARD_TTL_MS + 1;
    state.timers.forEach((f) => f());
    await flush();
    expect(state.clip).toBe("otra cosa");
  });
});

describe("auditoría 2026-12-15 (MS4): lo que se le dice a la persona es verdad", () => {
  it("el aviso y PRIVACY.md cuentan que en segundo plano se borra al volver, no a los 60 s", async () => {
    const { readFileSync } = await import("node:fs");
    const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
    const notes = ["en", "es", "pt"].map((l) => JSON.parse(read(`../i18n/locales/${l}.json`)).backup.keyCopiedNote as string);
    expect(notes[0]).toMatch(/come back to NIDO/);
    expect(notes[1]).toMatch(/al volver a NIDO/);
    expect(notes[2]).toMatch(/voltar ao NIDO/);
    const privacy = read("../../PRIVACY.md");
    expect(privacy).toContain("when you come back to NIDO if you switched to another app first");
    expect(privacy).toContain("al volver a NIDO si antes pasaste a otra app");
  });
});
