/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Auditoría 0.1.138, H-01 — contra el motor SQLCipher REAL.
 *
 * La 0.1.138 escribía ceros sobre la principal en claro y la borraba ANTES
 * del rename que trae la cifrada. La auditoría lo probó: si el proceso
 * moría entre los ceros y el rename, el siguiente arranque encontraba una
 * principal ilegible y se paraba en RECOVERY_REQUIRED, con el temporal
 * cifrado y verificado, con todas las filas, al lado.
 *
 * Esta batería mata el proceso (todas las operaciones siguientes fallan)
 * en cada punto de la sustitución y cobra lo mismo en todos: el siguiente
 * arranque abre la base cifrada con todas sus filas, sin intervención.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterAll, describe, expect, it } from "vitest";
import {
  ensureEncryptedDatabase,
  migratePlaintextToEncrypted,
  type ScrubHold,
  type SecureDbDriver,
} from "./secureDatabase";
import { makeRealSqlcipherDriver, sqlcipherEngineAvailable } from "./testing/realSqlcipherDriver";
import { cleanupFreshDirs, freshDir } from "./testing/b01Utils";

const DB = "nido_memory.db";
const DEK = "aa".repeat(32);
const ROWS = 50;

const ENGINE_OK = await sqlcipherEngineAvailable();
if (!ENGINE_OK && process.env.CI) {
  throw new Error("H-01: python3/sqlcipher3 no disponible bajo CI — la cobertura real no puede saltarse.");
}
const describeEngine = ENGINE_OK ? describe : describe.skip;

class ProcessDied extends Error {}

type DeathPoint =
  | "tras-abrir-la-principal"
  | "tras-el-rename"
  | "tras-los-ceros-de-los-sidecars"
  | "durante-los-ceros-de-la-principal"
  | "tras-los-ceros-de-la-principal";

function makePlain(file: string): void {
  const s = new DatabaseSync(file);
  s.exec("PRAGMA journal_mode = WAL");
  s.exec("CREATE TABLE datos (id INTEGER PRIMARY KEY, txt TEXT NOT NULL)");
  const st = s.prepare("INSERT INTO datos (id, txt) VALUES (?, ?)");
  for (let i = 1; i <= ROWS; i++) st.run(i, `fila ${i} del usuario`);
  s.close();
}

/** Un driver que «muere» en el punto pedido: desde ahí, toda operación lanza. */
function dyingDriver(real: SecureDbDriver, main: string, at: DeathPoint): SecureDbDriver {
  let dead = false;
  let sidecarScrubs = 0;
  const g = <T>(f: () => Promise<T>): Promise<T> => (dead ? Promise.reject(new ProcessDied("muerto")) : f());
  return {
    ...real,
    exists: (p) => g(() => real.exists(p)),
    remove: (p) => g(() => real.remove(p)),
    writeFile: (p, c) => g(() => real.writeFile(p, c)),
    openDb: (p) => g(() => real.openDb(p)),
    rename: async (a, b) => {
      await g(() => real.rename(a, b));
      if (at === "tras-el-rename") dead = true;
    },
    scrubWithZeros: async (p) => {
      await g(() => real.scrubWithZeros!(p));
      // La 0.1.138 pasaba los ceros sobre la principal POR SU NOMBRE, antes
      // del rename: morir justo aquí es la ventana que probó la auditoría.
      if (p === main) {
        if (at === "tras-los-ceros-de-la-principal") dead = true;
        return;
      }
      sidecarScrubs++;
      if (at === "tras-los-ceros-de-los-sidecars" && sidecarScrubs >= 1) dead = true;
    },
    holdForScrub: async (p) => {
      const hold = await g(() => real.holdForScrub!(p));
      if (at === "tras-abrir-la-principal") {
        dead = true;
        // El proceso muere: el sistema cierra el descriptor por su cuenta.
        await hold?.release();
        return hold;
      }
      if (hold && at === "tras-los-ceros-de-la-principal") {
        return {
          zeroAndRelease: async () => {
            await hold.zeroAndRelease();
            dead = true;
          },
          release: () => hold.release(),
        };
      }
      if (!hold || at !== "durante-los-ceros-de-la-principal") return hold;
      const wrapped: ScrubHold = {
        zeroAndRelease: async () => {
          dead = true;
          await hold.release();
          throw new ProcessDied("muerto a mitad de los ceros");
        },
        release: () => hold.release(),
      };
      return wrapped;
    },
  };
}

afterAll(() => cleanupFreshDirs());

describeEngine("H-01 · una muerte en cualquier punto de la sustitución no deja la base sin abrir (motor real)", () => {
  for (const at of [
    "tras-abrir-la-principal",
    "tras-el-rename",
    "tras-los-ceros-de-los-sidecars",
    "durante-los-ceros-de-la-principal",
    "tras-los-ceros-de-la-principal",
  ] as const) {
    it(`muerte ${at}: el siguiente arranque abre la cifrada con todas las filas`, async () => {
      const dir = freshDir(`h01-${at}`);
      const real = makeRealSqlcipherDriver(dir);
      const main = path.join(dir, DB);
      makePlain(main);

      // La migración puede acabar con éxito (la muerte cae en un paso de
      // mejor esfuerzo) o lanzar; lo que se cobra es el arranque siguiente.
      await migratePlaintextToEncrypted(DB, DEK, dyingDriver(real, main, at)).catch((e) => {
        if (!(e instanceof ProcessDied)) throw e;
      });

      const h = await ensureEncryptedDatabase(DB, `h01(${at})`, { driver: real, dekHex: DEK });
      try {
        const n = await h.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM datos");
        expect(n?.n).toBe(ROWS);
      } finally {
        await h.closeAsync();
      }
      // Lo que queda en el nombre de la principal ya no es SQLite en claro.
      expect(fs.readFileSync(main).subarray(0, 15).toString("latin1")).not.toBe("SQLite format 3");
    }, 120_000);
  }

  it("sin muerte: el inodo viejo de la principal queda a ceros (visto por un enlace duro)", async () => {
    const dir = freshDir("h01-enlace");
    const real = makeRealSqlcipherDriver(dir);
    const main = path.join(dir, DB);
    makePlain(main);
    // Se consolida el WAL para que la principal lleve los datos en claro.
    const s = new DatabaseSync(main);
    s.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    s.close();
    expect(fs.readFileSync(main).includes(Buffer.from("fila 7 del usuario"))).toBe(true);
    fs.linkSync(main, `${main}.enlace`);

    await migratePlaintextToEncrypted(DB, DEK, real);

    const old = fs.readFileSync(`${main}.enlace`);
    expect(old.length).toBeGreaterThan(0);
    expect(old.every((b) => b === 0)).toBe(true);
    fs.rmSync(`${main}.enlace`);
  }, 120_000);
});
