/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Inicio del chat vacío: NIDO, su saludo y cuatro formas de empezar.
 *
 * NIDO ocupa lo que sobra y nunca sale cortado: se mide lo que hay y lo que
 * piden los textos (con la letra grande piden más), y si no queda sitio para
 * verlo entero, no sale.
 */

import { useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import { View, Text, useWindowDimensions } from "react-native";
import { Pressable } from "../components/Pressable";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { NidoIcon } from "../components/icons/NidoIcon";
import type { Colors } from "../theme/colors";
import { kitColors } from "../kit/colors";
import { PrivateTextInput as TextInput } from "../components/PrivateTextInput";
import { type InputSource } from "../../agent/input/provenance";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import { greetingAt, HomeMascot } from "./HomeMascot";
import { oneButtonPerRow } from "./homeFit";
import type { useTranslation } from "react-i18next";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface ChatHomeContext {
  styles: ChatScreenStyles;
  colors: Colors;
  t: TFunction;
  updateInput: (next: string, source?: InputSource | undefined) => void;
  inputRef: RefObject<TextInput | null>;
  setShowGuide: Dispatch<SetStateAction<boolean>>;
  openMascot: () => void;
  /** El alto que hay para el inicio, sin la cabecera, la caja ni el teclado. 0: todavía no se sabe. */
  room: number;
}

const STARTS = [
  ["bell", "reminder"],
  ["edit", "note"],
  ["knowledge", "documents"],
  ["chat", "message"],
] as const;

export function ChatHome({ ctx }: { ctx: ChatHomeContext }) {
  const {
    styles,
    colors,
    t,
    updateInput,
    inputRef,
    setShowGuide,
    openMascot,
    room,
  } = ctx;
  const [texts, setTexts] = useState(0);
  // Cada toque en el inicio despierta a NIDO si se había dormido.
  const [pokes, setPokes] = useState(0);
  const { width, fontScale } = useWindowDimensions();
  const alone = oneButtonPerRow({
    width,
    fontSize: Number(styles.suggestionTitle.fontSize),
    fontScale,
    labels: STARTS.map(([, key]) => t(`chatScreen.suggestions.${key}.title`)),
  });
  // UI común (fase 2, chat): las cuatro sugerencias comparten el acento del
  // kit. Antes «ideas» iba en ámbar, el color de aviso, sin serlo.
  const k = kitColors(colors.id);
  return (
    // Las cuatro formas de empezar solo rellenan el campo. Lo de la privacidad
    // ya lo dicen la cabecera y el pie de la caja: aquí no se repite.
    <View style={styles.emptyState} onTouchStart={() => setPokes((n) => n + 1)}>
      <HomeMascot onDress={openMascot} room={room > 0 && texts > 0 ? room - texts : null} poke={pokes} />
      <View style={styles.homeTexts} onLayout={(e) => setTexts(Math.ceil(e.nativeEvent.layout.height))}>
        <Text style={[styles.homeGreeting, { color: colors.text.secondary }]}>{t(`chatScreen.home.greeting.${greetingAt(new Date().getHours())}`)}</Text>
        <Text style={[styles.homeTitle, { color: colors.text.heading }]} accessibilityRole="header">
          {t("chatScreen.home.title")}
        </Text>
        <View style={styles.suggestions}>
          {STARTS.map(([icon, key]) => (
            <Pressable
              key={key}
              onPress={() => {
                updateInput(t(`chatScreen.suggestions.${key}.prompt`), "example");
                requestAnimationFrame(() => inputRef.current?.focus());
              }}
              style={[styles.suggestion, alone && styles.suggestionAlone, { backgroundColor: k.cardBg, borderColor: k.cardBorder }]}
              accessibilityRole="button"
              accessibilityLabel={t(`chatScreen.suggestions.${key}.title`)}
              accessibilityHint={t(`chatScreen.suggestions.${key}.hint`)}
            >
              <View style={[styles.suggestionIcon, { backgroundColor: k.accentSoft }]}>
                <NidoIcon name={icon} size={19} color={k.accentText} />
              </View>
              <Text style={[styles.suggestionTitle, { color: colors.text.primary }]}>{t(`chatScreen.suggestions.${key}.title`)}</Text>
            </Pressable>
          ))}
        </View>
        <Pressable
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            setShowGuide(true);
          }}
          style={styles.homeGuideLink}
          accessibilityRole="button"
          accessibilityLabel={`${t("chatScreen.home.guideLead")} ${t("chatScreen.home.guideBody")}`}
          testID="chat-home-guide"
        >
          <Text style={[styles.homeGuideText, { color: colors.text.secondary }]}>
            {`${t("chatScreen.home.guideLead")} `}
            <Text style={[styles.homeGuideLead, { color: k.accentText }]}>{t("chatScreen.home.guideOpen")}</Text>
          </Text>
          <NidoIcon name="chev-right" size={14} color={k.accentText} goldColor={k.accentText} />
        </Pressable>
      </View>
    </View>
  );
}
