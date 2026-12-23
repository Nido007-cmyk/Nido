/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * settings.fixture.test.ts — L2 HISTORICAL FIXTURE CORPUS + MIGRATION HARNESS
 * (settings.json).
 *
 * Longevity rule under test: "v1 data opens in current code; an unknown
 * major is never interpreted" (desde S16: se sirven los defaults
 * degradados, el fichero queda intacto y queda el marcador de versión
 * para que la pantalla lo explique; antes la lectura lanzaba
 * SettingsVersionError sin ninguna salida en la interfaz). The fixtures in __fixtures__/ are
 * byte-faithful artifacts: settings.v1.json was captured from the REAL
 * writer (writeSettings via setThemePref); negatives mutate ONLY the version
 * stamp. Each test seeds the mocked FS with the fixture FILE bytes and runs
 * the REAL read path — the fixture, not an in-memory imitation, is the
 * input under test.
 *
 * Encoded L1 semantics (do not "fix" here):
 * - v1 / pre-L1-no-field / v1+unknown-keys → ACCEPT (grandfathering of
 *   field-less files is the deliberate L1 deviation, documented not fixed).
 * - v2 / v99 / corrupt → S16: nunca se interpretan; degradados,
 *   fichero intacto y marcador settings-version.json.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const FIX = join(dirname(fileURLToPath(import.meta.url)), "__fixtures__");
const fixtureBytes = (name: string): string => readFileSync(join(FIX, name), "utf8");

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
  return {
    DOC,
    files,
    reset: () => files.clear(),
  };
});

vi.mock("expo-file-system/legacy", () => ({
  documentDirectory: fx.DOC,
  getInfoAsync: async (path: string) => ({ exists: fx.files.has(path) }),
  readAsStringAsync: async (path: string) => {
    const v = fx.files.get(path);
    if (v === undefined) throw new Error(`no existe: ${path}`);
    return v;
  },
  writeAsStringAsync: async (path: string, content: string) => {
    fx.files.set(path, content);
  },
  deleteAsync: async (path: string) => {
    fx.files.delete(path);
  },
}));

import { getThemePref, setThemePref } from "./settings";

const SETTINGS_PATH = `${fx.DOC}settings.json`;

/** Seed the mocked FS with the exact bytes of a committed fixture file. */
function seedFixture(name: string): void {
  fx.files.set(SETTINGS_PATH, fixtureBytes(name));
}

beforeEach(() => {
  fx.reset();
});

describe("settings.json fixture corpus — longevity contract", () => {
  it("v1 fixture opens with current code → ACCEPT", async () => {
    seedFixture("settings.v1.json");
    await expect(getThemePref()).resolves.toBe("daylight");
  });

  it("pre-L1 fixture (no format_version field) → ACCEPT as v1 (documented grandfathering)", async () => {
    // Deliberate L1 deviation: a field-less file is accepted as v1 and
    // stamped on next write — literal fail-closed would brick every
    // existing install on update with no recovery path.
    seedFixture("settings.pre-l1.json");
    await expect(getThemePref()).resolves.toBe("daylight");
    await setThemePref("nightgarden");
    expect(JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null")).toMatchObject({
      format_version: 1,
    });
  });

  it("v1 fixture with unknown extra keys → ACCEPT (forward tolerance preserved)", async () => {
    seedFixture("settings.unknown-keys.v1.json");
    await expect(getThemePref()).resolves.toBe("daylight");
  });

  it("v99 fixture → S16: no se interpreta ni se toca; degradados y marcador de versión", async () => {
    seedFixture("settings.v99.json");
    const theme = await getThemePref();
    expect(typeof theme).toBe("string");
    expect(fx.files.get(SETTINGS_PATH)).toBe(fixtureBytes("settings.v99.json"));
    expect(fx.files.has(`${fx.DOC}settings-version.json`)).toBe(true);
  });

  it("v2 fixture (newer than this reader) → S16: la misma forma", async () => {
    seedFixture("settings.v2.json");
    const theme = await getThemePref();
    expect(typeof theme).toBe("string");
    expect(fx.files.get(SETTINGS_PATH)).toBe(fixtureBytes("settings.v2.json"));
    expect(fx.files.has(`${fx.DOC}settings-version.json`)).toBe(true);
  });

  it("corrupt version value → S16: la misma forma", async () => {
    seedFixture("settings.corrupt-version.json");
    const theme = await getThemePref();
    expect(typeof theme).toBe("string");
    expect(fx.files.get(SETTINGS_PATH)).toBe(fixtureBytes("settings.corrupt-version.json"));
    expect(fx.files.has(`${fx.DOC}settings-version.json`)).toBe(true);
  });
});
