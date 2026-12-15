> **Language:** English · [Español](es/MEMORY_EXPORT.md)

# Exporting your memory

NIDO can export what it remembers about you (facts, people, notes,
pending reminders, preferences and your journal) as **one encrypted
file** that you can open outside NIDO with standard tools, or import
back into NIDO on this phone or another one.

Where: **Settings › Backup › Export memory / Import memory.**

This is different from the full backup on the same screen. The backup
is a copy of the whole encrypted database, and only NIDO on a phone can
restore it (a NIDO PC backup restores only on NIDO PC). To carry your
memory between the phone and the computer, use this export.
The memory export is readable JSON inside a standard encrypted
container.

## What NIDO does, and what it doesn't

- **The file is always encrypted.** NIDO never writes your memory to
  disk as plain JSON. The JSON only exists in the app's memory between
  the encrypted database and the encryption, and again after decrypting
  an import.
- **The key is made for each export, and shown once.** It's 32 random
  bytes written as `AGE-SECRET-KEY-1…`. NIDO doesn't keep it. Without it,
  nobody can open the file, you included. To show it, the phone asks for
  your screen unlock, as it does for the backup key. With no screen lock
  set, the export doesn't go ahead.
- **A contact's facts don't leave.** Facts written by another NIDO
  (source `peer`) are remote content and are never exported as yours.
- **Importing adds and never deletes.** Facts and people go through the
  same duplicate checks as when you tell them to the assistant.
  Reminders already pending, and notes or journal entries already there
  word for word, are skipped. Preferences already set on this phone are
  kept. Imported reminders with a time get their system notification.
- **A file that doesn't validate imports nothing.** Not half of it.

## Opening the file on a computer

The file is in the [age](https://age-encryption.org) format (version 1,
X25519 recipient), so the official tool opens it on Windows, macOS and
Linux:

1. Install age (`apt install age`, `brew install age`, or a release from
   https://github.com/FiloSottile/age/releases).
2. Save the key in a text file, e.g. `key.txt`, containing the line
   `AGE-SECRET-KEY-1…`.
3. Run:

   ```sh
   age -d -i key.txt nido-memory-2026-12-05.json.age > memory.json
   ```

`memory.json` is your memory in clear text. Keep it as safe as the key:
once decrypted, it's only as private as the place you put it.

## The format

The file name is `nido-memory-YYYY-MM-DD.json.age`. Decrypted, it's UTF-8
JSON:

```json
{
  "format": "nido-memory",
  "version": 1,
  "exportedAt": "2026-12-05T19:00:00.000Z",
  "appVersion": "0.1.136",
  "facts": [
    { "content": "…", "category": "general", "confidence": 1,
      "source": "user", "createdAt": "…", "updatedAt": "…" }
  ],
  "people": [
    { "name": "Ana", "relationship": "sister", "notes": null, "updatedAt": "…" }
  ],
  "notes": [
    { "title": "…", "body": "…", "createdAt": "…", "updatedAt": "…" }
  ],
  "reminders": [
    { "text": "…", "dueAt": "2026-12-24T09:00:00.000Z", "repeat": "year", "createdAt": "…" }
  ],
  "preferences": [ { "key": "…", "value": "…", "updatedAt": "…" } ],
  "dailyLog": [ { "day": "2026-12-04", "entry": "…", "createdAt": "…" } ]
}
```

- `category`: `general`, `preference`, `goal` or `event`.
- `source`: `user` (you said it) or `inferred` (the assistant deduced
  it). `confidence` goes from 0 to 1.
- `repeat`: `day`, `week`, `month`, `year` or `null`. A repeating
  reminder always has a `dueAt`.
- Dates are ISO 8601. `day` is `YYYY-MM-DD`.
- Only pending reminders are exported.
- On import, unknown fields are ignored. A `version` other than 1 is
  refused (an export from a newer NIDO).
- Limits on import: 20 MB of JSON and 100,000 items per list. Text
  fields have length limits; a file over any of them is refused whole.

## How it's built

- Encryption: `src/security/age.ts`, the age v1 format with an X25519
  recipient. It uses X25519 from tweetnacl (the same as the P2P layer)
  and HKDF-SHA-256, HMAC-SHA-256 and ChaCha20-Poly1305 from
  `@noble/hashes` and `@noble/ciphers`. The npm `age-encryption` package
  isn't used: it would add a second copy of `@noble/post-quantum`, and
  it's ESM-only.
- The tests (`src/security/age.test.ts`) decrypt a file made by the
  official `age`. In CI, they also check in both directions against the
  official binary: files from NIDO open with `age -d`, and files from
  `age -r` open in NIDO.
- Export and import: `src/security/memoryExport.ts`. The format and its
  validation: `src/security/memoryExport.pure.ts`.
