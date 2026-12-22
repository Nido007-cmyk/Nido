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
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { NidoIcon } from "./components/icons/NidoIcon";
import { calmSpacing, calmRadii } from "./theme/calm";
import { isCatalogPack, knowledgePacks, listPackGuides, readPackGuide } from "../rag/packs";
import type { PackGuideDoc, PackGuideEntry } from "../rag/packs";

interface PackSection {
  packId: string;
  label: string;
  guides: PackGuideEntry[];
}

type Selection = { packId: string; guideId: number } | null;

/**
 * Las guías en el idioma de la app, juntas por tema, y aparte las de cada otro
 * idioma. Un pack trae la misma guía en tres idiomas, y salían las 58 en inglés
 * antes que ninguna en español (tablet emulada, 2026-12-21). Si no hay ninguna
 * en este idioma, se enseñan todas.
 */
export function byLanguage(
  guides: readonly PackGuideEntry[],
  lang: string,
): { mine: PackGuideEntry[]; others: Array<[string, PackGuideEntry[]]> } {
  const together = (list: readonly PackGuideEntry[]) => {
    const order = [...new Set(list.map((g) => g.category))];
    return order.flatMap((c) => list.filter((g) => g.category === c));
  };
  const own = guides.filter((g) => !g.lang || g.lang === lang);
  if (own.length === 0) return { mine: together(guides), others: [] };
  const rest = guides.filter((g) => g.lang && g.lang !== lang);
  const codes = [...new Set(rest.map((g) => g.lang))];
  return { mine: together(own), others: codes.map((c) => [c, together(rest.filter((g) => g.lang === c))]) };
}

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
}

export function GuideLibraryScreen({ onClose, catalogOnly = false }: Props) {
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
  const [sections, setSections] = useState<PackSection[] | null>(null);
  // Paso 9-bis (espejo de E-EST-6): el fallo de la carga tiene su
  // propio estado; sin él, el catch asentaba la lista vacía y la
  // pantalla pintaba «no hay guías» sobre un fallo del canal.
  const [loadFailed, setLoadFailed] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [openLangs, setOpenLangs] = useState<ReadonlySet<string>>(new Set());
  const [doc, setDoc] = useState<PackGuideDoc | null>(null);
  const [docState, setDocState] = useState<"idle" | "loading" | "ready" | "missing">("idle");

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(async () => {
        const packs = (await knowledgePacks()).filter((p) => !catalogOnly || isCatalogPack(p.id));
        const found: PackSection[] = [];
        for (const pack of packs) {
          const guides = await listPackGuides(pack.id).catch(() => [] as PackGuideEntry[]);
          if (guides.length > 0) found.push({ packId: pack.id, label: pack.label, guides });
        }
        if (!cancelled) setSections(found);
      })
      .catch(() => {
        if (!cancelled) {
          setLoadFailed(true);
          setSections([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [catalogOnly]);

  // Atrás vuelve de la guía a la lista, y de la lista a donde se estaba. Sin
  // esto sacaba de NIDO (tablet emulada, 2026-12-21).
  const backRef = useRef<() => void>(onClose);
  backRef.current = selection ? () => setSelection(null) : onClose;
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      backRef.current();
      return true;
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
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
  }, [selection]);

  const lang = (i18n.resolvedLanguage ?? i18n.language ?? "es").slice(0, 2);
  // El nombre del catálogo está en inglés y habla del modelo de búsqueda.
  const packTitle = (section: PackSection) =>
    t(`guideLibrary.packs.${section.packId.replace(/-e5$/, "")}`, { defaultValue: section.label });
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

  const handleClose = () => {
    impact(ImpactFeedbackStyle.Light);
    onClose();
  };

  if (selection) {
    return (
      <View style={rootStyle}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text accessibilityRole="header" style={styles.title} numberOfLines={2}>
              {doc?.title ?? t("guideLibrary.title")}
            </Text>
          </View>
          <Pressable
            onPress={() => setSelection(null)}
            hitSlop={8}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t("guideLibrary.back")}
          >
            <Text style={styles.closeBtnText}>{t("guideLibrary.back")}</Text>
          </Pressable>
        </View>
        {docState === "loading" ? (
          <ActivityIndicator style={{ marginTop: calmSpacing.generous }} color={kc.accent} />
        ) : docState === "missing" || !doc ? (
          <Text style={styles.bodyText}>{t("guideLibrary.readError")}</Text>
        ) : (
          <ScrollView contentContainerStyle={styles.body}>
            <Text style={styles.bodyText} selectable>
              {doc.body.length > MAX_PAINTED_BODY_CHARS ? doc.body.slice(0, MAX_PAINTED_BODY_CHARS) : doc.body}
            </Text>
            {doc.body.length > MAX_PAINTED_BODY_CHARS ? (
              <Text style={styles.truncatedNote}>{t("guideLibrary.truncated")}</Text>
            ) : null}
            {doc.source ? (
              <Text style={styles.source} selectable>
                {t("sourceReader.source", { source: doc.source })}
              </Text>
            ) : null}
          </ScrollView>
        )}
      </View>
    );
  }

  return (
    <View style={rootStyle}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <NidoIcon name="knowledge" size={20} />
          <Text accessibilityRole="header" style={styles.title}>{t("guideLibrary.title")}</Text>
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
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.intro}>{t("guideLibrary.intro")}</Text>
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
          sections.map((section) => {
            const { mine, others } = byLanguage(section.guides, lang);
            return (
              <View key={section.packId} style={styles.packBlock}>
                <Text style={styles.packLabel} accessibilityRole="header">{packTitle(section)}</Text>
                {guideRows(section.packId, mine)}
                {others.map(([code, guides]) => {
                  const key = `${section.packId}:${code}`;
                  const open = openLangs.has(key);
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
                        <Text style={styles.langText}>{open ? "▾" : "▸"}</Text>
                      </Pressable>
                      {open ? guideRows(section.packId, guides) : null}
                    </React.Fragment>
                  );
                })}
              </View>
            );
          })
        )}
      </ScrollView>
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
    },
    headerLeft: { flexDirection: "row", alignItems: "center", gap: calmSpacing.cozy, flex: 1 },
    title: { ...typography.ui.title, color: colors.text.heading, flexShrink: 1 },
    closeBtn: {
      paddingHorizontal: calmSpacing.cozy,
      paddingVertical: calmSpacing.tight,
      borderRadius: 9999,
      minHeight: 48,
      justifyContent: "center",
      backgroundColor: k.accentSoft,
    },
    closeBtnText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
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
