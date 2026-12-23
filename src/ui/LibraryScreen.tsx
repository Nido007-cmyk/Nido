/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.55 — Library tab: the guides to read, your documents, and the
 * knowledge packs. It reuses the existing pieces (PersonalDocumentsManager,
 * the user guide, the prompt ideas and Settings' knowledge-pack list, embedded)
 * so no control changes behaviour; only where it lives.
 */
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme/ThemeContext";
import { SegmentedControl } from "./kit/SegmentedControl";
import { space, useKit } from "./kit/theme";
import { PersonalDocumentsManager } from "./PersonalDocumentsManager";
import { ModelSetupScreen } from "./ModelSetupScreen";
import { GuideShelf } from "./library/GuideShelf";
import type { GuideTarget } from "./library/useGuideSections";

export type LibrarySection = "guides" | "documents" | "packs";

interface Props {
  /** Section shown first (the drawer's «Mis documentos» opens "documents"). */
  initialSection?: LibrarySection;
  onOpenGuide: () => void;
  onOpenPromptIdeas: () => void;
  /**
   * 0.1.87 (pieza 5): abre el lector de guías — la capa de App, la única
   * copia del lector — en la colección o la guía que se tocó.
   */
  onOpenLibrary: (target: GuideTarget) => void;
}

export function LibraryScreen({ initialSection = "guides", onOpenGuide, onOpenPromptIdeas, onOpenLibrary }: Props) {
  const { typography } = useTheme();
  const kit = useKit();
  const { t } = useTranslation();
  const [section, setSection] = useState<LibrarySection>(initialSection);

  return (
    <View style={[styles.flex, { backgroundColor: kit.c.bgPage }]}>
      <Text style={[typography.ui.headline, styles.title, { color: kit.c.textPrimary }]} accessibilityRole="header">
        {t("library.title")}
      </Text>
      <View style={styles.tabs}>
        <SegmentedControl
          value={section}
          onChange={setSection}
          options={[
            { value: "guides", label: t("library.tabGuides") },
            { value: "documents", label: t("library.tabDocuments") },
            { value: "packs", label: t("library.tabPacks") },
          ]}
        />
      </View>
      {section === "guides" ? <GuideShelf onOpen={onOpenLibrary} onOpenUserGuide={onOpenGuide} onOpenPromptIdeas={onOpenPromptIdeas} /> : null}
      {section === "documents" ? (
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <PersonalDocumentsManager />
        </ScrollView>
      ) : null}
      {section === "packs" ? (
        // Same download / remove / multilingual-search logic as Settings, embedded.
        <View style={styles.packs}>
          <ModelSetupScreen mode="optional" section="knowledge" inLibrary />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  title: { paddingHorizontal: space[4], paddingTop: 14, paddingBottom: 10 },
  tabs: { paddingHorizontal: space[4] },
  body: { padding: space[4], gap: space[3] },
  packs: { flex: 1, marginTop: space[2] },
});
