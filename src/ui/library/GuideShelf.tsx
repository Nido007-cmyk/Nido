/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La primera sección de la Biblioteca: las guías que ya están en el teléfono.
 * Se busca por título o tema, o se entra por colección. Antes la pestaña
 * empezaba por el modelo de búsqueda y las descargas, y leer una guía era un
 * renglón al pie.
 */
import React, { useMemo, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { ListRow } from "../kit/ListRow";
import { TextField } from "../kit/TextField";
import { radius, space, useKit } from "../kit/theme";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { matchesSearch } from "../navigation/search";
import { baseId, collectionIcon, collectionName, inShelfOrder } from "./collections";
import { byLanguage, useGuideSections, type GuideSection, type GuideTarget } from "./useGuideSections";

/** Más resultados que estos no se leen: se pide otra palabra. */
const MAX_RESULTS = 40;

export function GuideShelf({ onOpen, onOpenUserGuide, onOpenPromptIdeas }: { onOpen: (target: GuideTarget) => void; onOpenUserGuide: () => void; onOpenPromptIdeas: () => void }) {
  const { t, i18n } = useTranslation();
  const kit = useKit();
  const { width } = useWindowDimensions();
  const { sections, failed } = useGuideSections();
  const [query, setQuery] = useState("");
  const lang = (i18n.resolvedLanguage ?? i18n.language ?? "es").slice(0, 2);
  const searching = query.trim() !== "";

  const shelf = useMemo(() => inShelfOrder(sections ?? []), [sections]);
  // En el idioma de la app; si ahí no hay nada, en los otros.
  const found = useMemo(() => {
    if (!searching) return [];
    const all = shelf.flatMap((s) => {
      const { mine, others } = byLanguage(s.guides, lang);
      const row = (g: GuideSection["guides"][number], own: boolean) => ({ packId: s.packId, guide: g, own });
      return [...mine.map((g) => row(g, true)), ...others.flatMap(([, list]) => list.map((g) => row(g, false)))];
    });
    const hits = all.filter((r) => matchesSearch(query, r.guide.title, r.guide.category));
    const own = hits.filter((r) => r.own);
    return own.length > 0 ? own : hits;
  }, [lang, query, searching, shelf]);

  const open = (target: GuideTarget) => {
    impact(ImpactFeedbackStyle.Light);
    onOpen(target);
  };

  return (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" testID="library-guides">
      {shelf.length > 0 ? <TextField variant="search" label={t("guideLibrary.search")} placeholder={t("library.searchPlaceholder")} value={query} onChangeText={setQuery} autoCorrect={false} /> : null}
      {sections === null ? <ActivityIndicator style={styles.wait} color={kit.c.accent} accessibilityLabel={t("guideLibrary.loading")} /> : null}
      {sections !== null && shelf.length === 0 ? (
        <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{t(failed ? "guideLibrary.loadFailed" : "guideLibrary.noPacks")}</Text>
      ) : null}

      {searching ? (
        found.length === 0 ? (
          <Text style={[kit.text("body"), { color: kit.c.textSecondary }]} accessibilityLiveRegion="polite">
            {t("guideLibrary.noMatch", { query: query.trim() })}
          </Text>
        ) : (
          <View style={[styles.list, { backgroundColor: kit.c.cardBg, borderColor: kit.c.cardBorder }]}>
            {found.slice(0, MAX_RESULTS).map((r, i, list) => (
              <ListRow
                key={`${r.packId}:${r.guide.id}`}
                title={r.guide.title}
                subtitle={r.guide.category || undefined}
                divider={i < list.length - 1}
                onPress={() => open({ packId: r.packId, guideId: r.guide.id })}
              />
            ))}
          </View>
        )
      ) : (
        <View style={styles.grid}>
          {shelf.map((s) => {
            const icon = collectionIcon(s.packId);
            const name = collectionName(t, s.packId, s.label);
            const count = t("library.guideCount", { count: byLanguage(s.guides, lang).mine.length });
            const urgent = icon === "heart-pulse";
            return (
              <Pressable
                key={s.packId}
                onPress={() => open({ packId: s.packId })}
                accessibilityRole="button"
                accessibilityLabel={`${name}. ${count}`}
                testID={`library-collection-${baseId(s.packId)}`}
                style={[styles.collection, { flexBasis: width >= 700 ? "30%" : "45%", backgroundColor: kit.c.cardBg, borderColor: kit.c.cardBorder }]}
              >
                <View style={[styles.icon, { backgroundColor: urgent ? kit.c.dangerSoft : kit.c.accentSoft }]}>
                  <NidoIcon name={icon} size={22} color={urgent ? kit.c.dangerText : kit.c.accentText} />
                </View>
                <Text style={[kit.text("label"), { color: kit.c.textPrimary }]}>{name}</Text>
                <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{count}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {searching ? null : (
        <View style={[styles.list, { backgroundColor: kit.c.cardBg, borderColor: kit.c.cardBorder }]}>
          <ListRow icon="compass" title={t("library.learnTitle")} subtitle={t("library.learnBody")} onPress={onOpenUserGuide} />
          <ListRow icon="ideas" title={t("library.promptIdeas")} onPress={onOpenPromptIdeas} divider={false} />
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  body: { padding: space[4], paddingBottom: space[6], gap: space[4] },
  wait: { marginTop: space[6] },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  collection: { flexGrow: 1, minHeight: 116, borderRadius: radius.lg, borderWidth: 1, padding: 14, gap: 4 },
  icon: { width: 42, height: 42, borderRadius: 14, alignItems: "center", justifyContent: "center", marginBottom: 6 },
  list: { borderRadius: radius.lg, borderWidth: 1, overflow: "hidden" },
});
