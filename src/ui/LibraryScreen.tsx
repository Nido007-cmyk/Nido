/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.55 — Library tab: your documents, learning NIDO, and the way to the
 * knowledge packs. It reuses the existing pieces (PersonalDocumentsManager,
 * the user guide, the prompt ideas and Settings' knowledge-pack list, embedded)
 * so no control changes behaviour; only where it lives.
 */
import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme/ThemeContext";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { NidoIcon } from "./components/icons/NidoIcon";
import { PersonalDocumentsManager } from "./PersonalDocumentsManager";
import { ModelSetupScreen } from "./ModelSetupScreen";
import { fontFamilies } from "./theme/typography";

export type LibrarySection = "documents" | "learn" | "packs";
type Section = LibrarySection;

interface Props {
  /** Section shown first (the drawer's «Mis documentos» opens "documents"). */
  initialSection?: LibrarySection;
  onOpenGuide: () => void;
  onOpenPromptIdeas: () => void;
  /**
   * 0.1.87 (pieza 5): abre el lector de guías — la capa de App, la
   * única copia del lector. ChatScreen la pasa desde App; sin ella
   * no hay botón, porque esta pantalla no puede abrir una capa que
   * no es suya.
   */
  onOpenLibrary?: () => void;
}

export function LibraryScreen({ initialSection = "packs", onOpenGuide, onOpenPromptIdeas, onOpenLibrary }: Props) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const [section, setSection] = useState<Section>(initialSection);

  const tabs: Array<{ key: Section; label: string }> = [
    { key: "packs", label: t("library.tabPacks") },
    { key: "documents", label: t("library.tabDocuments") },
    { key: "learn", label: t("library.tabLearn") },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <Text style={styles.title} accessibilityRole="header">
          {t("library.title")}
        </Text>
      </View>
      <View style={styles.segment} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const on = tab.key === section;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setSection(tab.key)}
              style={[styles.segmentItem, on && styles.segmentItemOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
            >
              <Text style={[styles.segmentText, on && styles.segmentTextOn]} numberOfLines={2}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {section === "packs" ? (
        // Same download / remove / multilingual-search logic as Settings, embedded.
        // 0.1.88: la sección embebida ya NO recibe onOpenLibrary: la
        // pestaña tiene UNA sola apertura del lector, la banda final
        // de abajo (ver el cierre de este render). Hasta la 0.1.87 la
        // prop viajaba y la misma pantalla enseñaba el botón tres
        // veces (junto al título, como título suelto en el cuerpo y
        // en el encabezado de packs importados): la foto del dueño
        // las contó y mandó «debe estar más abajo para que no
        // interfiera».
        <View style={styles.flex}>
          <ModelSetupScreen mode="optional" section="knowledge" libraryEntryInside={false} onClose={() => {}} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {section === "documents" && <PersonalDocumentsManager />}

          {section === "learn" && (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <NidoIcon name="compass" size={20} color={kc.accentText} />
                <Text style={styles.cardTitle}>{t("library.learnTitle")}</Text>
              </View>
              <Text style={styles.note}>{t("library.learnBody")}</Text>
              <Pressable onPress={onOpenGuide} style={styles.primaryBtn} accessibilityRole="button">
                <Text style={styles.primaryBtnText}>{t("library.openGuide")}</Text>
              </Pressable>
              <Pressable onPress={onOpenPromptIdeas} style={styles.secondaryBtn} accessibilityRole="button">
                <Text style={styles.secondaryBtnText}>{t("library.promptIdeas")}</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      )}
      {/* 0.1.88: LA apertura del lector de esta pestaña: una sola,
          abajo del todo, como banda a todo ancho con el patrón
          libraryEntry de App (la entrada bajo el asistente de
          primera vez). Solo en la sección de packs, que es donde
          viven las guías. */}
      {section === "packs" && onOpenLibrary && (
        <Pressable
          onPress={onOpenLibrary}
          accessibilityRole="button"
          accessibilityLabel={t("guideLibrary.open")}
          style={[styles.libraryEntry, { borderTopColor: colors.border.default }]}
        >
          <Text style={[styles.libraryEntryText, { color: kc.accentText }]}>{t("guideLibrary.open")}</Text>
        </Pressable>
      )}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    flex: { flex: 1, marginTop: 8 },
    titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: 16 },
    title: { ...typography.ui.headline, color: colors.text.heading, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 10 },
    libraryBtn: {
      minHeight: 48,
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: k.accent,
      paddingHorizontal: 14,
      alignItems: "center",
      justifyContent: "center",
    },
    libraryBtnText: { ...typography.ui.titleSm, color: k.accentText },
    // 0.1.88: la banda final de la pestaña (patrón libraryEntry de App).
    libraryEntry: { alignItems: "center", paddingVertical: 14, borderTopWidth: 1 },
    libraryEntryText: { fontFamily: fontFamilies.sans, fontSize: 15, fontWeight: "700" },
    segment: {
      flexDirection: "row",
      marginHorizontal: 16,
      padding: 3,
      gap: 4,
      borderRadius: 14,
      backgroundColor: colors.bg.cardElevated,
    },
    segmentItem: { flex: 1, minHeight: 48, borderRadius: 11, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
    segmentItemOn: { backgroundColor: colors.bg.surface },
    // Auditoría de UI 2026-12-15: «Meus documentos» se cortaba con «…» en
    // un tercio de 360 dp; ahora usa dos líneas centradas si las necesita.
    segmentText: { ...typography.ui.subtext, color: colors.text.secondary, fontWeight: "500", textAlign: "center" },
    segmentTextOn: { color: colors.text.primary, fontWeight: "700" },
    body: { padding: 16, gap: 12 },
    card: {
      backgroundColor: colors.bg.surface,
      borderWidth: 1,
      borderColor: colors.border.default,
      borderRadius: 16,
      padding: 14,
      gap: 10,
    },
    cardHead: { flexDirection: "row", alignItems: "center", gap: 8 },
    cardTitle: { ...typography.ui.title, color: colors.text.heading },
    note: { ...typography.ui.subtext, color: colors.text.secondary },
    primaryBtn: { minHeight: 48, borderRadius: 12, backgroundColor: k.buttonPrimaryBg, alignItems: "center", justifyContent: "center" },
    primaryBtnText: { ...typography.ui.titleSm, color: k.buttonPrimaryText },
    secondaryBtn: {
      minHeight: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.border.elevated,
      alignItems: "center",
      justifyContent: "center",
    },
    secondaryBtnText: { ...typography.ui.titleSm, color: colors.text.primary },
  });
};
