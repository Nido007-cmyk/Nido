/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * GuideLibraryScreen: las guías de los packs instalados, abiertas como
 * documentos para leerlas de principio a fin, sin cargar el modelo.
 *
 * Es la puerta de lectura que no pasa por el chat: App la monta como capa
 * propia (también sobre el wizard de instalación), y esta pantalla solo
 * usa la lectura de packs (knowledgePacks, listPackGuides, readPackGuide),
 * que nunca toca los motores. ChatScreen no se monta por estar aquí, y el
 * modelo solo carga cuando el usuario entra al chat, como siempre.
 */
import React, { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";
import { Pressable } from "./components/Pressable";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslation } from "react-i18next";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import { TextField } from "./kit/TextField";
import { TopBar } from "./kit/TopBar";
import { NidoIcon } from "./components/icons/NidoIcon";
import { MarkdownMessage } from "./components/MarkdownMessage";
import { guideMarkdown } from "./guideText";
import { matchesSearch } from "./navigation/search";
import { useReadAloud } from "./useReadAloud";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing, calmRadii } from "./theme/calm";
import { guideSourceLine } from "../rag/packSource";
import { readPackGuide } from "../rag/packs";
import { catalogName } from "../models/catalogName";
import { collectionName } from "./library/collections";
import type { PackGuideDoc, PackGuideEntry } from "../rag/packs";
import { byLanguage, useGuideSections, type GuideTarget } from "./library/useGuideSections";

export { byLanguage };

type Selection = { packId: string; guideId: number } | null;

/**
 * Tope de pintado del lector (RED TEAM 2026-11-08): montar un texto
 * gigante en un solo <Text> puede tumbar un teléfono de gama baja, así
 * que el cuerpo se recorta en pantalla por encima de este tamaño y se
 * avisa. El tope está muy por encima de cualquier guía real: medido
 * sobre el catálogo firmado v15 (174 guías), el cuerpo más largo mide
 * 3.209 caracteres, así que 100.000 es unas 31 veces ese máximo y una
 * guía real se pinta siempre entera. La guía guardada no se toca: el
 * recorte es solo de pantalla.
 */
export const MAX_PAINTED_BODY_CHARS = 100_000;

interface Props {
  onClose: () => void;
  /** Solo las guías del catálogo firmado (con NIDO bloqueado): lo importado es de su dueño. */
  catalogOnly?: boolean;
  /** Abrir directamente una colección, o una guía suya. Cerrar vuelve a donde se tocó. */
  initial?: GuideTarget;
}

export function GuideLibraryScreen({ onClose, catalogOnly = false, initial }: Props) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  // 0.1.89: App monta esta pantalla en una capa absoluta a pantalla
  // completa, que no hereda el padding del SafeAreaView raíz: sin
  // este inset la cabecera nacía en el borde superior de la ventana
  // y la barra de estado del sistema se pintaba sobre «Guías» y el
  // botón de cierre (foto del dueño, 2026-11-09). La pantalla aplica
  // el área segura ella misma, como hace SetupWizardScreen, y las
  // dos vistas (lista y documento) comparten esta raíz.
  const insets = useSafeAreaInsets();
  // 0.1.89: la raíz suma el inset de arriba (la cabecera quedaba bajo
  // la barra de estado). 0.1.90: suma también el de abajo — la última
  // línea de la guía leída hasta el final quedaba cortada por la
  // barra del sistema (foto del dueño, Tab A9+, 2026-11-09).
  const rootStyle = [styles.container, { paddingTop: insets.top, paddingBottom: insets.bottom }];
  // Paso 9-bis (espejo de E-EST-6): el fallo de la carga tiene su propio
  // estado; sin él se pintaba «no hay guías» sobre un fallo del canal.
  const { sections: all, failed: loadFailed } = useGuideSections(catalogOnly);
  const sections = useMemo(() => (initial ? (all?.filter((s) => s.packId === initial.packId) ?? null) : all), [all, initial]);
  const direct = initial?.guideId !== undefined ? { packId: initial.packId, guideId: initial.guideId } : null;
  const [selection, setSelection] = useState<Selection>(direct);
  const [openLangs, setOpenLangs] = useState<ReadonlySet<string>>(new Set());
  const [doc, setDoc] = useState<PackGuideDoc | null>(null);
  const [docState, setDocState] = useState<"idle" | "loading" | "ready" | "missing">("idle");
  const [query, setQuery] = useState("");
  const { reading, toggle: toggleReading, stop: stopReading } = useReadAloud();

  // Atrás vuelve de la guía a la lista, y de la lista a donde se estaba. Sin
  // esto sacaba de NIDO (tablet emulada, 2026-12-21).
  const backRef = useRef<() => void>(onClose);
  // Si se abrió una guía suelta, su lista nunca se vio: se vuelve a donde se tocó.
  const leaveGuide = direct ? onClose : () => setSelection(null);
  backRef.current = selection ? leaveGuide : onClose;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    stopReading();
    if (!selection) return;
    let cancelled = false;
    setDocState("loading");
    setDoc(null);
    Promise.resolve()
      .then(() => readPackGuide(selection.packId, selection.guideId))
      .then((d) => {
        if (cancelled) return;
        setDoc(d);
        setDocState(d ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setDocState("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [selection, stopReading]);

  const lang = (i18n.resolvedLanguage ?? i18n.language ?? "es").slice(0, 2);
  const guideRows = (packId: string, guides: PackGuideEntry[]) => {
    let last: string | null = null;
    return guides.map((guide) => {
      const heading = guide.category && guide.category !== last ? guide.category : null;
      last = guide.category || last;
      return (
        <React.Fragment key={`${packId}:${guide.id}`}>
          {heading ? <Text style={styles.category} accessibilityRole="header">{heading}</Text> : null}
          <Pressable
            style={styles.guideRow}
            accessibilityRole="button"
            accessibilityLabel={guide.title}
            onPress={() => {
              impact(ImpactFeedbackStyle.Light);
              setSelection({ packId, guideId: guide.id });
            }}
          >
            <Text style={styles.guideTitle}>{guide.title}</Text>
          </Pressable>
        </React.Fragment>
      );
    });
  };

  // Buscar mira el título y el tema, sin acentos, y también en los otros idiomas.
  const searching = query.trim() !== "";
  const shown = (sections ?? [])
    .map((s) => ({ ...s, guides: s.guides.filter((g) => matchesSearch(query, g.title, g.category)) }))
    .filter((s) => s.guides.length > 0);

  if (selection) {
    return (
      <View style={rootStyle}>
        <TopBar
          title={doc?.title ?? t("guideLibrary.title")}
          backLabel={t("guideLibrary.back")}
          onBack={leaveGuide}
          actions={doc ? [{ icon: reading ? "stop" : "speaker", accessibilityLabel: t(reading ? "guideLibrary.stopListening" : "guideLibrary.listen"), onPress: () => toggleReading(`${doc.title}.\n\n${doc.body}`) }] : []}
        />
        {docState === "loading" ? (
          <ActivityIndicator style={{ marginTop: calmSpacing.generous }} color={kc.accent} />
        ) : docState === "missing" || !doc ? (
          <Text style={styles.bodyText}>{t("guideLibrary.readError")}</Text>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <MarkdownMessage content={guideMarkdown(doc.body.slice(0, MAX_PAINTED_BODY_CHARS))} />
            {doc.body.length > MAX_PAINTED_BODY_CHARS ? (
              <Text style={styles.truncatedNote}>{t("guideLibrary.truncated")}</Text>
            ) : null}
            {/* Sin «selectable»: sería lo único que Android puede enfocar, y al enfocarlo la guía se abría por el final. */}
            {doc.source ? (
              <Text style={styles.source}>
                {t("sourceReader.source", { source: guideSourceLine(doc.source, i18n.language) })}
              </Text>
            ) : null}
          </ScrollView>
        )}
      </View>
    );
  }

  return (
    <View style={rootStyle}>
      <TopBar title={initial ? collectionName(t, initial.packId, sections?.[0]?.label) : t("guideLibrary.title")} onBack={onClose} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {initial ? null : <Text style={styles.intro}>{t("guideLibrary.intro")}</Text>}
        {sections && sections.length > 0 ? (
          <TextField variant="search" label={t("guideLibrary.search")} value={query} onChangeText={setQuery} autoCorrect={false} />
        ) : null}
        {sections === null ? (
          <>
            <ActivityIndicator style={{ marginTop: calmSpacing.comfortable }} color={kc.accent} />
            <Text style={styles.hint}>{t("guideLibrary.loading")}</Text>
          </>
        ) : sections.length === 0 ? (
          loadFailed ? (
            <Text style={styles.bodyText}>{t("guideLibrary.loadFailed")}</Text>
          ) : (
            <Text style={styles.bodyText}>{t("guideLibrary.noPacks")}</Text>
          )
        ) : (
          shown.map((section) => {
            const { mine, others } = byLanguage(section.guides, lang);
            return (
              <View key={section.packId} style={styles.packBlock}>
                {initial ? null : <Text style={styles.packLabel} accessibilityRole="header">{catalogName(t, { id: section.packId, label: section.label })}</Text>}
                {guideRows(section.packId, mine)}
                {others.map(([code, guides]) => {
                  const key = `${section.packId}:${code}`;
                  const open = openLangs.has(key) || searching;
                  return (
                    <React.Fragment key={key}>
                      <Pressable
                        style={styles.langRow}
                        accessibilityRole="button"
                        accessibilityState={{ expanded: open }}
                        onPress={() => {
                          impact(ImpactFeedbackStyle.Light);
                          setOpenLangs((prev) => {
                            const next = new Set(prev);
                            if (!next.delete(key)) next.add(key);
                            return next;
                          });
                        }}
                      >
                        <Text style={styles.langText}>{t(`guideLibrary.also.${code}`, { count: guides.length, defaultValue: code })}</Text>
                        <NidoIcon name={open ? "chev-up" : "chev-down"} size={16} color={kc.accentText} />
                      </Pressable>
                      {open ? guideRows(section.packId, guides) : null}
                    </React.Fragment>
                  );
                })}
              </View>
            );
          })
        )}
        {searching && shown.length === 0 ? <Text style={styles.bodyText}>{t("guideLibrary.noMatch", { query: query.trim() })}</Text> : null}
      </ScrollView>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    body: { padding: calmSpacing.comfortable, paddingBottom: calmSpacing.generous, gap: calmSpacing.cozy },
    intro: { ...typography.ui.body, color: colors.text.secondary },
    hint: { ...typography.ui.caption, color: colors.text.dim },
    bodyText: { ...typography.ui.body, color: colors.text.primary, padding: calmSpacing.comfortable },
    packBlock: { gap: calmSpacing.tight, marginTop: calmSpacing.comfortable },
    packLabel: { ...typography.ui.title, color: colors.text.heading },
    category: { ...typography.ui.caption, color: colors.text.secondary, fontWeight: "700", marginTop: calmSpacing.cozy },
    langRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      minHeight: 48,
      marginTop: calmSpacing.cozy,
      paddingHorizontal: calmSpacing.comfortable,
    },
    langText: { ...typography.ui.body, color: k.accentText, fontWeight: "700" },
    guideRow: {
      paddingHorizontal: calmSpacing.comfortable,
      paddingVertical: calmSpacing.cozy,
      borderRadius: calmRadii.soft,
      backgroundColor: colors.bg.cardElevated,
      gap: 2,
    },
    guideTitle: { ...typography.ui.body, color: colors.text.primary },
    source: { ...typography.ui.caption, color: colors.text.secondary, marginTop: calmSpacing.comfortable },
    truncatedNote: { ...typography.ui.caption, color: colors.text.secondary, marginTop: calmSpacing.cozy, paddingHorizontal: calmSpacing.comfortable },
  });
};
