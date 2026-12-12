/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Inicio del chat vacío (antes el ListEmptyComponent en línea de ChatScreen).
 */

import { View, Text } from "react-native";
import { Pressable } from "../components/Pressable";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { NidoIcon } from "../components/icons/NidoIcon";
import type { Colors } from "../theme/colors";
import { kitColors } from "../kit/colors";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { PrivateTextInput as TextInput } from "../components/PrivateTextInput";
import { type InputSource } from "../../agent/input/provenance";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import type { useTranslation } from "react-i18next";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface ChatHomeContext {
  styles: ChatScreenStyles;
  colors: Colors;
  t: TFunction;
  updateInput: (next: string, source?: InputSource | undefined) => void;
  inputRef: RefObject<TextInput | null>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
}

export function renderChatHome(ctx: ChatHomeContext) {
  const {
    styles,
    colors,
    t,
    updateInput,
    inputRef,
    setShowGuide,
  } = ctx;
  // UI común (fase 2, chat): las cuatro sugerencias comparten el acento del
  // kit. Antes «ideas» iba en ámbar, el color de aviso, sin serlo.
  const k = kitColors(colors.id);
  return (
    // 0.1.117 (UI nueva): inicio del chat. Las mismas cuatro
    // sugerencias de siempre (solo rellenan el campo), en
    // cuadrícula, y un enlace a la guía.
    <View style={styles.emptyState}>
      <Text style={[styles.homeGreeting, { color: colors.text.secondary }]}>
        {t("chatScreen.emptyTitle", "Hi, I'm NIDO")}
      </Text>
      <Text style={[styles.homeTitle, { color: colors.text.heading }]} accessibilityRole="header">
        {t("chatScreen.home.title")}
      </Text>
      <Text style={[styles.homeSubtitle, { color: colors.text.secondary }]}>
        {t("chatScreen.emptySubtitle", "Your private agent. Everything stays on this device.")}
      </Text>
      <View style={styles.suggestions}>
        {(
          [
            ["ideas", "reminder"],
            ["memory", "note"],
            ["knowledge", "documents"],
            ["pairing", "message"],
          ] as const
        ).map(([icon, key]) => (
          <Pressable
            key={key}
            onPress={() => {
              updateInput(t(`chatScreen.suggestions.${key}.prompt`), "example");
              requestAnimationFrame(() => inputRef.current?.focus());
            }}
            style={[styles.suggestion, { backgroundColor: k.cardBg, borderColor: k.cardBorder }]}
            accessibilityRole="button"
            accessibilityLabel={t(`chatScreen.suggestions.${key}.title`)}
            accessibilityHint={t(`chatScreen.suggestions.${key}.hint`)}
          >
            <View style={[styles.suggestionIcon, { backgroundColor: k.accentSoft }]}>
              <NidoIcon
                name={icon}
                size={19}
                color={k.accentText}
              />
            </View>
            <Text style={[styles.suggestionTitle, { color: colors.text.primary }]} numberOfLines={2}>
              {t(`chatScreen.suggestions.${key}.title`)}
            </Text>
            <Text style={[styles.suggestionHint, { color: colors.text.secondary }]} numberOfLines={2}>
              {t(`chatScreen.suggestions.${key}.hint`)}
            </Text>
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={() => {
          impact(ImpactFeedbackStyle.Light);
          setShowGuide(true);
        }}
        style={[styles.homeGuideLink, { borderColor: colors.border.default }]}
        accessibilityRole="button"
        accessibilityLabel={`${t("chatScreen.home.guideLead")} ${t("chatScreen.home.guideBody")}`}
        testID="chat-home-guide"
      >
        <NidoIcon name="compass" size={18} color={k.accentText} />
        <Text style={[styles.homeGuideText, { color: colors.text.primary }]}>
          <Text style={styles.homeGuideLead}>{t("chatScreen.home.guideLead")}</Text>
          {` ${t("chatScreen.home.guideBody")}`}
        </Text>
        <NidoIcon name="chev-right" size={14} color={colors.text.dim} />
      </Pressable>
    </View>
  );
}
