/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Cierra sin tumbar a quien llama. Con una consulta a medias SQLite se niega a
 * cerrar: el fallo no para lo que venga después, pero queda en el registro.
 */
export async function closeOrWarn(db: { closeAsync(): Promise<void> }, what: string): Promise<void> {
  try {
    await db.closeAsync();
  } catch (e) {
    console.warn(`[sqlite] ${what} no se cerró:`, e instanceof Error ? e.message : String(e));
  }
}

/**
 * SN-3 (auditoría 2026-12-23): una base que no se dejó cerrar. Rotar la
 * clave y restaurar un respaldo no pueden seguir con la conexión viva:
 * recifrar o sustituir el fichero debajo de ella mezcla claves en el WAL o
 * pierde lo que aún vivía en él. Con este error abortan sin tocar nada.
 */
export class DbCloseError extends Error {
  constructor(what: string, cause?: unknown) {
    super(`${what} no se pudo cerrar: ${cause instanceof Error ? cause.message : String(cause ?? "sigue en uso")}`);
    this.name = "DbCloseError";
  }
}

/**
 * SN-3: el trabajo que tiene la conexión en la mano. Las barreras de
 * rotación y restauración solo frenan a quien llega después; quien ya pasó
 * por ellas y está a mitad de una transacción sigue usando la conexión. El
 * cierre estricto espera a que termine (drenar) antes de cerrar.
 */
export interface InFlight {
  run<T>(fn: () => Promise<T>): Promise<T>;
  /** true si todo lo que estaba en curso terminó antes del plazo. */
  drain(timeoutMs: number): Promise<boolean>;
  size(): number;
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function createInFlight(): InFlight {
  const live = new Set<Promise<unknown>>();
  return {
    async run<T>(fn: () => Promise<T>): Promise<T> {
      const p = fn();
      live.add(p);
      try {
        return await p;
      } finally {
        live.delete(p);
      }
    },
    async drain(timeoutMs: number): Promise<boolean> {
      const deadline = Date.now() + timeoutMs;
      while (live.size > 0) {
        const left = deadline - Date.now();
        if (left <= 0) return false;
        let timer: ReturnType<typeof setTimeout> | undefined;
        await Promise.race([
          Promise.allSettled([...live]),
          new Promise<void>((r) => {
            timer = setTimeout(r, left);
          }),
        ]);
        if (timer !== undefined) clearTimeout(timer);
      }
      return true;
    },
    size: () => live.size,
  };
}

export interface StrictCloseOptions {
  /** Cuánto se espera a que termine el trabajo en curso (por defecto 10 s). */
  drainMs?: number;
  /** Intentos de cierre (por defecto 5): una lectura suelta en vuelo termina enseguida. */
  attempts?: number;
  /** Pausa entre intentos (por defecto 200 ms). */
  retryMs?: number;
}

/**
 * SN-3: cierre estricto. No vuelve a encender
 * finalizeUnusedStatementsBeforeClosing (de678793: finalizar a la fuerza
 * las consultas internas de FTS5 liberaba la misma memoria dos veces y
 * mataba la app dentro de sqlite3_close). En su lugar espera a quien tiene
 * la conexión, reintenta el cierre unas veces y, si SQLite sigue
 * negándose, lanza DbCloseError para que quien llama aborte.
 */
export async function closeOrThrow(
  db: { closeAsync(): Promise<void> },
  what: string,
  inFlight?: InFlight,
  opts: StrictCloseOptions = {},
): Promise<void> {
  const { drainMs = 10_000, attempts = 5, retryMs = 200 } = opts;
  let last: unknown;
  for (let i = 0; i < Math.max(1, attempts); i++) {
    if (inFlight && !(await inFlight.drain(drainMs))) {
      throw new DbCloseError(what, new Error("sigue en uso por una operación que no terminó a tiempo"));
    }
    try {
      await db.closeAsync();
      return;
    } catch (e) {
      last = e;
      console.warn(`[sqlite] ${what} no se cerró (intento ${i + 1}):`, e instanceof Error ? e.message : String(e));
      if (i + 1 < attempts) await sleep(retryMs);
    }
  }
  throw new DbCloseError(what, last);
}
