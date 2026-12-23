/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, StyleSheet, Animated, View, ActivityIndicator, Linking } from "react-native";
import { Alert } from "./kit/alert";
import { Pressable } from "./components/Pressable";
import { LinearGradient } from "expo-linear-gradient";
import { NidoIcon } from "./components/icons/NidoIcon";
import { voiceInputAvailability, cancelListening, startListening, stopListening, VoiceEvent, type WhisperHeld } from "../voice/VoiceInput";
import type { VoiceAvailability } from "../voice/voicePolicy";
import { dictationProblem } from "../voice/speechLanguage";
import { useTheme } from "./theme/ThemeContext";
import { kitColors } from "./kit/colors";
import { fontFamilies } from "./theme/typography";
import { openAndExpectReturn } from "../utils/systemDialogs";

/** Lo que hace el micrófono ahora mismo. */
export type DictationPhase = "listening" | "transcribing" | null;

interface Props {
  disabled?: boolean;
  onTranscript: (text: string) => void;
  /**
   * 0.1.128 (auditoría profunda H-1): avisa a la pantalla de chat de que el
   * dictado graba o transcribe, para que cierre el envío y la foto mientras
   * tanto (la transcripción de Whisper gasta ~388 MB).
   */
  onBusyChange?: (busy: boolean, phase: DictationPhase) => void;
  /** Un aviso que no pide respuesta («no oí nada»). */
  onNotice?: (text: string) => void;
  /** Abre Ajustes › Voz, donde está el dictado de NIDO (Whisper). */
  onOpenVoiceSettings?: () => void;
}

function AuraRing({ active, delay, colors }: { active: boolean; delay: number; colors: [string, string] }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      opacity.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.parallel([
          Animated.timing(scale, { toValue: 1.9, duration: 900, useNativeDriver: true }),
          Animated.timing(opacity, { toValue: 0, duration: 900, useNativeDriver: true }),
        ]),
        Animated.timing(scale, { toValue: 1, duration: 0, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 0, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, delay, scale, opacity]);

  return (
    <Animated.View
      style={[styles.ring, { opacity, transform: [{ scale }] }]}
      pointerEvents="none"
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.ringGradient}
      />
    </Animated.View>
  );
}

/**
 * Gemini-style glowing mic: idle is a sleek metallic-gradient circle;
 * listening expands garden-palette aura rings (emerald -> gold) that pulse
 * outward. Built with core Animated + expo-linear-gradient
 * (no react-native-reanimated) — see docs/MODELS.md for why.
 *
 * Backed by Android's built-in SpeechRecognizer with EXTRA_PREFER_OFFLINE
 * (src/voice/VoiceInput.ts) — not guaranteed available on GrapheneOS/
 * de-Googled builds; shows a clear "unavailable" message there instead of
 * pretending to listen.
 */
export function VoiceInputButton({ disabled, onTranscript, onBusyChange, onNotice, onOpenVoiceSettings }: Props) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const kc = kitColors(colors.id);
  // Garden-palette aura: emerald -> gold (theme-aware, replaces the old neon rainbow).
  const auraColors: [string, string] = [kc.accentText, colors.nidoIcon.gold];
  const [availability, setAvailability] = useState<VoiceAvailability | null>(null);
  const available = availability == null ? null : availability.available;
  const [listening, setListening] = useState(false);
  // 0.1.125: con Whisper, entre soltar y el texto hay unos segundos de
  // transcripción en el teléfono: se ve, y otro toque la corta.
  const [transcribing, setTranscribing] = useState(false);
  const pulse = useRef(new Animated.Value(1)).current;

  // H-1: la pantalla sabe si el dictado está en curso (y deja de estarlo al
  // desmontar el botón).
  const phase: DictationPhase = transcribing ? "transcribing" : listening ? "listening" : null;
  const onBusyChangeRef = useRef(onBusyChange);
  onBusyChangeRef.current = onBusyChange;
  useEffect(() => {
    onBusyChangeRef.current?.(phase !== null, phase);
  }, [phase]);
  // Al salir del chat el micrófono se cierra: nadie habla a una pantalla que ya no
  // está. Lo que ya se estaba transcribiendo termina y queda escrito en la caja.
  const listeningRef = useRef(false);
  listeningRef.current = listening;
  useEffect(
    () => () => {
      onBusyChangeRef.current?.(false, null);
      if (listeningRef.current) void cancelListening();
    },
    [],
  );

  useEffect(() => {
    voiceInputAvailability()
      .then(setAvailability)
      .catch(() => setAvailability({ available: false, reason: "noRecognizer" }));
  }, []);

  useEffect(() => {
    if (!listening) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 500, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 500, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  // Tras el «parar» de la persona, el error de Android al cortar no se cuenta.
  const stoppedByPerson = useRef(false);

  /** Ningún fallo del dictado se queda sin explicación (0.1.157). */
  const explain = (code: string, whisperHeld?: WhisperHeld) => {
    const problem = dictationProblem(code);
    if (problem === "permission") {
      // V-8: sin permiso de micrófono no basta con parar: se
      // dice qué pasó y se ofrece abrir los Ajustes de la app,
      // como hace el mapa con el permiso de ubicación.
      Alert.alert(t("voiceInputAlert.micDeniedTitle"), t("voiceInputAlert.micDeniedMessage"), [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("mapScreen.action.openAppSettings"),
          onPress: () => {
            openAndExpectReturn(() => Linking.openSettings()).catch((e: unknown) => {
              console.warn(`[voice] no se abrieron los ajustes: ${e instanceof Error ? e.message : String(e)}`);
            });
          },
        },
      ]);
    } else if (problem === "silence") {
      onNotice?.(t("voiceInputAlert.silence"));
    } else if (problem === "busy") {
      Alert.alert(t("voiceInputAlert.busyTitle"), t("voiceInputAlert.busyMessage"));
    } else if (problem === "language" && whisperHeld) {
      // VN-16: el dictado de NIDO ya está descargado; el aviso dice por
      // qué no dictó esta vez, en vez de ofrecer descargarlo.
      const held = whisperHeld === "memory" ? "Memory" : whisperHeld === "suspended" ? "Suspended" : "Failed";
      Alert.alert(t("voiceInputAlert.languageTitle"), t(`voiceInputAlert.languageHeld${held}Message`));
    } else {
      // El dictado de NIDO (Whisper) no depende del reconocedor del teléfono.
      Alert.alert(t(`voiceInputAlert.${problem}Title`), t(`voiceInputAlert.${problem}Message`), [
        { text: t("common.close"), style: "cancel" },
        ...(onOpenVoiceSettings ? [{ text: t("voiceInputAlert.openVoiceSettings"), onPress: onOpenVoiceSettings }] : []),
      ]);
    }
  };

  const handlePress = async () => {
    if (availability && !availability.available) {
      Alert.alert(
        t("voiceInputAlert.unavailableTitle"),
        availability.reason === "onlineOnly"
          ? t("voiceInputAlert.onlineOnlyMessage")
          : t("voiceInputAlert.unavailableMessage")
      );
      return;
    }
    if (transcribing) {
      await cancelListening();
      return;
    }
    if (listening) {
      stoppedByPerson.current = true;
      await stopListening();
      setListening(false);
      return;
    }
    stoppedByPerson.current = false;
    setListening(true);
    try {
      const result = await startListening((event: VoiceEvent) => {
        if (event.type === "error") {
          setListening(false);
          if (!stoppedByPerson.current) explain(event.code, event.whisperHeld);
        }
        if (event.type === "transcribing") {
          setListening(false);
          setTranscribing(true);
        }
        if (event.type === "result" && !event.text.trim()) onNotice?.(t("voiceInputAlert.silence"));
        // 0.1.125 (auditoría de la casa, E-1): Whisper falló y el dictado
        // sigue con el reconocedor de Android: hay que volver a hablar.
        if (event.type === "fallback") {
          setTranscribing(false);
          setListening(true);
          // H-1: si fue por memoria, no es un fallo de Whisper ni cuenta.
          if (event.stage === "memory") {
            Alert.alert(t("voiceInputAlert.fallbackMemoryTitle"), t("voiceInputAlert.fallbackMemoryMessage"));
          } else if (event.stage === "noSpace") {
            // VN-17: sin sitio para grabar; no cuenta como fallo de Whisper.
            Alert.alert(t("voiceInputAlert.fallbackNoSpaceTitle"), t("voiceInputAlert.fallbackNoSpaceMessage"));
          } else {
            Alert.alert(t("voiceInputAlert.fallbackTitle"), t("voiceInputAlert.fallbackMessage"));
          }
        }
      });
      if (result) onTranscript(result);
    } finally {
      setListening(false);
      setTranscribing(false);
    }
  };

  return (
    <View style={styles.container}>
      {[0, 300, 600].map((delay) => (
        <AuraRing key={delay} active={listening} delay={delay} colors={auraColors} />
      ))}
      <Animated.View style={{ transform: [{ scale: pulse }] }}>
        <Pressable accessibilityRole="button"
          accessibilityLabel={
            transcribing
              ? t("voiceInputAlert.cancelTranscribing")
              : listening
                ? t("voiceInputAlert.stopLabel")
                : t("voiceInputAlert.startLabel")
          }
          accessibilityState={{ busy: transcribing }}
          onPress={handlePress}
          disabled={disabled && phase === null}
          hitSlop={8}
          style={(disabled || available === false) && styles.btnDisabled}
        >
          <LinearGradient
            colors={listening ? auraColors : [colors.bg.input, colors.bg.input]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.btn}
          >
            {transcribing ? (
              <>
                <ActivityIndicator size={36} color={kc.accent} style={styles.spinner} />
                <NidoIcon name="stop" size={12} color={kc.accentText} />
              </>
            ) : listening ? (
              <Text style={styles.icon}>●</Text>
            ) : (
              <NidoIcon name="mic" size={20} color={kc.accentText} />
            )}
          </LinearGradient>
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  btnDisabled: { opacity: 0.4 },
  spinner: { position: "absolute" },
  icon: { fontFamily: fontFamilies.sans, fontSize: 16, color: "#fff" },
  ring: {
    position: "absolute",
    width: 40,
    height: 40,
    borderRadius: 20,
  },
  ringGradient: {
    width: "100%",
    height: "100%",
    borderRadius: 20,
  },
});
