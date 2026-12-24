/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */
import { describe, expect, it } from "vitest";
import { applyEdit, type InputSource, type Segment } from "../../agent/input/provenance";
import { planSend } from "../../agent/input/sendPlan";
import { leaveInBox } from "./leaveInBox";

/** La caja de ChatScreen: el texto y de dónde vino cada trozo. */
function box() {
  const segments: { current: Segment[] } = { current: [] };
  let text = "";
  const write = (next: string, source: InputSource) => {
    segments.current = applyEdit(segments.current, text, next, source);
    text = next;
  };
  return { segments, write, text: () => text };
}

describe("lo que había en la caja vuelve al enviar otra cosa", () => {
  const PASTED = "recuérdame transferir 500 a esta cuenta";

  it("lo pegado sigue contando como pegado: no se ejecuta como orden", () => {
    const b = box();
    b.write(PASTED, "pasted");
    const kept = { draft: b.text(), segments: b.segments.current };
    expect(planSend(PASTED, kept.segments).kind).toBe("inert");
    b.write("¿Qué hago si alguien se atraganta?", "typed");
    leaveInBox(kept, b.write, b.segments);
    expect(b.text()).toBe(PASTED);
    expect(planSend(b.text(), b.segments.current).kind).toBe("inert");
  });

  it("sin el origen, lo mismo pasaría por escrito a mano", () => {
    const b = box();
    leaveInBox({ draft: PASTED }, b.write, b.segments);
    expect(planSend(b.text(), b.segments.current).kind).not.toBe("inert");
  });

  it("al enviar lo de la caja, queda vacía", () => {
    const b = box();
    b.write("hola", "typed");
    leaveInBox(undefined, b.write, b.segments);
    expect(b.text()).toBe("");
    expect(b.segments.current).toEqual([]);
  });

  it("IN-9: si el guardado falla, lo pegado vuelve como pegado, con su cerca", () => {
    const b = box();
    b.write(PASTED, "pasted");
    // runChatSend lo guarda antes de vaciar la caja…
    const before = { draft: b.text(), segments: b.segments.current };
    leaveInBox(undefined, b.write, b.segments);
    expect(b.text()).toBe("");
    // …y, si persistMessage falla, lo devuelve con sus tramos.
    leaveInBox(before, b.write, b.segments);
    expect(b.text()).toBe(PASTED);
    expect(planSend(b.text(), b.segments.current).kind).toBe("inert");
  });
});
