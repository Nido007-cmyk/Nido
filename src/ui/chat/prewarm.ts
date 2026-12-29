/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO se prepara mientras se le escribe.
 *
 * Hasta la 0.1.160 todo empezaba al tocar «enviar»: cargar el modelo (se
 * descarga a los tres minutos sin uso), leer sus instrucciones y releer la
 * conversación. En la Tab A9+ eso es casi toda la espera hasta la primera
 * palabra. Nada de eso depende de cómo acabe la frase, así que se hace mientras
 * la persona escribe, y al enviar solo queda leer la pregunta.
 *
 * Reglas:
 *  - Lo que se pide nunca espera por esto. Al enviar se deja (`drop`) y quien
 *    necesita el motor aguarda como mucho el trozo en curso (`free`).
 *  - No se prepara lo que no va a usar el modelo: una emergencia, una pregunta
 *    de salud, una orden («recuérdame…») o un «hola» se contestan sin él.
 *  - Ni con el teléfono apurado: batería baja, ahorro de batería o caliente.
 *  - Es trabajo adelantado, no de más: lo que se lee aquí habría que leerlo al
 *    enviar. Solo se pierde si al final no se envía nada.
 *  - Si algo falla, calla: el envío lo hará como siempre y dirá su error.
 */

/** Pausa al teclear antes de mirar qué se escribió. */
export const PREWARM_PAUSE_MS = 350;
/** Con menos, todavía no se sabe si será un «hola» o una pregunta. */
export const PREWARM_MIN_CHARS = 10;

export interface PrewarmDeps {
  /** ¿Se puede ahora? Pantalla lista y a la vista, nada generándose, teléfono desahogado. */
  allowed: () => boolean;
  /** ¿Esto acabará en el modelo? */
  worth: (draft: string) => boolean;
  /** Trae el modelo que contestará. false: no cupo o falló. */
  load: (draft: string) => Promise<boolean>;
  /** Lee lo que irá delante de la pregunta, hasta que la señal lo corte. */
  read: (draft: string, signal: AbortSignal) => Promise<unknown>;
}

export class Prewarm {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private job: { cut: AbortController; reading: Promise<unknown> | null } | null = null;
  /** Lo ya preparado: la misma conversación con otra letra más no se prepara otra vez. */
  private readyFor: string | null = null;

  constructor(private readonly deps: PrewarmDeps) {}

  /**
   * La caja cambió. `key`: lo que decide lo que se lee (conversación, modelo,
   * forma del turno); mientras no cambie, no hay nada nuevo que preparar.
   */
  typing(draft: string, key: (draft: string) => string): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (draft.trim().length < PREWARM_MIN_CHARS) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      if (this.job || !this.deps.allowed()) return;
      const k = key(draft);
      // Lo último, porque lee la frase entera: con todo ya listo no se vuelve a mirar en cada pausa.
      if (k === this.readyFor || !this.deps.worth(draft)) return;
      void this.prepare(draft, k);
    }, PREWARM_PAUSE_MS);
  }

  private async prepare(draft: string, key: string): Promise<void> {
    const job = { cut: new AbortController(), reading: null as Promise<unknown> | null };
    this.job = job;
    try {
      if (!(await this.deps.load(draft)) || job.cut.signal.aborted || !this.deps.allowed()) return;
      job.reading = this.deps.read(draft, job.cut.signal);
      if ((await job.reading) === "done" && !job.cut.signal.aborted) this.readyFor = key;
    } catch {
      // silencio-justificado: adelantar es optativo; el envío hace lo mismo y enseña su error
    } finally {
      if (this.job === job) this.job = null;
    }
  }

  /** Que lo deje, sin esperar. Lo preparado se gasta con el envío. */
  drop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.readyFor = null;
    this.job?.cut.abort();
  }

  /** Lo preparado ya no vale (se descargó el modelo, cambió la conversación). */
  forget(): void {
    this.readyFor = null;
  }

  /** Hasta que suelte el motor. No espera a una carga: el turno la aprovecha. */
  async free(): Promise<void> {
    this.job?.cut.abort();
    await this.job?.reading?.catch(() => {}); // silencio-justificado: solo se espera a que suelte el motor; el fallo lo trata prepare()
  }
}
