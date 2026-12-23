/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useRef } from "react";
import { View, Text, StyleSheet, Animated } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { radii } from "./theme/spacing";
import { NidoIcon, type IconName } from "./components/icons/NidoIcon";
import { kitColors } from "./kit/colors";
import { useReducedMotion } from "./kit/useReducedMotion";
import { scaledFont } from "./theme/scaledFont";
import { SPARE } from "./kit/theme";

export type ProcessingStatus =
  | "idle"
  | "retrieving"
  | "thinking"
  | "generating"
  | "working"
  | "waiting_approval"
  | "completed"
  | "failed"
  | "offline"
  | "stopped";

function BouncingDot({ delay }: { delay: number }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const y = useRef(new Animated.Value(0)).current;
  // UI común (fase 2): con «reducir movimiento» los puntos se quedan quietos.
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(y, { toValue: -4, duration: 300, useNativeDriver: true }),
        Animated.timing(y, { toValue: 0, duration: 300, useNativeDriver: true }),
        Animated.delay(400 - delay),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [delay, y, reduced]);

  return <Animated.View style={[styles.dot, { transform: [{ translateY: y }] }]} />;
}

/**
 * Icono de cada estado activo, al lado del texto (nunca un emoji dentro
 * de la cadena traducida). Los estados terminales llevan solo el punto.
 */
export const STATUS_ICON: Partial<Record<Exclude<ProcessingStatus, "idle">, IconName>> = {
  retrieving: "search",
  thinking: "thinking",
  generating: "bolt",
};

export function ProcessingIndicator({
  status,
  label,
  icon,
}: {
  status: Exclude<ProcessingStatus, "idle">;
  label?: string;
  /** Sustituye al icono del estado (p. ej. investigación a fondo). */
  icon?: IconName;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const STATUS_LABEL: Record<Exclude<ProcessingStatus, "idle">, string> = {
    retrieving: t("processingIndicator.retrieving"),
    thinking: t("processingIndicator.thinking"),
    generating: t("processingIndicator.generating"),
    working: t("processingIndicator.working"),
    waiting_approval: t("processingIndicator.waitingApproval"),
    completed: t("processingIndicator.completed"),
    failed: t("processingIndicator.failed"),
    offline: t("processingIndicator.offline"),
    stopped: t("processingIndicator.stopped"),
  };
  const pulse = useRef(new Animated.Value(0.4)).current;
  const reduced = useReducedMotion();
  const k = kitColors(colors.id);

  useEffect(() => {
    if (reduced) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 600, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 600, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);

  // La investigación a fondo también llega como «thinking».
  const isDeep = status === "thinking";
  const shownIcon = icon ?? STATUS_ICON[status];

  // Terminal states (completed/failed/stopped/offline) don't animate
  // Active states (thinking/working/generating/retrieving/waiting_approval) pulse
  const isTerminal = ["completed", "failed", "stopped", "offline"].includes(status);
  const isWaiting = status === "waiting_approval";

  return (
    <View style={styles.row}>
      <Animated.View
        style={[
          styles.statusDot,
          isDeep ? styles.statusDotFrontier : styles.statusDotEmerald,
          isWaiting && styles.statusDotWaiting,
          status === "failed" && styles.statusDotFailed,
          status === "completed" && styles.statusDotCompleted,
          (status === "stopped" || status === "offline") && styles.statusDotNeutral,
          !isTerminal && { opacity: pulse },
        ]}
      />
      {shownIcon ? (
        <NidoIcon
          name={shownIcon}
          size={16}
          color={k.accentText}
          goldColor={k.accentText}
        />
      ) : null}
      <Text
        style={[
          styles.label,
          isDeep ? styles.labelFrontier : styles.labelDefault,
        ]}
      >
        {label ?? STATUS_LABEL[status]}
      </Text>
      {!isTerminal && (
        <View style={styles.dots}>
          <BouncingDot delay={0} />
          <BouncingDot delay={130} />
          <BouncingDot delay={260} />
        </View>
      )}
    </View>
  );
}

// UI común (fase 2, chat): los puntos y el texto con los colores del kit.
const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 4,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusDotEmerald: {
    backgroundColor: k.accent,
  },
  statusDotFrontier: {
    backgroundColor: k.accent,
  },
  statusDotWaiting: {
    backgroundColor: k.warningIcon,
  },
  statusDotFailed: {
    backgroundColor: k.danger,
  },
  statusDotCompleted: {
    backgroundColor: k.accent,
  },
  statusDotNeutral: {
    backgroundColor: colors.text.dim,
  },
  label: {
    ...typography.ui.body,
    fontSize: scaledFont(typography, 13),
    ...SPARE,
  },
  labelDefault: {
    color: k.textSecondary,
  },
  labelFrontier: {
    color: k.accentText,
    fontWeight: "600",
  },
  dots: {
    flexDirection: "row",
    gap: 4,
    marginLeft: 2,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: k.accent,
  },
});
};
