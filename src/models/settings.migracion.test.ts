/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * settings.migracion.test.ts — L-11 del lote de la casa
 * (#117, adopción BOAR 2.1.0): la cadena de migración
 * de `settings.json` nace dentro de `readSettings`, el
 * único sitio por el que pasa toda lectura, con las
 * tres guardas que BOAR pagó en su PR #127:
 *
 * 1. Migrar ANTES de la primera lectura servida.
 * 2. «Fresco» = nada almacenado, y solo eso.
 * 3. Con el fichero ilegible, la migración espera y
 *    no escribe nada.
 *
 * La forma es la de PC con los diseños que esta
 * partida hereda de su auditoría profunda (G-1 la foto
 * profunda, G-2 la escritura de vuelta que no rompe
 * la lectura, G-3 la escritura de vuelta re-validada
 * bajo la cola, G-4 el diagnóstico asentado una vez,
 * G-5 la declaración `restartEffectNoteKey` como
 * contrato): 7 casos de #117 (4R / 3V firmados) y 7
 * que cobran la herencia. Divergencia de inventario
 * contra PC, medida: `getModelRoleAssignments` es en
 * este árbol un resto retirado que devuelve {} (la
 * 0.1.111 retiró los roles), así que el paso fantasma
 * de G-1 muta `activeModelId`, el otro objeto anidado
 * que un accesor sirve de verdad.
 *
 * La cadena de producción nace con CERO pasos: esta
 * batería registra un paso de prueba solo en su
 * ámbito (reconoce la clave legada `idiomaLegado` y
 * la deja como `languageId`) y lo retira al salir.
 * Sin pasos o sin cambios, la lectura no escribe
 * nada: cero escrituras nuevas es invariante.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";

const fx = vi.hoisted(() => {
  const DOC = "file:///docs/";
  const files = new Map<string, string>();
  const knobs: {
    failNextMove: boolean;
    holdMove: Promise<void> | null;
    moveCalls: number;
  } = {
    failNextMove: false,
    holdMove: null,
    moveCalls: 0,
  };
  return {
    DOC,
    files,
    knobs,
    reset: () => {
      files.clear();
      knobs.failNextMove = false;
      knobs.holdMove = null;
      knobs.moveCalls = 0;
    },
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
  moveAsync: async ({ from, to }: { from: string; to: string }) => {
    fx.knobs.moveCalls++;
    const content = fx.files.get(from) ?? "";
    fx.files.delete(from);
    if (fx.knobs.failNextMove) {
      fx.knobs.failNextMove = false;
      throw new Error("el movimiento murió a mitad (sonda D4)");
    }
    if (fx.knobs.holdMove) {
      const hold = fx.knobs.holdMove;
      fx.knobs.holdMove = null;
      await hold;
    }
    fx.files.set(to, content);
  },
}));

import { SettingsVersionError } from "../security/formatVersion";
import { createMemorySecureBackend, setTestSecureBackend } from "../privacy/keyManager";
import * as settings from "./settings";

const SETTINGS_PATH = `${fx.DOC}settings.json`;

function writeRaw(content: string): void {
  fx.files.set(SETTINGS_PATH, content);
}

function fixture(name: string): string {
  return readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), "utf8");
}

/** El registro de la pieza; su ausencia es el rojo de nacimiento. */
function REG(): settings.SettingsMigrationStep[] {
  const reg = (settings as { SETTINGS_MIGRATIONS?: settings.SettingsMigrationStep[] })
    .SETTINGS_MIGRATIONS;
  if (!reg) {
    throw new Error(
      "ausencia de la pieza: SETTINGS_MIGRATIONS no existe en settings.ts (la cadena de migración de #117 no está construida)",
    );
  }
  return reg;
}

/** El paso de prueba: cuenta reconocimientos y aplicaciones. */
function testStep() {
  const step: settings.SettingsMigrationStep & {
    recognitions: number;
    applications: number;
  } = {
    id: "prueba-idioma-legado",
    restartEffectNoteKey: null,
    recognitions: 0,
    applications: 0,
    recognizes(parsed: Record<string, unknown>): boolean {
      this.recognitions++;
      return typeof parsed.idiomaLegado === "string";
    },
    apply(parsed: Record<string, unknown>): boolean {
      this.applications++;
      parsed.languageId = parsed.idiomaLegado;
      delete parsed.idiomaLegado;
      return true;
    },
  };
  return step;
}

let active: ReturnType<typeof testStep> | null = null;

/**
 * El paso fantasma de G-1: muta valores ANIDADOS (empuja
 * al array de herramientas apagadas y escribe en el
 * objeto del modelo activo) y después lanza. Si la foto
 * de restauración comparte lo anidado con el original,
 * su mutación sobrevive a la restauración y se sirve
 * (G-1a) o se persiste cuando otro paso toca (G-1b).
 */
function ghostStep() {
  const step: settings.SettingsMigrationStep & {
    applications: number;
  } = {
    id: "prueba-fantasma-g1",
    restartEffectNoteKey: null,
    applications: 0,
    recognizes(parsed: Record<string, unknown>): boolean {
      return Array.isArray(parsed.disabledTools);
    },
    apply(parsed: Record<string, unknown>): boolean {
      this.applications++;
      (parsed.disabledTools as string[]).push("herramientaFantasma");
      (parsed.activeModelId as Record<string, string>).llm = "fantasma";
      throw new Error("el paso fantasma lanza tras mutar lo anidado");
    },
  };
  return step;
}

function unregisterStep(step: settings.SettingsMigrationStep): void {
  const reg = REG();
  const i = reg.indexOf(step);
  if (i >= 0) reg.splice(i, 1);
}

beforeEach(() => {
  fx.reset();
  active = null;
});

afterEach(() => {
  const reg = (settings as { SETTINGS_MIGRATIONS?: settings.SettingsMigrationStep[] })
    .SETTINGS_MIGRATIONS;
  if (reg && active) {
    const i = reg.indexOf(active);
    if (i >= 0) reg.splice(i, 1);
  }
  active = null;
});

function registerStep() {
  active = testStep();
  REG().push(active);
  return active;
}

describe("#117 · la cadena de migración dentro de la lectura", () => {
  it("orden: el primer accesor que el proceso llama sirve ya el valor migrado", async () => {
    const step = registerStep();
    writeRaw(JSON.stringify({ activeModelId: {}, idiomaLegado: "pt" }));
    await expect(settings.getLanguageId()).resolves.toBe("pt");
    expect(step.applications).toBe(1);
    const raw = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
    expect(raw.idiomaLegado).toBeUndefined();
    expect(raw.languageId).toBe("pt");
  });

  it("una sola vez por cambio: dos lecturas seguidas corren el paso una vez y sirven lo mismo", async () => {
    const step = registerStep();
    writeRaw(JSON.stringify({ activeModelId: {}, idiomaLegado: "pt" }));
    const first = await settings.getLanguageId();
    const second = await settings.getLanguageId();
    expect(first).toBe("pt");
    expect(second).toBe(first);
    expect(step.applications).toBe(1);
  });

  it("fresco de verdad: sin fichero, no corre ningún paso y no se escribe ningún fichero", async () => {
    const step = registerStep();
    await settings.getLanguageId();
    expect(step.recognitions).toBe(0);
    expect(fx.files.has(SETTINGS_PATH)).toBe(false);
  });

  it("no fresco con fichero vacío de claves conocidas: la cadena sí corre (la señal es la existencia)", async () => {
    const step = registerStep();
    writeRaw("{}");
    await settings.getLanguageId();
    expect(step.recognitions).toBeGreaterThan(0);
    expect(step.applications).toBe(0);
    expect(fx.files.get(SETTINGS_PATH)).toBe("{}");
  });
});

describe("#117 · las guardas que ya vivían, cobradas contra la cadena", () => {
  it("ilegible espera: el fichero queda byte a byte igual tras la lectura y la degradación de hoy se sirve", async () => {
    registerStep();
    const corrupt = "{esto no es json";
    writeRaw(corrupt);
    await settings.getLanguageId();
    expect(fx.files.get(SETTINGS_PATH)).toBe(corrupt);
    expect(fx.files.has(`${fx.DOC}settings-recovered.json`)).toBe(true);
  });

  it("versión futura no se toca: la fixture v99 no se interpreta, la cadena no corre y el fichero queda igual (S16)", async () => {
    const step = registerStep();
    const v99 = fixture("settings.v99.json");
    writeRaw(v99);
    await settings.getLanguageId();
    expect(step.recognitions).toBe(0);
    expect(fx.files.get(SETTINGS_PATH)).toBe(v99);
    expect(fx.files.has(`${fx.DOC}settings-version.json`)).toBe(true);
  });

  it("pre-versionado como hoy: la fixture pre-l1 se acepta y se estampa en la próxima escritura, sin escritura nueva al leer", async () => {
    registerStep();
    const pre = fixture("settings.pre-l1.json");
    writeRaw(pre);
    await settings.getLanguageId();
    expect(fx.files.get(SETTINGS_PATH)).toBe(pre);
    await settings.setFontScale("large");
    const raw = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
    expect(raw.format_version).toBe(1);
  });
});

describe("#117 · la herencia de la auditoría profunda · G-1 la foto de restauración", () => {
  it("G-1a (lo servido): un paso que muta lo anidado y lanza no deja su mutación en lo que se sirve", async () => {
    const ghost = ghostStep();
    REG().push(ghost);
    try {
      writeRaw(
        JSON.stringify({
          activeModelId: { llm: "modelo-real" },
          disabledTools: ["realApagada"],
        }),
      );
      await expect(settings.getDisabledToolNames()).resolves.toEqual(["realApagada"]);
      await expect(settings.getActiveModelId("llm")).resolves.toBe("modelo-real");
      // El paso corrió en cada lectura (siempre lanza y nada
      // se asienta): su aislamiento no está en duda, solo su foto.
      expect(ghost.applications).toBe(2);
    } finally {
      unregisterStep(ghost);
    }
  });

  it("G-1b (lo persistido): la mutación anidada de un paso que lanza no llega al fichero cuando otro paso toca", async () => {
    const ghost = ghostStep();
    const flat = testStep();
    REG().push(ghost);
    REG().push(flat);
    try {
      writeRaw(
        JSON.stringify({
          activeModelId: { llm: "modelo-real" },
          disabledTools: ["realApagada"],
          idiomaLegado: "pt",
        }),
      );
      await expect(settings.getLanguageId()).resolves.toBe("pt");
      const raw = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
      expect(raw.languageId).toBe("pt");
      expect(raw.idiomaLegado).toBeUndefined();
      expect(raw.disabledTools).toEqual(["realApagada"]);
      expect(raw.activeModelId).toEqual({ llm: "modelo-real" });
    } finally {
      unregisterStep(ghost);
      unregisterStep(flat);
    }
  });
});

describe("#117 · la herencia · G-4 el diagnóstico y G-5 la letra como contrato", () => {
  /** Un paso que toca una clave plana y lanza: su fallo se reintenta en cada lectura. */
  function flatThrowStep() {
    const step: settings.SettingsMigrationStep & {
      applications: number;
    } = {
      id: "prueba-plano-que-lanza-g4",
      restartEffectNoteKey: null,
      applications: 0,
      recognizes(parsed: Record<string, unknown>): boolean {
        return typeof parsed.claveG4 === "string";
      },
      apply(parsed: Record<string, unknown>): boolean {
        this.applications++;
        parsed.languageId = "pt";
        throw new Error("el paso plano lanza tras tocar");
      },
    };
    return step;
  }

  it("G-4: el diagnóstico de un paso roto se asienta una vez, no una por lectura", async () => {
    const step = flatThrowStep();
    REG().push(step);
    try {
      writeRaw(JSON.stringify({ activeModelId: {}, claveG4: "x" }));
      const countFor = () =>
        settings.settingsMigrationDiagnostics().filter((e) => e.includes(step.id)).length;
      const before = countFor();
      await settings.getLanguageId();
      await settings.getLanguageId();
      await settings.getLanguageId();
      expect(step.applications).toBe(3);
      expect(countFor() - before).toBe(1);
    } finally {
      unregisterStep(step);
    }
  });

  it("G-5a: un paso sin declaración de efecto diferido no entra: ni se le consulta", async () => {
    const bare = {
      id: "prueba-sin-letra-g5",
      recognitions: 0,
      applications: 0,
      recognizes(parsed: Record<string, unknown>): boolean {
        this.recognitions++;
        return typeof parsed.claveG5 === "string";
      },
      apply(parsed: Record<string, unknown>): boolean {
        this.applications++;
        parsed.fontScale = "extra-large";
        return true;
      },
    };
    const step = bare as unknown as settings.SettingsMigrationStep;
    REG().push(step);
    try {
      writeRaw(JSON.stringify({ activeModelId: {}, claveG5: "x" }));
      await expect(settings.getFontScale()).resolves.toBe("standard");
      expect(bare.recognitions).toBe(0);
      expect(bare.applications).toBe(0);
      const entries = settings
        .settingsMigrationDiagnostics()
        .filter((e) => e.includes(bare.id));
      expect(entries).toEqual([
        `settings-migration ${bare.id}: sin declaración de efecto diferido; paso no admitido`,
      ]);
    } finally {
      unregisterStep(step);
    }
  });

  it("G-5b (censo de forma): todo paso del registro declara su efecto diferido", () => {
    registerStep();
    for (const step of REG()) {
      expect("restartEffectNoteKey" in step).toBe(true);
      expect(
        step.restartEffectNoteKey === null ||
          typeof step.restartEffectNoteKey === "string",
      ).toBe(true);
    }
  });
});

describe("#117 · la herencia · G-2 la escritura de vuelta no rompe la lectura", () => {
  it("G-2: si el movimiento de la escritura de vuelta muere, la lectura sirve lo migrado y la cadena re-corre en la siguiente", async () => {
    const step = registerStep();
    writeRaw(JSON.stringify({ activeModelId: {}, idiomaLegado: "pt" }));
    fx.knobs.failNextMove = true;
    await expect(settings.getLanguageId()).resolves.toBe("pt");
    expect(step.applications).toBe(1);
    const entries = settings
      .settingsMigrationDiagnostics()
      .filter((e) => e.includes("escritura de vuelta"));
    expect(entries).toEqual([
      "settings-migration: la escritura de vuelta falló; lo servido va migrado y la cadena re-correrá en la próxima lectura",
    ]);
    expect(fx.files.has(`${SETTINGS_PATH}.tmp`)).toBe(false);
    const legacy = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
    expect(legacy.idiomaLegado).toBe("pt");
    await expect(settings.getLanguageId()).resolves.toBe("pt");
    expect(step.applications).toBe(2);
    const migrated = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
    expect(migrated.languageId).toBe("pt");
    expect(migrated.idiomaLegado).toBeUndefined();
    expect(fx.files.has(`${SETTINGS_PATH}.tmp`)).toBe(false);
  });
});

describe("#117 · la herencia · G-3 la escritura de vuelta bajo la cola", () => {
  it("G-3: una mutación concurrente sobrevive a la escritura de vuelta de una lectura", async () => {
    const step = registerStep();
    writeRaw(JSON.stringify({ activeModelId: {}, idiomaLegado: "es" }));
    let releaseMove!: () => void;
    fx.knobs.holdMove = new Promise<void>((resolve) => {
      releaseMove = resolve;
    });
    const reading = settings.getLanguageId();
    for (let i = 0; i < 1000 && fx.knobs.moveCalls < 1; i++) {
      await new Promise((r) => setTimeout(r, 1));
    }
    expect(fx.knobs.moveCalls).toBeGreaterThanOrEqual(1);
    let mutDone = false;
    const mutating = settings.setFontScale("large").then(() => {
      mutDone = true;
    });
    for (let i = 0; i < 300 && !mutDone; i++) {
      await new Promise((r) => setTimeout(r, 1));
    }
    releaseMove();
    await mutating;
    await expect(reading).resolves.toBe("es");
    const raw = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
    expect(raw.languageId).toBe("es");
    expect(raw.idiomaLegado).toBeUndefined();
    expect(raw.fontScale).toBe("large");
    expect(step.applications).toBeGreaterThanOrEqual(1);
  });

  it("G-3 (la cola contada): guardar el prompt personalizado con una migración que toca no se espera a sí mismo", async () => {
    // Guarda de cierre de L-11: setCustomSystemPrompt lee
    // los ajustes dentro de la cola. Con la cola cruda, su
    // lectura veía profundidad cero y encargaba una
    // re-validación encolada tras su propia tarea: espera
    // circular el día que un paso real tocara (su rojo es
    // el tiempo agotado de este caso). Con el ayudante de
    // la cola, la profundidad es uno y la escritura de
    // vuelta va directa, como en PC.
    const step = registerStep();
    writeRaw(JSON.stringify({ activeModelId: {}, idiomaLegado: "pt" }));
    setTestSecureBackend(createMemorySecureBackend());
    try {
      await settings.setCustomSystemPrompt("prompt de prueba");
    } finally {
      setTestSecureBackend(null);
    }
    expect(step.applications).toBe(1);
    const raw = JSON.parse(fx.files.get(SETTINGS_PATH) ?? "null");
    expect(raw.languageId).toBe("pt");
    expect(raw.idiomaLegado).toBeUndefined();
  });
});
