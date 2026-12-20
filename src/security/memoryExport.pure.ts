/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * memoryExport.pure.ts — the readable format of an exported memory
 * (docs/MEMORY_EXPORT.md). Pure: building, serializing and validating
 * the JSON. Reading from and writing to the encrypted database lives in
 * memoryExport.ts; the encryption (age) in age.ts.
 *
 * The JSON is never written to disk in the clear by NIDO: it only exists
 * in memory between the database and the age encryption, and after
 * decrypting an import.
 */

export const MEMORY_EXPORT_FORMAT = "nido-memory";
export const MEMORY_EXPORT_VERSION = 1;
/** An export bigger than this is refused on import (decompression-free, but still bounded). */
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;
/** Items per list: a file with more is refused, never half-imported. */
export const MAX_ITEMS_PER_LIST = 100_000;

export interface ExportedFact {
  content: string;
  category: "general" | "preference" | "goal" | "event";
  confidence: number;
  source: "user" | "inferred";
  createdAt: string;
  updatedAt: string;
}
export interface ExportedPerson {
  name: string;
  relationship: string | null;
  notes: string | null;
  updatedAt: string;
}
export interface ExportedNote {
  title: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}
export type ExportedRepeat = "day" | "week" | "month" | "year";
export interface ExportedReminder {
  text: string;
  dueAt: string | null;
  repeat: ExportedRepeat | null;
  createdAt: string;
}
export interface ExportedPreference {
  key: string;
  value: string;
  updatedAt: string;
}
export interface ExportedLogEntry {
  day: string;
  entry: string;
  createdAt: string;
}

export interface MemoryExportV1 {
  format: typeof MEMORY_EXPORT_FORMAT;
  version: typeof MEMORY_EXPORT_VERSION;
  exportedAt: string;
  appVersion: string;
  facts: ExportedFact[];
  people: ExportedPerson[];
  notes: ExportedNote[];
  reminders: ExportedReminder[];
  preferences: ExportedPreference[];
  dailyLog: ExportedLogEntry[];
}

export type MemoryExportErrorCode = "not-json" | "wrong-format" | "unsupported-version" | "invalid" | "too-large";

export class MemoryExportError extends Error {
  constructor(public readonly code: MemoryExportErrorCode, detail?: string) {
    super(detail ? `memory export: ${code} (${detail})` : `memory export: ${code}`);
    this.name = "MemoryExportError";
  }
}

const enc = new TextEncoder();
const dec = new TextDecoder("utf-8", { fatal: true });

/** The bytes that get encrypted: indented JSON, readable after `age -d`. */
export function serializeMemoryExport(m: MemoryExportV1): Uint8Array {
  return enc.encode(JSON.stringify(m, null, 2) + "\n");
}

export function memoryExportCounts(m: Pick<MemoryExportV1, "facts" | "people" | "notes" | "reminders" | "preferences" | "dailyLog">) {
  return {
    facts: m.facts.length,
    people: m.people.length,
    notes: m.notes.length,
    reminders: m.reminders.length,
    preferences: m.preferences.length,
    dailyLog: m.dailyLog.length,
  };
}

/* ------------------------------------------------------------ parsing */

const CATEGORIES = new Set(["general", "preference", "goal", "event"]);
const SOURCES = new Set(["user", "inferred"]);
const REPEATS = new Set(["day", "week", "month", "year"]);

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isIso = (v: unknown): v is string => typeof v === "string" && v.length <= 40 && !Number.isNaN(Date.parse(v));
const str = (v: unknown, path: string, max: number): string => {
  if (typeof v !== "string" || v.length > max) throw new MemoryExportError("invalid", path);
  return v;
};
const optStr = (v: unknown, path: string, max: number): string | null => (v === null || v === undefined ? null : str(v, path, max));
const iso = (v: unknown, path: string): string => {
  if (!isIso(v)) throw new MemoryExportError("invalid", path);
  return v;
};
const isoInstant = (v: unknown, path: string): string => {
  if (!isIso(v)) throw new MemoryExportError("invalid", path);
  // S10: el dueAt se guarda como texto y getDueReminders lo compara
  // COMO TEXTO contra el toISOString() de ahora. Una forma con
  // offset («2026-02-01T09:00:00-07:00») es el mismo instante que
  // las 16:00Z pero como texto vence horas antes. Al importar se
  // canonicaliza a la forma que la propia app escribe, el mismo
  // instante: la comparación de texto vuelve a ser la de verdad.
  return new Date(Date.parse(v)).toISOString();
};

function list<T>(v: unknown, name: string, item: (x: unknown, path: string) => T): T[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new MemoryExportError("invalid", name);
  if (v.length > MAX_ITEMS_PER_LIST) throw new MemoryExportError("too-large", name);
  return v.map((x, i) => {
    if (!isObj(x)) throw new MemoryExportError("invalid", `${name}[${i}]`);
    return item(x, `${name}[${i}]`);
  });
}

/**
 * Validates a decrypted export. Strict on what NIDO will store (types,
 * lengths, enums, dates); unknown fields are ignored so a newer minor
 * addition doesn't break an older app. Any error refuses the whole file:
 * nothing is imported from a file that doesn't validate.
 */
export function parseMemoryExport(bytes: Uint8Array): MemoryExportV1 {
  if (bytes.length > MAX_IMPORT_BYTES) throw new MemoryExportError("too-large");
  let raw: unknown;
  try {
    raw = JSON.parse(dec.decode(bytes));
  } catch {
    throw new MemoryExportError("not-json");
  }
  if (!isObj(raw) || raw.format !== MEMORY_EXPORT_FORMAT) throw new MemoryExportError("wrong-format");
  if (raw.version !== MEMORY_EXPORT_VERSION) throw new MemoryExportError("unsupported-version", String(raw.version));

  const facts = list(raw.facts, "facts", (x, p) => {
    const f = x as Record<string, unknown>;
    if (!CATEGORIES.has(f.category as string)) throw new MemoryExportError("invalid", `${p}.category`);
    if (!SOURCES.has(f.source as string)) throw new MemoryExportError("invalid", `${p}.source`);
    if (typeof f.confidence !== "number" || !(f.confidence >= 0 && f.confidence <= 1)) {
      throw new MemoryExportError("invalid", `${p}.confidence`);
    }
    return {
      content: str(f.content, `${p}.content`, 10_000),
      category: f.category as ExportedFact["category"],
      confidence: f.confidence,
      source: f.source as ExportedFact["source"],
      createdAt: iso(f.createdAt, `${p}.createdAt`),
      updatedAt: iso(f.updatedAt, `${p}.updatedAt`),
    };
  });
  const people = list(raw.people, "people", (x, p) => {
    const r = x as Record<string, unknown>;
    const name = str(r.name, `${p}.name`, 500);
    if (name.trim() === "") throw new MemoryExportError("invalid", `${p}.name`);
    return {
      name,
      relationship: optStr(r.relationship, `${p}.relationship`, 500),
      notes: optStr(r.notes, `${p}.notes`, 10_000),
      updatedAt: iso(r.updatedAt, `${p}.updatedAt`),
    };
  });
  const notes = list(raw.notes, "notes", (x, p) => {
    const r = x as Record<string, unknown>;
    return {
      title: str(r.title, `${p}.title`, 1_000),
      body: str(r.body ?? "", `${p}.body`, 200_000),
      createdAt: iso(r.createdAt, `${p}.createdAt`),
      updatedAt: iso(r.updatedAt, `${p}.updatedAt`),
    };
  });
  const reminders = list(raw.reminders, "reminders", (x, p) => {
    const r = x as Record<string, unknown>;
    const dueAt = r.dueAt === null || r.dueAt === undefined ? null : isoInstant(r.dueAt, `${p}.dueAt`);
    const repeat = r.repeat === null || r.repeat === undefined ? null : r.repeat;
    if (repeat !== null && !REPEATS.has(repeat as string)) throw new MemoryExportError("invalid", `${p}.repeat`);
    if (repeat !== null && dueAt === null) throw new MemoryExportError("invalid", `${p}.repeat`);
    return {
      text: str(r.text, `${p}.text`, 2_000),
      dueAt,
      repeat: repeat as ExportedRepeat | null,
      createdAt: iso(r.createdAt, `${p}.createdAt`),
    };
  });
  const preferences = list(raw.preferences, "preferences", (x, p) => {
    const r = x as Record<string, unknown>;
    return {
      key: str(r.key, `${p}.key`, 200),
      value: str(r.value, `${p}.value`, 10_000),
      updatedAt: iso(r.updatedAt, `${p}.updatedAt`),
    };
  });
  const dailyLog = list(raw.dailyLog, "dailyLog", (x, p) => {
    const r = x as Record<string, unknown>;
    const day = str(r.day, `${p}.day`, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new MemoryExportError("invalid", `${p}.day`);
    return {
      day,
      entry: str(r.entry, `${p}.entry`, 20_000),
      createdAt: iso(r.createdAt, `${p}.createdAt`),
    };
  });

  return {
    format: MEMORY_EXPORT_FORMAT,
    version: MEMORY_EXPORT_VERSION,
    exportedAt: iso(raw.exportedAt, "exportedAt"),
    appVersion: typeof raw.appVersion === "string" ? raw.appVersion.slice(0, 40) : "",
    facts,
    people,
    notes,
    reminders,
    preferences,
    dailyLog,
  };
}

/** File name for an export made at `when`: nido-memory-2026-12-05.json.age */
export function memoryExportFileName(when: Date): string {
  const y = when.getFullYear();
  const m = String(when.getMonth() + 1).padStart(2, "0");
  const d = String(when.getDate()).padStart(2, "0");
  return `nido-memory-${y}-${m}-${d}.json.age`;
}
