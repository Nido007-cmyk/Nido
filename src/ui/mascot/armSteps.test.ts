/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El brazo que saluda no se despega: siempre hay uno entero a la vista, la mano
 * no da saltos y el hombro no se separa del cuerpo. El dueño lo vio en un vídeo
 * (2026-12-23): «parece que se le desconecta el brazo».
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layersOf, OFFICIAL_LOOK, RAISING, type MascotLook } from "../../mascot/look";
import { armStep, type Track } from "./armSteps";
import { HANDS, SHOULDERS } from "./measures.generated";

/** El recuadro de cada pieza, leído del fichero: aquí no hay quien abra los dibujos. */
const BOXES = new Map(
  [...readFileSync("src/ui/mascot/layers.generated.ts", "utf8").matchAll(/^ {2}"([\w-]+)": \{ src: .*? x: (\d+), y: \d+, w: (\d+),/gm)].map((m) => [m[1], { x: Number(m[2]), w: Number(m[3]) }]),
);

/** Lo mismo que hace Animated: líneas rectas entre los puntos, y quieto fuera de ellos. */
function value({ input, output }: Track, at: number): number {
  if (at <= input[0]) return output[0];
  for (let i = 1; i < input.length; i++) {
    if (at <= input[i]) return output[i - 1] + ((output[i] - output[i - 1]) * (at - input[i - 1])) / (input[i] - input[i - 1]);
  }
  return output.at(-1)!;
}

const SIDES = ["left", "right"] as const;
type Side = (typeof SIDES)[number];
const LAST = RAISING.length - 1;
const steps = RAISING.map((_, i) => i);
const path = Array.from({ length: 2001 }, (_, i) => i / 2000);

/** Dónde queda un punto de una postura con el brazo así de levantado. */
function moved(side: Side, step: number, p: number, from: { x: number; y: number }) {
  const s = armStep(side, step);
  const a = (value(s.turn, p) * Math.PI) / 180;
  const k = value(s.reach, p);
  const [dx, dy] = [(from.x - s.at.x) * k, (from.y - s.at.y) * k];
  return { x: s.at.x + value(s.x, p) + dx * Math.cos(a) - dy * Math.sin(a), y: s.at.y + value(s.y, p) + dx * Math.sin(a) + dy * Math.cos(a) };
}
const hand = (side: Side, step: number, p: number) => moved(side, step, p, HANDS[`${RAISING[step]}-${side}`]);
const seen = (side: Side, p: number) => steps.filter((i) => value(armStep(side, i).shown, p) > 0.5);

describe("el brazo que sube", () => {
  it("siempre se ve entero: hay una postura opaca, y la que se va espera a la que llega", () => {
    for (const side of SIDES)
      for (const p of path) {
        const shown = steps.map((i) => value(armStep(side, i).shown, p));
        expect(Math.max(...shown), `${side} ${p}`).toBe(1);
        expect(shown.filter((o) => o > 0).length, `${side} ${p}`).toBeLessThanOrEqual(2);
      }
  });

  it("empieza en el brazo caído, acaba en el brazo en alto y pasa por todas en orden, tal como están pintadas", () => {
    for (const side of SIDES) {
      const order = path.flatMap((p) => seen(side, p)).filter((s, i, all) => s !== all[i - 1]);
      expect([...new Set(order)]).toEqual(steps);
      for (const i of steps) {
        const { turn, reach, x, y } = armStep(side, i);
        expect([turn, reach, x, y].map((t) => value(t, i / LAST))).toEqual([0, 1, 0, 0]);
      }
    }
  });

  it("al pasar de una postura a la siguiente la mano está en el mismo sitio", () => {
    for (const side of SIDES)
      for (let i = 0; i < LAST; i++) {
        const p = (i + 0.5) / LAST;
        const [a, b] = [hand(side, i, p), hand(side, i + 1, p)];
        expect(Math.hypot(a.x - b.x, a.y - b.y), `${side} ${RAISING[i]}`).toBeLessThan(0.01);
      }
  });

  it("la mano recorre un arco sin tirones, siempre hacia fuera y hacia arriba", () => {
    for (const side of SIDES) {
      const track = path.map((p) => hand(side, seen(side, p).at(-1)!, p));
      // Menos de un punto de los 720 de la cuadrícula entre dos instantes seguidos, también en los relevos.
      expect(Math.max(...track.slice(1).map((q, i) => Math.hypot(q.x - track[i].x, q.y - track[i].y)))).toBeLessThan(1);
      track.slice(1).forEach((q, i) => expect(q.y, `${side} ${i}`).toBeLessThan(track[i].y + 0.05));
    }
  });

  it("cada dibujo gira poco: el codo se dobla de verdad, no a base de girar el mismo brazo", () => {
    for (const side of SIDES) for (const i of steps) for (const a of armStep(side, i).turn.output) expect(Math.abs(a), `${side} ${RAISING[i]}`).toBeLessThan(25);
  });
});

describe("el hombro no se despega", () => {
  const look = (outfit: string) => ({ ...OFFICIAL_LOOK, outfit }) as MascotLook;

  it("el brazo levantado va por detrás del cuerpo y de la ropa", () => {
    for (const outfit of ["knit-sage", "overalls-denim", "scarf-sage"]) {
      const layers = layersOf(look(outfit), "smile", SIDES);
      const body = layers.findIndex((l) => l.group === "body");
      for (const side of SIDES)
        for (const pose of RAISING.slice(1)) {
          const own = layers.flatMap((l, i) => (l.group === `arm-${side}-${pose}` ? [i] : []));
          expect(own.length, `${outfit} ${pose}`).toBe(outfit.startsWith("scarf") ? 1 : 3);
          expect(Math.max(...own), `${outfit} ${pose}`).toBeLessThan(body);
        }
    }
  });

  it("y su manga entra de sobra debajo del cuerpo: al girar no asoma el corte", () => {
    const body = BOXES.get("body-cream")!;
    let measured = 0;
    for (const [name, box] of BOXES) {
      const m = /^(?:sleeve-.+|hand-\w+-bare)-(?:lift[123]|up)-(left|right)$/.exec(name);
      if (!m) continue;
      measured += 1;
      expect(m[1] === "left" ? box.x + box.w - body.x : body.x + body.w - box.x, name).toBeGreaterThan(14);
    }
    expect(measured).toBeGreaterThan(0);
  });
});
