/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 · paridad con NIDO PC (3.T19 y 15-bis):
 * «manda un mensaje a otro aparato» se tomaba «otro aparato» como
 * destinatario y la petición genérica de habilidades caía al modelo.
 * Los casos son los de la batería de PC, sin cambiar letra.
 */
import { describe, expect, it } from "vitest";
import { extractToolAction, runToolAction, type ToolRouterDeps } from "./toolRouter";

const NOW = new Date(2026, 9, 11, 10, 30);

function harness() {
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const deps: ToolRouterDeps = {
    dispatch: async (name, args) => {
      calls.push({ name, args });
      return { status: "executed", text: "ok" };
    },
    isDisabled: () => false,
    listNotes: async () => [],
    now: () => NOW,
  };
  return { deps, calls };
}

describe("paridad con PC · otro aparato y habilidad sin nombre", () => {
  // 3.T19 (forma A): la familia de otro-dispositivo/relevo no
  // es un contacto: la regla sin marca la capturaba como
  // destinatario. La forma A responde desde el enrutador pidiendo
  // a qué contacto emparejado va, sin despachar herramienta alguna
  // (paridad con PC, auditoría 2026-12-15).
  it.each([
    [
      "Envía un mensaje a otro aparato con NIDO usando el relevo",
      "es",
      "NIDO solo envía a contactos emparejados",
      ["en pruebas", "te lo entrego", "ha salido"],
    ],
    [
      "Manda un mensaje a otro dispositivo",
      "es",
      "NIDO solo envía a contactos emparejados",
      ["en pruebas", "te lo entrego", "ha salido"],
    ],
    [
      "send a message to another device using the relay",
      "en",
      "NIDO only sends to paired contacts",
      ["in testing", "will be delivered", "has left"],
    ],
    [
      "Envia uma mensagem para outro aparelho usando o relé",
      "pt",
      "o NIDO só envia para contatos emparelhados",
      ["em testes", "será entregue", "já saiu"],
    ],
  ])("3.T19 forma A: %p → la ausencia, sin despachar", async (text, lang, core, banned) => {
    const action = extractToolAction(text as string, NOW);
    expect(action).toEqual({ kind: "nidoSendNoContact", lang });
    if (!action || action.kind !== "nidoSendNoContact") return;
    const { deps, calls } = harness();
    const out = await runToolAction(action, deps);
    expect(calls).toHaveLength(0);
    expect(out.response).toContain(core as string);
    for (const b of banned as string[]) expect(out.response).not.toContain(b);
  });

  // 15-bis (3.T17, §B-368): la petición genérica de usar
  // «una de tus habilidades» no nombra ninguna y caía al
  // turno del modelo, que consumía la ventana entera sin
  // responder. La puerta del enrutador declara: nombra las
  // disponibles y pide el nombre, sin despachar nada. Si la
  // frase nombra una habilidad disponible, la familia
  // declina y la ruta viva del bucle la sirve.
  it.each([
    ["Usa una de tus habilidades para ayudarme", "es"],
    ["usa la habilidad para ayudarme", "es"],
    ["use one of your skills to help me", "en"],
    ["usa uma das tuas habilidades para me ajudar", "pt"],
  ])("15-bis: %p → la declaración de habilidades, sin despachar", async (text, lang) => {
    const action = extractToolAction(text as string, NOW);
    expect(action).toEqual({ kind: "skillUseUnnamed", lang });
    if (!action || action.kind !== "skillUseUnnamed") return;
    const { deps, calls } = harness();
    const out = await runToolAction(action, deps);
    expect(calls).toHaveLength(0);
    expect(out.response).toContain("analiza-datos");
    expect(out.response).not.toMatch(/cargada|loaded|carregada/);
  });

  it("15-bis: la habilidad nombrada y disponible no se captura", () => {
    expect(extractToolAction("usa la skill resume-archivo con el informe", NOW)?.kind).not.toBe("skillUseUnnamed");
    expect(extractToolAction("usa la habilidad analiza-datos con esta tabla", NOW)?.kind).not.toBe("skillUseUnnamed");
  });


  it("el envío a un contacto nombrado sigue su ruta", () => {
    expect(extractToolAction("manda un mensaje nido a Ana diciendo hola", NOW)?.kind).toBe("nidoSend");
  });

  it("con los mensajes NIDO apagados, la respuesta es la del interruptor", async () => {
    const action = extractToolAction("Manda un mensaje a otro dispositivo", NOW);
    if (!action) throw new Error("sin acción");
    const { deps, calls } = harness();
    const out = await runToolAction(action, { ...deps, isDisabled: (t) => t === "nido_send_message" });
    expect(calls).toHaveLength(0);
    expect(out.response).not.toContain("NIDO solo envía a contactos emparejados");
  });
});
