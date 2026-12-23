/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * memoryExport.ts — export the memory as an encrypted file and import it
 * back (docs/MEMORY_EXPORT.md).
 *
 * Export: facts (the owner's only, never a peer's), people, notes,
 * pending reminders, preferences and the daily log are read from the
 * encrypted database, written as JSON (memoryExport.pure.ts) and
 * encrypted with age to a key generated for this export (age.ts). The
 * person gets the file and the key; NIDO keeps neither. The plain JSON
 * only exists in memory, never on disk.
 *
 * Import: the file is decrypted with the key, validated whole, and
 * merged into the memory with the same save functions the assistant
 * uses, so their duplicate checks apply (a fact said again updates the
 * existing one, a person with the same name is updated, a reminder
 * already pending isn't added twice). Notes and daily-log entries that
 * already exist word for word are skipped. Preferences already set on
 * this phone are kept. Imported reminders with a time get their system
 * notification like any other.
 */
import { ageDecrypt, ageEncrypt, findIdentity, generateAgeKeyPair, AgeError } from "./age";
import {
  MAX_IMPORT_BYTES,
  MEMORY_EXPORT_FORMAT,
  MEMORY_EXPORT_VERSION,
  memoryExportCounts,
  parseMemoryExport,
  serializeMemoryExport,
  MemoryExportError,
  type MemoryExportV1,
} from "./memoryExport.pure";
import { APP_VERSION } from "./backup";

/** Tope del archivo cifrado: el contenido permitido más el envoltorio de age. */
export const MAX_IMPORT_FILE_BYTES = MAX_IMPORT_BYTES + 1024 * 1024;
import {
  getAllPreferences,
  getFacts,
  getPeople,
  getPreference,
  getRecentLog,
  listNotes,
  listReminders,
  logDay,
  saveFact,
  saveNote,
  savePerson,
  saveReminder,
  setPreference,
  withImportTransactionScope,
  writeMemoryTransaction,
} from "../agent/memory/memoryStore";

/** Large enough for "all": the store functions take a LIMIT. */
const ALL = 1_000_000_000;

/** Reads the whole memory into the export structure. */
export async function collectMemory(now: Date = new Date()): Promise<MemoryExportV1> {
  const [facts, people, notes, reminders, preferences, log] = await Promise.all([
    getFacts(ALL),
    getPeople(),
    listNotes(ALL),
    listReminders(ALL),
    getAllPreferences(),
    getRecentLog(ALL),
  ]);
  return {
    format: MEMORY_EXPORT_FORMAT,
    version: MEMORY_EXPORT_VERSION,
    exportedAt: now.toISOString(),
    appVersion: APP_VERSION,
    // Owner facts only: a peer's facts (source "peer") are remote content
    // and never leave as if they were the person's own.
    facts: facts
      .filter((f) => f.source === "user" || f.source === "inferred")
      .map((f) => ({
        content: f.content,
        category: f.category,
        confidence: f.confidence,
        source: f.source as "user" | "inferred",
        createdAt: f.createdAt,
        updatedAt: f.updatedAt,
      })),
    people: people.map((p) => ({
      name: p.name,
      relationship: p.relationship ?? null,
      notes: p.notes ?? null,
      updatedAt: p.updatedAt,
    })),
    notes: notes.map((n) => ({ title: n.title, body: n.body, createdAt: n.created_at, updatedAt: n.updated_at })),
    reminders: reminders.map((r) => ({
      text: r.text,
      dueAt: r.due_at,
      repeat: r.repeat ?? null,
      createdAt: r.created_at,
    })),
    preferences: preferences.map((p) => ({ key: p.key, value: p.value, updatedAt: p.updatedAt })),
    dailyLog: log.map((e) => ({ day: e.day, entry: e.entry, createdAt: e.createdAt })),
  };
}

export interface MemoryExportResult {
  /** The age file (binary), ready to share. */
  file: Uint8Array;
  /** AGE-SECRET-KEY-1…: shown once, never stored. */
  identity: string;
  counts: ReturnType<typeof memoryExportCounts>;
}

/** Collects the memory and encrypts it to a fresh key. */
export async function exportMemoryEncrypted(now: Date = new Date()): Promise<MemoryExportResult> {
  const memory = await collectMemory(now);
  const keys = generateAgeKeyPair();
  return {
    file: ageEncrypt(serializeMemoryExport(memory), keys.recipient),
    identity: keys.identity,
    counts: memoryExportCounts(memory),
  };
}

export type MemoryImportErrorCode = "bad-key" | "wrong-key" | "damaged" | MemoryExportError["code"];

export class MemoryImportError extends Error {
  constructor(public readonly code: MemoryImportErrorCode) {
    super(`memory import: ${code}`);
    this.name = "MemoryImportError";
  }
}

/**
 * Decrypts and validates an export. `keyText` may be the bare
 * AGE-SECRET-KEY-1… or a pasted key file with comments.
 */
export function decryptMemoryFile(file: Uint8Array, keyText: string): MemoryExportV1 {
  const identity = findIdentity(keyText);
  if (!identity) throw new MemoryImportError("bad-key");
  if (file.length > MAX_IMPORT_FILE_BYTES) throw new MemoryImportError("too-large");
  let plain: Uint8Array;
  try {
    plain = ageDecrypt(file, identity);
  } catch (e) {
    if (e instanceof AgeError) {
      if (e.code === "bad-key") throw new MemoryImportError("bad-key");
      if (e.code === "no-match") throw new MemoryImportError("wrong-key");
    }
    throw new MemoryImportError("damaged");
  }
  try {
    return parseMemoryExport(plain);
  } catch (e) {
    if (e instanceof MemoryExportError) throw new MemoryImportError(e.code);
    throw new MemoryImportError("damaged");
  }
}

export interface MemoryImportCounts {
  facts: number;
  people: number;
  notes: number;
  reminders: number;
  preferences: number;
  dailyLog: number;
  /**
   * Items already here: merged into a fact or person this memory already
   * had, already pending, already present word for word, or a preference
   * this phone keeps.
   */
  skipped: number;
}

const norm = (s: string) => s.trim().toLowerCase();

type ScheduleFn = (
  id: string,
  text: string,
  at: Date,
  repeat: MemoryExportV1["reminders"][number]["repeat"]
) => Promise<unknown>;

/**
 * Merges a validated export into the memory. `schedule` programs the
 * system notification of a reminder (injected so tests don't touch the
 * native notifications; the UI passes the real one).
 *
 * F6-4 (ROMPER Tanda F): la fusión entera va dentro de UNA
 * transacción de escritura (todo o nada). Antes cada guardado hacía
 * su propia transacción y un fallo a mitad dejaba la memoria a
 * medias: lo ya fusionado se quedaba sin decir que el resto no
 * entró. Ahora, si algo falla, la transacción revierte entera, el
 * error sube a la pantalla (que ya avisa «la importación falló») y
 * la memoria queda como estaba. Las notificaciones de los
 * recordatorios se programan DESPUÉS de confirmar la transacción:
 * programarlas dentro habría dejado avisos de recordatorios que la
 * reversión borró.
 */
export async function importMemory(m: MemoryExportV1, schedule?: ScheduleFn): Promise<MemoryImportCounts> {
  const { counts, pendingNotifications } = await withImportTransactionScope(() =>
    writeMemoryTransaction(async () => {
      const collected: Array<{ id: string; text: string; at: Date; repeat: MemoryExportV1["reminders"][number]["repeat"] }> = [];
      const merged = await mergeMemoryExport(m, (id, text, at, repeat) => {
        collected.push({ id, text, at, repeat });
        return Promise.resolve();
      });
      return { counts: merged, pendingNotifications: collected };
    })
  );
  if (schedule) {
    for (const n of pendingNotifications) {
      await schedule(n.id, n.text, n.at, n.repeat).catch(() => undefined); // silencio-justificado: la notificación se programa tras confirmar la transacción; su fallo no debe romper una importación ya aplicada
    }
  }
  return counts;
}

async function mergeMemoryExport(m: MemoryExportV1, schedule?: ScheduleFn): Promise<MemoryImportCounts> {
  const counts: MemoryImportCounts = { facts: 0, people: 0, notes: 0, reminders: 0, preferences: 0, dailyLog: 0, skipped: 0 };

  // saveFact and savePerson keep the existing row's id when they merge
  // (same fact said again, same name): only a new id is something added.
  const factIds = new Set((await getFacts(ALL)).map((f) => f.id));
  for (const f of m.facts) {
    const saved = await saveFact({ content: f.content, category: f.category, confidence: f.confidence, source: f.source });
    if (factIds.has(saved.id)) {
      counts.skipped++;
      continue;
    }
    factIds.add(saved.id);
    counts.facts++;
  }
  const personIds = new Set((await getPeople()).map((p) => p.id));
  for (const p of m.people) {
    const saved = await savePerson({ name: p.name, relationship: p.relationship ?? undefined, notes: p.notes ?? undefined });
    if (personIds.has(saved.id)) {
      counts.skipped++;
      continue;
    }
    personIds.add(saved.id);
    counts.people++;
  }

  const existingNotes = new Set((await listNotes(ALL)).map((n) => `${norm(n.title)}\u0000${norm(n.body)}`));
  for (const n of m.notes) {
    const key = `${norm(n.title)}\u0000${norm(n.body)}`;
    if (existingNotes.has(key)) {
      counts.skipped++;
      continue;
    }
    await saveNote({ title: n.title, body: n.body, createdAt: n.createdAt, updatedAt: n.updatedAt });
    existingNotes.add(key);
    counts.notes++;
  }

  // Same rule as saveReminder's own duplicate check (text, time and
  // repeat of a pending reminder), but against ALL pending ones: that
  // check only looks at the first 50.
  const reminderKey = (text: string, dueAt: string | null, repeat: string | null) =>
    `${norm(text)}\u0000${dueAt ?? ""}\u0000${repeat ?? ""}`;
  const pending = new Set((await listReminders(ALL)).map((r) => reminderKey(r.text, r.due_at, r.repeat ?? null)));
  for (const r of m.reminders) {
    const key = reminderKey(r.text, r.dueAt, r.repeat);
    if (pending.has(key)) {
      counts.skipped++;
      continue;
    }
    const saved = await saveReminder({ text: r.text, dueAt: r.dueAt, repeat: r.repeat });
    pending.add(key);
    counts.reminders++;
    if (schedule && r.dueAt) {
      await schedule(saved.id, saved.text, new Date(r.dueAt), r.repeat).catch(() => undefined);
    }
  }

  for (const p of m.preferences) {
    if ((await getPreference(p.key)) !== null) {
      counts.skipped++;
      continue;
    }
    await setPreference(p.key, p.value);
    counts.preferences++;
  }

  const existingLog = new Set((await getRecentLog(ALL)).map((e) => `${e.day}\u0000${e.entry}`));
  for (const e of m.dailyLog) {
    const key = `${e.day}\u0000${e.entry}`;
    if (existingLog.has(key)) {
      counts.skipped++;
      continue;
    }
    await logDay(e.entry, e.day);
    existingLog.add(key);
    counts.dailyLog++;
  }
  return counts;
}
