/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 *
 * Evidencia primero (programa «Lo mejor de la bounty», tanda 1; patrón
 * de la EvidenceCard de Commonplace, Apache-2.0, con implementación
 * propia): la fuente principal de la respuesta se enseña ENCIMA de
 * ella, con la frase que mejor responde a la pregunta en negrita
 * dentro de su pasaje. Las notas de fuentes completas siguen debajo
 * de la respuesta, como siempre; esto es el «antes de la primera
 * palabra» para hardware modesto, no un sustituto.
 */

import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Pressable } from "./Pressable";
import { useTranslation } from "react-i18next";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import type { EvidenceCardData } from "../../rag/evidenceCard";
import { parsePackChunkId } from "../../rag/packSource";
import { useTheme } from "../theme";
import { kitColors } from "../kit/colors";
import type { Colors } from "../theme/colors";
import type { Typography } from "../theme/typography";
import { spacing, radii } from "../theme/spacing";
import { SourceReader } from "./SourceReader";
import { sourceAccent } from "./sourceColors";
import { displaySourceTitle } from "../sourceTitle";
import { scaledFont } from "../theme/scaledFont";

interface Props {
  card: EvidenceCardData;
}

export function EvidenceFirstCard({ card }: Props) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const [readerOpen, setReaderOpen] = useState(false);
  // La tarjeta se etiqueta con el número verdadero de su fuente en la
  // lista de citas (index + 1) y con su acento — antes el disco decía
  // siempre «1» y el acento era el de la fuente 0, llevara la tarjeta
  // dentro la fuente que llevara.
  const index = card.index ?? 0;
  const accent = sourceAccent(colors, index);
  const canRead = !!parsePackChunkId(card.chunkId);

  // El pasaje con su frase en negrita: texto real partido en tres, no
  // un color solo (la negrita también la percibe quien no distingue
  // el acento).
  // Las guías marcan lo importante con **: aquí ya va en negrita y salían los asteriscos.
  const excerpt = card.excerpt.replace(/\*\*/g, "");
  const highlight = card.highlight.replace(/\*\*/g, "");
  const at = excerpt.indexOf(highlight);
  const before = at >= 0 ? excerpt.slice(0, at) : excerpt;
  const after = at >= 0 ? excerpt.slice(at + highlight.length) : "";

  const body = (
    <>
      <View style={styles.header}>
        <View style={[styles.disc, { backgroundColor: accent.subtle, borderColor: accent.border }]}>
          <Text style={[styles.discText, { color: accent.solid }]}>{index + 1}</Text>
        </View>
        <View style={styles.headerText}>
          <Text style={styles.caption}>{t("sourceFootnotes.evidenceFirst")}</Text>
          <Text style={styles.title}>
            {displaySourceTitle(card.title)}
          </Text>
        </View>
      </View>
      <Text style={styles.excerpt}>
        {before}
        {at >= 0 ? <Text style={styles.highlight}>{highlight}</Text> : null}
        {after}
      </Text>
      {canRead ? <Text style={styles.readWhole}>{t("sourceFootnotes.readWhole")}</Text> : null}
    </>
  );

  return (
    <View style={styles.container}>
      {canRead ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("sourceFootnotes.readWhole")}
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            setReaderOpen(true);
          }}
        >
          {body}
        </Pressable>
      ) : (
        body
      )}
      <SourceReader chunkId={readerOpen ? card.chunkId : null} onClose={() => setReaderOpen(false)} />
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: {
      backgroundColor: colors.bg.cardElevated,
      borderColor: colors.border.default,
      borderWidth: 1,
      borderRadius: radii.sm,
      padding: spacing.sm,
      gap: 6,
      marginBottom: spacing.sm,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    disc: {
      // Auditoría 2026-12-15 (MA11): crece con la letra grande en vez de recortar el número.
      minWidth: 20,
      minHeight: 20,
      paddingHorizontal: 3,
      borderRadius: 999,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    discText: {
      ...typography.ui.caption,
      fontWeight: "700",
      fontSize: scaledFont(typography, 12),
      lineHeight: scaledFont(typography, 14),
      includeFontPadding: false,
      textAlign: "center",
      textAlignVertical: "center",
    },
    headerText: {
      flex: 1,
      gap: 1,
    },
    caption: {
      ...typography.ui.caption,
      color: colors.text.dim,
      fontWeight: "600",
    },
    title: {
      ...typography.ui.caption,
      color: colors.text.heading,
      fontWeight: "700",
      fontSize: scaledFont(typography, 13),
    },
    excerpt: {
      ...typography.ui.body,
      color: colors.text.secondary,
      lineHeight: scaledFont(typography, 21),
    },
    highlight: {
      color: colors.text.heading,
      fontWeight: "700",
    },
    readWhole: {
      ...typography.ui.caption,
      color: k.accentText,
      fontWeight: "700",
    },
  });
};
