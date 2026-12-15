/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 2026-12-15 (MA4): cada causa que devuelven proposeTo y
 * requestTask tiene su frase en los tres idiomas, y ningún texto enseña el
 * código interno.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { proposeFailureKey, taskFailureKey } from "./negotiationFailure";
import en from "../i18n/locales/en.json";
import es from "../i18n/locales/es.json";
import pt from "../i18n/locales/pt.json";

function reasons(rel: string, re: RegExp): string[] {
  const src = readFileSync(join(__dirname, "..", rel), "utf8");
  return [...new Set([...src.matchAll(re)].map((m) => m[1]))];
}
function lookup(dict: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], dict);
}

const PROPOSE = reasons("p2p/negotiationService.ts", /sent: false, reason: "([a-z_]+)"/g);
const TASK = reasons("agent/delegation/delegationService.ts", /ok: false, reason: [`"]([a-z_]+)/g);

describe("MA4: causas de fallo en palabras", () => {
  it("lee las causas del código", () => {
    expect(PROPOSE).toEqual(expect.arrayContaining(["no_send_fn", "send_threw", "contact_not_verified"]));
    expect(TASK).toEqual(expect.arrayContaining(["negotiation_not_accepted", "token_issue_failed", "disabled"]));
  });

  it.each(PROPOSE)("proponer: «%s» tiene texto en los tres idiomas", (r) => {
    const key = proposeFailureKey(r);
    for (const dict of [en, es, pt]) {
      const text = lookup(dict, key);
      expect(typeof text).toBe("string");
      expect(text as string).not.toContain("{{");
    }
  });

  it.each(TASK)("tarea: «%s» tiene texto en los tres idiomas y sin el código", (r) => {
    const key = taskFailureKey(r === "token_issue_failed" ? "token_issue_failed:x" : r);
    for (const dict of [en, es, pt]) {
      const text = lookup(dict, key);
      expect(typeof text).toBe("string");
      expect(text as string).not.toContain("{{");
      expect(text as string).not.toContain(r);
    }
  });

  it("solo la causa desconocida usa el texto genérico", () => {
    expect(proposeFailureKey("algo_nuevo")).toBe("negotiations.sendFailed");
    expect(taskFailureKey("algo_nuevo")).toBe("tasks.taskSendFailed");
    expect(taskFailureKey("send_threw")).toBe("negotiations.peerOffline");
  });
});
