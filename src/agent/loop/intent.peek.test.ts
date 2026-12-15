/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 · V-4 (paridad con NIDO PC): los rellenos de
 * lo pendiente no son sondas puras: ante una anulación BORRAN el
 * pendiente. La pasada que prepara un envío (isStageableAction)
 * clasifica sin ejecutar, así que mira sin tocar (peek); el turno
 * real, que sí ejecuta, sigue consumiendo la anulación.
 */
import { describe, it, expect, afterEach } from "vitest";
import { classifyIntent } from "./intent";
import {
  extractToolAction,
  notePendingReminderAsk,
  notePendingStarter,
  resetConversationState,
} from "./toolRouter";
import { isStageableAction } from "../input/sendPlan";

const DUE = new Date(Date.now() + 24 * 3600_000).toISOString();

describe("V-4 · clasificar para preparar no consume la anulación; ejecutar sí", () => {
  afterEach(() => resetConversationState());

  it("la ojeada no consume el arrancador: classifyIntent(«olvídalo», { peek: true }) deja el relleno vivo", () => {
    resetConversationState();
    notePendingStarter("note", "es", new Date());
    classifyIntent("olvídalo", { peek: true });
    expect(extractToolAction("comprar leche", new Date())?.kind).toBe("noteStarterFill");
  });

  it("la ojeada no consume la pregunta de recordatorio", () => {
    resetConversationState();
    notePendingReminderAsk(DUE, "es", new Date());
    classifyIntent("cancela", { peek: true });
    expect(extractToolAction("comprar leche", new Date())).not.toBeNull();
  });

  it("preparar un envío (isStageableAction) no consume la anulación", () => {
    resetConversationState();
    notePendingStarter("note", "es", new Date());
    isStageableAction("olvídalo");
    expect(extractToolAction("comprar leche", new Date())?.kind).toBe("noteStarterFill");
  });

  it("el turno real sigue honrando la anulación: classifyIntent(«cancela») la consume", () => {
    resetConversationState();
    notePendingReminderAsk(DUE, "es", new Date());
    classifyIntent("cancela");
    expect(extractToolAction("comprar leche", new Date())).toBeNull();
  });
});
