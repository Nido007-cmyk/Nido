/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * p2pAuthorization.test.ts — H-M3: la cadena entera de
 * evaluateProposalScopes (tabla de scopes → authorize() → lista
 * de irreversibles) sin mockear ningún eslabón.
 *
 * Fija, scope a scope, la decisión que la política local da a
 * una propuesta de un peer: las cinco de lectura/escritura son
 * AUTO, send:message y place:call son ASK por irreversibles
 * (en el móvil place_call SÍ está en la lista; la gemela de PC
 * no la trae y su batería lo caza por su lado), el scope
 * desconocido es DENY y la evaluación continúa, y la bandera
 * requiresHumanApproval conserva su semántica incremental:
 * solo la pone un ASK que llega antes que cualquier DENY
 * (casos 8 y 9: la misma mezcla en los dos órdenes da la
 * misma decisión DENY con banderas opuestas).
 */

import { describe, it, expect, beforeEach } from "vitest";
import { evaluateProposalScopes } from "./p2pAuthorization";
import { globalRevocationRegistry } from "./replayProtection";

const PK =
  "aabbccddeeff00112233445566778899aabbccddeeff00112233445566778899";

const AUTO_REASON = "Action passed policy checks.";
const AUTO_AGGREGATE = "All requested scopes are auto-approved by local policy";
const ASK_AGGREGATE = "One or more requested scopes require human approval";
const DENY_AGGREGATE = "One or more requested scopes are denied by local policy";

describe("evaluateProposalScopes · tabla de scopes (un scope solo)", () => {
  beforeEach(() => {
    globalRevocationRegistry.clear();
  });

  const autoScopes = [
    "read:notes",
    "write:notes",
    "read:reminders",
    "write:reminders",
    "read:contacts",
  ] as const;

  for (const scope of autoScopes) {
    it(`${scope} → AUTO sin aprobación humana`, () => {
      const r = evaluateProposalScopes([scope], PK);
      expect(r.decision).toBe("AUTO");
      expect(r.scopeDecisions).toEqual([
        { scope, decision: "AUTO", reason: AUTO_REASON },
      ]);
      expect(r.requiresHumanApproval).toBe(false);
      expect(r.reason).toBe(AUTO_AGGREGATE);
    });
  }

  it("send:message → ASK (nido_send_message es irreversible)", () => {
    const r = evaluateProposalScopes(["send:message"], PK);
    expect(r.decision).toBe("ASK");
    expect(r.scopeDecisions).toEqual([
      {
        scope: "send:message",
        decision: "ASK",
        reason:
          "Tool 'nido_send_message' is irreversible and requires human confirmation.",
      },
    ]);
    expect(r.requiresHumanApproval).toBe(true);
    expect(r.reason).toBe(ASK_AGGREGATE);
  });

  it("place:call → ASK (place_call es irreversible en el móvil)", () => {
    const r = evaluateProposalScopes(["place:call"], PK);
    expect(r.decision).toBe("ASK");
    expect(r.scopeDecisions).toEqual([
      {
        scope: "place:call",
        decision: "ASK",
        reason:
          "Tool 'place_call' is irreversible and requires human confirmation.",
      },
    ]);
    expect(r.requiresHumanApproval).toBe(true);
    expect(r.reason).toBe(ASK_AGGREGATE);
  });
});

describe("evaluateProposalScopes · peer revocado (retorno temprano)", () => {
  beforeEach(() => {
    globalRevocationRegistry.clear();
  });

  it("revocado con mezcla → DENY total, cada entrada «Peer revoked»", () => {
    globalRevocationRegistry.revokePeer(PK, "sonda");
    const r = evaluateProposalScopes(["read:notes", "send:message"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.scopeDecisions).toEqual([
      { scope: "read:notes", decision: "DENY", reason: "Peer revoked" },
      { scope: "send:message", decision: "DENY", reason: "Peer revoked" },
    ]);
    expect(r.requiresHumanApproval).toBe(false);
    expect(r.reason).toBe("Peer is revoked");
  });

  it("revocado con la lista vacía → DENY sin entradas", () => {
    globalRevocationRegistry.revokePeer(PK, "sonda");
    const r = evaluateProposalScopes([], PK);
    expect(r.decision).toBe("DENY");
    expect(r.scopeDecisions).toEqual([]);
    expect(r.requiresHumanApproval).toBe(false);
    expect(r.reason).toBe("Peer is revoked");
  });

  it("revocar con la pk en mayúsculas también revoca (comparación en minúsculas)", () => {
    globalRevocationRegistry.revokePeer(PK.toUpperCase(), "sonda");
    const r = evaluateProposalScopes(["read:notes"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.reason).toBe("Peer is revoked");
  });
});

describe("evaluateProposalScopes · scopes desconocidos y agregación", () => {
  beforeEach(() => {
    globalRevocationRegistry.clear();
  });

  it("desconocido solo → DENY con su entrada «Unknown scope»", () => {
    const r = evaluateProposalScopes(["hack:everything"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.scopeDecisions).toEqual([
      {
        scope: "hack:everything",
        decision: "DENY",
        reason: "Unknown scope: hack:everything",
      },
    ]);
    expect(r.requiresHumanApproval).toBe(false);
    expect(r.reason).toBe(DENY_AGGREGATE);
  });

  it("desconocido mezclado → DENY y la evaluación continúa (el AUTO queda registrado)", () => {
    const r = evaluateProposalScopes(["read:notes", "hack:everything"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.scopeDecisions).toEqual([
      { scope: "read:notes", decision: "AUTO", reason: AUTO_REASON },
      {
        scope: "hack:everything",
        decision: "DENY",
        reason: "Unknown scope: hack:everything",
      },
    ]);
    expect(r.requiresHumanApproval).toBe(false);
    expect(r.reason).toBe(DENY_AGGREGATE);
  });

  it("la comparación de scopes es exacta: «Read:Notes» es desconocido", () => {
    const r = evaluateProposalScopes(["Read:Notes"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.scopeDecisions).toEqual([
      {
        scope: "Read:Notes",
        decision: "DENY",
        reason: "Unknown scope: Read:Notes",
      },
    ]);
  });

  it("mezcla ASK + AUTO → ASK con la bandera puesta", () => {
    const r = evaluateProposalScopes(["read:notes", "send:message"], PK);
    expect(r.decision).toBe("ASK");
    expect(r.requiresHumanApproval).toBe(true);
    expect(r.reason).toBe(ASK_AGGREGATE);
  });

  it("DENY + ASK, ASK primero → DENY con la bandera PUESTA (la dejó el ASK)", () => {
    const r = evaluateProposalScopes(["send:message", "hack:everything"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.requiresHumanApproval).toBe(true);
    expect(r.reason).toBe(DENY_AGGREGATE);
  });

  it("DENY + ASK, DENY primero → DENY con la bandera SIN poner (la guarda cierra el paso al ASK)", () => {
    const r = evaluateProposalScopes(["hack:everything", "send:message"], PK);
    expect(r.decision).toBe("DENY");
    expect(r.requiresHumanApproval).toBe(false);
    expect(r.reason).toBe(DENY_AGGREGATE);
  });

  it("lista vacía sin revocar → AUTO sin entradas", () => {
    const r = evaluateProposalScopes([], PK);
    expect(r.decision).toBe("AUTO");
    expect(r.scopeDecisions).toEqual([]);
    expect(r.requiresHumanApproval).toBe(false);
    expect(r.reason).toBe(AUTO_AGGREGATE);
  });

  it("scopes duplicados se evalúan por ocurrencia, en el orden pedido", () => {
    const r = evaluateProposalScopes(["read:notes", "read:notes"], PK);
    expect(r.decision).toBe("AUTO");
    expect(r.scopeDecisions).toEqual([
      { scope: "read:notes", decision: "AUTO", reason: AUTO_REASON },
      { scope: "read:notes", decision: "AUTO", reason: AUTO_REASON },
    ]);
  });
});
