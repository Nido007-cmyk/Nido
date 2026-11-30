/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lote de la casa 0.1.132 · auditoría profesional n.º 2, frente C
 * (herramientas) y gemelas del frente D, partidas C-1, D-6, D-7,
 * D-8 y la partida 2 del lote acumulado. Cada caso se midió en
 * la punta 0.1.131 (informes en
 * ~/workspace/nido-arreglos-movil/auditoria-0132-fase1/
 * C-herramientas.md y D-juez-gemelas.md, y
 * LOTE-ACUMULADO-0132.md): la consulta sin guarda destruía lo
 * pendiente, la oferta actuaba en el turno sin persona, la nota
 * sin artículo caía al modelo y la lista vacía de notas no
 * ofrecía nada. La batería exige el desenlace simétrico ya
 * gobernado en la familia vecina de cada partida.
 */
import { describe, expect, it, beforeEach } from "vitest";
import {
  extractToolAction,
  runToolAction,
  noteEmptyReminderList,
  notePendingReminderAsk,
  notePendingStarter,
  beginUserTurn,
  resetConversationState,
  choiceTurnKind,
  type ToolRouterDeps,
} from "./toolRouter";
import { classifyIntent } from "./intent";
import { extractReminderAction } from "./actionRouter";

const T0 = new Date(2026, 10, 14, 10, 0, 0); // sábado
const soon = (min: number) => new Date(T0.getTime() + min * 60_000);

beforeEach(() => {
  resetConversationState();
});

describe("0.1.132 partida 2 · la oferta de lista vacía no actúa sin persona", () => {
  it("con fills:false, «haz uno» no consume la oferta; con persona, sí", () => {
    noteEmptyReminderList("tomorrow", "es", T0);
    expect(extractToolAction("haz uno", soon(1), { fills: false })).toBeNull();
    expect(extractToolAction("haz uno", soon(1))?.kind).toBe("reminderOfferCreate");
  });
});

describe("0.1.132 C-1 · la clasificación sin persona no destruye lo pendiente", () => {
  // classifyIntent consulta extractToolAction con la hora real
  // (su firma no recibe reloj): lo pendiente se arma con la
  // hora real para que la ventana de 3 minutos no lo dé por
  // caducado antes de la consulta, que es como la sonda del
  // frente midió la destrucción en la punta.
  it("classifyIntent con fills:false no apaga la pregunta de recordatorio", () => {
    const ahora = new Date();
    notePendingReminderAsk(new Date(ahora.getTime() + 24 * 3600_000).toISOString(), "es", ahora, null);
    beginUserTurn();
    classifyIntent("cancela", { fills: false });
    expect(extractToolAction("pagar la luz", new Date())?.kind).toBe("reminderFill");
  });
  it("classifyIntent con fills:false no apaga el arrancador de nota", () => {
    const ahora = new Date();
    notePendingStarter("note", "es", ahora);
    beginUserTurn();
    classifyIntent("olvídalo", { fills: false });
    expect(extractToolAction("comprar leche", new Date())?.kind).toBe("noteStarterFill");
  });
  it("choiceTurnKind ante la anulación tampoco destruye la pregunta", () => {
    notePendingReminderAsk(soon(60 * 24).toISOString(), "es", T0, null);
    beginUserTurn();
    const pending = {
      action: "reminderDelete" as const,
      candidates: [{ id: "r1", label: "Pagar la luz", match: "Pagar la luz" }],
      lang: "es" as const,
      at: T0.getTime(),
    };
    choiceTurnKind("nevermind", pending, soon(1));
    expect(extractToolAction("pagar la luz", soon(1))?.kind).toBe("reminderFill");
  });
  it("control: clasificar un contenido no destruye nada", () => {
    const ahora = new Date();
    notePendingReminderAsk(new Date(ahora.getTime() + 24 * 3600_000).toISOString(), "es", ahora, null);
    beginUserTurn();
    classifyIntent("pagar la luz", { fills: false });
    expect(extractToolAction("pagar la luz", new Date())?.kind).toBe("reminderFill");
  });
});

describe("0.1.132 D-6 · crear nota sin artículo llega como con artículo", () => {
  it("la captura sin artículo guarda la nota en los seis verbos", () => {
    expect(extractToolAction("crea nota: comprar leche", T0)).toMatchObject({ kind: "noteSave", body: "comprar leche" });
    expect(extractToolAction("guarda nota: comprar leche", T0)).toMatchObject({ kind: "noteSave" });
    expect(extractToolAction("create note: buy milk", T0)).toMatchObject({ kind: "noteSave", body: "buy milk" });
    expect(extractToolAction("save note: buy milk", T0)).toMatchObject({ kind: "noteSave" });
    expect(extractToolAction("cria nota: comprar leite", T0)).toMatchObject({ kind: "noteSave" });
    expect(extractToolAction("salva nota: comprar leite", T0)).toMatchObject({ kind: "noteSave" });
    expect(extractToolAction("take note: buy milk", T0)).toMatchObject({ kind: "noteSave", body: "buy milk" });
  });
  it("el arrancador sin artículo abre la pregunta de la nota", () => {
    expect(extractToolAction("crea nota", T0)?.kind).toBe("noteStarter");
    expect(extractToolAction("create note", T0)?.kind).toBe("noteStarter");
    expect(extractToolAction("cria nota", T0)?.kind).toBe("noteStarter");
  });
  it("control: con artículo sigue igual", () => {
    expect(extractToolAction("crea una nota: comprar leche", T0)).toMatchObject({ kind: "noteSave", body: "comprar leche" });
    expect(extractToolAction("create a note: buy milk", T0)).toMatchObject({ kind: "noteSave", body: "buy milk" });
    expect(extractToolAction("cria uma nota: comprar leite", T0)).toMatchObject({ kind: "noteSave" });
    expect(extractToolAction("crea una nota", T0)?.kind).toBe("noteStarter");
  });
  it("control de cortesía: «crea nota gracias» desenlaza como su gemela con artículo", () => {
    const sin = extractToolAction("crea nota gracias", T0);
    const con = extractToolAction("crea una nota gracias", T0);
    expect(sin?.kind ?? null).toBe(con?.kind ?? null);
  });
  it("«cria lembrete» sin artículo crea el recordatorio en pt", () => {
    expect(extractReminderAction("cria lembrete amanhã às 5 para comprar pão", T0)).not.toBeNull();
    expect(extractReminderAction("cria um lembrete amanhã às 5 para comprar pão", T0)).not.toBeNull();
  });
});

describe("0.1.132 D-8 · «create a reminder» es verbo gobernado en inglés", () => {
  it("create/make + a reminder crean por la vía de recordatorios", () => {
    // La vía de creación es extractReminderAction (la que el
    // bucle ejecuta): extractToolAction no crea recordatorios
    // en ningún idioma (medido: también da null para «crea un
    // recordatorio…», la gemela gobernada).
    const r = extractReminderAction("create a reminder tomorrow at 5 to buy bread", T0);
    expect(r).not.toBeNull();
    expect(r?.text).toContain("buy bread");
    expect(extractReminderAction("make a reminder tomorrow at 5 to buy bread", T0)).not.toBeNull();
    expect(extractReminderAction("crea un recordatorio mañana a las 5 para comprar pan", T0)).not.toBeNull();
  });
  it("control: la interrogativa no crea nada", () => {
    expect(extractReminderAction("how do I create a reminder for tomorrow?", T0)).toBeNull();
  });
});

describe("0.1.132 D-7 · la lista vacía de notas arma su oferta, gemela de la de recordatorios", () => {
  const depsVacio: ToolRouterDeps = {
    dispatch: async () => ({ status: "executed", text: "ok" }),
    isDisabled: () => false,
    listNotes: async () => [],
    now: () => T0,
  };
  it("tras «no tienes notas», la aceptación abre el arrancador de nota", async () => {
    await runToolAction({ kind: "noteList", lang: "es" }, depsVacio);
    expect(extractToolAction("haz una", soon(1))?.kind).toBe("noteStarter");
    expect(extractToolAction("crea una", soon(1))?.kind).toBe("noteStarter");
  });
  it("en y pt tienen su forma", async () => {
    await runToolAction({ kind: "noteList", lang: "en" }, depsVacio);
    expect(extractToolAction("make one", soon(1))?.kind).toBe("noteStarter");
    expect(extractToolAction("create one", soon(1))?.kind).toBe("noteStarter");
    await runToolAction({ kind: "noteList", lang: "pt" }, depsVacio);
    expect(extractToolAction("faz uma", soon(1))?.kind).toBe("noteStarter");
  });
  it("la oferta de notas tampoco actúa sin persona (fills:false)", async () => {
    await runToolAction({ kind: "noteList", lang: "es" }, depsVacio);
    expect(extractToolAction("haz una", soon(1), { fills: false })).toBeNull();
  });
  it("sin persona en la ejecución (unattended), la oferta no se arma", async () => {
    await runToolAction({ kind: "noteList", lang: "es" }, { ...depsVacio, unattended: true });
    expect(extractToolAction("haz una", soon(1))).toBeNull();
  });
  it("control: sin lista vacía previa, «haz una» no es oferta", () => {
    expect(extractToolAction("haz una", soon(1))).toBeNull();
  });
});
