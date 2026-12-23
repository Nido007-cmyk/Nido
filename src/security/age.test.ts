/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * age.ts against the format: a fixture made by the official age tool,
 * tampering, and — when the official `age` binary is on PATH — both
 * directions against it. CI installs it and sets NIDO_REQUIRE_AGE=1, so
 * there the cross-check cannot skip silently.
 */
import { describe, it, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AgeError,
  ageDecrypt,
  ageEncrypt,
  b64Decode,
  b64Encode,
  findIdentity,
  generateAgeKeyPair,
  identityToRecipient,
  parseIdentity,
  parseRecipient,
} from "./age";

// Made with age-keygen 1.1.1 and `age -r` on 2026-12-05 (test-only key).
const FIXTURE_IDENTITY = "AGE-SECRET-KEY-1R6X8SJNG5WAV35J8TVEEVFPFC5LEH88Q9W7N9WJ99RJWZXGA2EPQXARS02";
const FIXTURE_RECIPIENT = "age17tgufu26kmmh25rtqpark5atcy8cjhmq2f9l8ukc6kjuz0k3n4kqjj33ey";
const FIXTURE_FILE_B64 =
  "YWdlLWVuY3J5cHRpb24ub3JnL3YxCi0+IFgyNTUxOSBHMldRVUo4SFR6YXNML05jbmlETjNUaEdqSlNOTkZ0VlBNbTVlYVdadndjCkFYeTRwbUJPVk5QUlowbVpBQ3JSRExTSWZxb2lNVjg0UmcvcEI4dVp4WFEKLS0tIGRWNzYvQjlrOVNqN2ltam0yRmdadWRiVDhVRHM5K2grNzFqK0ZuRmR6bjQKMXmNuKgYIIAtZZ3pJotOLI1nu0l4iP7DcuGHeRNzMND3dnXw2DowqEapDs4g9k/HZCW8HjyltV9jRF1e8Ru2R5zEnPEu";
const FIXTURE_PLAINTEXT = "NIDO age fixture: hola, olá, hello.\n";

const fixtureFile = () => new Uint8Array(Buffer.from(FIXTURE_FILE_B64, "base64"));
const utf8 = (s: string) => new TextEncoder().encode(s);
const text = (b: Uint8Array) => new TextDecoder().decode(b);

function hasAge(): boolean {
  try {
    execFileSync("age", ["--version"], { stdio: "pipe" });
    return true;
  } catch {
    return false;
  }
}
const AGE_ON_PATH = hasAge();
if (process.env.NIDO_REQUIRE_AGE === "1" && !AGE_ON_PATH) {
  throw new Error("NIDO_REQUIRE_AGE=1 but the official `age` binary is not on PATH");
}

describe("age: file made by the official tool", () => {
  it("derives the same public key as age-keygen", () => {
    expect(identityToRecipient(FIXTURE_IDENTITY)).toBe(FIXTURE_RECIPIENT);
  });

  it("decrypts a file encrypted by `age -r`", () => {
    expect(text(ageDecrypt(fixtureFile(), FIXTURE_IDENTITY))).toBe(FIXTURE_PLAINTEXT);
  });

  it("accepts the key in lower case and inside a pasted key file", () => {
    const keyFile = `# created: 2026-12-05T19:38:43-07:00\n# public key: ${FIXTURE_RECIPIENT}\n${FIXTURE_IDENTITY}\n`;
    expect(findIdentity(keyFile)).toBe(FIXTURE_IDENTITY);
    expect(text(ageDecrypt(fixtureFile(), FIXTURE_IDENTITY.toLowerCase()))).toBe(FIXTURE_PLAINTEXT);
  });
});

describe("age: what it refuses", () => {
  it("a different key: no-match", () => {
    const other = generateAgeKeyPair().identity;
    expect(() => ageDecrypt(fixtureFile(), other)).toThrow(expect.objectContaining({ code: "no-match" }));
  });

  it("a changed header byte: bad-mac (or the stanza no longer opens)", () => {
    const f = fixtureFile();
    const share = new TextDecoder().decode(f).indexOf("-> X25519 ") + 12;
    f[share] = f[share] === 0x41 ? 0x42 : 0x41;
    expect(() => ageDecrypt(f, FIXTURE_IDENTITY)).toThrow(AgeError);
  });

  it("a changed payload byte: bad-payload", () => {
    const f = fixtureFile();
    f[f.length - 5] ^= 1;
    expect(() => ageDecrypt(f, FIXTURE_IDENTITY)).toThrow(expect.objectContaining({ code: "bad-payload" }));
  });

  it("a truncated file", () => {
    const f = fixtureFile();
    expect(() => ageDecrypt(f.subarray(0, f.length - 10), FIXTURE_IDENTITY)).toThrow(AgeError);
    expect(() => ageDecrypt(f.subarray(0, 40), FIXTURE_IDENTITY)).toThrow(AgeError);
  });

  it("something that is not an age file", () => {
    expect(() => ageDecrypt(utf8("{\"format\":\"nido-memory\"}\n"), FIXTURE_IDENTITY)).toThrow(
      expect.objectContaining({ code: "bad-header" }),
    );
  });

  it("a malformed key", () => {
    expect(() => parseIdentity("AGE-SECRET-KEY-1NOPE")).toThrow(expect.objectContaining({ code: "bad-key" }));
    // One character changed breaks the bech32 checksum.
    const broken = FIXTURE_IDENTITY.slice(0, -1) + (FIXTURE_IDENTITY.endsWith("2") ? "3" : "2");
    expect(() => parseIdentity(broken)).toThrow(expect.objectContaining({ code: "bad-key" }));
    expect(() => parseRecipient(FIXTURE_IDENTITY)).toThrow(expect.objectContaining({ code: "bad-key" }));
    expect(findIdentity("no key here")).toBeNull();
  });
});

describe("age: round trip", () => {
  it.each([0, 1, 65535, 65536, 65537, 200_000])("%i bytes", (size) => {
    const pt = new Uint8Array(size).map((_, i) => (i * 31 + 7) & 255);
    const kp = generateAgeKeyPair();
    expect(identityToRecipient(kp.identity)).toBe(kp.recipient);
    const file = ageEncrypt(pt, kp.recipient);
    expect(Buffer.compare(Buffer.from(ageDecrypt(file, kp.identity)), Buffer.from(pt))).toBe(0);
  });

  it("each encryption is different (fresh file key and nonce)", () => {
    const kp = generateAgeKeyPair();
    const a = ageEncrypt(utf8("same"), kp.recipient);
    const b = ageEncrypt(utf8("same"), kp.recipient);
    expect(Buffer.compare(Buffer.from(a), Buffer.from(b))).not.toBe(0);
  });

  it("base64 is unpadded and strict", () => {
    for (const n of [0, 1, 2, 3, 31, 32, 33]) {
      const b = new Uint8Array(n).map((_, i) => i * 13);
      expect(b64Encode(b)).not.toContain("=");
      expect([...b64Decode(b64Encode(b))]).toEqual([...b]);
    }
    expect(() => b64Decode("QQ==")).toThrow(AgeError);
    expect(() => b64Decode("QR")).toThrow(AgeError); // non-canonical trailing bits
  });
});

describe.skipIf(!AGE_ON_PATH)("age: against the official binary", () => {
  it.each([0, 100, 65536, 150_000])("NIDO → age -d, age -r → NIDO (%i bytes)", (size) => {
    const dir = mkdtempSync(join(tmpdir(), "nido-age-"));
    try {
      const pt = new Uint8Array(size).map((_, i) => (i * 7 + 3) & 255);
      const ours = generateAgeKeyPair();
      writeFileSync(join(dir, "ours.txt"), ours.identity + "\n");
      writeFileSync(join(dir, "ours.age"), ageEncrypt(pt, ours.recipient));
      const opened = execFileSync("age", ["-d", "-i", join(dir, "ours.txt"), join(dir, "ours.age")]);
      expect(Buffer.compare(opened, Buffer.from(pt))).toBe(0);

      const keygen = execFileSync("age-keygen").toString();
      const theirs = findIdentity(keygen)!;
      const pub = /public key: (age1[a-z0-9]+)/.exec(keygen)![1];
      expect(identityToRecipient(theirs)).toBe(pub);
      writeFileSync(join(dir, "plain.bin"), pt);
      execFileSync("age", ["-r", pub, "-o", join(dir, "theirs.age"), join(dir, "plain.bin")]);
      const back = ageDecrypt(new Uint8Array(readFileSync(join(dir, "theirs.age"))), theirs);
      expect(Buffer.compare(Buffer.from(back), Buffer.from(pt))).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
