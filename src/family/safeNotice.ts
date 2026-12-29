/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * safeNotice.ts: el mismo mensaje a varios contactos NIDO, uno por uno.
 *
 * Cada envío va cifrado para su contacto, como cualquier mensaje. Que uno falle
 * no para a los demás, y de cada uno se dice qué pasó: salió, o espera a que su
 * NIDO esté cerca. «Salió» no es «lo leyó».
 */
import type { P2PContact } from "../p2p/store";

export type SafeOutcome = "sent" | "waiting" | "failed";
export interface SafeResult {
  pkHex: string;
  name: string;
  outcome: SafeOutcome;
}

interface Messenger {
  ensureIdentity(): Promise<unknown>;
  sendChat(contact: P2PContact, text: string): Promise<{ queued: boolean }>;
}

export async function sendToMany(messenger: Messenger, contacts: readonly P2PContact[], text: string): Promise<SafeResult[]> {
  await messenger.ensureIdentity();
  const out: SafeResult[] = [];
  for (const c of contacts) {
    let outcome: SafeOutcome;
    try {
      outcome = (await messenger.sendChat(c, text)).queued ? "waiting" : "sent";
    } catch (e) {
      console.warn(`[estoy bien] ${e instanceof Error ? e.name : "error"}`);
      outcome = "failed";
    }
    out.push({ pkHex: c.pkHex, name: c.name, outcome });
  }
  return out;
}
