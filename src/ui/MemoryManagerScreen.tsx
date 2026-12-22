/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from "react-native";
import { Alert } from "./kit/alert";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { reminderWhen } from "../agent/loop/toolRouter";
import { displayLang } from "../utils/safeFormat";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import { NidoIcon } from "./components/icons/NidoIcon";
import { calmSpacing, calmRadii, calmShadows } from "./theme/calm";
import { EmptyState } from "./components/calm/EmptyState";
import {
  getFacts,
  deleteFact,
  getPeople,
  deletePerson,
  listNotes,
  deleteNote,
  listReminders,
  deleteReminder,
  completeReminder,
  type AgentNote,
  type AgentReminder,
} from "../agent/memory/memoryStore";
import type { Fact, Person } from "../agent/memory/types";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { fontFamilies } from "./theme/typography";
import type { Typography } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { TOUCH } from "./kit/theme";

const capitalize = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

type Tab = "facts" | "notes" | "people" | "reminders";

/**
 * 0.1.128 (auditoría profunda M-5): páginas de la pantalla. Antes se
 * cargaban 100 datos, 50 notas y 50 recordatorios y lo que pasaba del tope
 * no se veía ni se podía borrar. Ahora cada pestaña enseña una página más
 * con «Ver más» hasta que no queda nada (se pide una fila de más para saber
 * si hay siguiente página).
 */
export const MEMORY_PAGE = { facts: 100, notes: 50, reminders: 50 } as const;

/** Lo que se pide para `pages` páginas (una fila de más para saber si sigue). */
export function memoryFetchLimit(kind: keyof typeof MEMORY_PAGE, pages: number): number {
  return MEMORY_PAGE[kind] * Math.max(1, pages) + 1;
}

/** Corta la fila de más y dice si hay más. */
export function memoryPage<T>(rows: T[], kind: keyof typeof MEMORY_PAGE, pages: number): { shown: T[]; hasMore: boolean } {
  const n = MEMORY_PAGE[kind] * Math.max(1, pages);
  return { shown: rows.slice(0, n), hasMore: rows.length > n };
}

/** 0.1.128 (M-6): de dónde viene un dato. */
export function factSourceKey(source: Fact["source"] | undefined): string {
  if (source === "peer") return "memoryManager.source.peer";
  if (source === "inferred") return "memoryManager.source.inferred";
  return "memoryManager.source.user";
}

/**
 * MemoryManagerScreen: permite al usuario ver y gestionar lo que NIDO
 * recuerda — facts, notas, personas y recordatorios. El backend ya existía
 * (memoryStore.ts) pero no tenía surface; esta pantalla cierra el gap
 * CORE ONLY → WIRED.
 */
export function MemoryManagerScreen({ onClose }: { onClose: () => void }) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  // 0.1.34: fechas en hora LOCAL y en palabras («el miércoles, 14 de
  // octubre a las 18:00»), sin Intl. Antes se mostraba el ISO en UTC
  // («2026-10-15T01:00:00.000Z»), que en América parece el día siguiente.
  const dateLang = displayLang(i18n?.language);
  const [tab, setTab] = useState<Tab>("facts");
  const [loading, setLoading] = useState(true);
  const [facts, setFacts] = useState<Fact[]>([]);
  const [notes, setNotes] = useState<AgentNote[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [reminders, setReminders] = useState<AgentReminder[]>([]);
  // M-5: páginas cargadas por pestaña y si queda más.
  const [pages, setPages] = useState({ facts: 1, notes: 1, reminders: 1 });
  const [more, setMore] = useState({ facts: false, notes: false, reminders: false });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [f, n, p, r] = await Promise.all([
        getFacts(memoryFetchLimit("facts", pages.facts)),
        listNotes(memoryFetchLimit("notes", pages.notes)),
        getPeople(),
        listReminders(memoryFetchLimit("reminders", pages.reminders)),
      ]);
      const pf = memoryPage(f, "facts", pages.facts);
      const pn = memoryPage(n, "notes", pages.notes);
      const pr = memoryPage(r, "reminders", pages.reminders);
      setFacts(pf.shown);
      setNotes(pn.shown);
      setPeople(p);
      setReminders(pr.shown);
      setMore({ facts: pf.hasMore, notes: pn.hasMore, reminders: pr.hasMore });
    } catch (e) {
      // Error honesto: no crash silencioso
      console.warn("[MemoryManager] load failed:", e);
    } finally {
      setLoading(false);
    }
  }, [pages]);

  const loadMoreButton = (kind: keyof typeof MEMORY_PAGE) =>
    more[kind] ? (
      <Pressable
        onPress={() => setPages((prev) => ({ ...prev, [kind]: prev[kind] + 1 }))}
        style={styles.loadMoreBtn}
        accessibilityRole="button"
        accessibilityLabel={t("memoryManager.loadMore")}
        testID={`memory-load-more-${kind}`}
      >
        <Text style={styles.loadMoreText}>{t("memoryManager.loadMore")}</Text>
      </Pressable>
    ) : null;

  useEffect(() => {
    load();
  }, [load]);

  const confirmDelete = useCallback(
    (title: string, message: string, onConfirm: () => Promise<void>) => {
      Alert.alert(title, message, [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: async () => {
            await onConfirm();
            await load();
          },
        },
      ]);
    },
    [load, t]
  );

  const handleClose = () => {
    impact(ImpactFeedbackStyle.Light);
    onClose();
  };

  const tabs: { key: Tab; label: string; icon: string }[] = [
    { key: "facts", label: t("memoryManager.tabs.facts"), icon: "memory" },
    { key: "notes", label: t("memoryManager.tabs.notes"), icon: "note" },
    { key: "people", label: t("memoryManager.tabs.people"), icon: "person" },
    { key: "reminders", label: t("memoryManager.tabs.reminders"), icon: "reminder" },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <NidoIcon name="memory" size={20} />
          <Text accessibilityRole="header" style={styles.title}>{t("memoryManager.title")}</Text>
        </View>
        <Pressable
          onPress={handleClose}
          hitSlop={8}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel={t("common.done")}
        >
          <Text style={styles.closeBtnText}>{t("common.done")}</Text>
        </Pressable>
      </View>

      <View style={styles.tabBar}>
        {tabs.map((tb) => (
          <Pressable
            key={tb.key}
            onPress={() => setTab(tb.key)}
            style={[styles.tab, tab === tb.key && styles.tabActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: tab === tb.key }}
            accessibilityLabel={tb.label}
          >
            <Text style={[styles.tabText, tab === tb.key && styles.tabTextActive]}>
              {tb.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={kc.accent} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.body}>
          {tab === "facts" &&
            (facts.length === 0 ? (
              <EmptyState
                title={t("memoryManager.facts.emptyTitle")}
                description={t("memoryManager.facts.emptyDescription")}
              />
            ) : (
              facts.map((f) => (
                <View key={f.id} style={styles.card}>
                  <Text style={styles.cardText}>{f.content}</Text>
                  {/* M-6: de dónde viene el dato (tuyo, de un contacto o deducido). */}
                  <Text style={styles.cardMeta}>{t(factSourceKey(f.source))}</Text>
                  <Pressable
                    onPress={() =>
                      confirmDelete(
                        t("memoryManager.deleteTitle"),
                        t("memoryManager.deleteMessage"),
                        () => deleteFact(f.id)
                      )
                    }
                    hitSlop={8}
                    style={styles.deleteBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t("common.delete")}
                  >
                    <NidoIcon name="delete" size={16} />
                  </Pressable>
                </View>
              ))
            ))}
          {tab === "facts" && loadMoreButton("facts")}

          {tab === "notes" &&
            (notes.length === 0 ? (
              <EmptyState
                title={t("memoryManager.notes.emptyTitle")}
                description={t("memoryManager.notes.emptyDescription")}
              />
            ) : (
              notes.map((n) => (
                <View key={n.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{n.title}</Text>
                  {n.body ? <Text style={styles.cardText}>{n.body}</Text> : null}
                  <Pressable
                    onPress={() =>
                      confirmDelete(
                        t("memoryManager.deleteTitle"),
                        t("memoryManager.deleteMessage"),
                        () => deleteNote(n.id)
                      )
                    }
                    hitSlop={8}
                    style={styles.deleteBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t("common.delete")}
                  >
                    <NidoIcon name="delete" size={16} />
                  </Pressable>
                </View>
              ))
            ))}
          {tab === "notes" && loadMoreButton("notes")}

          {tab === "people" &&
            (people.length === 0 ? (
              <EmptyState
                title={t("memoryManager.people.emptyTitle")}
                description={t("memoryManager.people.emptyDescription")}
              />
            ) : (
              people.map((p) => (
                <View key={p.id} style={styles.card}>
                  <Text style={styles.cardTitle}>{p.name}</Text>
                  {p.notes ? <Text style={styles.cardText}>{p.notes}</Text> : null}
                  <Pressable
                    onPress={() =>
                      confirmDelete(
                        t("memoryManager.deleteTitle"),
                        t("memoryManager.deleteMessage"),
                        () => deletePerson(p.id)
                      )
                    }
                    hitSlop={8}
                    style={styles.deleteBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t("common.delete")}
                  >
                    <NidoIcon name="delete" size={16} />
                  </Pressable>
                </View>
              ))
            ))}

          {tab === "reminders" &&
            (reminders.length === 0 ? (
              <EmptyState
                title={t("memoryManager.reminders.emptyTitle")}
                description={t("memoryManager.reminders.emptyDescription")}
              />
            ) : (
              reminders.map((r) => (
                <View key={r.id} style={[styles.card, r.done === 1 && styles.cardDone]}>
                  <Text style={[styles.cardText, r.done === 1 && styles.cardTextDone]}>
                    {r.text}
                  </Text>
                  {r.due_at ? (
                    <Text style={styles.cardMeta}>{capitalize(reminderWhen(r.due_at, dateLang).trim()) || r.due_at}</Text>
                  ) : null}
                  {r.repeat ? (
                    <Text style={styles.cardMeta}>
                      {t(
                        r.repeat === "year"
                          ? "memoryManager.repeatYear"
                          : r.repeat === "month"
                            ? "memoryManager.repeatMonth"
                            : r.repeat === "week"
                              ? "memoryManager.repeatWeek"
                              : "memoryManager.repeatDay",
                      )}
                    </Text>
                  ) : null}
                  <View style={styles.cardActions}>
                    {r.done !== 1 && (
                      <Pressable
                        onPress={async () => {
                          await completeReminder(r.id);
                          await load();
                        }}
                        hitSlop={8}
                        style={styles.actionBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t("memoryManager.markDone")}
                      >
                        <NidoIcon name="check" size={16} />
                      </Pressable>
                    )}
                    <Pressable
                      onPress={() =>
                        confirmDelete(
                          t("memoryManager.deleteTitle"),
                          t("memoryManager.deleteMessage"),
                          async () => {
                            // 0.1.32: cancelar el aviso del sistema antes de
                            // borrar (uno repetido sonaría para siempre).
                            try {
                              const { cancelReminderNotification } = await import("../notify/notifications");
                              await cancelReminderNotification(r.id);
                            } catch {
                              // Sin notificaciones: el borrado sigue.
                            }
                            await deleteReminder(r.id);
                          }
                        )
                      }
                      hitSlop={8}
                      style={styles.deleteBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t("common.delete")}
                    >
                      <NidoIcon name="delete" size={16} />
                    </Pressable>
                  </View>
                </View>
              ))
            ))}
          {tab === "reminders" && loadMoreButton("reminders")}
        </ScrollView>
      )}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: calmSpacing.comfortable,
      paddingVertical: calmSpacing.comfortable,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
      ...calmShadows.none,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: calmSpacing.cozy,
      flex: 1,
    },
    title: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 18),
      fontWeight: "700",
      color: colors.text.primary,
    },
    closeBtn: {
      paddingHorizontal: calmSpacing.cozy,
      paddingVertical: 6,
    },
    closeBtnText: {
      color: k.accentText,
      fontWeight: "600",
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 16),
    },
    tabBar: {
      flexDirection: "row",
      // Auditoría de UI 2026-12-15: «Recordatorios» se salía por la derecha
      // con la letra grande del sistema; las pestañas bajan de línea.
      flexWrap: "wrap",
      paddingHorizontal: calmSpacing.comfortable,
      paddingVertical: calmSpacing.cozy,
      gap: calmSpacing.cozy,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.default,
    },
    tab: {
      // Auditoría 2026-12-15 (MA7): zona táctil mínima de 48.
      minHeight: TOUCH,
      justifyContent: "center",
      paddingHorizontal: calmSpacing.cozy,
      paddingVertical: 8,
      borderRadius: calmRadii.gentle,
    },
    tabActive: {
      backgroundColor: k.accentSoft,
    },
    tabText: {
      color: colors.text.secondary,
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      fontWeight: "600",
    },
    tabTextActive: {
      color: k.accentText,
    },
    centered: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    body: {
      padding: calmSpacing.comfortable,
      gap: calmSpacing.cozy,
    },
    card: {
      backgroundColor: colors.bg.card,
      borderRadius: 16,
      padding: calmSpacing.comfortable,
      borderWidth: 1,
      borderColor: colors.border.default,
      ...calmShadows.none,
    },
    cardDone: {
      opacity: 0.6,
    },
    cardTitle: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 16),
      fontWeight: "700",
      color: colors.text.primary,
      marginBottom: 4,
    },
    cardText: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      color: colors.text.primary,
      lineHeight: scaledFont(typography, 20),
    },
    cardTextDone: {
      textDecorationLine: "line-through",
      color: colors.text.muted,
    },
    cardMeta: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 12),
      color: colors.text.muted,
      marginTop: 4,
    },
    cardActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: calmSpacing.cozy,
      marginTop: calmSpacing.cozy,
    },
    actionBtn: {
      padding: 8,
      borderRadius: 9999,
      backgroundColor: k.accentSoft,
      minHeight: 48,
      justifyContent: "center",
    },
    deleteBtn: {
      padding: 8,
      borderRadius: 9999,
      minHeight: 48,
      justifyContent: "center",
    },
    loadMoreBtn: {
      alignSelf: "center",
      paddingHorizontal: calmSpacing.cozy * 2,
      paddingVertical: 10,
      minHeight: 48,
      justifyContent: "center",
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: colors.border.default,
      marginTop: calmSpacing.cozy,
    },
    loadMoreText: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 14),
      color: colors.text.primary,
    },
  });
};
