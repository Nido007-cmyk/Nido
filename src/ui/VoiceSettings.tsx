/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, Switch } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { makeSurfaces, MIN_TOUCH } from "./theme/surfaces";
import { NidoIcon } from "./components/icons/NidoIcon";
import { voiceEngineState } from "../voice/VoiceInput";
import type { VoiceEngineState } from "../voice/voicePolicy";
import {
  getVoiceInputEnabled,
  setVoiceInputEnabled,
  getVoiceOnDeviceOnly,
  setVoiceOnDeviceOnly,
} from "../models/settings";
import {
  getReadAloudEnabled,
  setReadAloudEnabled,
} from "../models/settings";

// Haptic feedback is an app-wide setting (src/services/haptics.ts), not
// voice-specific — its toggle lives in the Display & Theme section now
// (ModelSetupScreen.tsx), alongside the rest of the interface/feedback
// preferences, not here.
export function VoiceSettings({
  whisperPresent = false,
  whisperCard,
  kokoroReady = false,
  kokoroCards,
}: {
  /** 0.1.125: el modelo de voz Whisper está descargado (el dictado lo usa primero). */
  whisperPresent?: boolean;
  /** 0.1.125: la tarjeta del catálogo para descargar o quitar Whisper. */
  whisperCard?: React.ReactNode;
  /** Voz Kokoro: están el modelo y la voz del idioma de la app (la lectura los usa primero). */
  kokoroReady?: boolean;
  /** Voz Kokoro: las tarjetas del catálogo del modelo y de las voces. */
  kokoroCards?: React.ReactNode;
} = {}) {
  const { t } = useTranslation();
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const [engine, setEngine] = useState<VoiceEngineState | null>(null);
  const [onDeviceOnly, setOnDeviceOnly] = useState(true);
  const [enabled, setEnabled] = useState(true);
  // FIX 2026-10-09 (UI-AUDIT): exponer el switch de lectura en voz alta.
  // El backend (src/voice/tts.ts, expo-speech: la voz del sistema puede
  // ser de red según el motor, sin promesa de offline) y los 3 call sites
  // en ChatScreen ya existen; solo faltaba la superficie.
  const [readAloud, setReadAloud] = useState(false);

  useEffect(() => {
    voiceEngineState().then(setEngine).catch(() => setEngine("none"));
    getVoiceOnDeviceOnly().then(setOnDeviceOnly).catch(() => {});
    getVoiceInputEnabled().then(setEnabled);
    getReadAloudEnabled().then(setReadAloud);
  }, []);

  const toggle = async (value: boolean) => {
    const prev = enabled;
    setEnabled(value);
    try {
      await setVoiceInputEnabled(value);
    } catch {
      // FIX 2026-10-09 (UI-AUDIT/F4): revertir si no se pudo persistir.
      setEnabled(prev);
    }
  };

  const toggleOnDeviceOnly = async (value: boolean) => {
    const prev = onDeviceOnly;
    setOnDeviceOnly(value);
    try {
      await setVoiceOnDeviceOnly(value);
    } catch {
      setOnDeviceOnly(prev);
    }
  };

  const toggleReadAloud = async (value: boolean) => {
    // Optimista con reversión: si la persistencia falla, restaurar visual.
    const prev = readAloud;
    setReadAloud(value);
    try {
      await setReadAloudEnabled(value);
    } catch {
      setReadAloud(prev);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <NidoIcon name="mic" size={18} />
        <Text style={styles.title}>{t("voiceSettings.title")}</Text>
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.enabledLabel")}</Text>
          <Text style={styles.rowValue}>{t("voiceSettings.enabledValue")}</Text>
        </View>
        <Switch accessibilityLabel={t("voiceSettings.enabledLabel")} value={enabled} onValueChange={toggle} trackColor={{ false: colors.border.elevated, true: kc.accent }}
            thumbColor={colors.bg.card} />
      </View>

      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.speechEngineLabel")}</Text>
          <Text style={styles.rowValue}>
            {whisperPresent
              ? t("voiceSettings.engineWhisper")
              : engine == null
              ? t("voiceSettings.checking")
              : engine === "onDevice"
                ? t("voiceSettings.engineOnDevice")
                : engine === "system"
                  ? t("voiceSettings.engineSystem")
                  : t("voiceSettings.unavailable")}
          </Text>
        </View>
      </View>
      {engine === "none" && !whisperPresent && <Text style={styles.note}>{t("voiceSettings.unavailableNote")}</Text>}

      {/* 0.1.125: Whisper, el dictado en el teléfono que no depende de Android. */}
      {whisperCard ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.whisperLabel")}</Text>
          <Text style={styles.rowValue}>{t("voiceSettings.whisperValue")}</Text>
          {whisperCard}
        </View>
      ) : null}

      {/* Auditoría 2026-10-29: solo el reconocedor del teléfono, salvo que la persona elija otra cosa. */}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.onDeviceOnlyLabel")}</Text>
          <Text style={styles.rowValue}>{t("voiceSettings.onDeviceOnlyValue")}</Text>
        </View>
        <Switch
          value={onDeviceOnly}
          onValueChange={toggleOnDeviceOnly}
          trackColor={{ false: colors.border.elevated, true: kc.accent }}
          thumbColor={colors.bg.card}
          accessibilityLabel={t("voiceSettings.onDeviceOnlyLabel")}
        />
      </View>
      {engine === "system" && onDeviceOnly && !whisperPresent && (
        <Text style={styles.note}>{t("voiceSettings.onlineOnlyNote")}</Text>
      )}

      {/* FIX 2026-10-09 (UI-AUDIT): lectura en voz alta (TTS del sistema). */}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.readAloudLabel")}</Text>
          <Text style={styles.rowValue}>{t("voiceSettings.readAloudValue")}</Text>
        </View>
        <Switch
          value={readAloud}
          onValueChange={toggleReadAloud}
          trackColor={{ false: colors.border.elevated, true: kc.accent }}
            thumbColor={colors.bg.card}
          accessibilityLabel={t("voiceSettings.readAloudLabel")}
        />
      </View>

      {/* Voz Kokoro: con qué voz se lee, y las tarjetas para descargarla. */}
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.readAloudEngineLabel")}</Text>
          <Text style={styles.rowValue}>
            {kokoroReady ? t("voiceSettings.readAloudEngineKokoro") : t("voiceSettings.readAloudEngineSystem")}
          </Text>
        </View>
      </View>
      {kokoroCards ? (
        <View style={{ gap: 6 }}>
          <Text style={styles.rowLabel}>{t("voiceSettings.kokoroLabel")}</Text>
          <Text style={styles.rowValue}>{t("voiceSettings.kokoroValue")}</Text>
          {kokoroCards}
        </View>
      ) : null}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const ui = makeSurfaces(colors, typography);
  return StyleSheet.create({
    // Va dentro de una sección plegable que ya es la tarjeta: sin borde propio.
    card: { paddingHorizontal: 16, paddingVertical: 12, gap: 12 },
    titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    title: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    row: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: MIN_TOUCH },
    rowLabel: { ...typography.ui.body, color: colors.text.primary, fontWeight: "600" },
    rowValue: { ...typography.ui.caption, color: colors.text.secondary, marginTop: 2 },
    note: { ...typography.ui.caption, color: colors.text.muted },
  });
};
