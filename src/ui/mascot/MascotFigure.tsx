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
 * cuándo. Con «Quitar animaciones» se queda quieto.
 *
 * Es decorativo para TalkBack: lo que hay que saber lo dice el texto de al lado.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, Image, PixelRatio, StyleSheet, View, type ImageStyle } from "react-native";
import { FACES, freeArms, layersOf, LIGHT_COLOR, REACH, splitOption, TWO_HANDED, type LayerGroup, type MascotFace, type MascotLook, type Side } from "../../mascot/look";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { useReducedMotion } from "../kit/useReducedMotion";
import { MASCOT_GLOW, MASCOT_LAYERS, MASCOT_SHADOW, type LayerName } from "./layers.generated";
import { BROW_AT, EYE_AT, GRID, LIGHT_AT, SHOULDERS, SPROUT_AT } from "./measures.generated";
import { placed, type Box, type Point } from "./placed";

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
const tide = (v: Animated.Value, ms: number) => Animated.loop(Animated.sequence([go(v, 1, ms / 2), go(v, 0, ms / 2)]));

type Moves = Array<Record<string, unknown>>;
const NOWHERE: Point = { x: 0, y: 0 };

/** Un giro o un escalado alrededor de un punto de la cuadrícula. */
function around(point: Point, k: number, moves: Moves): Moves {
  const dx = (point.x - GRID / 2) * k;
  const dy = (point.y - GRID / 2) * k;
  return [{ translateX: dx }, { translateY: dy }, ...moves, { translateX: -dx }, { translateY: -dy }];
}

type Motion = Record<"breath" | "sway" | "pulse" | "blink" | "gazeX" | "gazeY" | "jump" | "squash" | "lean" | "wag" | Side, Animated.Value>;

const newMotion = (): Motion => ({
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

/** Cuánto dura cada vaivén, según lo que esté haciendo. */
const TEMPO: Record<MascotMood, { breath: number; sway: number; pulse: number }> = {
  calm: { breath: 3800, sway: 4600, pulse: 3000 },
  waving: { breath: 3400, sway: 3600, pulse: 2600 },
  thinking: { breath: 3000, sway: 2200, pulse: 1100 },
  asleep: { breath: 6400, sway: 7600, pulse: 6400 },
  happy: { breath: 2600, sway: 1800, pulse: 1600 },
  sorry: { breath: 4400, sway: 6000, pulse: 4200 },
};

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

const greet = (m: Motion, arms: readonly Side[]) => {
  if (arms.length === 0) return Animated.sequence([tilt(m, 1, 300), tilt(m, -1, 300)]);
  return Animated.sequence([
    Animated.parallel([go(m.left, 1, 330, Easing.out(Easing.back(1.3))), go(m.lean, 0.5, 330)]),
    ...[1, -1, 1, -1].map((to) => go(m.wag, to, 190)),
    go(m.wag, 0, 130),
    Animated.delay(160),
    Animated.parallel([go(m.left, 0, 340), go(m.lean, 0, 340)]),
  ]);
};

const celebrate = (m: Motion, arms: readonly Side[]) =>
  Animated.sequence([
    Animated.parallel(arms.map((s) => go(m[s], 1, 220, Easing.out(Easing.back(1.4))))),
    hop(m),
    hop(m),
    Animated.parallel(arms.map((s) => go(m[s], 0, 320))),
  ]);

/** Dónde queda lo que lleva: a ratos lo mira. */
const HELD_AT: Point = { x: 0.85, y: 0.8 };
const READING: Point = { x: 0, y: 1 };

function useMotion(mood: MascotMood, still: boolean, arms: readonly Side[], rest: Point, held: Point | null, fidgety: boolean): Motion {
  const ref = useRef<Motion | null>(null);
  const m = (ref.current ??= newMotion());
  const free = arms.join();

  // Lo que va y viene sin parar: respirar, mecer el brote y el latido de la luz.
  useEffect(() => {
    if (still) {
      m.breath.setValue(0);
      m.sway.setValue(0.5);
      m.pulse.setValue(0.6);
      return;
    }
    const t = TEMPO[mood];
    const loops = [tide(m.breath, t.breath), tide(m.sway, t.sway), tide(m.pulse, t.pulse)];
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [m, mood, still]);

  // Lo que hace al empezar cada estado y, en calma, algún gesto suelto de vez en cuando.
  useEffect(() => {
    if (still) return;
    const hands = (free ? free.split(",") : []) as Side[];
    let act: Animated.CompositeAnimation | null = mood === "waving" ? greet(m, hands) : mood === "happy" ? celebrate(m, hands) : null;
    act?.start();
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (fidgety && (mood === "calm" || mood === "waving")) {
      const fidget = () => {
        const dice = Math.random();
        const side = Math.random() < 0.5 ? 1 : -1;
        act = dice < 0.45 ? tilt(m, side) : dice < 0.75 ? Animated.sequence([go(m.squash, -0.7, 420), Animated.delay(140), go(m.squash, 0, 360)]) : hop(m);
        act.start();
        timer = setTimeout(fidget, 9000 + Math.random() * 8000);
      };
      timer = setTimeout(fidget, 8000 + Math.random() * 5000);
    }
    return () => {
      clearTimeout(timer);
      act?.stop();
      [m.jump, m.squash, m.lean, m.wag, m.left, m.right].forEach((v) => v.setValue(0));
    };
  }, [m, mood, still, free, fidgety]);

  // Parpadear y mirar: a ratos, nunca con el mismo compás.
  const { x: restX, y: restY } = rest;
  const { x: heldX, y: heldY } = held ?? NOWHERE;
  useEffect(() => {
    if (still || mood === "asleep") {
      m.blink.setValue(0);
      m.gazeX.setValue(still ? restX : 0);
      m.gazeY.setValue(still ? restY : 0);
      return;
    }
    let blinkTimer: ReturnType<typeof setTimeout>;
    let gazeTimer: ReturnType<typeof setTimeout>;
    const blink = () => {
      const one = [go(m.blink, 1, 70), go(m.blink, 0, 110)];
      Animated.sequence(Math.random() < 0.18 ? [...one, Animated.delay(60), go(m.blink, 1, 70), go(m.blink, 0, 110)] : one).start();
      blinkTimer = setTimeout(blink, 2400 + Math.random() * 3800);
    };
    const look = (x: number, y: number) => Animated.parallel([go(m.gazeX, x, 360), go(m.gazeY, y, 360)]).start();
    let away = false;
    const gaze = () => {
      if (mood === "thinking") {
        const side = Math.random() < 0.5 ? -1 : 1;
        look(side * (0.35 + Math.random() * 0.45), -0.9);
        gazeTimer = setTimeout(gaze, 1500 + Math.random() * 1300);
        return;
      }
      away = !away;
      const curious = heldY !== 0 && Math.random() < 0.5;
      // Lo que lleva entre las dos manos lo lee: de un lado al otro.
      if (away && curious) look(heldX || (Math.random() < 0.5 ? -0.5 : 0.5), heldY);
      else if (away) look((Math.random() < 0.5 ? -1 : 1) * (0.4 + Math.random() * 0.6), -0.4 + Math.random() * 0.7);
      else look(restX, restY);
      gazeTimer = setTimeout(gaze, away ? (curious ? 1600 : 900) + Math.random() * 1300 : 3200 + Math.random() * 4600);
    };
    look(restX, restY);
    blinkTimer = setTimeout(blink, 1200 + Math.random() * 1600);
    gazeTimer = setTimeout(gaze, mood === "thinking" ? 60 : 2600);
    return () => {
      clearTimeout(blinkTimer);
      clearTimeout(gazeTimer);
    };
  }, [m, mood, still, restX, restY, heldX, heldY]);

  return m;
}

/** Cómo se mueve cada grupo de piezas. */
function useGroupStyles(m: Motion, k: number, look: MascotLook, face: MascotFace): Record<LayerGroup | "root" | "shadow" | "glow", object> {
  const { hat, outfit } = look;
  return useMemo(() => {
    const px = (v: Animated.Value, from: number, to: number) => v.interpolate({ inputRange: [0, 1], outputRange: [from * k, to * k] });
    const gaze = (v: Animated.Value, reach: number) => v.interpolate({ inputRange: [-1, 1], outputRange: [-reach * k, reach * k] });
    // Al respirar crece un poco desde los pies, y lo de arriba sube con él.
    const rise = px(m.breath, 0, -5);
    // Al mirar a un lado la cabeza gira un poco: la cara y el sombrero se corren, y dentro de los ojos, las pupilas.
    const lift = (reach: Point, up: Animated.AnimatedInterpolation<number>): Moves => [{ translateX: gaze(m.gazeX, reach.x) }, { translateY: Animated.add(gaze(m.gazeY, reach.y), up) }];
    const breathe: Moves = around(FEET, k, [{ scaleY: m.breath.interpolate({ inputRange: [0, 1], outputRange: [1, 1.009] }) }]);
    const spec = FACES[face];
    // Lo de dentro del ojo se corre antes de cerrar el párpado: al parpadear no se sale.
    const eye = (inside?: Point): Moves => [
      ...lift(REACH.face, rise),
      ...around(EYES, k, [{ scaleY: m.blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.07] }) }]),
      ...(inside ? [{ translateX: gaze(m.gazeX, inside.x - REACH.face.x) }, { translateY: gaze(m.gazeY, inside.y - REACH.face.y) }] : []),
    ];

    const brow = (side: Side) => {
      const b = spec.brows?.[side] ?? { up: 0, turn: 0 };
      return { transform: [...lift(REACH.face, rise), { translateY: -b.up * k }, ...around(BROW_AT[side], k, [{ rotate: `${b.turn}deg` }])] };
    };
    // En reposo el brazo se mece con la respiración; al levantarlo sale girando
    // y le toma el relevo el brazo pintado arriba, que llega girando también.
    const low = (side: Side) => {
      const s = side === "left" ? 1 : -1;
      const at = SHOULDERS[`rest-${side}`];
      return {
        opacity: m[side].interpolate({ inputRange: [0, 0.4, 0.55, 1], outputRange: [1, 1, 0, 0], extrapolate: "clamp" }),
        transform: [
          { translateY: px(m.breath, 0, -3) },
          ...around(at, k, [{ rotate: Animated.add(m.breath.interpolate({ inputRange: [0, 1], outputRange: [0, 2 * s] }), m[side].interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 48 * s, 48 * s] })).interpolate({ inputRange: [-90, 90], outputRange: ["-90deg", "90deg"] }) }]),
        ],
      };
    };
    const high = (side: Side) => {
      const s = side === "left" ? 1 : -1;
      const at = SHOULDERS[`up-${side}`];
      const turn = Animated.add(m[side].interpolate({ inputRange: [0, 0.4, 1], outputRange: [-52 * s, -52 * s, 0] }), Animated.multiply(m.wag, 13));
      return {
        opacity: m[side].interpolate({ inputRange: [0, 0.4, 0.55, 1], outputRange: [0, 0, 1, 1], extrapolate: "clamp" }),
        transform: [{ translateY: px(m.breath, 0, -3) }, ...around(at, k, [{ rotate: turn.interpolate({ inputRange: [-90, 90], outputRange: ["-90deg", "90deg"] }) }])],
      };
    };
    const shade = (side: Side) => ({ opacity: m[side].interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: "clamp" }), transform: breathe });
    const tip = SPROUT_AT[hat] ?? { x: 0, y: 0 };
    const chest = LIGHT_AT[splitOption(outfit).kind] ?? LIGHT_AT.base;
    const glowing: Moves = [{ translateY: px(m.breath, 0, -3) }];

    return {
      root: {
        transform: [
          { translateY: px(m.jump, 0, -46) },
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
      sprout: { transform: [...lift(REACH.face, rise), ...around({ x: STEM.x + tip.x, y: STEM.y + tip.y }, k, [{ rotate: m.sway.interpolate({ inputRange: [0, 1], outputRange: ["-3.8deg", "3.8deg"] }) }])] },
      body: { transform: breathe },
      face: { transform: lift(REACH.face, rise) },
      eyes: { transform: eye() },
      pupils: { transform: eye(REACH.pupils) },
      shines: { transform: eye(REACH.shines) },
      "brow-left": brow("left"),
      "brow-right": brow("right"),
      mouth: { transform: lift(REACH.mouth, rise) },
      chest: { transform: glowing },
      hat: { transform: lift(REACH.face, rise) },
      held: { transform: [{ translateY: px(m.breath, 0, -4) }] },
      "arm-left": low("left"),
      "arm-right": low("right"),
      "arm-left-up": high("left"),
      "arm-right-up": high("right"),
      "shade-left": shade("left"),
      "shade-right": shade("right"),
      glow: {
        opacity: m.pulse.interpolate({ inputRange: [0, 1], outputRange: [0.42, 0.95] }),
        transform: [...glowing, ...around(chest, k, [{ scale: m.pulse.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1.06] }) }])],
      },
    };
  }, [m, k, hat, outfit, face]);
}

/** El recuadro de una pieza, ajustado a píxeles enteros para que no bailen entre sí. */
function box(b: Box, k: number): ImageStyle {
  const r = PixelRatio.roundToNearestPixel;
  const left = r(b.x * k);
  const top = r(b.y * k);
  return { position: "absolute", left, top, width: r((b.x + b.w) * k) - left, height: r((b.y + b.h) * k) - top };
}

/** Una pieza. Al cambiarla, la anterior se queda debajo hasta que la nueva está pintada. */
function Piece({ name, look, face, k, onReady }: { name: LayerName; look: MascotLook; face: MascotFace; k: number; onReady: () => void }) {
  const [shown, setShown] = useState<{ name: LayerName; look: MascotLook }>({ name, look });
  const draw = (n: LayerName, l: MascotLook, onLoad?: () => void) => <Image key={n} source={MASCOT_LAYERS[n].src} onLoad={onLoad} fadeDuration={0} resizeMode="stretch" style={box(placed(n, MASCOT_LAYERS[n], l, face), k)} />;
  return (
    <>
      {shown.name !== name && draw(shown.name, shown.look)}
      {draw(name, look, () => {
        setShown({ name, look });
        onReady();
      })}
    </>
  );
}

/** Las caras que pone al tocarlo, una tras otra. */
const TOUCHED: readonly MascotFace[] = ["joyful", "loving", "wink", "starry"];
const FACE: Record<MascotMood, MascotFace | null> = { calm: null, waving: null, thinking: "curious", asleep: "sleepy", happy: "joyful", sorry: "sad" };
/** Desde este tamaño se le nota un gesto suelto. */
const FIDGET_FROM = 100;

export function MascotFigure({ look, size, mood = "calm", playful = false, onTouch, cheer, still = false, testID }: Props) {
  const reduced = useReducedMotion();
  const quiet = still || reduced;
  const k = size / GRID;

  const [touched, setTouched] = useState<MascotFace | null>(null);
  const face: MascotFace = touched ?? FACE[mood] ?? look.face;
  const arms = useMemo(() => freeArms(look), [look]);
  const held = look.object === "none" ? null : TWO_HANDED.has(look.object) ? READING : HELD_AT;
  const m = useMotion(mood, quiet, arms, FACES[face].gaze ?? NOWHERE, held, playful && size >= FIDGET_FROM);
  const move = useGroupStyles(m, k, look, face);

  const calm = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(calm.current), []);
  const jump = useCallback(() => {
    if (!quiet) hop(m).start();
  }, [m, quiet]);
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

  // Los brazos de arriba solo se cargan donde de verdad se van a levantar.
  const raises = !quiet && (mood === "waving" || mood === "happy");
  const layers = layersOf(look, face, raises ? (mood === "waving" ? arms.slice(0, 1) : arms) : []);

  // Se enseña entero o no se enseña: las piezas no aparecen una a una.
  const [ready, setReady] = useState(false);
  const painted = useRef(0);
  const total = useRef(layers.length);
  const onReady = useCallback(() => {
    painted.current += 1;
    if (painted.current >= total.current) setReady(true);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 450);
    return () => clearTimeout(t);
  }, []);

  const figure = (
    <View style={{ width: size, height: size, opacity: ready ? 1 : 0 }} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" testID={testID}>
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
