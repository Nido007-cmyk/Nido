/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import { isAwayFromBottom } from "../ChatScreen.pure";

/**
 * Por dónde se lee el chat.
 *
 * Lo recién preguntado se lee desde el principio: la pregunta arriba y la respuesta
 * debajo. Tres modos:
 *  - «question»: la última pregunta va arriba, y al crecer la respuesta sigue ahí.
 *  - «end»: a la vista, lo último.
 *  - «free»: la persona lee por su cuenta y nada se mueve solo.
 *
 * Mandar un salto no es haber saltado. En Android las órdenes a la lista se cumplen
 * antes de montar lo que acaba de crecer (MountItemDispatcher.kt): un salto a la
 * respuesta que llega se recorta al final de lo de antes, y la guía recién pedida se
 * quedaba debajo, fuera de la vista (tablet emulada, 2026-12-23). Por eso cada salto
 * se comprueba con lo que la lista dice después, y se repite hasta verla en su sitio:
 * al preguntar, al abrir una conversación y al volver al chat donde se dejó.
 *
 * Mientras se comprueba (`settling`), los avisos de desplazamiento no deciden nada.
 * Después, quien la mueve es la persona, con el dedo o con TalkBack.
 */
export type ChatScrollMode = "question" | "end" | "free";

/** La lista, con sus tres movimientos. */
export interface ChatList {
  /** Pone la fila `index` arriba. Falso si esa fila todavía no está medida. */
  toRow(index: number): boolean;
  toEnd(animated: boolean): void;
  toOffset(y: number): void;
}

export interface ChatScrollDeps {
  list: ChatList;
  /** Con el chat vacío está el inicio, y el inicio no se mueve. */
  empty(): boolean;
  /** La última pregunta de la conversación. */
  lastQuestion(): { id: string; index: number } | null;
  /** Ejecuta algo dentro de `ms`; devuelve cómo cancelarlo. */
  wait(ms: number, run: () => void): () => void;
}

/** Entre una comprobación y la siguiente de que la lista está en su sitio. */
export const SETTLE_MS = 120;
/** En su sitio y sin cambios estas comprobaciones seguidas, y ya no se insiste. */
const SURE = 2;
/** Sin saber si llegó, se insiste hasta que nada cambie en tantas seguidas: unos tres segundos. */
export const SETTLE_TRIES = 25;
/** Dos medidas que solo se separan en esto son la misma, redondeada. */
const SAME = 2;

export class ChatScroll {
  mode: ChatScrollMode = "end";
  /** El final queda lejos: hay más por debajo. */
  away = false;
  private offset = 0;
  private viewport = 0;
  /** El alto de lo que hay dentro, el último que se anunció. */
  private content = 0;
  private settling = false;
  /** Al volver al chat, el sitio donde se estaba leyendo. */
  private place: number | null = null;
  /** La pregunta que ya estaba al preguntar otra: hasta que llegue la nueva no se salta. */
  private previous: string | null = null;
  /** La lista se acaba de montar: está arriba del todo, no donde se leía. */
  private fresh = false;
  /** El salto a la pregunta se pudo mandar… */
  private reached = false;
  /** …y la lista dijo después que se movió sin toparse con el final. */
  private landed = false;
  /** Comprobaciones seguidas sin que nada cambie. */
  private calm = 0;
  /** La lista se movió desde la última comprobación. */
  private stirred = false;
  private cancelCheck: (() => void) | null = null;

  constructor(private readonly deps: ChatScrollDeps) {}

  /** Se acaba de preguntar algo, desde donde sea. */
  asked(): void {
    this.previous = this.deps.lastQuestion()?.id ?? null;
    const justMounted = this.fresh && this.settling;
    this.settleIn("question");
    this.fresh = justMounted;
    this.settleSoon();
  }

  /** Se abre una conversación guardada: por el final. */
  opened(): void {
    this.settleIn("end");
  }

  /** El botón de ir al final. */
  goToEnd(): void {
    this.hold();
    this.mode = "end";
    this.away = false;
    this.deps.list.toEnd(true);
  }

  /** Nada se mueve solo: la persona lee por su cuenta, o llegan mensajes anteriores por arriba. */
  hold(): void {
    this.stop();
    this.mode = "free";
  }

  /** La persona pone el dedo en la lista. */
  grabbed(): void {
    if (this.settling || this.cancelCheck || this.mode === "question") this.hold();
  }

  /** La lista se monta otra vez, al volver de otra pestaña: en su sitio, o donde se dejó. */
  mounted(): void {
    const left = this.offset;
    this.offset = 0;
    if (this.mode === "free" && left <= 0) return;
    this.settleIn(this.mode);
    if (this.mode === "free") this.place = left;
    this.fresh = true;
  }

  /** Cambió el alto de lo que hay dentro: una pregunta, una respuesta que crece, una tarjeta que se abre. */
  grew(contentHeight: number, animated: boolean): void {
    this.content = contentHeight;
    this.calm = 0;
    if (this.deps.empty()) return this.home();
    this.away = isAwayFromBottom(this.below());
    this.pull(animated && !this.settling);
    this.settleSoon();
  }

  /** Cambió el alto de la lista. Con el teclado abierto se está escribiendo, y a la vista queda el final. */
  resized(height: number, typing: boolean): void {
    this.viewport = height;
    if (this.deps.empty() || this.place !== null || this.mode === "free") return;
    if (typing) this.deps.list.toEnd(false);
    else this.pull(false);
    if (this.settling) this.settleSoon();
  }

  /** La lista se movió: dónde está, lo que queda por debajo y el alto de lo que hay dentro en ese momento. */
  moved(offset: number, below: number, contentHeight: number): void {
    const still = offset === this.offset;
    const up = offset < this.offset;
    // Un aviso puede traer un alto que no es el anunciado: lo que hay cambió, no se movió nadie.
    const known = Math.abs(contentHeight - this.content) <= SAME;
    this.offset = offset;
    this.away = isAwayFromBottom(below);
    if (!still) {
      this.calm = 0;
      this.stirred = true;
      this.landed = this.reached && below > SAME;
    }
    // Con una comprobación pendiente, el movimiento es nuestro: ella decide.
    if (this.settling || this.cancelCheck) return this.settleSoon();
    if (still || !known) return;
    if (this.mode === "question") {
      if (this.away) this.hold();
    } else if (this.mode === "end") {
      // Bajar hacia el final no es alejarse de él.
      if (this.away && up) this.mode = "free";
    } else if (!this.away) this.mode = "end";
  }

  dispose(): void {
    this.stop();
  }

  /** Lo que queda por debajo de lo que se ve. */
  private below(): number {
    return this.content - this.viewport - this.offset;
  }

  /** Chat nuevo: el inicio no tiene un final al que ir, ni sitio al que volver. */
  private home(): void {
    this.offset = 0;
    this.away = false;
    if (this.mode !== "free") return;
    this.stop();
    this.mode = "end";
  }

  private settleIn(mode: ChatScrollMode): void {
    this.stop();
    this.mode = mode;
    this.settling = true;
    this.reached = false;
    this.landed = false;
    this.stirred = false;
    this.calm = 0;
  }

  /** La pregunta nueva ya está en la lista. */
  private arrived(): { id: string; index: number } | null {
    const q = this.deps.lastQuestion();
    return q && q.id !== this.previous ? q : null;
  }

  /** A dónde va la lista ahora, o nada si la lleva la persona. */
  private target(): { row: number } | "place" | "end" | null {
    if (this.place !== null) return "place";
    if (this.mode === "end") return "end";
    if (this.mode === "free") return null;
    const q = this.arrived();
    if (q) return { row: q.index };
    // Saltar a la pregunta de antes sería enseñar otra cosa. Recién montada, la lista
    // está en el primer mensaje: mientras llega la nueva, mejor el final.
    return this.fresh ? "end" : null;
  }

  private pull(animated: boolean): void {
    const { list } = this.deps;
    const to = this.target();
    if (to === null) return;
    if (to === "end") return list.toEnd(animated);
    // Lo que hay puede no llegar todavía tan abajo: la lista se para donde puede, y se insiste.
    if (to === "place") return list.toOffset(this.place!);
    this.fresh = false;
    this.reached = list.toRow(to.row);
    // La primera fila ya está arriba si no se ha bajado: no hay salto que comprobar.
    if (this.reached && to.row === 0 && this.offset <= SAME) this.landed = true;
    // Sin medir no se puede saltar a ella: yendo al final, la lista la monta.
    if (!this.reached) list.toEnd(false);
  }

  /** En su sitio, por lo que dijo la lista. */
  private there(): boolean {
    const to = this.target();
    if (to === "place") return Math.abs(this.offset - this.place!) <= SAME;
    if (to === "end") return this.below() <= SAME;
    return this.reached && this.landed;
  }

  private settleSoon(): void {
    if (this.cancelCheck || this.target() === null) return;
    this.cancelCheck = this.deps.wait(SETTLE_MS, () => {
      this.cancelCheck = null;
      const to = this.target();
      if (to === null || this.deps.empty()) return;
      this.calm++;
      if (this.calm >= (this.there() ? SURE : SETTLE_TRIES)) return this.settled();
      // Yendo al final puede ir con su animación: no se corta.
      if (to !== "end" || !this.stirred) this.pull(false);
      this.stirred = false;
      this.settleSoon();
    });
  }

  private settled(): void {
    this.settling = false;
    this.place = null;
    // La respuesta ya no cabe debajo de su pregunta: a partir de aquí se baja leyendo.
    if (this.mode === "question" && this.arrived() && this.away) this.hold();
  }

  private stop(): void {
    this.settling = false;
    this.place = null;
    this.fresh = false;
    this.cancelCheck?.();
    this.cancelCheck = null;
  }
}
