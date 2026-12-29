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
import { Linking, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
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
import { dayInWords } from "../rag/factSources";
import { countryLabel, crisisCard, emergencyCard, emergencyRegions, outdatedPackNote, type FactLang, type PackFact, type PackRegion } from "../rag/packFacts";
import { getEmergencyRegion, setEmergencyRegion } from "../models/settings";
import { QUICK_GUIDES } from "./emergency/quickGuides";
import { GRID_GAP, ROOMY, SIDE, SNUG, tileLayout } from "./emergency/tileFit";
import { CountryPicker } from "./emergency/CountryPicker";
import { CprPractice } from "./emergency/CprPractice";
import { MyOpenCard } from "./emergency/MyCard";
import { fontFamilies } from "./theme/typography";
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
  /** «Los míos». Solo con NIDO abierto: con él bloqueado no se ofrece. */
  onOpenFamily?: () => void;
}

function toFactLang(lang: string | undefined): FactLang {
  const l = (lang ?? "es").slice(0, 2);
  return l === "en" || l === "pt" ? l : "es";
}

export function EmergencyScreen({ onAsk, onOpenLibrary, onOpenFamily }: Props) {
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
  // «Atragantamiento» no cabe al lado de su icono en un teléfono estrecho ni con
  // la letra grande: el icono pasa arriba y la palabra sale entera. Con la letra al
  // doble, una ficha por fila.
  const { width, fontScale } = useWindowDimensions();
  const { snug, stacked, alone } = tileLayout({
    width,
    gutter: readingGutter,
    fontSize: Number(typography.ui.titleSm.fontSize),
    fontScale,
    labels: QUICK_GUIDES.map((g) => t(`emergency.guides.${g.key}`)),
  });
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
        {/* Lo primero, llamar: el único rojo lleno de la pantalla. Antes iba en
            rojo la cabecera entera, y el botón de llamar era una tarjeta blanca
            dentro: lo que más pesaba a la vista no se podía tocar. */}
        <View style={styles.hero} testID="emergency-hero">
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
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
                <NidoIcon name="chev-down" size={14} color={colors.text.secondary} goldColor={colors.text.secondary} />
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
              <View style={styles.bigCallIcon}>
                <NidoIcon name="phone" size={26} color={emergencyRed(colors)} goldColor={emergencyRed(colors)} />
              </View>
              <View style={styles.bigCallText}>
                <Text style={styles.bigCallNumber}>{t("emergency.callNumber", { number: first.value })}</Text>
                <Text style={styles.bigCallLabel}>{first.label}</Text>
                {first.note ? <Text style={styles.bigCallNote}>{first.note}</Text> : null}
              </View>
            </Pressable>
          )}
          <Text style={styles.note}>{t("emergency.disclaimer")}</Text>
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
                        style={styles.callBtn}
                        accessibilityRole="button"
                        accessibilityLabel={t("emergency.callA11y", { number: n, label: fallbackPick.name })}
                        testID={`emergency-fallback-call-${n}`}
                      >
                        <NidoIcon name="phone" size={18} color={ON_EMERGENCY_RED} goldColor={ON_EMERGENCY_RED} />
                        <Text style={styles.callBtnText}>{t("emergency.callNumber", { number: n })}</Text>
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
                  <View style={styles.tileText}>
                    <Text style={styles.tileLabel}>{n.label}</Text>
                    <Text style={styles.tileNumber}>{n.value}</Text>
                    {n.note ? <Text style={styles.tileNote}>{n.note}</Text> : null}
                  </View>
                  <NidoIcon name="phone" size={18} color={emergencyRedText(colors)} goldColor={emergencyRedText(colors)} />
                </Pressable>
              ))}
            </View>
          )}

          {card && data && data.outdatedPacks.length > 0 && (
            // 0.1.57: the numbers come from an older pack kept on the phone.
            <Pressable onPress={onOpenLibrary} style={styles.outdated} accessibilityRole="button" testID="emergency-outdated">
              <NidoIcon name="warning" size={14} color={kc.warningText} />
              <Text style={styles.outdatedText}>{data.outdatedPacks.map((p) => outdatedPackNote(lang, p)).join("\n")}</Text>
            </Pressable>
          )}

          {/* La ficha de quien lleva el teléfono, si la dejó a la vista. */}
          <MyOpenCard />

          {/* Lo segundo, qué hacer: las guías a un toque y, si no está la suya,
              una línea para contarlo. */}
          <Text style={styles.section} accessibilityRole="header">
            {t("emergency.whatsHappening")}
          </Text>
          <View style={styles.grid}>
            {QUICK_GUIDES.map((g) => (
              <Pressable
                key={g.key}
                onPress={() => (onAsk ? ask(t(`emergency.questions.${g.key}`), g.guideKey) : onOpenLibrary())}
                style={[styles.guide, snug && styles.guideSnug, stacked && styles.guideStacked, alone && styles.guideAlone]}
                accessibilityRole="button"
              >
                <View style={[styles.guideIcon, snug && !stacked && styles.guideIconSnug, g.urgent ? styles.guideIconUrgent : null]}>
                  <NidoIcon name={g.icon} size={22} color={g.urgent ? emergencyRedText(colors) : kc.accentText} />
                </View>
                <Text style={styles.guideText}>{t(`emergency.guides.${g.key}`)}</Text>
              </Pressable>
            ))}
          </View>

          {onAsk && (
            <View style={styles.describe} testID="emergency-describe-card">
              <View style={styles.askRow}>
                <TextInput
                  value={question}
                  onChangeText={setQuestion}
                  placeholder={t("emergency.describePlaceholder")}
                  placeholderTextColor={colors.text.muted}
                  style={styles.input}
                  accessibilityLabel={t("emergency.describeLabel")}
                  accessibilityHint={t("emergency.describeHint")}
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
              <Text style={styles.source}>{t("emergency.describeHint")}</Text>
            </View>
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
                    <Text style={styles.tileNumber}>{n.value}</Text>
                    <Text style={styles.tileLabel}>{n.label}</Text>
                    {n.note ? <Text style={styles.tileNote}>{n.note}</Text> : null}
                  </View>
                  <View style={styles.crisisCall}>
                    <NidoIcon name="phone" size={16} color={kc.accentText} goldColor={kc.accentText} />
                    <Text style={styles.crisisCallText}>{t("emergency.call")}</Text>
                  </View>
                </Pressable>
              ))}
              {crisis.sources[0] && (
                <Text style={styles.source}>{t("emergency.checked", { date: dayInWords(crisis.sources[0].checked, lang), source: crisis.sources[0].title })}</Text>
              )}
            </View>
          )}

          {onOpenFamily && (
            <Pressable onPress={onOpenFamily} style={styles.practiceBtn} accessibilityRole="button" accessibilityHint={t("emergency.familyHint")} testID="emergency-family">
              <View style={styles.guideIcon}>
                <NidoIcon name="nest" size={22} color={kc.accentText} />
              </View>
              <View style={styles.practiceBtnText}>
                <Text style={styles.practiceBtnTitle}>{t("family.title")}</Text>
                <Text style={styles.practiceBtnHint}>{t("emergency.familyHint")}</Text>
              </View>
              <NidoIcon name="chev-right" size={18} color={colors.text.muted} goldColor={colors.text.muted} />
            </Pressable>
          )}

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
            <View style={[styles.guideIcon, styles.guideIconUrgent]}>
              <NidoIcon name="heart-pulse" size={22} color={emergencyRedText(colors)} />
            </View>
            <View style={styles.practiceBtnText}>
              <Text style={styles.practiceBtnTitle}>{t("cpr.practice.open")}</Text>
              <Text style={styles.practiceBtnHint}>{t("cpr.practice.openHint")}</Text>
            </View>
            <NidoIcon name="chev-right" size={18} color={colors.text.muted} goldColor={colors.text.muted} />
          </Pressable>

          {source && (
            <Text style={styles.source}>
              {t("emergency.checked", { date: dayInWords(source.checked, lang), source: source.title })}
            </Text>
          )}
        </View>
      </ScrollView>

      <CprPractice visible={cprPractice} onClose={() => setCprPractice(false)} />

      <CountryPicker visible={picking} countries={countries} selected={code} onChoose={choose} onClose={() => setPicking(false)} />
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    scroll: { paddingBottom: 24 },
    hero: { paddingHorizontal: SIDE, paddingTop: 8, gap: 12 },
    header: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56 },
    title: { ...typography.ui.headline, color: colors.text.heading, flex: 1 },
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
      paddingHorizontal: 14,
      borderRadius: 24,
      borderWidth: 1,
      borderColor: k.borderStrong,
      backgroundColor: colors.bg.surface,
    },
    countryText: { ...typography.ui.titleSm, color: colors.text.primary, flexShrink: 1 },
    body: { padding: SIDE, gap: 14 },
    card: {
      backgroundColor: colors.bg.surface,
      borderWidth: 1,
      borderColor: colors.border.default,
      borderRadius: 18,
      padding: 16,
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
      borderRadius: 24,
      backgroundColor: k.buttonPrimaryBg,
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 20,
    },
    primaryBtnText: { ...typography.ui.titleSm, color: k.buttonPrimaryText },
    // Lo rojo lleno es siempre llamar, también con la lista de respaldo.
    callBtn: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 20, borderRadius: 26, backgroundColor: emergencyRed(colors) },
    callBtnText: { ...typography.ui.titleSm, color: ON_EMERGENCY_RED },
    bigCall: {
      minHeight: 92,
      borderRadius: 24,
      backgroundColor: emergencyRed(colors),
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 18,
      paddingVertical: 14,
      gap: 16,
    },
    bigCallIcon: { width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: ON_EMERGENCY_RED },
    bigCallText: { flex: 1, gap: 2 },
    bigCallNumber: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 28), lineHeight: scaledFont(typography, 34), fontWeight: "700", color: ON_EMERGENCY_RED, fontVariant: ["tabular-nums"] },
    bigCallLabel: { ...typography.ui.subtext, color: ON_EMERGENCY_RED },
    bigCallNote: { ...typography.ui.caption, color: ON_EMERGENCY_RED },
    grid: { flexDirection: "row", flexWrap: "wrap", gap: GRID_GAP },
    tile: {
      flexGrow: 1,
      flexBasis: "45%",
      minHeight: 76,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    tileText: { flex: 1, gap: 2 },
    tileLabel: { ...typography.ui.subtext, color: colors.text.secondary },
    tileNumber: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 24), lineHeight: scaledFont(typography, 30), fontWeight: "700", color: colors.text.primary, fontVariant: ["tabular-nums"] },
    tileNote: { ...typography.ui.caption, color: colors.text.secondary },
    crisisRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 4 },
    crisisText: { flex: 1, gap: 2 },
    crisisCall: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 16, borderRadius: 24, backgroundColor: k.accentSoft },
    crisisCallText: { ...typography.ui.titleSm, color: k.accentText },
    source: { ...typography.ui.caption, color: colors.text.secondary },
    describe: { gap: 6 },
    askRow: {
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingLeft: 18,
      paddingRight: 4,
      borderWidth: 1,
      borderColor: k.fieldBorder,
      borderRadius: 28,
      backgroundColor: k.fieldBg,
    },
    input: { flex: 1, minHeight: 48, paddingHorizontal: 0, color: colors.text.primary, ...typography.ui.body },
    askBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: k.buttonPrimaryBg, alignItems: "center", justifyContent: "center" },
    askBtnDisabled: { opacity: 0.45 },
    section: { ...typography.ui.title, color: colors.text.heading, marginTop: 6 },
    guide: {
      flexGrow: 1,
      flexBasis: "45%",
      minHeight: 68,
      flexDirection: "row",
      alignItems: "center",
      gap: ROOMY.gap,
      paddingHorizontal: ROOMY.pad,
      paddingVertical: 10,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
    },
    guideSnug: { gap: SNUG.gap, paddingHorizontal: SNUG.pad },
    guideStacked: { flexDirection: "column", alignItems: "flex-start", justifyContent: "center", gap: 8, paddingVertical: 12 },
    guideAlone: { flexBasis: "100%" },
    guideIcon: { width: ROOMY.icon, height: ROOMY.icon, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: k.accentSoft },
    guideIconSnug: { width: SNUG.icon, height: SNUG.icon, borderRadius: 12 },
    guideIconUrgent: { backgroundColor: k.dangerSoft },
    guideText: { ...typography.ui.titleSm, color: colors.text.primary, flexShrink: 1 },
    practiceBtn: {
      minHeight: 68,
      borderRadius: 18,
      paddingHorizontal: 12,
      paddingVertical: 12,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.surface,
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    practiceBtnText: { flex: 1, gap: 2 },
    practiceBtnTitle: { ...typography.ui.titleSm, color: colors.text.primary },
    practiceBtnHint: { ...typography.ui.caption, color: colors.text.secondary },
  });
};
