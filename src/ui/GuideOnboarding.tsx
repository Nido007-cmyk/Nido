/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * First-run onboarding (0.1.14): three short screens shown once, on a new
 * install, over the chat. "Skip" is visible from the first screen. Example
 * taps type the text into the chat (never sent automatically).
 */

import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, Modal, ScrollView } from "react-native";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { Button, radius, scrim, space, useKit, type Kit } from "./kit";
import { NidoIcon } from "./components/icons/NidoIcon";
import { NidoMascot } from "./components/calm/NidoMascot";
import { SPARE } from "./kit/theme";

interface Props {
  /** Closes the onboarding (it won't show again). */
  onDone: () => void;
  onTryExample: (text: string) => void;
  onOpenGuide: () => void;
}

export function GuideOnboarding({ onDone, onTryExample, onOpenGuide }: Props) {
  const kit = useKit();
  const styles = useMemo(() => getStyles(kit), [kit]);
  const { t } = useTranslation();
  const [step, setStep] = useState(0);
  const examples = t("guide.onboarding.s2Examples", { returnObjects: true }) as unknown;
  const exampleList = Array.isArray(examples) ? (examples as string[]) : [];

  const next = () => {
    impact(ImpactFeedbackStyle.Light);
    setStep((s) => Math.min(2, s + 1));
  };

  // UI común: tarjeta del kit sobre el velo del tema, botones del kit y
  // ejemplos como filas con el icono de chat delante.
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDone}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.topRow}>
            <View
              style={styles.dots}
              accessible
              accessibilityRole="text"
              accessibilityLabel={t("guide.onboarding.stepOf", { n: step + 1, total: 3 })}
            >
              {[0, 1, 2].map((i) => (
                <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
              ))}
            </View>
            {step < 2 && <Button label={t("guide.onboarding.skip")} onPress={onDone} variant="tertiary" />}
          </View>

          {/* Auditoría 0.1.79: con letra grande el botón «Siguiente» podía
              quedar fuera de la pantalla; el contenido se desplaza y el
              botón queda siempre a la vista. */}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator persistentScrollbar>
          {step === 0 && (
            <View style={styles.content}>
              <View style={styles.mascot}>
                <NidoMascot role="brand" size={72} />
              </View>
              <Text accessibilityRole="header" style={styles.title}>{t("guide.onboarding.s1Title")}</Text>
              <Text style={styles.body}>{t("guide.onboarding.s1Body")}</Text>
            </View>
          )}

          {step === 1 && (
            <View style={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>{t("guide.onboarding.s2Title")}</Text>
              <Text style={styles.body}>{t("guide.onboarding.s2Body")}</Text>
              <View style={styles.examples}>
                {exampleList.map((ex) => (
                  <Pressable
                    key={ex}
                    style={styles.example}
                    onPress={() => {
                      impact(ImpactFeedbackStyle.Medium);
                      onTryExample(ex);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={ex}
                  >
                    <NidoIcon name="chat" size={20} color={kit.c.accentText} />
                    <Text style={styles.exampleText}>{ex}</Text>
                  </Pressable>
                ))}
              </View>
              <Text style={styles.caption}>{t("guide.onboarding.s2Wait")}</Text>
            </View>
          )}

          {step === 2 && (
            <View style={styles.content}>
              <Text accessibilityRole="header" style={styles.title}>{t("guide.onboarding.s3Title")}</Text>
              <Text style={styles.body}>{t("guide.onboarding.s3Body")}</Text>
              <Button label={t("guide.onboarding.fullGuide")} onPress={onOpenGuide} variant="secondary" icon="library" style={styles.guideBtn} />
            </View>
          )}
          </ScrollView>

          <Button
            label={step < 2 ? t("guide.onboarding.next") : t("guide.onboarding.start")}
            onPress={step < 2 ? next : onDone}
            fullWidth
          />
        </View>
      </View>
    </Modal>
  );
}

const getStyles = (kit: Kit) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: scrim(kit.dark), justifyContent: "center", padding: space[5] },
    sheet: {
      backgroundColor: kit.c.cardBg,
      borderColor: kit.c.cardBorder,
      borderWidth: 1,
      borderRadius: radius.xl,
      padding: space[5],
      gap: space[4],
      maxWidth: 520,
      width: "100%",
      alignSelf: "center",
      maxHeight: "100%",
      ...kit.shadow("overlay"),
    },
    scroll: { flexShrink: 1 },
    scrollContent: { gap: space[3] },
    topRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 48 },
    dots: { flexDirection: "row", alignItems: "center", gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: kit.c.borderElevated },
    dotOn: { width: 20, backgroundColor: kit.c.accent },
    content: { gap: space[3] },
    mascot: { alignItems: "center", marginBottom: space[1] },
    title: { ...kit.text("titleLg"), color: kit.c.textPrimary },
    body: { ...kit.text("body"), color: kit.c.textSecondary },
    caption: { ...kit.text("caption"), color: kit.c.textSecondary },
    examples: { gap: space[2], marginTop: space[1] },
    example: {
      flexDirection: "row",
      alignItems: "center",
      gap: space[3],
      minHeight: 48,
      paddingHorizontal: space[4],
      paddingVertical: space[3],
      borderRadius: radius.md,
      borderWidth: 1,
      borderColor: kit.c.borderDefault,
      backgroundColor: kit.c.bgRaised,
    },
    exampleText: { ...kit.text("body"), color: kit.c.textPrimary, flexShrink: 1, ...SPARE },
    guideBtn: { alignSelf: "flex-start", marginTop: space[1] },
  });
