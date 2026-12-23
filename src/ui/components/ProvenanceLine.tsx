/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * ProvenanceLine — la línea «de dónde sale cada frase» de una respuesta
 * reabierta (auditoría 0.1.138, H-02).
 *
 * Desde la 0.1.138 la procedencia por frase se guarda con el mensaje,
 * pero la línea que la resume solo se pintaba dentro de SourceFootnotes,
 * que solo se monta cuando hay citas; y las citas no se guardan. Al
 * reabrir una conversación la línea no volvía. Este componente la pinta
 * desde la procedencia guardada cuando el mensaje no trae citas. Mismo
 * texto (summarizeProvenance) y mismo estilo que dentro de las fuentes.
 */
import React, { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { summarizeProvenance, type ProvenanceLang, type SentenceProvenance } from "../../rag/provenance";
import { useTheme } from "../theme";
import type { Colors } from "../theme/colors";
import type { Typography } from "../theme/typography";
import { NidoIcon } from "./icons/NidoIcon";
import { SPARE } from "../kit/theme";

interface Props {
  provenance: readonly SentenceProvenance[];
}

export function provenanceLangOf(language: string | undefined): ProvenanceLang {
  const ui = (language ?? "").slice(0, 2);
  return ui === "es" || ui === "pt" ? ui : "en";
}

export function ProvenanceLine({ provenance }: Props) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { i18n } = useTranslation();
  if (provenance.length === 0) return null;
  const summary = summarizeProvenance(provenance, provenanceLangOf(i18n?.language));
  if (!summary) return null;
  return (
    <View style={styles.row} testID="provenance-line">
      <NidoIcon name="knowledge" size={14} />
      <Text style={styles.text}>{summary}</Text>
    </View>
  );
}

function getStyles(colors: Colors, typography: Typography) {
  return StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      marginTop: 6,
    },
    text: {
      ...typography.ui.caption,
      color: colors.text.secondary,
      fontWeight: "600",
      flexShrink: 1,
      ...SPARE,
    },
  });
}
