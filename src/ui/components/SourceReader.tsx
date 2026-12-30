/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * SourceReader — 0.1.55: la guía entera de la que salió una respuesta, sin
 * internet, con la parte que se usó resaltada. Así cualquiera comprueba de
 * dónde sale lo que dice NIDO. Idea vista en BOAR; código propio de NIDO.
 */
import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "../theme";
import { kitColors } from "../kit/colors";
import { TopBar } from "../kit/TopBar";
import type { Colors } from "../theme/colors";
import type { Typography } from "../theme/typography";
import { radii, spacing } from "../theme/spacing";
import { guideSourceLine, type PackSourceDoc } from "../../rag/packSource";
import { useReadingGutter } from "../useReadingGutter";
import { displaySourceTitle } from "../sourceTitle";
import { guideMarkdown } from "../guideText";
import { useReadAloud } from "../useReadAloud";
import { MarkdownMessage } from "./MarkdownMessage";

interface Props {
  /** chunkId del trozo usado (`pack:<id>:<fila>`); null = cerrado. */
  chunkId: string | null;
  onClose: () => void;
  /** false: la guía se ofreció y no contestó nada; no se dice que NIDO la usó. */
  used?: boolean;
}

export function SourceReader({ chunkId, onClose, used = true }: Props) {
  // Columna de lectura en tablet (useReadingGutter); 0 en teléfono.
  const readingGutter = useReadingGutter();
  // 0.1.90: este <Modal> abre ventana propia y no hereda la caja
  // segura de la raíz de App: la pantalla suma el inset de arriba a
  // su padding de diseño y el contenido desplazable suma el de
  // abajo al suyo, para que ni la cabecera ni la última línea de la
  // guía queden bajo las barras del sistema.
  const insets = useSafeAreaInsets();
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const [doc, setDoc] = useState<PackSourceDoc | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const { reading, toggle, stop } = useReadAloud();

  useEffect(() => {
    stop();
    if (!chunkId) return;
    let cancelled = false;
    setState("loading");
    setDoc(null);
    import("../../rag/packs")
      .then(({ readPackSource }) => readPackSource(chunkId))
      .then((d) => {
        if (cancelled) return;
        setDoc(d);
        setState(d ? "ready" : "missing");
      })
      .catch(() => {
        if (!cancelled) setState("missing");
      });
    return () => {
      cancelled = true;
    };
  }, [chunkId, stop]);

  return (
    <Modal visible={chunkId !== null} animationType="slide" onRequestClose={onClose}>
      <View style={[styles.screen, { paddingTop: spacing.lg + insets.top, paddingHorizontal: readingGutter }]}>
        <TopBar title={doc?.title ? displaySourceTitle(doc.title) : t("sourceReader.title")} backLabel={t("sourceReader.close")} onBack={onClose} actions={doc ? [{ icon: reading ? "stop" : "speaker", accessibilityLabel: t(reading ? "guideLibrary.stopListening" : "guideLibrary.listen"), onPress: () => toggle(doc.parts.map((p) => p.body).join("\n\n")) }] : []} />
        {state === "loading" ? (
          <ActivityIndicator style={{ marginTop: spacing.lg }} />
        ) : state === "missing" || !doc ? (
          <Text style={styles.body}>{t("sourceReader.notFound")}</Text>
        ) : (
          <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: spacing.md + insets.bottom }]}>
            {used ? <Text style={styles.hint}>{t("sourceReader.hint")}</Text> : null}
            {doc.parts.map((p) => (
              <View key={p.id} style={used && p.used ? styles.usedPart : styles.part}>
                {used && p.used ? <Text style={styles.usedLabel}>{t("sourceReader.usedPart")}</Text> : null}
                <MarkdownMessage content={guideMarkdown(p.body)} />
              </View>
            ))}
            {/* Sin «selectable»: sería lo único que Android puede enfocar, y al enfocarlo la guía se abría por el final. */}
            {doc.source ? (
              <Text style={styles.source}>
                {t("sourceReader.source", { source: guideSourceLine(doc.source, i18n.language) })}
              </Text>
            ) : null}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const getStyles = (colors: Colors, typography: Typography) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg.black, paddingTop: spacing.lg },
    scroll: { padding: spacing.md, gap: spacing.sm },
    hint: { ...typography.ui.caption, color: colors.text.dim },
    part: { paddingVertical: 2 },
    usedPart: {
      backgroundColor: kitColors(colors.id).accentSoft,
      borderLeftWidth: 3,
      borderLeftColor: kitColors(colors.id).accentText,
      borderRadius: radii.sm,
      padding: spacing.sm,
      gap: 4,
    },
    usedLabel: { ...typography.ui.caption, color: kitColors(colors.id).accentText, fontWeight: "700" },
    body: { ...typography.ui.body, color: colors.text.primary, paddingHorizontal: 0 },
    source: { ...typography.ui.caption, color: colors.text.secondary, marginTop: spacing.md },
  });
