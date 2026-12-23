/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 0.1.138 (H-10), decisión del dueño: los permisos del agente
 * fallan cerrado. Mientras la lista del usuario no se ha leído, o si no se
 * pudo leer, ninguna herramienta se ejecuta, los mensajes dicen por qué
 * (no «la apagó el usuario», que sería falso) y ningún interruptor se
 * puede cambiar (guardar la lista parcial pisaría la del usuario).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dispatchToolCall } from "./dispatcher";
import {
  getToolPermissionsState,
  getToolPermissionsUnreadableKind,
  isToolDisabled,
  markToolPermissionsUnreadable,
  noteToolPermissionsBlockKind,
  onToolPermissionsChange,
  resetToolPermissionsForTests,
  setDisabledTools,
  setToolDisabled,
  toolOffReason,
} from "./toolPermissions";
import { actionLog } from "../actionLog";
import { extractToolAction, runToolAction, type ToolRouterDeps } from "../loop/toolRouter";
import { runContactAction, type ContactActionDeps } from "../loop/contactRouter";

beforeEach(() => {
  resetToolPermissionsForTests();
});

afterEach(() => {
  setDisabledTools([]);
  actionLog.clear();
});

describe("H-10: estado de arranque y de fallo", () => {
  it("al arrancar (sin lista leída) todas cuentan como apagadas", () => {
    expect(getToolPermissionsState()).toBe("pending");
    expect(isToolDisabled("device_time")).toBe(true);
    expect(toolOffReason("device_time")).toBe("pending");
  });

  it("con la lista leída, solo las que el usuario apagó", () => {
    setDisabledTools(["send_sms"]);
    expect(getToolPermissionsState()).toBe("loaded");
    expect(isToolDisabled("send_sms")).toBe(true);
    expect(toolOffReason("send_sms")).toBe("user");
    expect(isToolDisabled("device_time")).toBe(false);
    expect(toolOffReason("device_time")).toBeNull();
  });

  it("si la lista no se pudo leer, todas apagadas, incluso tras haber leído antes", () => {
    setDisabledTools([]);
    markToolPermissionsUnreadable();
    expect(getToolPermissionsState()).toBe("unreadable");
    expect(isToolDisabled("device_time")).toBe(true);
    expect(toolOffReason("device_time")).toBe("unreadable");
  });

  it("sin lista leída no se cambia ningún interruptor (no se pisa la lista guardada)", () => {
    expect(() => setToolDisabled("send_sms", true)).toThrow(/no se han leído/);
    markToolPermissionsUnreadable();
    expect(() => setToolDisabled("send_sms", false)).toThrow(/no se han leído/);
  });

  it("avisa a los oyentes al leer, al fallar y al cambiar", () => {
    const seen: string[] = [];
    const off = onToolPermissionsChange(() => seen.push(getToolPermissionsState()));
    markToolPermissionsUnreadable();
    setDisabledTools(["x"]);
    setToolDisabled("y", true);
    off();
    setToolDisabled("y", false);
    expect(seen).toEqual(["unreadable", "loaded", "loaded"]);
  });
});

describe("H-10: el despachador no ejecuta y dice la verdad", () => {
  it("pendiente: no llega al handler y el texto dice que se están cargando", async () => {
    const handler = vi.fn(async () => "12:00");
    const out = await dispatchToolCall({ name: "device_time", arguments: {} }, { device_time: handler });
    expect(handler).not.toHaveBeenCalled();
    expect(out).toContain("se están cargando");
    expect(out).not.toContain("por el usuario");
    expect(actionLog.list()[0]).toMatchObject({ tool: "device_time", outcome: "disabled" });
  });

  it("ilegible: no llega al handler y el texto dice que es por seguridad, en las tres lenguas", async () => {
    markToolPermissionsUnreadable();
    const handler = vi.fn(async () => "12:00");
    const h = { device_time: handler };
    const es = await dispatchToolCall({ name: "device_time", arguments: {} }, h, { lang: "es" });
    const en = await dispatchToolCall({ name: "device_time", arguments: {} }, h, { lang: "en" });
    const pt = await dispatchToolCall({ name: "device_time", arguments: {} }, h, { lang: "pt" });
    expect(handler).not.toHaveBeenCalled();
    expect(es).toContain("apagada por seguridad");
    expect(en).toContain("off for safety");
    expect(pt).toContain("desligada por segurança");
    for (const t of [es, en, pt]) expect(t).not.toMatch(/por el usuario|by the user|pelo usuário/);
  });

  it("apagada por el usuario: el texto de siempre", async () => {
    setDisabledTools(["device_time"]);
    const out = await dispatchToolCall({ name: "device_time", arguments: {} }, { device_time: async () => "x" });
    expect(out).toContain("desactivada por el usuario");
  });
});

describe("H-10: los enrutadores deterministas dicen por qué", () => {
  const NOW = new Date("2026-12-07T10:00:00");

  it("toolRouter: con permisos ilegibles no despacha y lo explica", async () => {
    markToolPermissionsUnreadable();
    const action = extractToolAction("guarda una nota: comprar pan", NOW);
    expect(action).not.toBeNull();
    const dispatch = vi.fn(async () => ({ status: "executed" as const, text: "ok" }));
    const deps: ToolRouterDeps = { dispatch, isDisabled: isToolDisabled, offReason: toolOffReason, now: () => NOW };
    const out = await runToolAction(action!, deps);
    expect(dispatch).not.toHaveBeenCalled();
    expect(out.response).toContain("todas las herramientas están apagadas");
  });

  it("toolRouter: sin offReason (llamadores antiguos) conserva el mensaje de siempre", async () => {
    const action = extractToolAction("guarda una nota: comprar pan", NOW)!;
    const deps: ToolRouterDeps = {
      dispatch: async () => ({ status: "executed", text: "ok" }),
      isDisabled: () => true,
      now: () => NOW,
    };
    const out = await runToolAction(action, deps);
    expect(out.response).toContain("está desactivada");
  });

  it("contactRouter: pendiente, no busca ni despacha y pide esperar", async () => {
    const search = vi.fn();
    const dispatch = vi.fn();
    const d: ContactActionDeps = { search, dispatch, isDisabled: isToolDisabled, offReason: toolOffReason };
    const out = await runContactAction({ kind: "call", target: "Ruben", message: null, lang: "en" } as never, d);
    expect(search).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(out.response).toContain("still loading");
  });
});

describe("H-3: el caso dañado no ofrece lo que no arregla; el pasajero conserva su reintento", () => {
  const NOW = new Date("2026-12-07T10:00:00");

  it("despachador, dañado: solo la salida que funciona, en las tres lenguas", async () => {
    noteToolPermissionsBlockKind("damaged");
    markToolPermissionsUnreadable();
    const handler = vi.fn(async () => "12:00");
    const h = { device_time: handler };
    const es = await dispatchToolCall({ name: "device_time", arguments: {} }, h, { lang: "es" });
    const en = await dispatchToolCall({ name: "device_time", arguments: {} }, h, { lang: "en" });
    const pt = await dispatchToolCall({ name: "device_time", arguments: {} }, h, { lang: "pt" });
    expect(handler).not.toHaveBeenCalled();
    expect(es).toContain("empezar con todas apagadas");
    expect(es).not.toContain("cerrando y abriendo");
    expect(en).toContain("start with every tool off");
    expect(en).not.toContain("closing and reopening");
    expect(pt).toContain("começar com todas desligadas");
    expect(pt).not.toContain("fechando e abrindo");
  });

  it("despachador, pasajero: el texto de siempre, con su reintento", async () => {
    noteToolPermissionsBlockKind("transient");
    markToolPermissionsUnreadable();
    const out = await dispatchToolCall(
      { name: "device_time", arguments: {} },
      { device_time: async () => "x" },
      { lang: "es" },
    );
    expect(out).toContain("puede reintentarlo en Ajustes");
  });

  it("despachador, sin tipo anotado: el texto de siempre (no se inventa un daño)", async () => {
    markToolPermissionsUnreadable();
    const out = await dispatchToolCall(
      { name: "device_time", arguments: {} },
      { device_time: async () => "x" },
      { lang: "es" },
    );
    expect(out).toContain("puede reintentarlo en Ajustes");
  });

  it("toolRouter con la dependencia de tipo: dañado da el mensaje de dañado", async () => {
    noteToolPermissionsBlockKind("damaged");
    markToolPermissionsUnreadable();
    const action = extractToolAction("guarda una nota: comprar pan", NOW);
    expect(action).not.toBeNull();
    const dispatch = vi.fn(async () => ({ status: "executed" as const, text: "ok" }));
    const deps: ToolRouterDeps = {
      dispatch,
      isDisabled: isToolDisabled,
      offReason: toolOffReason,
      unreadableKind: getToolPermissionsUnreadableKind,
      now: () => NOW,
    };
    const out = await runToolAction(action!, deps);
    expect(dispatch).not.toHaveBeenCalled();
    expect(out.response).toContain("los ajustes están dañados");
    expect(out.response).not.toContain("cerrando y abriendo");
  });

  it("toolRouter sin la dependencia de tipo: el mensaje de siempre", async () => {
    markToolPermissionsUnreadable();
    const action = extractToolAction("guarda una nota: comprar pan", NOW)!;
    const deps: ToolRouterDeps = {
      dispatch: async () => ({ status: "executed", text: "ok" }),
      isDisabled: isToolDisabled,
      offReason: toolOffReason,
      now: () => NOW,
    };
    const out = await runToolAction(action, deps);
    expect(out.response).toContain("Puedes reintentarlo en Ajustes");
  });

  it("contactRouter con la dependencia de tipo: dañado da el mensaje de dañado", async () => {
    noteToolPermissionsBlockKind("damaged");
    markToolPermissionsUnreadable();
    const search = vi.fn();
    const dispatch = vi.fn();
    const d: ContactActionDeps = {
      search,
      dispatch,
      isDisabled: isToolDisabled,
      offReason: toolOffReason,
      unreadableKind: getToolPermissionsUnreadableKind,
    };
    const out = await runContactAction({ kind: "call", target: "Ruben", message: null, lang: "es" } as never, d);
    expect(search).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(out.response).toContain("los ajustes están dañados");
    expect(out.response).not.toContain("cerrando y abriendo");
  });
});
