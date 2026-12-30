/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NidoMascot — la mascota de NIDO con roles consistentes.
 *
 * La mascota es identidad de producto, no decoración: cada aparición tiene
 * un rol definido. Esto evita el uso arbitrario ("pegar la mascota en todas
 * las pantallas") y mantiene el tono adulto, calmado y profesional de NIDO.
 *
 * Roles:
 * - brand:      marca pequeña en headers (identidad, no mensaje).
 * - welcome:    bienvenida / onboarding / primer contacto. Saluda.
 * - guide:      orientación en empty states (qué aparecerá, siguiente paso).
 * - waiting:    espera / procesando (momentos de pausa del agente). Piensa.
 * - success:    confirmación sutil de un logro. Da un par de saltos.
 * - recovery:   problema / recuperación / "reintentar" (tono honesto, calmado).
 * - connection: momentos NIDO↔NIDO (pairing, negociación, pack sharing).
 *
 * Si la persona pidió esconderlo (Ajustes › Tu mascota), no sale, salvo en su
 * propia tarjeta de Ajustes (`always`), que es donde se vuelve a encender.
 *
 * Si puede saltar, deja encima el aire del salto (`hopRoom`), para que
 * el brote no se salga ni se corte en lo alto.
 *
 * Sale con la ropa que eligió la persona (Ajustes › Aspecto › Tu mascota). En
 * pequeño es una sola imagen; desde FIGURE_FROM, la figura viva. Siempre entero:
 * ni recortado ni dentro de un círculo.
 * Decorativa para accesibilidad: el texto adyacente siempre lleva el mensaje.
 */

import React from "react";
import { Image, View } from "react-native";
import { isOfficial } from "../../../mascot/look";
import { avatarUri } from "../../mascot/avatar";
import { useMascotHidden, useMascotLook } from "../../mascot/lookStore";
import { MascotFigure, type MascotMood } from "../../mascot/MascotFigure";
import { hopRoom } from "../../mascot/hop";

export type MascotRole =
  | "brand"
  | "welcome"
  | "guide"
  | "waiting"
  | "success"
  | "recovery"
  | "connection";

/** Tamaño por defecto de cada rol (se puede override con `size`). */
const ROLE_SIZE: Record<MascotRole, number> = {
  brand: 28,
  welcome: 132,
  guide: 112,
  waiting: 72,
  success: 140,
  recovery: 64,
  connection: 112,
};

/** Lo que hace NIDO en cada momento. */
const ROLE_MOOD: Record<MascotRole, MascotMood> = {
  brand: "calm",
  welcome: "waving",
  guide: "calm",
  waiting: "thinking",
  success: "happy",
  recovery: "sorry",
  connection: "waving",
};

/** Desde aquí se distinguen las piezas y se mueve; por debajo, una sola imagen. */
export const FIGURE_FROM = 56;

interface Props {
  role?: MascotRole;
  /** Override del tamaño por defecto del rol. */
  size?: number;
  /** Override de lo que está haciendo. */
  mood?: MascotMood;
  /** Salta y sonríe al tocarla. Se apaga donde el toque ya hace otra cosa. */
  playful?: boolean;
  onTouch?: () => void;
  /** Sale aunque la persona lo haya escondido: su tarjeta de Ajustes. */
  always?: boolean;
}

export function NidoMascot({ role = "guide", size, mood, playful = role !== "recovery", onTouch, always = false }: Props) {
  const look = useMascotLook();
  const hidden = useMascotHidden();
  if (hidden && !always) return null;
  const s = size ?? ROLE_SIZE[role];
  if (s >= FIGURE_FROM) {
    const moodNow = mood ?? ROLE_MOOD[role];
    const figure = <MascotFigure look={look} size={s} mood={moodNow} playful={playful} onTouch={onTouch} />;
    // Si puede saltar (al tocarlo, o celebrando), trae su aire encima: dentro
    // de una lista sin margen el brote se cortaba en lo alto del salto.
    return playful || moodNow === "happy" ? <View style={{ paddingTop: hopRoom(s) }}>{figure}</View> : figure;
  }
  return <Image source={isOfficial(look) ? require("../../../../assets/mascot/nido.webp") : { uri: avatarUri(look) }} style={{ width: s, height: s }} resizeMode="contain" fadeDuration={0} accessible={false} accessibilityIgnoresInvertColors />;
}
