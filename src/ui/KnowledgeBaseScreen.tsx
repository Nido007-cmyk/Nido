/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import { PersonalDocumentsManager } from "./PersonalDocumentsManager";
import { TopBar } from "./kit/TopBar";
import { space, useKit } from "./kit/theme";

/**
 * Drawer shortcut straight to "manage my documents" — the same
 * PersonalDocumentsManager also embedded in Settings > Knowledge Base
 * (CorpusSettingsTab), so users who just want to add/toggle/remove their
 * own notes don't have to go through Settings to get there. Settings keeps
 * its own path too, alongside the downloadable corpus packs.
 */
export function KnowledgeBaseScreen({ onClose, incoming }: { onClose: () => void; incoming?: React.ComponentProps<typeof PersonalDocumentsManager>["incoming"] }) {
  const kit = useKit();
  const { t } = useTranslation();
  return (
    <View style={[styles.container, { backgroundColor: kit.c.bgPage }]}>
      <TopBar title={t("knowledgeBaseScreen.title")} onBack={onClose} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <PersonalDocumentsManager incoming={incoming} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { paddingBottom: space[5] },
});
