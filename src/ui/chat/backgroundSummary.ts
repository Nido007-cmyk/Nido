/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El resumen de lo antiguo de la conversación, por detrás y con el mismo modelo que
 * contesta (services/summarize.ts).
 *
 * Lo que la persona pide nunca espera por él. Hasta la 0.1.157, desde la séptima
 * pregunta de un chat, el envío siguiente aguardaba a que el resumen terminara todos
 * sus trozos: una guía de primeros auxilios, que ni usa el modelo, se quedaba escrita
 * en la caja más de un minuto (tablet emulada, 2026-12-23). Ahora se le dice que lo
 * deje (`drop`) y el turno sigue; solo espera quien va a usar el modelo o el buscador
 * por significado, justo antes de usarlo (`free`): en nativo no van dos cosas a la vez
 * (inference/nativeGate.ts). Y casi nunca hay qué esperar, porque el resumen no empieza
 * hasta que pasa un rato sin preguntas.
 *
 * Y cada mensaje se resume una vez: el resumen recuerda hasta dónde llega
 * (`pending`, `keep`). Antes se rehacía entero, desde el primer mensaje, después de
 * cada respuesta.
 */

/** Un rato sin preguntas, y entonces se resume: quien acaba de leer una respuesta suele seguir. */
export const QUIET_MS = 15_000;
/** Mientras no suelta el modelo, se le vuelve a pedir: una orden de parar antes de que empiece no hace nada. */
const ASK_AGAIN_MS = 250;

interface Job {
  alive: boolean;
  /** Corta la espera de antes de empezar. */
  wake: () => void;
  done: Promise<void>;
}

/** Un plazo que se puede cortar. */
function pause(ms: number): { over: Promise<void>; cut: () => void } {
  let cut = () => {};
  const over = new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    cut = () => {
      clearTimeout(timer);
      resolve();
    };
  });
  return { over, cut };
}

export class BackgroundSummary {
  private current: Job | null = null;
  private running = false;
  /** Hasta qué mensaje llega el resumen, y de qué conversación. */
  private covered: { conversation: string; id: string } | null = null;

  /**
   * `canStart`: con la app fuera de la vista o el modelo ya descargado no se empieza;
   * lo que falte queda para la próxima.
   */
  constructor(
    private readonly stopModel: () => Promise<void>,
    private readonly canStart: () => boolean = () => true,
  ) {}

  /** Para dentro de un rato; si queda otro a medias, después de que suelte el modelo. */
  start(work: (alive: () => boolean) => Promise<void>): void {
    this.drop();
    const quiet = pause(QUIET_MS);
    const job: Job = { alive: true, wake: quiet.cut, done: Promise.resolve() };
    job.done = Promise.all([this.current?.done, quiet.over])
      .then(async () => {
        if (!job.alive || !this.canStart()) return;
        this.running = true;
        await work(() => job.alive).finally(() => (this.running = false));
      })
      .catch((e: unknown) => console.warn("[chat] resumen en segundo plano:", e instanceof Error ? e.message : String(e)))
      .finally(() => {
        if (this.current === job) this.current = null;
      });
    this.current = job;
  }

  /** ¿Está usando el modelo ahora mismo? */
  get working(): boolean {
    return this.running;
  }

  /** Que lo deje, sin esperar a que lo haga. */
  drop(): void {
    if (!this.current) return;
    this.current.alive = false;
    this.current.wake();
    this.stopModel().catch(() => {}); // silencio-justificado: a quien espera no le basta con pedirlo una vez (free)
  }

  /** Hasta que el modelo queda libre. */
  async free(): Promise<void> {
    for (let job = this.current; job; job = this.current) {
      this.drop();
      const again = pause(ASK_AGAIN_MS);
      await Promise.race([job.done, again.over]);
      again.cut();
    }
  }

  /** De los mensajes antiguos, los que el resumen todavía no recoge. */
  pending<M extends { id: string }>(conversation: string, older: readonly M[]): readonly M[] {
    if (this.covered?.conversation !== conversation) return older;
    const last = this.covered.id;
    return older.slice(older.findIndex((m) => m.id === last) + 1);
  }

  /** El resumen guardado llega hasta ese mensaje. */
  keep(conversation: string, id: string): void {
    this.covered = { conversation, id };
  }
}
