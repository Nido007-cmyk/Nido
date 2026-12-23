/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Una lista de mentira con los modales de la de verdad: las filas se miden un rato
 * después de llegar, el salto se recorta al final de lo que hay y su aviso llega
 * tarde, cuando el contenido ya puede haber crecido.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatScroll, RESTORE_MS } from "./chatScroll";
import { isAwayFromBottom } from "../ChatScreen.pure";

const VIEW = 800;
const LATE = 40;

type Row = { id: string; role: "user" | "assistant"; h: number };

class FakeList {
  rows: Row[] = [];
  /** Cuántas filas están montadas y medidas. */
  measured = 0;
  y = 0;
  jumps: string[] = [];
  scroll = new ChatScroll({
    list: {
      toRow: (index) => {
        if (index >= this.measured) return false;
        this.jumps.push(`fila ${index}`);
        this.go(this.top(index));
        return true;
      },
      toEnd: () => {
        this.jumps.push("final");
        this.go(Infinity);
      },
      toOffset: (to) => this.go(to),
    },
    empty: () => this.rows.length === 0,
    lastQuestion: () => {
      for (let i = this.rows.length - 1; i >= 0; i--) if (this.rows[i].role === "user") return { id: this.rows[i].id, index: i };
      return null;
    },
    wait: (ms, run) => {
      const t = setTimeout(run, ms);
      return () => clearTimeout(t);
    },
  });
  top(index: number) {
    return this.rows.slice(0, index).reduce((a, r) => a + r.h, 0);
  }
  get height() {
    return this.top(this.measured);
  }
  get end() {
    return Math.max(0, this.height - VIEW);
  }
  go(to: number) {
    const y = Math.min(Math.max(0, to), this.end);
    if (y === this.y) return;
    this.y = y;
    // El aviso sale con el alto que haya cuando llega, no con el de cuando se saltó.
    setTimeout(() => this.tell(), LATE);
  }
  tell() {
    this.scroll.moved(this.y, isAwayFromBottom(this.height - VIEW - this.y), this.height);
  }
  /** Lo que hace la persona: poner el dedo y mover. */
  drag(to: number) {
    this.scroll.grabbed();
    this.y = Math.min(Math.max(0, to), this.end);
    this.tell();
  }
  measureAll() {
    this.measured = this.rows.length;
    this.scroll.grew(this.height, false);
  }
  mount() {
    this.y = 0;
    this.measured = 0;
    this.scroll.mounted();
    this.scroll.resized(VIEW, false);
    setTimeout(() => this.measureAll(), 5);
  }
  add(...rows: Row[]) {
    this.rows.push(...rows);
    setTimeout(() => this.measureAll(), 5);
  }
  grow(id: string, h: number) {
    this.rows.find((r) => r.id === id)!.h = h;
    this.scroll.grew(this.height, false);
  }
}

const q = (id: string): Row => ({ id, role: "user", h: 60 });
const a = (id: string, h: number): Row => ({ id, role: "assistant", h });

let list: FakeList;
beforeEach(() => {
  vi.useFakeTimers();
  list = new FakeList();
});
afterEach(() => {
  list.scroll.dispose();
  vi.useRealTimers();
});
const settle = (ms = 2000) => vi.advanceTimersByTime(ms);

describe("lo recién preguntado se lee desde su pregunta", () => {
  it("una guía larga en un chat vacío", () => {
    list.mount();
    list.scroll.asked();
    list.add(q("q1"), a("a1", 40));
    settle(60);
    list.grow("a1", 2400);
    settle();
    expect(list.y).toBe(list.top(0));
    expect(list.scroll.mode).toBe("free");
  });

  it("la segunda guía desde Emergencia: la suya, no el final de la anterior", () => {
    // El caso de la tablet: el chat se monta de nuevo y la respuesta llega al momento.
    list.rows = [q("q1"), a("a1", 2400)];
    list.measured = 2;
    list.y = 0;
    for (const wait of [0, 3, 20, 45, 90, 250]) {
      list.rows = [q("q1"), a("a1", 2400)];
      list.scroll.asked();
      list.mount();
      list.add(q("q2"), a("a2", 40));
      settle(wait);
      list.rows.find((r) => r.id === "a2")!.h = 2600;
      settle(3);
      list.measureAll();
      settle();
      expect(list.y, `a los ${wait} ms`).toBe(list.top(2));
    }
  });

  it("un aviso atrasado, con la respuesta ya puesta, no la suelta", () => {
    list.rows = [q("q1"), a("a1", 2400)];
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("q2"));
    settle(10); // saltó a la pregunta, recortado; su aviso todavía no llegó
    list.rows.push(a("a2", 3000));
    list.measured = 4;
    list.tell(); // y llega ahora: «el final queda lejísimos»
    list.scroll.grew(list.height, false);
    settle();
    expect(list.y).toBe(list.top(2));
  });

  it("un aviso con el alto nuevo, antes de que se anuncie, tampoco: nadie movió la lista", () => {
    // Una segunda vez en la tablet (2026-12-23): dos de seis guías se quedaron debajo.
    for (const late of [1, 2]) {
      for (const moved of [0, 30]) {
        list.rows = [q("q1"), a("a1", 2400)];
        list.mount();
        settle();
        list.scroll.asked();
        list.add(q("q2"), a("a2", 56));
        settle();
        // Quieta en la pregunta, con NIDO pensando debajo: ya no cabe más abajo.
        expect(list.y).toBe(list.end);
        list.rows.find((r) => r.id === "a2")!.h = 2600;
        list.y -= moved;
        for (let i = 0; i < late; i++) list.tell();
        list.scroll.grew(list.height, false);
        settle();
        expect(list.y, `${late} avisos, ${moved} de más`).toBe(list.top(2));
      }
    }
  });

  it("si la nueva pregunta tarda en llegar, no salta a la de antes", () => {
    list.rows = [q("q1"), a("a1", 2400)];
    list.mount();
    settle();
    const before = list.y;
    list.jumps = [];
    list.scroll.asked();
    list.scroll.resized(VIEW - 10, false);
    settle(5000);
    expect(list.jumps).toEqual([]);
    expect(list.y).toBe(before);
    list.add(q("q2"), a("a2", 2000));
    settle();
    expect(list.y).toBe(list.top(2));
  });

  it("una conversación larga: la lista solo monta lo que tiene cerca, y hay que llevarla", () => {
    list.rows = Array.from({ length: 30 }, (_, i) => (i % 2 ? a(`a${i}`, 1500) : q(`q${i}`)));
    list.scroll.asked();
    list.y = 0;
    list.measured = 12;
    list.scroll.mounted();
    list.rows.push(q("nueva"), a("suya", 1800));
    // Como la de React Native: más filas solo si lo montado acaba a menos de cuatro pantallas.
    const mounting = setInterval(() => {
      if (list.measured === list.rows.length || list.height - (list.y + VIEW) > 4 * VIEW) return;
      list.measured = Math.min(list.rows.length, list.measured + 8);
      list.scroll.grew(list.height, false);
    }, 50);
    list.scroll.resized(VIEW, false);
    settle();
    clearInterval(mounting);
    expect(list.y).toBe(list.top(30));
  });
});

describe("mientras la respuesta se escribe", () => {
  const ask = () => {
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("q1"), a("a1", 30));
    settle();
  };

  it("corta: se ve entera; larga: la pregunta se queda arriba", () => {
    ask();
    for (let h = 30; h <= 600; h += 23) {
      list.grow("a1", h);
      settle(90);
    }
    expect(list.y).toBe(list.end);
    expect(list.scroll.mode).toBe("question");
    for (let h = 620; h <= 3000; h += 23) {
      list.grow("a1", h);
      settle(90);
    }
    expect(list.y).toBe(0);
    expect(list.scroll.mode).toBe("free");
  });

  it("quien baja al final sigue lo que se escribe; quien sube, no", () => {
    ask();
    list.grow("a1", 2000);
    settle();
    list.drag(list.end);
    list.grow("a1", 2100);
    settle();
    expect(list.y).toBe(list.end);
    list.drag(300);
    list.grow("a1", 2300);
    settle();
    expect(list.y).toBe(300);
  });

  it("con el dedo en la lista nada se mueve, ni recién preguntado", () => {
    list.rows = [q("q0"), a("a0", 2400)];
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("q1"), a("a1", 2400));
    settle(30);
    list.drag(500);
    settle();
    expect(list.y).toBe(500);
  });

  it("TalkBack mueve la lista sin dedo: tampoco se la quita", () => {
    ask();
    list.rows.unshift(q("vieja"), a("vieja-r", 2000));
    list.measureAll();
    settle();
    list.y = 700;
    list.tell();
    expect(list.scroll.mode).toBe("free");
    list.grow("a1", 90);
    settle();
    expect(list.y).toBe(700);
  });
});

describe("abrir, volver y escribir", () => {
  it("una conversación guardada se abre por el final, aunque se monte por partes", () => {
    list.rows = Array.from({ length: 20 }, (_, i) => (i % 2 ? a(`a${i}`, 700) : q(`q${i}`)));
    list.scroll.opened();
    list.measured = 4;
    list.scroll.resized(VIEW, false);
    for (const n of [8, 12, 16, 20]) {
      list.measured = n;
      list.scroll.grew(list.height, false);
      settle(30);
    }
    settle();
    expect(list.y).toBe(list.end);
  });

  it("al volver de otra pestaña, donde se estaba leyendo", () => {
    list.rows = [q("q1"), a("a1", 2400), q("q2"), a("a2", 2400)];
    list.mount();
    settle();
    list.drag(1300);
    list.mount();
    settle(RESTORE_MS + 500);
    expect(list.y).toBe(1300);
    // Y desde ahí, todo como siempre.
    list.drag(list.end);
    expect(list.scroll.mode).toBe("end");
  });

  it("si al volver ya no hay tanto que bajar, se queda en lo que hay y no se atasca", () => {
    list.rows = [q("q1"), a("a1", 2400)];
    list.mount();
    settle();
    list.drag(1500);
    list.rows[1].h = 900;
    list.mount();
    settle(RESTORE_MS + 500);
    expect(list.y).toBe(list.end);
    list.drag(0);
    expect(list.scroll.mode).toBe("free");
  });

  it("abrir el teclado enseña el final; cerrarlo, la pregunta", () => {
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("q1"), a("a1", 700));
    settle();
    list.jumps = [];
    list.scroll.resized(400, true);
    expect(list.jumps).toEqual(["final"]);
    settle();
    list.scroll.resized(VIEW, false);
    expect(list.jumps.at(-1)).toBe("fila 0");
  });

  it("con el chat vacío el inicio no se mueve", () => {
    list.scroll.mounted();
    list.scroll.resized(VIEW, false);
    list.scroll.grew(1200, true);
    settle();
    expect(list.jumps).toEqual([]);
  });

  it("un chat nuevo olvida dónde se leía el anterior: ni botón de ir al final ni sitio al que volver", () => {
    list.rows = [q("q1"), a("a1", 2400)];
    list.mount();
    settle();
    list.drag(700);
    expect([list.scroll.mode, list.scroll.away]).toEqual(["free", true]);
    list.rows = [];
    list.measured = 0;
    list.scroll.grew(500, true);
    expect([list.scroll.mode, list.scroll.away]).toEqual(["end", false]);
    list.jumps = [];
    list.mount();
    settle();
    expect(list.jumps).toEqual([]);
  });

  it("y si justo se acaba de preguntar en él, la pregunta sigue mandando", () => {
    list.scroll.asked();
    list.scroll.grew(500, true);
    expect(list.scroll.mode).toBe("question");
    list.mount();
    list.add(q("q1"), a("a1", 2400));
    settle();
    expect(list.y).toBe(0);
    expect(list.scroll.away).toBe(true);
  });

  it("los mensajes anteriores entran por arriba sin mover nada", () => {
    list.rows = [q("q1"), a("a1", 2400)];
    list.mount();
    settle();
    list.scroll.hold();
    list.jumps = [];
    list.scroll.grew(9000, false);
    settle();
    expect(list.jumps).toEqual([]);
  });

  it("el botón de ir al final va al final y lo sigue", () => {
    list.rows = [q("q1"), a("a1", 2400)];
    list.mount();
    settle();
    list.drag(100);
    list.scroll.goToEnd();
    settle();
    expect(list.y).toBe(list.end);
    list.grow("a1", 2600);
    settle();
    expect(list.y).toBe(list.end);
  });
});
