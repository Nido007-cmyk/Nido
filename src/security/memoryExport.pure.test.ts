/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { describe, it, expect } from "vitest";
import {
  MAX_IMPORT_BYTES,
  memoryExportFileName,
  parseMemoryExport,
  serializeMemoryExport,
  type MemoryExportV1,
} from "./memoryExport.pure";

const base = (): MemoryExportV1 => ({
  format: "nido-memory",
  version: 1,
  exportedAt: "2026-12-05T12:00:00.000Z",
  appVersion: "0.1.135",
  facts: [{ content: "x", category: "general", confidence: 1, source: "user", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" }],
  people: [{ name: "Ana", relationship: null, notes: null, updatedAt: "2026-01-01T00:00:00Z" }],
  notes: [{ title: "t", body: "", createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" }],
  reminders: [{ text: "r", dueAt: "2026-02-01T09:00:00.000Z", repeat: "month", createdAt: "2026-01-01T00:00:00Z" }],
  preferences: [{ key: "k", value: "v", updatedAt: "2026-01-01T00:00:00Z" }],
  dailyLog: [{ day: "2026-01-01", entry: "e", createdAt: "2026-01-01T00:00:00Z" }],
});
const bytes = (o: unknown) => new TextEncoder().encode(JSON.stringify(o));
const code = (f: () => unknown) => {
  try {
    f();
    return "ok";
  } catch (e) {
    return (e as { code?: string }).code;
  }
};

describe("parseMemoryExport", () => {
  it("accepts what serializeMemoryExport writes, unchanged", () => {
    expect(parseMemoryExport(serializeMemoryExport(base()))).toEqual(base());
  });

  it("ignores unknown fields and fills missing lists as empty", () => {
    const o: Record<string, unknown> = { ...base(), extra: 1 };
    delete o.dailyLog;
    const m = parseMemoryExport(bytes(o));
    expect(m.dailyLog).toEqual([]);
    expect(m).not.toHaveProperty("extra");
  });

  it("refuses the wrong format, version, encoding and size", () => {
    expect(code(() => parseMemoryExport(new TextEncoder().encode("not json")))).toBe("not-json");
    expect(code(() => parseMemoryExport(new Uint8Array([0xff, 0xfe, 0x7b])))).toBe("not-json");
    expect(code(() => parseMemoryExport(bytes({ ...base(), format: "other" })))).toBe("wrong-format");
    expect(code(() => parseMemoryExport(bytes([1, 2])))).toBe("wrong-format");
    expect(code(() => parseMemoryExport(bytes({ ...base(), version: 2 })))).toBe("unsupported-version");
    expect(code(() => parseMemoryExport(new Uint8Array(MAX_IMPORT_BYTES + 1)))).toBe("too-large");
  });

  it.each([
    ["a peer's fact", { facts: [{ ...base().facts[0], source: "peer" }] }],
    ["an unknown category", { facts: [{ ...base().facts[0], category: "secret" }] }],
    ["confidence out of range", { facts: [{ ...base().facts[0], confidence: 2 }] }],
    ["a bad date", { notes: [{ ...base().notes[0], createdAt: "yesterday" }] }],
    ["an empty name", { people: [{ ...base().people[0], name: "  " }] }],
    ["a repeat without a time", { reminders: [{ ...base().reminders[0], dueAt: null }] }],
    ["an unknown repeat", { reminders: [{ ...base().reminders[0], repeat: "hourly" }] }],
    ["a bad day", { dailyLog: [{ ...base().dailyLog[0], day: "1/1/2026" }] }],
    ["a list that is not a list", { notes: {} }],
    ["an item that is not an object", { notes: ["text"] }],
    ["a note title too long", { notes: [{ ...base().notes[0], title: "x".repeat(1001) }] }],
  ])("refuses the whole file for %s", (_name, patch) => {
    expect(code(() => parseMemoryExport(bytes({ ...base(), ...patch })))).toBe("invalid");
  });
});

describe("S10: el dueAt importado se canonicaliza al instante que dice", () => {
  it("una forma con offset se guarda como el mismo instante en la forma de la app", () => {
    const m = parseMemoryExport(bytes({ ...base(), reminders: [{ ...base().reminders[0], dueAt: "2026-02-01T09:00:00-07:00" }] }));
    expect(m.reminders[0].dueAt).toBe("2026-02-01T16:00:00.000Z");
    expect(Date.parse(m.reminders[0].dueAt!)).toBe(Date.parse("2026-02-01T09:00:00-07:00"));
  });

  it("la comparación de texto de getDueReminders ya no vence horas antes", () => {
    const m = parseMemoryExport(bytes({ ...base(), reminders: [{ ...base().reminders[0], dueAt: "2026-02-01T09:00:00-07:00" }] }));
    const due = m.reminders[0].dueAt!;
    // A las 12:00Z el aviso de las 16:00Z aún no vence; con la forma
    // cruda, «…T09:00…-07:00» <= «…T12:00….000Z» salía que sí.
    expect(due <= "2026-02-01T12:00:00.000Z").toBe(false);
    expect(due <= "2026-02-01T17:00:00.000Z").toBe(true);
  });

  it("importado el caso de la auditoría, se programa: el disparador es ese instante y es finito", async () => {
    const { toNativeTrigger } = await import("../../modules/nido-notify/triggers");
    const m = parseMemoryExport(bytes({ ...base(), reminders: [{ ...base().reminders[0], dueAt: "2026-02-01T09:00:00-07:00" }] }));
    const out = toNativeTrigger({ type: "date", date: new Date(m.reminders[0].dueAt!) });
    expect(out.trigger).toEqual({ type: "date", timestamp: Date.parse("2026-02-01T09:00:00-07:00") });
  });

  it("una fecha imposible se sigue rechazando entera", () => {
    expect(code(() => parseMemoryExport(bytes({ ...base(), reminders: [{ ...base().reminders[0], dueAt: "ayer a las nueve" }] })))).toBe("invalid");
  });
});

describe("memoryExportFileName", () => {
  it("dates the file with the local day", () => {
    expect(memoryExportFileName(new Date(2026, 11, 5, 23, 30))).toBe("nido-memory-2026-12-05.json.age");
  });
});
