/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El botón de enviar ya una emergencia mientras NIDO escribe (programa bounty,
 * tanda 2). IN-15 (auditoría 2026-12-23): la barra miraba si lo tecleado era una
 * emergencia en cada pintado, es decir, en cada tecla; con un texto largo pegado,
 * cada mirada costaba decenas de milisegundos y escribir iba a saltos. Ahora un
 * texto corto se mira al momento y una sola vez por texto; uno largo, cuando se
 * deja de teclear. Lo que cuenta como emergencia no cambia (isEmergencyText).
 */
import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import { Pressable } from "../components/Pressable";
import { isEmergencyText, type GateLang } from "../../routing/emergencyGate";

/** Hasta aquí el texto se mira al momento: cuesta uno o dos milisegundos. */
export const EMERGENCY_CHECK_NOW_CHARS = 600;
/** Más largo, se mira cuando se deja de teclear este rato. */
export const EMERGENCY_CHECK_PAUSE_MS = 250;

/** ¿Lo tecleado es una emergencia para las rutas fijas? Solo mientras `active`. */
export function useEmergencyText(input: string, lang: GateLang, active: boolean): boolean {
  const now = input.length <= EMERGENCY_CHECK_NOW_CHARS;
  const quick = useMemo(() => active && now && isEmergencyText(input, lang), [active, now, input, lang]);
  const [late, setLate] = useState<{ text: string; lang: GateLang; hit: boolean } | null>(null);
  useEffect(() => {
    if (!active || now) return;
    const timer = setTimeout(() => setLate({ text: input, lang, hit: isEmergencyText(input, lang) }), EMERGENCY_CHECK_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [active, now, input, lang]);
  if (!active) return false;
  return now ? quick : late !== null && late.text === input && late.lang === lang && late.hit;
}

export const EmergencySend = memo(function EmergencySend({
  generating,
  input,
  lang,
  onPress,
  style,
  label,
  children,
}: {
  generating: boolean;
  input: string;
  lang: GateLang;
  onPress: () => unknown;
  style: StyleProp<ViewStyle>;
  label: string;
  /** El icono del botón. */
  children: ReactNode;
}) {
  if (!useEmergencyText(input, lang, generating)) return null;
  return (
    <Pressable accessibilityRole="button" style={style} onPress={() => void onPress()} hitSlop={8} accessibilityLabel={label}>
      {children}
    </Pressable>
  );
});
