/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO de cuerpo entero: las piezas de assets/mascot, apiladas y vivas.
 *
 * Respira, parpadea, mira alrededor, mece el brote, le late la luz, saluda con
 * el brazo que tenga libre y, si nadie hace nada, se le ocurre algún gesto.
 * Todo corre en el hilo nativo (Animated con useNativeDriver): JS solo decide
 * cuándo. Entre respiración y respiración no se mueve nada, y con «Quitar
 * animaciones» o con un lector de pantalla se queda quieto.
 *
 * Es decorativo para TalkBack: lo que hay que saber lo dice el texto de al lado.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, PixelRatio, StyleSheet, View, type ImageStyle } from "react-native";
import { FACES, freeArms, layersOf, LIGHT_COLOR, RAISING, REACH, splitOption, TWO_HANDED, wearable, type LayerGroup, type MascotFace, type MascotLook, type Side } from "../../mascot/look";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { useReducedMotion } from "../kit/useReducedMotion";
import { useScreenReader } from "../kit/useScreenReader";
import { armStep } from "./armSteps";
import { HOP } from "./hop";
import { MASCOT_GLOW, MASCOT_LAYERS, MASCOT_SHADOW, type LayerName } from "./layers.generated";
import { getExtras, useExtras } from "./extras";
import { BROW_AT, EYE_AT, GRID, LIGHT_AT } from "./measures.generated";
import { placed, sproutAt, type Box, type Point } from "./placed";

/** Qué está haciendo. */
export type MascotMood = "calm" | "waving" | "thinking" | "asleep" | "happy" | "sorry";

interface Props {
  look: MascotLook;
  size: number;
  mood?: MascotMood;
  /** Salta y sonríe al tocarlo. */
  playful?: boolean;
  /** Al tocarlo, además de saltar. */
  onTouch?: () => void;
  /** Cada vez que sube `times`, salta: lo que acaba de ponerse le gusta. Sin `smiling` no cambia de cara, para que se vea la que se eligió. */
  cheer?: { times: number; smiling: boolean };
  /** Sin movimiento (además de cuando el teléfono pide quitar animaciones). */
  still?: boolean;
  testID?: string;
}

// Los puntos sobre los que gira cada cosa, en la cuadrícula de 720.
const FEET: Point = { x: 360, y: 688 };
const STEM: Point = { x: 360, y: 184 };
const EYES: Point = { x: 360, y: EYE_AT.left.y };

const soft = Easing.inOut(Easing.sin);
const go = (v: Animated.Value, toValue: number, duration: number, easing = soft) => Animated.timing(v, { toValue, duration, easing, useNativeDriver: true });

type Moves = Array<Record<string, unknown>>;
const NOWHERE: Point = { x: 0, y: 0 };

/** Un giro o un escalado alrededor de un punto de la cuadrícula. */
function around(point: Point, k: number, moves: Moves): Moves {
  const dx = (point.x - GRID / 2) * k;
  const dy = (point.y - GRID / 2) * k;
  return [{ translateX: dx }, { translateY: dy }, ...moves, { translateX: -dx }, { translateY: -dy }];
}

type Motion = Record<"breath" | "sway" | "pulse" | "blink" | "gazeX" | "gazeY" | "jump" | "squash" | "lean" | "wag" | Side, Animated.Value>;

export const newMotion = (): Motion => ({
  breath: new Animated.Value(0),
  sway: new Animated.Value(0.5),
  pulse: new Animated.Value(0),
  blink: new Animated.Value(0),
  gazeX: new Animated.Value(0),
  gazeY: new Animated.Value(0),
  jump: new Animated.Value(0),
  squash: new Animated.Value(0),
  lean: new Animated.Value(0),
  wag: new Animated.Value(0),
  // Cada brazo: 0, en reposo; 1, arriba.
  left: new Animated.Value(0),
  right: new Animated.Value(0),
});

/**
 * El compás de cada estado: lo que dura una respiración y la pausa que le sigue.
 * Todo lo que se mueve solo cabe dentro de la respiración, y en la pausa no se
 * mueve nada: el teléfono deja de dibujar y a los servicios de accesibilidad no
 * les llega ningún aviso. Android da por quieta una pantalla que pasa un segundo
 * sin cambios: la pausa es más larga que eso, contando lo que tarda un teléfono
 * lento en pintar el último cuadro. Sin ella la app no se quedaba quieta nunca
 * (tablet emulada, 2026-12-23: 42.000 cuadros y unos 12.000 avisos en 25 min).
 */
export const TEMPO: Record<MascotMood, { move: number; rest: number }> = {
  calm: { move: 3400, rest: 1800 },
  waving: { move: 3200, rest: 1700 },
  thinking: { move: 2200, rest: 1600 },
  asleep: { move: 5200, rest: 3200 },
  happy: { move: 2400, rest: 1600 },
  sorry: { move: 4000, rest: 2000 },
};

/** Una respiración: sube y baja el cuerpo, el brote va y viene y la luz late. Acaba donde empezó. */
const oneBreath = (m: Motion, move: number, quick: boolean) =>
  Animated.parallel([
    Animated.sequence([go(m.breath, 1, move * 0.45), go(m.breath, 0, move * 0.55)]),
    Animated.sequence([go(m.sway, 1, move * 0.25), go(m.sway, 0, move * 0.5), go(m.sway, 0.5, move * 0.25)]),
    Animated.sequence((quick ? [1, 0, 1, 0] : [1, 0]).map((to, _, all) => go(m.pulse, to, move / all.length))),
  ]);

/** Un salto: se agacha, sube, cae y se acomoda. */
const hop = (m: Motion) =>
  Animated.sequence([
    go(m.squash, 1, 90, Easing.out(Easing.quad)),
    Animated.parallel([go(m.jump, 1, 190, Easing.out(Easing.quad)), go(m.squash, -0.6, 150, Easing.out(Easing.quad))]),
    Animated.parallel([go(m.jump, 0, 180, Easing.in(Easing.quad)), go(m.squash, 0, 180, Easing.in(Easing.quad))]),
    go(m.squash, 0.8, 70, Easing.out(Easing.quad)),
    Animated.spring(m.squash, { toValue: 0, friction: 4, tension: 120, useNativeDriver: true }),
  ]);

/** Ladea el cuerpo y vuelve: lo que hace cuando no tiene una mano libre. */
const tilt = (m: Motion, side: 1 | -1, ms = 420) => Animated.sequence([go(m.lean, side, ms), Animated.delay(260), go(m.lean, 0, ms)]);

/** Arranca sin tirón y llega frenando. */
const raise = Easing.bezier(0.42, 0, 0.24, 1);

const greet = (m: Motion, arms: readonly Side[]) => {
  if (arms.length === 0) return Animated.sequence([tilt(m, 1, 300), tilt(m, -1, 300)]);
  return Animated.sequence([
    Animated.parallel([go(m.left, 1, 540, raise), go(m.lean, 0.5, 540)]),
    ...[1, -1, 1, -1].map((to) => go(m.wag, to, 200)),
    go(m.wag, 0, 140),
    Animated.delay(120),
    Animated.parallel([go(m.left, 0, 540), go(m.lean, 0, 540)]),
  ]);
};

const celebrate = (m: Motion, arms: readonly Side[]) =>
  Animated.sequence([
    Animated.parallel(arms.map((s) => go(m[s], 1, 380, raise))),
    hop(m),
    hop(m),
    Animated.parallel(arms.map((s) => go(m[s], 0, 440))),
  ]);

/** Dónde queda lo que lleva: a ratos lo mira. */
const HELD_AT: Point = { x: 0.85, y: 0.8 };
const READING: Point = { x: 0, y: 1 };

/** Cada cuántas respiraciones se le ocurre algo, sin compás fijo. */
const untilFidget = () => 2 + Math.floor(Math.random() * 3);

const fidget = (m: Motion) => {
  const dice = Math.random();
  if (dice < 0.45) return tilt(m, Math.random() < 0.5 ? 1 : -1);
  if (dice < 0.75) return Animated.sequence([go(m.squash, -0.7, 420), Animated.delay(140), go(m.squash, 0, 360)]);
  return hop(m);
};

/**
 * Lo que tarda en volver a su sitio lo que estaba haciendo cuando cambia de estado.
 * Auditoría de movimientos (2026-12-29): antes volvía de golpe, y el brazo que
 * saludaba caía en un cuadro.
 */
export const SETTLE_MS = 220;

/** `set`: los brazos que se levantan ya están pintados. `celebrating`: está celebrando, y ya salta. */
function useMotion(mood: MascotMood, still: boolean, set: boolean, arms: readonly Side[], rest: Point, held: Point | null, fidgety: boolean): { m: Motion; celebrating: React.MutableRefObject<boolean> } {
  const ref = useRef<Motion | null>(null);
  const m = (ref.current ??= newMotion());
  const celebrating = useRef(false);
  const free = arms.join();

  // Lo que hace al empezar cada estado: saludar o celebrar, cuando el brazo que
  // va a levantar está entero. En un Android lento saludaba con la manga a medias.
  useEffect(() => {
    if (still || !set) return;
    const hands = (free ? free.split(",") : []) as Side[];
    const act = mood === "waving" ? greet(m, hands) : mood === "happy" ? celebrate(m, hands) : null;
    celebrating.current = mood === "happy" && act !== null;
    act?.start(() => {
      celebrating.current = false;
    });
    return () => {
      act?.stop();
      celebrating.current = false;
      // Cada uno por su lado: si otro gesto toma uno de estos valores, los demás siguen volviendo.
      [m.jump, m.squash, m.lean, m.wag, m.left, m.right].forEach((v) => go(v, 0, SETTLE_MS).start());
    };
  }, [m, mood, still, set, free]);

  // De una respiración en otra. En cada una parpadea, a veces mira a otro lado y
  // de vez en cuando hace algún gesto; siempre dentro, para que la pausa sea pausa.
  const { x: restX, y: restY } = rest;
  const { x: heldX, y: heldY } = held ?? NOWHERE;
  useEffect(() => {
    m.blink.setValue(0);
    if (still) {
      m.breath.setValue(0);
      m.sway.setValue(0.5);
      m.pulse.setValue(0.6);
      m.gazeX.setValue(restX);
      m.gazeY.setValue(restY);
      return;
    }
    const { move, rest: pause } = TEMPO[mood];
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (ms: number, what: () => void) => {
      const id = setTimeout(() => {
        timers.delete(id);
        what();
      }, ms);
      timers.add(id);
    };
    const playing = new Set<Animated.CompositeAnimation>();
    const play = (act: Animated.CompositeAnimation, done?: () => void) => {
      playing.add(act);
      act.start(({ finished }) => {
        playing.delete(act);
        if (finished) done?.();
      });
    };
    const look = (x: number, y: number) => play(Animated.parallel([go(m.gazeX, x, 360), go(m.gazeY, y, 360)]));
    const blink = () => {
      const one = () => [go(m.blink, 1, 70), go(m.blink, 0, 110)];
      play(Animated.sequence(Math.random() < 0.18 ? [...one(), Animated.delay(60), ...one()] : one()));
    };
    let away = false;
    const gaze = () => {
      if (mood === "thinking") return look((Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.45), -0.9);
      away = !away && Math.random() < 0.6;
      if (!away) return look(restX, restY);
      // Lo que lleva entre las dos manos lo lee: de un lado al otro.
      if (heldY !== 0 && Math.random() < 0.5) return look(heldX || (Math.random() < 0.5 ? -0.5 : 0.5), heldY);
      look((Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6), -0.4 + Math.random() * 0.7);
    };
    let left = untilFidget();
    const beat = () => {
      play(oneBreath(m, move, mood === "thinking"), () => later(pause, beat));
      if (mood === "asleep") return;
      if (Math.random() < 0.8) later(move * (0.1 + Math.random() * 0.65), blink);
      later(move * (0.05 + Math.random() * 0.6), gaze);
      if (fidgety && (mood === "calm" || mood === "waving") && --left === 0) {
        left = untilFidget();
        play(fidget(m));
      }
    };
    if (mood === "asleep") look(0, 0);
    beat();
    return () => {
      timers.forEach(clearTimeout);
      playing.forEach((act) => act.stop());
    };
  }, [m, mood, still, fidgety, restX, restY, heldX, heldY]);

  return { m, celebrating };
}

/** Cuándo se ha ido del todo la sombra del brazo bajado: en cuanto deja de verse ese brazo, no más tarde. */
export const SHADE_GONE = 1 / (RAISING.length - 1);

/** Cómo se mueve cada grupo de piezas. */
function useGroupStyles(m: Motion, k: number, look: MascotLook, face: MascotFace): Record<LayerGroup | "root" | "shadow" | "glow", object> {
  const { hat, outfit, object } = look;
  return useMemo(() => groupStyles(m, k, { hat, outfit, object }, face), [m, k, hat, outfit, object, face]);
}

/**
 * Cómo se mueve cada grupo de piezas.
 *
 * Auditoría de movimientos (2026-12-29): todo lo que va pegado al cuerpo (cara,
 * sombrero, brote, luz, brazos y lo que lleva en las manos) respira con el cuerpo,
 * con la misma cuenta y desde los mismos pies. Antes cada grupo subía su cantidad
 * (la cara 5, los brazos 3, el libro 4, la luz 3) y se deslizaban unos sobre otros:
 * los ojos sobre la cabeza y las manos sobre el libro.
 */
export function groupStyles(m: Motion, k: number, look: Pick<MascotLook, "hat" | "outfit" | "object">, face: MascotFace): Record<LayerGroup | "root" | "shadow" | "glow", object> {
  const { hat, outfit } = look;
  const both = TWO_HANDED.has(look.object);
  {
    const px = (v: Animated.Value, from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from * k, to * k] });
    const gaze = (v: Animated.Value, reach: number) => v.interpolate({ inputRange: [-1, 1], outputRange: [-reach * k, reach * k] });
    // Al respirar crece un poco desde los pies, y todo lo que lleva encima sube con él, lo mismo que él.
    const breathe: Moves = around(FEET, k, [{ scaleY: m.breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.009] }) }]);
    // Al mirar a un lado la cabeza gira un poco: la cara y el sombrero se corren, y dentro de los ojos, las pupilas.
    const lift = (reach: Point): Moves => [...breathe, { translateX: gaze(m.gazeX, reach.x) }, { translateY: gaze(m.gazeY, reach.y) }];
    const spec = FACES[face];
    // Lo de dentro del ojo se corre antes de cerrar el párpado: al parpadear no se sale.
    const eye = (inside?: Point): Moves => [
      ...lift(REACH.face),
      ...around(EYES, k, [{ scaleY: m.blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.07] }) }]),
      ...(inside ? [{ translateX: gaze(m.gazeX, inside.x - REACH.face.x) }, { translateY: gaze(m.gazeY, inside.y - REACH.face.y) }] : []),
    ];

    const brow = (side: Side) => {
      const b = spec.brows?.[side] ?? { up: 0, turn: 0 };
      return { transform: [...lift(REACH.face), { translateY: -b.up * k }, ...around(BROW_AT[side], k, [{ rotate: `${b.turn}deg` }])] };
    };
    // El brazo sube y baja pasando por sus posturas pintadas, siempre entero: se ve
    // una cada vez, y cada una gira lo justo para empalmar con la siguiente.
    const arm = (side: Side, step: number) => {
      const { at, shown, turn, reach, x, y } = armStep(side, step);
      const lifted = (range: { input: number[]; output: number[] }, scale = 1) => m[side].interpolate({ inputRange: range.input, outputRange: range.output.map((v) => v * scale), extrapolate: "clamp" });
      // Caído, se mece al respirar (si no sujeta nada con las dos manos: se separarían de lo que llevan); arriba, saluda.
      const own = step === 0 && !both ? m.breath.interpolate({ inputRange: [0, 1], outputRange: [0, side === "left" ? 2 : -2] }) : step === RAISING.length - 1 ? Animated.multiply(m.wag, 13) : null;
      const angle = own ? Animated.add(lifted(turn), own) : lifted(turn);
      return {
        opacity: lifted(shown),
        transform: [
          ...breathe,
          { translateX: lifted(x, k) },
          { translateY: lifted(y, k) },
          ...around(at, k, [{ rotate: angle.interpolate({ inputRange: [-90, 90], outputRange: ["-90deg", "90deg"] }) }, { scale: lifted(reach) }]),
        ],
      };
    };
    const shade = (side: Side) => ({ opacity: m[side].interpolate({ inputRange: [0, SHADE_GONE], outputRange: [1, 0], extrapolate: "clamp" }), transform: breathe });
    const tip = sproutAt(hat);
    const chest = LIGHT_AT[splitOption(outfit).kind] ?? LIGHT_AT.base;
    const glowing: Moves = breathe;
    // Las hojas llegan un poco tarde: se aplastan al agacharse, se estiran al despegar y se quedan atrás al ladearse.
    const sway = m.sway.interpolate({ inputRange: [0, 1], outputRange: [-3.8, 3.8] });
    const sproutTurn = Animated.add(sway, Animated.multiply(m.lean, -2.2)).interpolate({ inputRange: [-90, 90], outputRange: ["-90deg", "90deg"] });

    return {
      root: {
        transform: [
          { translateY: px(m.jump, 0, -HOP.jump) },
          ...around(FEET, k, [
            { rotate: m.lean.interpolate({ inputRange: [-1, 1], outputRange: ["-4.5deg", "4.5deg"] }) },
            { scaleX: m.squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.96, 1, 1.045] }) },
            { scaleY: m.squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.05, 1, 0.94] }) },
          ]),
        ],
      },
      shadow: {
        opacity: m.jump.interpolate({ inputRange: [0, 1], outputRange: [1, 0.45] }),
        transform: around(FEET, k, [{ scale: m.jump.interpolate({ inputRange: [0, 1], outputRange: [1, 0.8] }) }]),
      },
      sprout: {
        transform: [
          ...lift(REACH.face),
          ...around({ x: STEM.x + tip.x, y: STEM.y + tip.y }, k, [
            { rotate: sproutTurn },
            { scaleX: m.squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.05, 1, 0.95] }) },
            { scaleY: m.squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.9, 1, 1.1] }) },
          ]),
        ],
      },
      body: { transform: breathe },
      face: { transform: lift(REACH.face) },
      eyes: { transform: eye() },
      pupils: { transform: eye(REACH.pupils) },
      shines: { transform: eye(REACH.shines) },
      "brow-left": brow("left"),
      "brow-right": brow("right"),
      mouth: { transform: lift(REACH.mouth) },
      chest: { transform: glowing },
      hat: { transform: lift(REACH.face) },
      held: { transform: breathe },
      "arm-left": arm("left", 0),
      "arm-right": arm("right", 0),
      "arm-left-lift1": arm("left", 1),
      "arm-right-lift1": arm("right", 1),
      "arm-left-lift2": arm("left", 2),
      "arm-right-lift2": arm("right", 2),
      "arm-left-lift3": arm("left", 3),
      "arm-right-lift3": arm("right", 3),
      "arm-left-up": arm("left", 4),
      "arm-right-up": arm("right", 4),
      "shade-left": shade("left"),
      "shade-right": shade("right"),
      glow: {
        opacity: m.pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0.95] }),
        transform: [...glowing, ...around(chest, k, [{ scale: m.pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) }])],
      },
    };
  }
}

/** El recuadro de una pieza, ajustado a píxeles enteros para que no bailen entre sí. */
function box(b: Box, k: number): ImageStyle {
  const r = PixelRatio.roundToNearestPixel;
  const left = r(b.x * k);
  const top = r(b.y * k);
  return { position: "absolute", left, top, width: r((b.x + b.w) * k) - left, height: r((b.y + b.h) * k) - top };
}

/** Una pieza: de las que trae la app, o de los complementos descargados. */
function layerOf(name: string): Box & { src: number | { uri: string } } {
  const own = (MASCOT_LAYERS as Readonly<Record<string, Box & { src: number }>>)[name];
  if (own) return own;
  const extra = getExtras().layers[name];
  return extra ? { ...extra, src: { uri: extra.uri } } : { x: 0, y: 0, w: 0, h: 0, src: { uri: "" } };
}

/** Una pieza. Al cambiarla, la anterior se queda debajo hasta que la nueva está pintada. */
function Piece({ name, look, face, k, onReady }: { name: LayerName; look: MascotLook; face: MascotFace; k: number; onReady: (name: LayerName) => void }) {
  const [shown, setShown] = useState<{ name: LayerName; look: MascotLook }>({ name, look });
  const draw = (n: LayerName, l: MascotLook, onLoad?: () => void) => {
    const layer = layerOf(n);
    return <Image key={n} source={layer.src} onLoad={onLoad} fadeDuration={0} resizeMode="stretch" style={box(placed(n, layer, l, face), k)} />;
  };
  return (
    <>
      {shown.name !== name && draw(shown.name, shown.look)}
      {draw(name, look, () => {
        setShown({ name, look });
        onReady(name);
      })}
    </>
  );
}

const RAISED_PIECE = /-(?:lift\d|up)-(?:left|right)$/;
/** Los nombres de las piezas del brazo que se levanta, en una sola clave. */
const raisedOf = (list: ReadonlyArray<{ name: string }>) => list.filter((l) => RAISED_PIECE.test(l.name)).map((l) => l.name).join();
/** Lo más que se espera para enseñarlo si alguna pieza no llega. */
const SHOW_BY_MS = 1200;

/**
 * Se enseña entero o no se enseña: las piezas no aparecen una a una. Lo que se ve
 * en reposo no espera a los brazos que se levantan; y ellos, hasta estar enteros,
 * no se mueven.
 */
function usePainted(layers: ReadonlyArray<{ name: string }>): { ready: boolean; set: boolean; onReady: (name: LayerName) => void } {
  const [ready, setReady] = useState(false);
  // Las piezas del brazo que se levanta que ya están todas pintadas, por su lista de nombres.
  // Auditoría de la mascota (2026-12-25, F4): antes era un sí o un no que no se
  // volvía a mirar al cambiar de ropa, y saludaba con la manga de la anterior.
  // Ahora el sí vale para esas piezas y no para otras, desde el mismo cuadro.
  const [setFor, setSetFor] = useState<string | null>(null);
  const painted = useRef(new Set<string>());
  const wanted = useRef(layers);
  wanted.current = layers;
  const done = useCallback((raised: boolean) => wanted.current.every((l) => RAISED_PIECE.test(l.name) !== raised || painted.current.has(l.name)), []);
  const onReady = useCallback(
    (name: LayerName) => {
      painted.current.add(name);
      const raised = RAISED_PIECE.test(name);
      if (!done(raised)) return;
      if (raised) setSetFor(raisedOf(wanted.current));
      else setReady(true);
    },
    [done],
  );
  useEffect(() => {
    const t = setTimeout(() => setReady(true), SHOW_BY_MS);
    return () => clearTimeout(t);
  }, []);
  // Los de arriba van y vienen con lo que esté haciendo; los que ya se pintaron no avisan otra vez.
  const raisedNames = raisedOf(layers);
  const raises = raisedNames !== "";
  useEffect(() => {
    if (raises && done(true)) setSetFor(raisedNames);
  }, [raises, raisedNames, done]);
  return { ready, set: ready && (!raises || setFor === raisedNames), onReady };
}

/** Las caras que pone al tocarlo, una tras otra. */
const TOUCHED: readonly MascotFace[] = ["joyful", "loving", "wink", "starry"];
const FACE: Record<MascotMood, MascotFace | null> = { calm: null, waving: null, thinking: "curious", asleep: "sleepy", happy: "joyful", sorry: "sad" };
/** Desde este tamaño se le nota un gesto suelto. */
const FIDGET_FROM = 100;

export function MascotFigure({ look: asked, size, mood = "calm", playful = false, onTouch, cheer, still = false, testID }: Props) {
  // Sin el paquete de complementos, lo que se llevaba de él se ve con lo de fábrica.
  const { ready: addons, scenes } = useExtras();
  const look = useMemo(() => wearable(asked, addons), [asked, addons]);
  const scene = look.scene === "none" ? undefined : scenes[look.scene];
  const reduced = useReducedMotion();
  // Con un lector de pantalla cada movimiento le avisa de que algo cambió, y NIDO
  // aquí es un adorno: se queda quieto y el lector va más ligero.
  const reader = useScreenReader();
  const quiet = still || reduced || reader;
  const k = size / GRID;

  const [touched, setTouched] = useState<MascotFace | null>(null);
  const face: MascotFace = touched ?? FACE[mood] ?? look.face;
  const arms = useMemo(() => freeArms(look), [look]);
  const held = look.object === "none" ? null : TWO_HANDED.has(look.object) ? READING : HELD_AT;
  // Los brazos de arriba solo se cargan donde de verdad se van a levantar.
  const raises = !quiet && (mood === "waving" || mood === "happy");
  const layers = layersOf(look, face, raises ? (mood === "waving" ? arms.slice(0, 1) : arms) : []);
  const { ready, set, onReady } = usePainted(layers);
  const { m, celebrating } = useMotion(mood, quiet, set, arms, FACES[face].gaze ?? NOWHERE, held, playful && size >= FIDGET_FROM);
  const move = useGroupStyles(m, k, look, face);

  const calm = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(calm.current), []);
  // Celebrando ya salta: un salto suelto le quitaría el suyo y lo dejaría con los brazos arriba.
  const jump = useCallback(() => {
    if (!quiet && !celebrating.current) hop(m).start();
  }, [m, quiet, celebrating]);
  const smile = useCallback(
    (as: MascotFace) => {
      setTouched(as);
      clearTimeout(calm.current);
      calm.current = setTimeout(() => setTouched(null), 1300);
      jump();
    },
    [jump],
  );
  const { times = 0, smiling = true } = cheer ?? {};
  useEffect(() => {
    if (times === 0) return;
    if (smiling) smile("joyful");
    else jump();
  }, [times, smiling, smile, jump]);
  const touches = useRef(0);
  const play = () => {
    impact(ImpactFeedbackStyle.Light);
    smile(TOUCHED[touches.current++ % TOUCHED.length]);
    onTouch?.();
  };

  const figure = (
    <View style={{ width: size, height: size, opacity: ready ? 1 : 0 }} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" testID={testID}>
      {scene && (
        // El lugar va detrás y no se mueve: su suelo cae bajo los pies (escenas.py lo pinta con la misma cámara).
        <View style={[StyleSheet.absoluteFill, { backgroundColor: scene.sky, borderRadius: size * 0.08, overflow: "hidden" }]} testID={testID ? `${testID}-scene` : undefined}>
          <Image source={{ uri: scene.uri }} fadeDuration={0} resizeMode="stretch" style={StyleSheet.absoluteFill} />
        </View>
      )}
      <Animated.View style={[StyleSheet.absoluteFill, move.shadow]}>
        <Image source={MASCOT_SHADOW.src} fadeDuration={0} resizeMode="stretch" style={box(MASCOT_SHADOW, k)} />
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, move.root]}>
        {runsOf(layers).map(({ key, group, names }) => (
          <React.Fragment key={key}>
            <Animated.View style={[StyleSheet.absoluteFill, move[group]]}>
              {names.map((n) => (
                <Piece key={slotOf(n)} name={n as LayerName} look={look} face={face} k={k} onReady={onReady} />
              ))}
            </Animated.View>
            {group === "chest" && (
              <Animated.View style={[StyleSheet.absoluteFill, move.glow]}>
                <Image source={MASCOT_GLOW.src} fadeDuration={0} resizeMode="stretch" tintColor={LIGHT_COLOR[look.light]} style={box(placed("glow", MASCOT_GLOW, look), k)} />
              </Animated.View>
            )}
          </React.Fragment>
        ))}
      </Animated.View>
    </View>
  );
  if (!playful) return figure;
  // Un juego, no un botón: TalkBack no lo anuncia ni se detiene en él.
  return (
    <View onStartShouldSetResponder={() => true} onResponderRelease={play} accessible={false} importantForAccessibility="no-hide-descendants">
      {figure}
    </View>
  );
}

/** Las piezas seguidas que se mueven igual van juntas en una sola vista. */
export function runsOf(layers: ReadonlyArray<{ name: string; group: LayerGroup }>): Array<{ key: string; group: LayerGroup; names: string[] }> {
  const runs: Array<{ key: string; group: LayerGroup; names: string[] }> = [];
  const seen = new Map<LayerGroup, number>();
  for (const { name, group } of layers) {
    const last = runs[runs.length - 1];
    if (last?.group === group) {
      last.names.push(name);
      continue;
    }
    const n = seen.get(group) ?? 0;
    seen.set(group, n + 1);
    runs.push({ key: `${group}-${n}`, group, names: [name] });
  }
  return runs;
}

/** El hueco que ocupa una pieza: «hat-straw» y «hat-felt-cream» son el mismo. */
export function slotOf(name: string): string {
  const eye = /^(?:eyes|lids)-\w+-(left|right)$/.exec(name);
  if (eye) return `eye-${eye[1]}`;
  const hand = /^hand-\w+-(under|long|short|bare)-\w+-(left|right)$/.exec(name);
  if (hand) return hand[1] === "under" ? "hand-under" : "hand-over";
  const [a] = name.split("-");
  return a === "shade" || a === "extra" || a === "brows" || a === "pupils" || a === "shines" ? name : a;
}
