/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo } from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import { PersonalDocumentsManager } from "./PersonalDocumentsManager";
import { useTheme } from "./theme";
import { TopBar } from "./kit/TopBar";
import type { Colors } from "./theme/colors";
import { calmSpacing } from "./theme/calm";

/**
 * Drawer shortcut straight to "manage my documents" — the same
 * PersonalDocumentsManager also embedded in Settings > Knowledge Base
 * (CorpusSettingsTab), so users who just want to add/toggle/remove their
 * own notes don't have to go through Settings to get there. Settings keeps
 * its own path too, alongside the downloadable corpus packs.
 */
export function KnowledgeBaseScreen({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const { t } = useTranslation();
  return (
    <View style={styles.container}>
      <TopBar title={t("knowledgeBaseScreen.title")} onBack={onClose} />
      <ScrollView contentContainerStyle={styles.body}>
        <PersonalDocumentsManager />
      </ScrollView>
    </View>
  );
}

const getStyles = (colors: Colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    body: { paddingBottom: calmSpacing.generous },
  });
