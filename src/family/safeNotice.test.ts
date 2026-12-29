/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { expect, it, vi } from "vitest";
import type { P2PContact } from "../p2p/store";
import { sendToMany } from "./safeNotice";

const contact = (name: string, c: string): P2PContact => ({ pkHex: c.repeat(64), name, verified: true, sigPkHex: null, supersededBy: null, supersededAt: null, blockedAt: null });

it("a cada uno el mismo texto; que uno falle no para a los demás, y se dice qué pasó con cada uno", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const sent: string[] = [];
  const got = await sendToMany(
    {
      ensureIdentity: async () => undefined,
      sendChat: async (c, text) => {
        if (c.pkHex.startsWith("b")) throw new Error("sin clave");
        sent.push(`${c.pkHex[0]}:${text}`);
        return { queued: c.pkHex.startsWith("c") };
      },
    },
    [contact("Ana", "a"), contact("Beto", "b"), contact("Ana", "c")],
    "Estoy bien.",
  );
  expect(sent).toEqual(["a:Estoy bien.", "c:Estoy bien."]);
  expect(got.map((r) => r.outcome)).toEqual(["sent", "failed", "waiting"]);
});
