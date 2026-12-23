/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * PanicButton — 0.1.46, botón de pánico (como Briar).
 *
 * Mantenerlo pulsado 3 segundos borra TODOS los datos de NIDO (chats,
 * contactos, claves, memoria, modelos) con el mismo borrado verificado de
 * "Borrar todos los datos", pero sin pedir huella ni confirmación: en una
 * emergencia no hay tiempo. Soltarlo antes de los 3 s no hace nada. Solo
 * aparece si el usuario lo activó en Ajustes.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View } from "react-native";
import { Pressable } from "./Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme/ThemeContext";
import { kitColors } from "../kit/colors";
import { NidoIcon } from "./icons/NidoIcon";
import { impact, ImpactFeedbackStyle, notification, NotificationFeedbackType } from "../../services/haptics";
import { userFacingError } from "../userFacingError";
import { fontFamilies } from "../theme/typography";
import { scaledFont } from "../theme/scaledFont";
import { SPARE } from "../kit/theme";

export const PANIC_HOLD_MS = 3000;

interface Props {
  /** Se llama tras un borrado completo (la app vuelve al asistente inicial). */
  onWiped: () => void;
  /** Se llama si el borrado falla (con el mensaje de error). */
  onError?: (message: string) => void;
}

export function PanicButton({ onWiped, onError }: Props) {
  const { t, i18n } = useTranslation();
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const progress = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [wiping, setWiping] = useState(false);

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    progress.stopAnimation();
    progress.setValue(0);
  }, [progress]);

  useEffect(() => cancel, [cancel]);

  const wipe = useCallback(async () => {
    timer.current = null;
    setWiping(true);
    notification(NotificationFeedbackType.Warning);
    try {
      const { resetAllAppData } = await import("../../services/appReset");
      await resetAllAppData();
      onWiped();
    } catch (e) {
      console.warn("[pánico] el borrado no terminó:", e instanceof Error ? e.message : String(e));
      setWiping(false);
      progress.setValue(0);
      // Empezado y sin terminar: App lo termina antes de dejar seguir.
      const pending = await import("../../services/appReset").then((m) => m.wipeInterrupted()).catch(() => true); // silencio-justificado: sin poder leer el marcador se trata como a medias, que es lo seguro
      if (pending) onWiped();
      else onError?.(userFacingError(t, e, i18n.language));
    }
  }, [onWiped, onError, progress, t, i18n]);

  const start = useCallback(() => {
    if (wiping) return;
    cancel();
    impact(ImpactFeedbackStyle.Heavy); // se nota que empezó la cuenta
    Animated.timing(progress, { toValue: 1, duration: PANIC_HOLD_MS, useNativeDriver: false }).start();
    timer.current = setTimeout(() => void wipe(), PANIC_HOLD_MS);
  }, [cancel, progress, wipe, wiping]);

  // S-03: la etiqueta es texto carmesí menudo. En Night, crimson.600
  // como texto no llega a AA (2.83–4.02) y crimson.400 sí (4.65–6.62),
  // sin tocar ningún token; en Daylight crimson.600 pasa y se queda.
  const crimsonTextColor = colors.id === "nightgarden" ? kc.dangerText : kc.dangerText;

  const styles = useMemo(
    () =>
      StyleSheet.create({
        btn: {
          minWidth: 48,
          height: 48,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: kc.danger,
          overflow: "hidden",
          justifyContent: "center",
          alignItems: "center",
          flexDirection: "row",
          gap: 4,
          paddingHorizontal: 10,
        },
        fill: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: kc.danger },
        label: { color: crimsonTextColor, fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 12), fontWeight: "700", ...SPARE },
      }),
    [colors, typography],
  );

  return (
    <Pressable
      onPressIn={start}
      onPressOut={cancel}
      disabled={wiping}
      accessibilityRole="button"
      accessibilityLabel={t("panic.buttonLabel")}
      accessibilityHint={t("panic.buttonHint")}
      // TalkBack: la acción "mantener pulsado" del lector de pantalla borra
      // directamente (ese gesto ya es deliberado; no hay 3 s que mantener).
      accessibilityActions={[{ name: "longpress", label: t("panic.buttonLabel") }]}
      onAccessibilityAction={(e) => {
        if (e.nativeEvent.actionName === "longpress" && !wiping) void wipe();
      }}
      hitSlop={6}
    >
      <View style={styles.btn}>
        <Animated.View
          style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
        />
        {/* 0.1.55: a shield, not «SOS»: the Emergency tab is where you ask for help. */}
        <NidoIcon name="security" size={14} color={crimsonTextColor} />
        <Text style={styles.label}>{wiping ? t("panic.wiping") : t("panic.short")}</Text>
      </View>
    </Pressable>
  );
}
