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
 * debajo. Antes, si seguir o no lo decidía cada aviso de desplazamiento, y uno
 * atrasado (el de un salto nuestro, que llegaba con la respuesta ya puesta) parecía
 * de alguien que se había alejado. La guía recién pedida en Emergencia se quedaba
 * debajo, fuera de la vista, con el final de la anterior en pantalla (tablet
 * emulada, 2026-12-23).
 *
 * Tres modos:
 *  - «question»: la última pregunta va arriba, y al crecer la respuesta sigue ahí.
 *  - «end»: a la vista, lo último.
 *  - «free»: la persona lee por su cuenta y nada se mueve solo.
 *
 * Al preguntar, al abrir una conversación y al volver al chat, la lista se está
 * asentando (`settling`): los avisos de desplazamiento no deciden nada y se insiste
 * hasta verla quieta en su sitio dos veces seguidas. Después, quien la mueve es la
 * persona, con el dedo o con TalkBack.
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

/** Entre una comprobación y la siguiente de que la lista se quedó en su sitio. */
export const SETTLE_MS = 120;
/** Comprobaciones seguidas, como mucho: unos tres segundos. */
export const SETTLE_TRIES = 25;
/** Al volver al chat, lo que se intenta dejarlo donde estaba. */
export const RESTORE_MS = 900;
/** Dos altos que solo se separan en esto son el mismo, redondeado. */
const SAME_HEIGHT = 2;

export class ChatScroll {
  mode: ChatScrollMode = "end";
  private settling = false;
  private offset = 0;
  /** El final queda lejos: hay más por debajo. */
  away = false;
  private viewport = 0;
  /** El alto de lo que hay dentro, el último que se supo. */
  private content = 0;
  /** La pregunta que ya estaba al preguntar otra: hasta que llegue la nueva no se salta. */
  private previous: string | null = null;
  private reached = false;
  private seenAt: number | null = null;
  private tries = 0;
  private cancelCheck: (() => void) | null = null;
  private restoring: number | null = null;
  private cancelRestore: (() => void) | null = null;

  constructor(private readonly deps: ChatScrollDeps) {}

  /** Se acaba de preguntar algo, desde donde sea. */
  asked(): void {
    this.previous = this.deps.lastQuestion()?.id ?? null;
    this.settleIn("question");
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
    this.stopSettling();
    this.stopRestoring();
    this.mode = "free";
  }

  /** La persona pone el dedo en la lista. */
  grabbed(): void {
    this.stopRestoring();
    if (this.settling || this.mode === "question") this.hold();
  }

  /** La lista se monta otra vez, al volver de otra pestaña: en su sitio, o donde se dejó. */
  mounted(): void {
    if (this.mode !== "free") return this.settleIn(this.mode);
    if (this.offset <= 0) return;
    this.restoring = this.offset;
    this.cancelRestore?.();
    this.cancelRestore = this.deps.wait(RESTORE_MS, () => this.stopRestoring());
  }

  /** Cambió el alto de lo que hay dentro: una pregunta, una respuesta que crece, una tarjeta que se abre. */
  grew(contentHeight: number, animated: boolean): void {
    this.content = contentHeight;
    if (this.deps.empty()) return this.home();
    if (this.restoring !== null) {
      const most = Math.max(0, contentHeight - this.viewport);
      this.deps.list.toOffset(Math.min(this.restoring, most));
      if (most >= this.restoring) this.stopRestoring();
      return;
    }
    this.away = isAwayFromBottom(contentHeight - this.viewport - this.offset);
    this.pull(animated && !this.settling);
    // Si la pregunta ya estaba arriba, el salto no mueve nada y no llega aviso: se mira aquí.
    if (this.settling || (this.mode === "question" && this.away)) this.settleSoon();
  }

  /** Cambió el alto de la lista. Con el teclado abierto se está escribiendo, y a la vista queda el final. */
  resized(height: number, typing: boolean): void {
    this.viewport = height;
    if (this.deps.empty() || this.restoring !== null || this.mode === "free") return;
    if (typing) this.deps.list.toEnd(false);
    else this.pull(false);
    if (this.settling) this.settleSoon();
  }

  /** La lista se movió. `away`: el final queda lejos. */
  moved(offset: number, away: boolean, contentHeight: number): void {
    const still = offset === this.offset;
    // Un aviso puede traer el alto nuevo antes de que se anuncie: lo que hay creció, no se movió nadie.
    const known = Math.abs(contentHeight - this.content) <= SAME_HEIGHT;
    this.content = contentHeight;
    if (this.restoring !== null) return;
    this.offset = offset;
    this.away = away;
    if (this.settling) return this.settleSoon();
    if (still || !known) return;
    if (this.mode !== "question") this.mode = away ? "free" : "end";
    // La respuesta ya no cabe debajo de su pregunta: a partir de aquí se baja leyendo.
    // Con una comprobación pendiente, el movimiento es nuestro: ella decide.
    else if (away && !this.cancelCheck) this.hold();
  }

  dispose(): void {
    this.stopSettling();
    this.stopRestoring();
  }

  /** Chat nuevo: el inicio no tiene un final al que ir, ni sitio al que volver. */
  private home(): void {
    this.stopRestoring();
    this.offset = 0;
    this.away = false;
    if (this.mode === "free") this.mode = "end";
  }

  private settleIn(mode: "question" | "end"): void {
    this.stopSettling();
    this.stopRestoring();
    this.mode = mode;
    this.settling = true;
    this.reached = false;
    this.seenAt = null;
    this.tries = 0;
  }

  /** La pregunta nueva ya está en la lista. */
  private arrived(): { id: string; index: number } | null {
    const q = this.deps.lastQuestion();
    return q && q.id !== this.previous ? q : null;
  }

  private pull(animated: boolean): void {
    if (this.mode === "end") return this.deps.list.toEnd(animated);
    if (this.mode !== "question") return;
    const q = this.arrived();
    // Saltar a la pregunta de antes sería enseñar otra cosa.
    if (!q) return;
    this.reached = this.deps.list.toRow(q.index);
    // Sin medir no se puede saltar a ella: yendo al final, la lista la monta.
    if (!this.reached) this.deps.list.toEnd(false);
  }

  private settleSoon(): void {
    if (this.cancelCheck || (this.mode === "question" && !this.arrived())) return;
    if (this.tries >= SETTLE_TRIES) {
      this.settling = false;
      return;
    }
    this.tries++;
    this.cancelCheck = this.deps.wait(SETTLE_MS, () => {
      this.cancelCheck = null;
      const there = this.mode === "question" ? this.reached : !this.away;
      if (there && this.seenAt === this.offset) {
        this.settling = false;
        if (this.mode === "question" && this.away) this.hold();
        return;
      }
      this.seenAt = this.offset;
      this.pull(false);
      this.settleSoon();
    });
  }

  private stopSettling(): void {
    this.settling = false;
    this.cancelCheck?.();
    this.cancelCheck = null;
  }

  private stopRestoring(): void {
    this.restoring = null;
    this.cancelRestore?.();
    this.cancelRestore = null;
  }
}
