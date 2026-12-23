/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Una lista de mentira con los modales de la de Android:
 *  - lo que crece se anuncia primero y se monta después (`mount`);
 *  - las órdenes se cumplen antes de montar lo que se acaba de anunciar, y se recortan
 *    al final de lo que ya había (MountItemDispatcher.kt);
 *  - el aviso de que se movió llega tarde (`event`), con lo que había al moverse;
 *  - de una conversación larga solo se monta lo que queda cerca, por tandas.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChatScroll, SETTLE_MS, SETTLE_TRIES } from "./chatScroll";

const VIEW = 800;
/** Filas que monta de entrada y de cada vez, como la lista del chat. */
const FIRST = 12;
const BATCH = 8;

type Row = { id: string; role: "user" | "assistant"; h: number };
type Pace = { mount: number; event: number };
const NORMAL: Pace = { mount: 20, event: 40 };

class FakeList {
  rows: Row[] = [];
  /** Cuántas filas están montadas y medidas. */
  measured = 0;
  y = 0;
  jumps: string[] = [];
  open = false;
  /** El alto que Android tiene montado de verdad. */
  private native = 0;
  /** Lo que se anunció de cada fila; la lista recuerda la medida anterior mientras no llega otra. */
  private life = 0;
  constructor(readonly pace: Pace = NORMAL) {}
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
        this.go(this.end);
      },
      toOffset: (to) => {
        this.jumps.push(`a ${to}`);
        this.go(to);
      },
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
  /** Una orden: se cumple ya, con lo que haya montado. */
  private go(to: number) {
    const life = this.life;
    setTimeout(() => life === this.life && this.place(to), 0);
  }
  private place(to: number) {
    const y = Math.min(Math.max(0, to), Math.max(0, this.native - VIEW));
    if (y === this.y) return;
    this.y = y;
    this.tell();
    this.more();
  }
  /** El aviso de que se movió, con lo que había al moverse. */
  tell(height = this.native) {
    const [y, life] = [this.y, this.life];
    setTimeout(() => life === this.life && this.scroll.moved(y, Math.max(0, height - VIEW - y), height), this.pace.event);
  }
  /** Lo que hay cambió de alto: se anuncia, y un rato después está montado. */
  announce() {
    const [h, life] = [this.height, this.life];
    this.scroll.grew(h, false);
    setTimeout(() => {
      if (life !== this.life) return;
      this.native = h;
      this.place(this.y);
      this.more();
    }, this.pace.mount);
  }
  /** Más filas, si lo montado acaba a menos de cuatro pantallas. */
  private more() {
    if (this.measured >= this.rows.length || this.native - (this.y + VIEW) > 4 * VIEW) return;
    const life = this.life;
    setTimeout(() => {
      if (life !== this.life || this.measured >= this.rows.length) return;
      this.measured = Math.min(this.rows.length, this.measured + BATCH);
      this.announce();
    }, 50);
  }
  /** La persona pone el dedo y mueve. */
  drag(to: number) {
    this.scroll.grabbed();
    this.slide(to);
  }
  /** Se mueve sin dedo: TalkBack, o la rueda de un ratón. */
  slide(to: number) {
    this.y = Math.min(Math.max(0, to), Math.max(0, this.native - VIEW));
    this.tell();
    this.more();
    vi.advanceTimersByTime(this.pace.event);
  }
  mount() {
    this.life++;
    this.open = true;
    this.y = 0;
    this.native = 0;
    this.measured = 0;
    this.scroll.mounted();
    this.scroll.resized(VIEW, false);
    const life = this.life;
    setTimeout(() => {
      if (life !== this.life) return;
      this.measured = Math.min(FIRST, this.rows.length);
      this.announce();
    }, 5);
  }
  /** Se va a otra pestaña: la lista deja de existir. */
  leave() {
    this.life++;
    this.open = false;
  }
  add(...rows: Row[]) {
    const whole = this.measured === this.rows.length;
    this.rows.push(...rows);
    const life = this.life;
    if (this.open && whole) setTimeout(() => {
      if (life !== this.life) return;
      this.measured = this.rows.length;
      this.announce();
    }, 5);
  }
  grow(id: string, h: number) {
    const i = this.rows.findIndex((r) => r.id === id);
    this.rows[i].h = h;
    if (this.open && i < this.measured) this.announce();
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
const settle = (ms = 4000) => vi.advanceTimersByTime(ms);
/** Una conversación guardada de `n` preguntas con su respuesta. */
const talk = (n: number, h = 2400): Row[] => Array.from({ length: 2 * n }, (_, i) => (i % 2 ? a(`a${i}`, h) : q(`q${i}`)));

describe("lo recién preguntado se lee desde su pregunta", () => {
  it("una guía larga en un chat vacío", () => {
    list.mount();
    list.scroll.asked();
    list.add(q("q1"), a("a1", 56));
    settle(60);
    list.grow("a1", 2400);
    settle();
    expect(list.y).toBe(0);
    expect(list.scroll.mode).toBe("free");
  });

  // En la tablet, de seis guías seguidas se quedaban una o dos fuera de la vista; y a
  // partir de la séptima, casi todas (2026-12-23).
  it.each([
    { mount: 0, event: 5 },
    { mount: 20, event: 40 },
    { mount: 90, event: 10 },
    { mount: 10, event: 300 },
    { mount: 200, event: 200 },
    { mount: 700, event: 60 },
    { mount: 1500, event: 900 },
  ])("catorce guías seguidas desde Emergencia, montando en $mount ms y avisando en $event", (pace) => {
    for (const wait of [0, 3, 20, 60, 130, 400, 2500]) {
      list = new FakeList(pace);
      for (let n = 0; n < 14; n++) {
        list.leave();
        list.mount();
        list.scroll.asked();
        settle(n % 3 ? 4 : 30);
        list.add(q(`q${n}`), a(`a${n}`, 56));
        settle(wait);
        list.grow(`a${n}`, 1500 + 211 * (n % 5));
        settle(15000);
        expect(list.y, `guía ${n + 1}, respuesta a los ${wait} ms`).toBe(list.top(2 * n));
      }
      list.scroll.dispose();
    }
  });

  it("y preguntando sin salir del chat, también", () => {
    for (const pace of [NORMAL, { mount: 700, event: 300 }]) {
      list = new FakeList(pace);
      list.mount();
      for (let n = 0; n < 14; n++) {
        list.scroll.asked();
        list.add(q(`q${n}`), a(`a${n}`, 56));
        settle(n % 2 ? 5 : 900);
        list.grow(`a${n}`, 2000);
        settle(15000);
        expect(list.y, `pregunta ${n + 1}`).toBe(list.top(2 * n));
      }
      list.scroll.dispose();
    }
  });

  it("un aviso de antes, que llega con la respuesta ya puesta, no la suelta", () => {
    for (const late of [1, 2]) {
      list = new FakeList();
      list.rows = talk(1);
      list.mount();
      settle();
      list.scroll.asked();
      list.add(q("q2"), a("a2", 56));
      settle();
      expect(list.y).toBe(list.end);
      for (let i = 0; i < late; i++) list.tell(list.height + 2544);
      list.grow("a2", 2600);
      settle();
      expect(list.y).toBe(list.top(2));
    }
  });

  it("si la nueva pregunta tarda en llegar, no salta a la de antes", () => {
    list.rows = talk(1);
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

  it("y si tarda con el chat recién abierto, a la vista queda el final, no el primer mensaje", () => {
    list.rows = talk(9);
    list.mount();
    settle(10);
    list.scroll.asked();
    settle(60000);
    expect(list.y).toBe(list.end);
    list.add(q("nueva"), a("suya", 2000));
    settle();
    expect(list.y).toBe(list.top(18));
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
    settle();
    expect(list.y).toBe(list.end);
    expect(list.scroll.mode).toBe("question");
    for (let h = 620; h <= 3000; h += 23) {
      list.grow("a1", h);
      settle(90);
    }
    settle();
    expect(list.y).toBe(0);
    expect(list.scroll.mode).toBe("free");
  });

  it("en una conversación larga, con el modelo pensando un rato antes de empezar", () => {
    list.rows = talk(8);
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("nueva"), a("suya", 56));
    settle(45000);
    for (let h = 80; h <= 3000; h += 23) {
      list.grow("suya", h);
      settle(140);
    }
    settle();
    expect(list.y).toBe(list.top(16));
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
    list.rows = talk(1);
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("q1"), a("a1", 2400));
    settle(60);
    list.drag(500);
    settle();
    expect(list.y).toBe(500);
  });

  it("ni al seguir el final, justo cuando se acaba de escribir otra línea", () => {
    ask();
    list.grow("a1", 2000);
    settle();
    list.drag(list.end);
    list.grow("a1", 2030);
    settle(60);
    list.drag(700);
    settle();
    expect(list.y).toBe(700);
  });

  it("TalkBack mueve la lista sin dedo: tampoco se la quita", () => {
    list.rows = talk(2);
    list.mount();
    settle();
    list.scroll.asked();
    list.add(q("nueva"), a("suya", 30));
    settle();
    expect(list.scroll.mode).toBe("question");
    list.slide(700);
    expect(list.scroll.mode).toBe("free");
    list.grow("suya", 90);
    settle();
    expect(list.y).toBe(700);
  });

  it("y con la respuesta ya larga tampoco, aunque siga creciendo", () => {
    ask();
    for (let h = 30; h <= 1500; h += 23) {
      list.grow("a1", h);
      settle(400);
    }
    list.slide(500);
    list.grow("a1", 1600);
    settle();
    expect(list.y).toBe(500);
  });
});

describe("abrir, volver y escribir", () => {
  it.each([4, 10, 40])("una conversación guardada de %i preguntas se abre por el final, aunque se monte por partes", (n) => {
    list.rows = talk(n, 700);
    list.scroll.opened();
    list.mount();
    settle(20000);
    expect(list.y).toBe(list.end);
    expect(list.measured).toBe(2 * n);
  });

  it.each([NORMAL, { mount: 700, event: 300 }])("al volver de otra pestaña, donde se estaba leyendo (montando en $mount ms)", (pace) => {
    list = new FakeList(pace);
    list.rows = talk(9);
    list.mount();
    settle(20000);
    for (const y of [19000, 12000, 7000, 1300]) {
      list.drag(y);
      expect(list.scroll.mode).toBe("free");
      list.leave();
      settle(500);
      list.mount();
      settle(20000);
      expect(list.y).toBe(y);
    }
    // Y desde ahí, todo como siempre.
    while (list.measured < list.rows.length) {
      list.drag(list.end);
      settle();
    }
    list.drag(list.end);
    expect(list.scroll.mode).toBe("end");
  });

  it("si al volver ya no hay tanto que bajar, se queda en lo que hay y no se atasca", () => {
    list.rows = talk(1);
    list.mount();
    settle();
    list.drag(1500);
    list.rows[1].h = 900;
    list.mount();
    settle();
    expect(list.y).toBe(list.end);
    list.jumps = [];
    list.drag(0);
    settle();
    expect(list.jumps).toEqual([]);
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

  it("ni con una comprobación a medias al empezar otro chat", () => {
    list.rows = talk(2);
    list.mount();
    settle(40);
    list.rows = [];
    list.measured = 0;
    list.jumps = [];
    list.scroll.grew(500, false);
    settle();
    expect(list.jumps).toEqual([]);
  });

  it("un chat nuevo olvida dónde se leía el anterior: ni botón de ir al final ni sitio al que volver", () => {
    list.rows = talk(1);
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
    list.rows = talk(1);
    list.mount();
    settle();
    list.scroll.hold();
    list.jumps = [];
    list.scroll.grew(9000, false);
    settle();
    expect(list.jumps).toEqual([]);
  });

  it("el botón de ir al final va al final y lo sigue", () => {
    list.rows = talk(1);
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

  it("si nada llega a su sitio, deja de insistir", () => {
    list.rows = talk(1);
    list.mount();
    settle();
    list.drag(900);
    list.rows[1].h = 300;
    list.mount();
    settle(SETTLE_MS * SETTLE_TRIES + 1000);
    list.jumps = [];
    settle(60000);
    expect(list.jumps).toEqual([]);
  });
});
