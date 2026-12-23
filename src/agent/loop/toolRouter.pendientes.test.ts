/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * toolRouter.pendientes.test.ts — Lote de la casa (2026-11-29)
 * · L-10 (#116, ciclo de vida de las acciones enrutadas): lo
 * pendiente del enrutador se consume UNA sola vez y se olvida
 * entero al reiniciar (invariante de BOAR `53829087`: sin
 * consumo único, una respuesta vieja robaba la petición de
 * la nueva).
 *
 * Las dos clases de pendiente que el enrutador guarda entre
 * turnos: la pregunta de recordatorio sin texto
 * (`notePendingReminderAsk`) y el arrancador incompleto
 * (`notePendingStarter`). Los casos corren en la forma de la
 * app: `beginUserTurn()` al empezar cada envío, la entrega
 * por `extractToolAction` y la ejecución por `runToolAction`
 * (que es quien consume al ejecutar, como el bucle en
 * producción).
 *
 * Acto 0 de la partida: a diferencia de PC, donde la
 * gobernanza por turno estaba muerta (ningún llamador vivo
 * llamaba a las puertas), este árbol es el original de la
 * forma y el cableado vive en ChatScreen (`beginUserTurn` en
 * el envío, `resetConversationState` en los cambios de
 * conversación). La batería cobra el contrato entero en la
 * costura; su partición se mide al nacer y se asienta en el
 * checkpoint del lote.
 */
import { beforeEach, describe, expect, it } from "vitest";
import {
  beginUserTurn,
  extractToolAction,
  notePendingReminderAsk,
  notePendingStarter,
  resetConversationState,
  runToolAction,
  type ToolRouterDeps,
} from "./toolRouter";

const NOW = new Date(2026, 10, 28, 10, 0); // sábado 28 nov 2026, 10:00 local
const DUE = new Date(2026, 10, 30, 9, 0).toISOString();

const deps: ToolRouterDeps = {
  dispatch: async () => ({ status: "executed", text: "ok" }),
  isDisabled: () => false,
  now: () => NOW,
};

beforeEach(() => {
  resetConversationState();
});

describe("#116 · lo pendiente se consume una vez", () => {
  it("la petición de recordatorio: dos turnos, una entrega (la segunda vez el mismo texto ya no rellena)", async () => {
    notePendingReminderAsk(DUE, "es", NOW);
    beginUserTurn();
    const fill = extractToolAction("pagar la luz", NOW);
    expect(fill?.kind).toBe("reminderFill");
    // La ejecución es la del bucle: consume al ejecutar.
    await runToolAction(fill!, deps);
    beginUserTurn();
    expect(extractToolAction("pagar la luz", NOW)).toBeNull();
  });

  it("el arrancador: dos turnos, una entrega (el mismo contenido no crea dos notas)", async () => {
    notePendingStarter("note", "es", NOW);
    beginUserTurn();
    const fill = extractToolAction("comprar leche", NOW);
    expect(fill?.kind).toBe("noteStarterFill");
    await runToolAction(fill!, deps);
    beginUserTurn();
    expect(extractToolAction("comprar leche", NOW)).toBeNull();
  });

  it("el pendiente sobrevive al turno que no lo consume", () => {
    notePendingReminderAsk(DUE, "es", NOW);
    beginUserTurn();
    // Un turno de otra ruta no toca la pregunta abierta.
    expect(extractToolAction("¿qué hora es?", NOW)?.kind).toBe("time");
    // Y la respuesta, en el mismo turno siguiente, sí la rellena.
    expect(extractToolAction("pagar la luz", NOW)?.kind).toBe("reminderFill");
  });
});

describe("lote de la casa · L-23 (V-2): la extracción en forma de tarea no consulta rellenos", () => {
  // Lo pendiente del enrutador es estado de módulo sin dueño y
  // la vía programada corre el mismo bucle: con { fills: false }
  // la extracción no consulta ni el relleno de la pregunta ni el
  // del arrancador; la forma por defecto (el chat, con persona)
  // no cambia.
  it("R2 · con la pregunta abierta, extractToolAction(texto, now, { fills: false }) devuelve null", () => {
    notePendingReminderAsk(DUE, "es", NOW);
    beginUserTurn();
    expect(extractToolAction("comprar leche", NOW, { fills: false })).toBeNull();
  });

  it("V1 · el pendiente del usuario sobrevive: la extracción de chat sin opts sigue rellenando", () => {
    notePendingReminderAsk(DUE, "es", NOW);
    beginUserTurn();
    expect(extractToolAction("comprar leche", NOW)?.kind).toBe("reminderFill");
  });
});

describe("#116 · el reinicio olvida lo pendiente entero", () => {
  it("resetConversationState olvida la pregunta de recordatorio", () => {
    notePendingReminderAsk(DUE, "es", NOW);
    resetConversationState();
    beginUserTurn();
    expect(extractToolAction("pagar la luz", NOW)).toBeNull();
  });

  it("resetConversationState olvida el arrancador", () => {
    notePendingStarter("note", "es", NOW);
    resetConversationState();
    beginUserTurn();
    expect(extractToolAction("comprar leche", NOW)).toBeNull();
  });

  it("un pendiente de otra conversación no se entrega: anotado en una, el cambio de conversación lo entierra", () => {
    // La conversación A deja la pregunta abierta; la app
    // cambia a la conversación B (el reinicio es la forma
    // del cambio) y el mismo texto ya no rellena nada.
    notePendingReminderAsk(DUE, "es", NOW);
    resetConversationState();
    beginUserTurn();
    expect(extractToolAction("pagar la luz", NOW)).toBeNull();
    // Y con el arrancador, igual:
    notePendingStarter("note", "es", NOW);
    resetConversationState();
    beginUserTurn();
    expect(extractToolAction("comprar leche", NOW)).toBeNull();
  });
});
