/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * 0.1.55 — Emergency tab. The checked emergency numbers of the chosen country
 * (straight from the knowledge packs' verified facts: no model, source and
 * date shown), one-tap calling (opens the phone's dialer, the person presses
 * call), "describe what's happening" into the chat, and quick guides.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FlatList, Linking, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "./components/Pressable";
import { PrivateTextInput as TextInput } from "./components/PrivateTextInput";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme/ThemeContext";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { NidoIcon } from "./components/icons/NidoIcon";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { loadAllPackFacts } from "../rag/packs";
import { countryLabel, crisisCard, emergencyCard, emergencyRegions, outdatedPackNote, type FactLang, type PackFact, type PackRegion } from "../rag/packFacts";
import { getEmergencyRegion, setEmergencyRegion } from "../models/settings";
import { QUICK_GUIDES } from "./emergency/quickGuides";
import { CprPractice } from "./emergency/CprPractice";
import { fontFamilies } from "./theme/typography";
import { READING_MAX_DP } from "./theme/layout";
import { emergencyRed, emergencyRedText, ON_EMERGENCY_RED } from "./theme/emergencyRed";
import { useReadingGutter } from "./useReadingGutter";
import { kitColors } from "./kit/colors";
import { emergencyFallbackEntries } from "../agent/loop/emergencyTable";
import { bundledPacksFailed } from "../models/firstRunPacks";
import { scaledFont } from "./theme/scaledFont";
import { openAndExpectReturn } from "../utils/systemDialogs";

interface Props {
  /**
   * Sends a question to the chat (switches to the Chat tab). 0.1.95: absent
   * in the setup wizard, where there is no chat yet: then the "describe
   * what's happening" box is hidden and the quick guides open the guide
   * library, which reads the guides with no model.
   */
  onAsk?: (question: string, guideKey?: string) => void;
  /** Opens the Library tab (where NIDO Local is downloaded). */
  onOpenLibrary: () => void;
}

function toFactLang(lang: string | undefined): FactLang {
  const l = (lang ?? "es").slice(0, 2);
  return l === "en" || l === "pt" ? l : "es";
}

export function EmergencyScreen({ onAsk, onOpenLibrary }: Props) {
  // Columna de lectura en tablet (useReadingGutter); 0 en teléfono.
  const readingGutter = useReadingGutter();
  // 0.1.90: la hoja de países es un <Modal> anclado abajo con su
  // propia ventana; su padding inferior de diseño (12) no bastaba
  // contra la barra del sistema. La hoja suma el inset de abajo.
  const insets = useSafeAreaInsets();
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const kc = useMemo(() => kitColors(colors.id), [colors.id]);
  const { t, i18n } = useTranslation();
  const lang = toFactLang(i18n.resolvedLanguage ?? i18n.language);
  // Auditoría 2026-12-15 (MA1): la etiqueta del botón sustituye a su texto
  // para el lector de pantalla, así que la nota del número (p. ej. «solo
  // desde fijo») tiene que ir en la etiqueta o no se oye nunca.
  const callLabel = (n: { value: string; label: string; note?: string | null }) => {
    const base = t("emergency.callA11y", { number: n.value, label: n.label });
    return n.note ? `${base}. ${n.note}` : base;
  };

  const [data, setData] = useState<{ regions: PackRegion[]; facts: PackFact[]; outdatedPacks: string[] } | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [question, setQuestion] = useState("");
  const [cprPractice, setCprPractice] = useState(false);
  // Auditoría 0.1.146 (caza de la familia B-1): si el marcador no se
  // abre, la persona lo tiene que saber para marcar a mano.
  const [callFailed, setCallFailed] = useState<string | null>(null);
  // Auditoría 0.1.146 (B-1): los packs no se pudieron leer.
  const [packsUnreadable, setPacksUnreadable] = useState(false);

  useEffect(() => {
    let alive = true;
    // Auditoría 0.1.146 (caza de la familia B-1): sin este catch, un fallo
    // al leer los packs dejaba `data` en null para siempre y la pestaña
    // sin números ni respaldo.
    const facts = loadAllPackFacts().catch((e: unknown) => {
      console.warn("[emergency] loadAllPackFacts:", e);
      if (alive) setPacksUnreadable(true);
      return { regions: [], facts: [], outdatedPacks: [] };
    });
    void Promise.all([facts, getEmergencyRegion().catch(() => null)]).then(([d, saved]) => {
      if (!alive) return;
      setData(d);
      setCode(saved);
    });
    return () => {
      alive = false;
    };
  }, []);

  const countries = useMemo(() => (data ? emergencyRegions(lang, data.regions, data.facts) : []), [data, lang]);
  const card = useMemo(() => (data && code ? emergencyCard(code, lang, data.regions, data.facts) : null), [data, code, lang]);
  // The country's verified crisis line (NIDO Crisis pack), when it has one.
  const crisis = useMemo(() => (data && code ? crisisCard(code, lang, data.regions, data.facts) : null), [data, code, lang]);
  const hasPack = countries.length > 0;
  // Auditoría 0.1.146 (B-1): sin ningún pack con números, la tabla fija
  // comprobada (la misma que responde el chat) en vez de una pantalla
  // que solo pide descargar.
  const fallback = useMemo(() => (data && !hasPack ? emergencyFallbackEntries(lang) : []), [data, hasPack, lang]);
  const fallbackPick = fallback.find((e) => e.code === code) ?? null;
  const showInstallWarning = data !== null && !hasPack && (packsUnreadable || bundledPacksFailed());
  const countryName = card?.name ?? countries.find((c) => c.code === code)?.name ?? code ?? "";
  // 0.1.151 (foto del dueño): en el botón y la lista va la etiqueta sin
  // artículo («United States», no «the United ...» cortado).
  const countryShort = countryLabel(countryName, lang);

  const choose = useCallback((next: string) => {
    impact(ImpactFeedbackStyle.Light);
    setCode(next);
    setPicking(false);
    void setEmergencyRegion(next).catch(() => {});
  }, []);

  const call = useCallback((tel: string) => {
    impact(ImpactFeedbackStyle.Medium);
    // Opens the dialer with the number typed in; the person presses call.
    setCallFailed(null);
    void openAndExpectReturn(() => Linking.openURL(tel)).catch((e: unknown) => {
      console.warn("[emergency] openURL:", e);
      setCallFailed(tel.replace(/^tel:/, ""));
    });
  }, []);

  const ask = useCallback(
    (text: string, guideKey?: string) => {
      const q = text.trim();
      if (!q) return;
      setQuestion("");
      onAsk?.(q, guideKey);
    },
    [onAsk]
  );

  const [first, ...rest] = card?.numbers ?? [];
  const source = card?.sources[0];

  return (
    <View style={[styles.container, { paddingHorizontal: readingGutter }]}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      {/* 0.1.117 (UI nueva): cabecera roja con el título, el país y el
          número principal a un toque. Las mismas opciones que antes. */}
      <View style={styles.hero} testID="emergency-hero">
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {t("emergency.title")}
          </Text>
          {hasPack && (
            <Pressable
              onPress={() => setPicking(true)}
              style={styles.countryBtn}
              accessibilityRole="button"
              accessibilityLabel={code ? t("emergency.changeCountry", { name: countryName }) : t("emergency.pickCountry")}
            >
              <Text style={styles.countryText} numberOfLines={2}>
                {code ? countryShort : t("emergency.pickCountry")}
              </Text>
              <NidoIcon name="chev-down" size={14} color={ON_EMERGENCY_RED} />
            </Pressable>
          )}
        </View>

        {first && (
          <Pressable
            onPress={() => call(first.tel)}
            style={styles.bigCall}
            accessibilityRole="button"
            accessibilityLabel={callLabel(first)}
            testID="emergency-call-primary"
          >
            <View style={styles.bigCallText}>
              <Text style={styles.bigCallNumber}>{first.value}</Text>
              <Text style={styles.bigCallLabel}>{first.label}</Text>
              {first.note ? <Text style={styles.bigCallNote}>{first.note}</Text> : null}
            </View>
            <View style={styles.bigCallActionPill}>
              <Text style={styles.bigCallAction}>{t("emergency.call")}</Text>
            </View>
          </Pressable>
        )}
      </View>

      <View style={styles.body}>
        {callFailed && (
          <View style={styles.outdated} testID="emergency-call-failed" accessibilityLiveRegion="assertive">
            <NidoIcon name="warning" size={14} color={kc.warningText} />
            <Text style={styles.outdatedText}>{t("emergency.callFailed", { number: callFailed })}</Text>
          </View>
        )}

        {data && !hasPack && (
          <View style={styles.card} testID="emergency-fallback">
            {showInstallWarning && (
              <View style={styles.outdated} testID="emergency-install-warning">
                <NidoIcon name="warning" size={14} color={kc.warningText} />
                <Text style={styles.outdatedText}>{t("emergency.fallbackInstallFailed")}</Text>
              </View>
            )}
            <Text style={styles.cardTitle}>{t("emergency.fallbackTitle", { n: fallback.length })}</Text>
            <Text style={styles.note}>{t("emergency.fallbackBody")}</Text>
            <View style={styles.grid}>
              {fallback.map((e) => (
                <Pressable
                  key={e.code}
                  onPress={() => choose(e.code)}
                  style={[styles.fallbackChip, e.code === code && styles.fallbackChipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: e.code === code }}
                  testID={`emergency-fallback-${e.code}`}
                >
                  <Text style={styles.fallbackChipText}>{e.name}</Text>
                </Pressable>
              ))}
            </View>
            {fallbackPick && (
              <View style={styles.fallbackPick} testID="emergency-fallback-pick">
                <Text style={styles.note}>{fallbackPick.text}</Text>
                <View style={styles.grid}>
                  {fallbackPick.dial.map((n) => (
                    <Pressable
                      key={n}
                      onPress={() => call(`tel:${n}`)}
                      style={styles.primaryBtn}
                      accessibilityRole="button"
                      accessibilityLabel={t("emergency.callA11y", { number: n, label: fallbackPick.name })}
                      testID={`emergency-fallback-call-${n}`}
                    >
                      <Text style={styles.primaryBtnText}>{t("emergency.callNumber", { number: n })}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            )}
          </View>
        )}

        {data && !hasPack && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("emergency.noPackTitle")}</Text>
            <Text style={styles.note}>{t("emergency.noPackBody")}</Text>
            {/* 0.1.95: sin chat (asistente de instalación) onOpenLibrary abre
                el lector de guías, que no descarga nada: el botón «Ir a la
                Biblioteca» llevaría a un sitio donde no se puede hacer lo que
                dice. En el asistente la descarga es la del propio asistente. */}
            {onAsk && (
              <Pressable onPress={onOpenLibrary} style={styles.primaryBtn} accessibilityRole="button" testID="emergency-open-library">
                <Text style={styles.primaryBtnText}>{t("emergency.openLibrary")}</Text>
              </Pressable>
            )}
          </View>
        )}

        {hasPack && !card && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {code ? t("emergency.noCountryTitle", { name: countryName }) : t("emergency.chooseCountry")}
            </Text>
            <Text style={styles.note}>{t("emergency.noCountryBody")}</Text>
            <Pressable onPress={() => setPicking(true)} style={styles.primaryBtn} accessibilityRole="button">
              <Text style={styles.primaryBtnText}>{t("emergency.pickCountry")}</Text>
            </Pressable>
          </View>
        )}

        {rest.length > 0 && (
          <View style={styles.grid}>
            {rest.map((n) => (
              <Pressable
                key={n.key}
                onPress={() => call(n.tel)}
                style={styles.tile}
                accessibilityRole="button"
                accessibilityLabel={callLabel(n)}
              >
                <Text style={styles.tileLabel}>
                  {n.label}
                </Text>
                <Text style={styles.tileNumber}>{n.value}</Text>
                {n.note ? (
                  <Text style={styles.tileNote}>
                    {n.note}
                  </Text>
                ) : null}
              </Pressable>
            ))}
          </View>
        )}

        {source && (
          <Text style={styles.source}>
            {t("emergency.checked", { date: source.checked, source: source.title })}
          </Text>
        )}

        {crisis && (
          <View style={styles.card} testID="emergency-crisis">
            <Text style={styles.cardTitle}>{t("emergency.crisisTitle")}</Text>
            {crisis.lines.map((n) => (
              <Pressable
                key={n.key}
                onPress={() => call(n.tel)}
                style={styles.crisisRow}
                accessibilityRole="button"
                accessibilityLabel={callLabel(n)}
              >
                <View style={styles.crisisText}>
                  <Text style={styles.tileLabel}>
                    {n.label}
                  </Text>
                  <Text style={styles.tileNumber}>{n.value}</Text>
                  {n.note ? (
                    <Text style={styles.tileNote}>
                      {n.note}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.crisisCall}>{t("emergency.call")}</Text>
              </Pressable>
            ))}
            {crisis.sources[0] && (
              <Text style={styles.source}>{t("emergency.checked", { date: crisis.sources[0].checked, source: crisis.sources[0].title })}</Text>
            )}
          </View>
        )}

        {card && data && data.outdatedPacks.length > 0 && (
          // 0.1.57: the numbers come from an older pack kept on the phone.
          <Pressable onPress={onOpenLibrary} style={styles.outdated} accessibilityRole="button" testID="emergency-outdated">
            <NidoIcon name="warning" size={14} color={kc.warningText} />
            <Text style={styles.outdatedText}>{data.outdatedPacks.map((p) => outdatedPackNote(lang, p)).join("\n")}</Text>
          </Pressable>
        )}

        <Text style={styles.disclaimer}>{t("emergency.disclaimer")}</Text>

        {onAsk && (
        <View style={styles.card} testID="emergency-describe-card">
          <Text style={styles.cardTitle} nativeID="emergency-describe">
            {t("emergency.describeLabel")}
          </Text>
          <View style={styles.askRow}>
            <TextInput
              value={question}
              onChangeText={setQuestion}
              placeholder={t("emergency.describePlaceholder")}
              placeholderTextColor={colors.text.muted}
              style={styles.input}
              accessibilityLabelledBy="emergency-describe"
              returnKeyType="send"
              onSubmitEditing={() => ask(question)}
            />
            <Pressable
              onPress={() => ask(question)}
              style={[styles.askBtn, !question.trim() && styles.askBtnDisabled]}
              disabled={!question.trim()}
              accessibilityRole="button"
              accessibilityLabel={t("emergency.ask")}
            >
              <NidoIcon name="send" size={18} color={kc.buttonPrimaryText} />
            </Pressable>
          </View>
          <Text style={styles.note}>{t("emergency.describeHint")}</Text>
        </View>
        )}


        <Text style={styles.section} accessibilityRole="header">
          {t("emergency.quickGuides")}
        </Text>
        <View style={styles.grid}>
          {QUICK_GUIDES.map((g) => (
            <Pressable
              key={g.key}
              onPress={() => (onAsk ? ask(t(`emergency.questions.${g.key}`), g.guideKey) : onOpenLibrary())}
              style={styles.guide}
              accessibilityRole="button"
            >
              <View style={[styles.guideIcon, g.urgent ? styles.guideIconUrgent : null]}>
                <NidoIcon name={g.icon} size={18} color={g.urgent ? emergencyRedText(colors) : kc.accentText} />
              </View>
              <Text style={styles.guideText}>
                {t(`emergency.guides.${g.key}`)}
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            setCprPractice(true);
          }}
          style={styles.practiceBtn}
          accessibilityRole="button"
          accessibilityHint={t("cpr.practice.openHint")}
          testID="emergency-cpr-practice"
        >
          <View style={styles.practiceIcon}>
            <NidoIcon name="heart-pulse" size={20} color={emergencyRedText(colors)} />
          </View>
          <View style={styles.practiceBtnText}>
            <Text style={styles.practiceBtnTitle}>{t("cpr.practice.open")}</Text>
            <Text style={styles.practiceBtnHint}>{t("cpr.practice.openHint")}</Text>
          </View>
        </Pressable>
      </View>
      </ScrollView>

      <CprPractice visible={cprPractice} onClose={() => setCprPractice(false)} />

      <Modal visible={picking} transparent animationType="slide" onRequestClose={() => setPicking(false)}>
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheet, { paddingBottom: 12 + insets.bottom }]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.cardTitle}>{t("emergency.chooseCountry")}</Text>
              <Pressable onPress={() => setPicking(false)} accessibilityRole="button" accessibilityLabel={t("emergency.close")} style={styles.sheetClose}>
                <NidoIcon name="close" size={18} color={colors.text.primary} />
              </Pressable>
            </View>
            <FlatList
              data={countries}
              keyExtractor={(c) => c.code}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => choose(item.code)}
                  style={styles.countryRow}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: item.code === code }}
                >
                  <Text style={styles.countryRowText}>{item.label}</Text>
                  {item.code === code ? <NidoIcon name="check" size={16} color={kc.accent} /> : null}
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    scroll: { paddingBottom: 16 },
    // 0.1.117 (UI nueva): cabecera roja de emergencia con texto blanco
    // (emergencyRed.ts; AA comprobado en los dos temas).
    hero: {
      backgroundColor: emergencyRed(colors),
      paddingHorizontal: 16,
      paddingTop: 14,
      paddingBottom: 20,
      gap: 16,
      borderBottomLeftRadius: 24,
      borderBottomRightRadius: 24,
    },
    header: { flexDirection: "row", alignItems: "center", gap: 8 },
    title: { ...typography.ui.headline, color: ON_EMERGENCY_RED, flex: 1 },
    countryBtn: {
      // Auditoría 0.1.146 (D-01): 48, la zona táctil que la app promete.
      minHeight: 48,
      // 0.1.151: con letra grande el país ocupa hasta dos líneas en vez de
      // cortarse; el título conserva al menos la mitad de la fila.
      maxWidth: "50%",
      paddingVertical: 6,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 12,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: "rgba(255,255,255,0.6)",
    },
    countryText: { ...typography.ui.titleSm, color: ON_EMERGENCY_RED, flexShrink: 1 },
    body: { padding: 16, paddingTop: 16, gap: 14 },
    card: {
      backgroundColor: colors.bg.surface,
      borderWidth: 1,
      borderColor: colors.border.default,
      borderRadius: 16,
      padding: 14,
      gap: 8,
    },
    cardTitle: { ...typography.ui.title, color: colors.text.heading },
    note: { ...typography.ui.subtext, color: colors.text.secondary },
    outdated: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 8,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: k.warningIcon,
      backgroundColor: k.warningSoft,
    },
    outdatedText: { ...typography.ui.subtext, color: colors.text.primary, flex: 1 },
    fallbackChip: {
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: 14,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
    },
    fallbackChipOn: { borderColor: emergencyRedText(colors), borderWidth: 2 },
    fallbackChipText: { ...typography.ui.body, color: colors.text.primary },
    fallbackPick: { gap: 10 },
    primaryBtn: {
      minHeight: 48,
      borderRadius: 12,
      backgroundColor: k.buttonPrimaryBg,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 16,
    },
    primaryBtnText: { ...typography.ui.titleSm, color: k.buttonPrimaryText },
    bigCall: {
      minHeight: 88,
      borderRadius: 20,
      backgroundColor: colors.bg.surface,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 18,
      gap: 12,
    },
    bigCallText: { flex: 1, paddingVertical: 12, gap: 2 },
    bigCallLabel: { ...typography.ui.subtext, color: colors.text.secondary },
    bigCallNumber: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 34), lineHeight: scaledFont(typography, 40), fontWeight: "700", color: emergencyRedText(colors), fontVariant: ["tabular-nums"] },
    bigCallNote: { ...typography.ui.caption, color: colors.text.secondary },
    bigCallActionPill: {
      minHeight: 48,
      paddingHorizontal: 16,
      borderRadius: 24,
      backgroundColor: emergencyRed(colors),
      alignItems: "center",
      justifyContent: "center",
    },
    bigCallAction: { ...typography.ui.titleSm, color: ON_EMERGENCY_RED, fontWeight: "700" },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
    tile: {
      flexGrow: 1,
      flexBasis: "45%",
      minHeight: 76,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      padding: 12,
      gap: 2,
    },
    tileLabel: { ...typography.ui.subtext, color: colors.text.secondary },
    tileNumber: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 24), lineHeight: scaledFont(typography, 30), fontWeight: "800", color: colors.text.primary, fontVariant: ["tabular-nums"] },
    tileNote: { ...typography.ui.caption, color: colors.text.secondary },
    crisisRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
    crisisText: { flex: 1, gap: 2 },
    crisisCall: { ...typography.ui.titleSm, color: emergencyRedText(colors) },
    source: { ...typography.ui.caption, color: colors.text.secondary },
    disclaimer: { ...typography.ui.caption, color: colors.text.secondary },
    askRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    input: {
      flex: 1,
      minHeight: 48,
      borderWidth: 1,
      borderColor: k.fieldBorder,
      borderRadius: 10,
      paddingHorizontal: 10,
      color: colors.text.primary,
      backgroundColor: k.fieldBg,
      ...typography.ui.body,
    },
    askBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: k.buttonPrimaryBg, alignItems: "center", justifyContent: "center" },
    askBtnDisabled: { opacity: 0.45 },
    section: { ...typography.ui.title, color: colors.text.heading, marginTop: 4 },
    practiceBtn: {
      marginTop: 12,
      minHeight: 52,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.card,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    practiceIcon: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: k.dangerSoft },
    practiceBtnText: { flex: 1, gap: 2 },
    practiceBtnTitle: { ...typography.ui.titleSm, color: colors.text.primary },
    practiceBtnHint: { ...typography.ui.caption, color: colors.text.secondary },
    guide: {
      flexGrow: 1,
      flexBasis: "45%",
      minHeight: 60,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 12,
      borderRadius: 14,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
    },
    guideIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: k.accentSoft },
    guideIconUrgent: { backgroundColor: k.dangerSoft },
    guideText: { ...typography.ui.titleSm, color: colors.text.primary, flexShrink: 1 },
    sheetBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.bg.modalOverlay },
    // Tablet: la hoja se centra en la columna de lectura (theme/layout.ts).
    sheet: { maxHeight: "75%", backgroundColor: colors.bg.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 12, width: "100%", maxWidth: READING_MAX_DP, alignSelf: "center" },
    sheetHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16 },
    sheetClose: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
    countryRow: {
      minHeight: 52,
      paddingHorizontal: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.border.subtle,
    },
    countryRowText: { ...typography.ui.bodyLg, color: colors.text.primary },
  });
};
