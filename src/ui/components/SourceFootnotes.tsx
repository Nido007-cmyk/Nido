/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo, useState } from "react";
import { View, Text, StyleSheet, ScrollView, useWindowDimensions } from "react-native";
import { Pressable } from "./Pressable";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { useTranslation } from "react-i18next";
import { RetrievedChunk } from "../../rag/retrieve";
import type { GroundingStatus } from "../../rag/grounding";
import { useTheme } from "../theme";
import { kitColors } from "../kit/colors";
import type { Colors } from "../theme/colors";
import { NidoIcon } from "./icons/NidoIcon";
import type { Typography } from "../theme/typography";
import { spacing, radii } from "../theme/spacing";
import { parsePackChunkId } from "../../rag/packSource";
import { SourceReader } from "./SourceReader";
import { sourceAccent } from "./sourceColors";
import { summarizeProvenance, type ProvenanceLang, type SentenceProvenance } from "../../rag/provenance";
import type { NumberConflict } from "../../rag/sourceCheck";
import { fontFamilies } from "../theme/typography";
import { displaySourceTitle } from "../sourceTitle";
import { scaledFont } from "../theme/scaledFont";
import { SPARE } from "../kit/theme";

interface Props {
  citations: RetrievedChunk[];
  /**
   * RAG-GROUNDING 2026-10-11: el título antiguo ("Offline sources ·
   * relevance-ranked") daba a entender que la respuesta estaba respaldada
   * aunque el modelo hubiera inventado. Ahora el título dice lo que se
   * comprobó de verdad (src/rag/grounding.ts).
   */
  grounding?: GroundingStatus;
  /**
   * 0.1.61: de dónde sale cada frase (provenance.ts). Se resume en una línea
   * de texto real: «3 frases de la guía · 1 del modelo sin fuente».
   */
  provenance?: SentenceProvenance[];
  /**
   * Programa bounty, tanda 8: contradicciones de cifras contra las
   * fuentes (src/rag/sourceCheck.ts). Se enseña la frase de la FUENTE
   * para que el usuario juzgue con ella delante.
   */
  numberConflicts?: NumberConflict[];
  /** La respuesta tal como se ve: las que cita con su número salen siempre. */
  answer?: string;
}

const TITLE_KEY: Record<GroundingStatus, string> = {
  grounded: "sourceFootnotes.titleGrounded",
  partial: "sourceFootnotes.titlePartial",
  abstained: "sourceFootnotes.titleAbstained",
  unverified: "sourceFootnotes.titleUnverified",
  skipped: "sourceFootnotes.title",
};

/** Ancho de una tarjeta de fuente: 220 a letra normal, crece con la letra, tope 340. */
export function sourceChipWidth(systemScale: number, appScale: number): number {
  const s = (Number.isFinite(systemScale) && systemScale > 0 ? systemScale : 1) * (Number.isFinite(appScale) && appScale > 0 ? appScale : 1);
  return Math.round(Math.min(340, Math.max(220, 220 * s)));
}

/**
 * Las fuentes de las que sale lo que dice la respuesta, por su sitio en la lista.
 * Bajo «Basada en estas fuentes» salían también las que solo se habían consultado:
 * a «cómo se forma un arcoíris» le seguía una guía de duelo de la que no había
 * salido ni una frase (tablet emulada, 2026-12-23). Si ninguna frase dice de qué
 * fuente viene, van todas, como siempre.
 */
export function usedSources(citations: readonly RetrievedChunk[], provenance: readonly SentenceProvenance[] | undefined, answer = ""): number[] {
  const all = citations.map((_, i) => i);
  const used = new Set<number>();
  for (const { origin } of provenance ?? []) {
    if (origin.kind === "source") used.add(origin.n - 1);
    // Una guía tal como está escrita: sus partes son las fuentes.
    if (origin.kind === "guide") return all;
  }
  if (used.size > 0) for (const m of answer.matchAll(/\[(\d{1,2})\]/g)) used.add(Number(m[1]) - 1);
  const shown = all.filter((i) => used.has(i));
  return shown.length > 0 ? shown : all;
}

export function SourceFootnotes({ citations, grounding, provenance, numberConflicts, answer }: Props) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  // La tarjeta crece con la letra (la del sistema y la que se elige en
  // NIDO) hasta un tope, para que el título quepa por palabras enteras.
  const { fontScale } = useWindowDimensions();
  const chipWidth = sourceChipWidth(fontScale, scaledFont(typography, 15) / 15);
  const { t, i18n } = useTranslation();
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
  // 0.1.55: la guía entera, con la parte usada resaltada.
  const [readerChunkId, setReaderChunkId] = useState<string | null>(null);

  if (!citations || citations.length === 0) return null;
  const shown = usedSources(citations, provenance, answer);

  const uiLang = (i18n?.language ?? "").slice(0, 2);
  const provLang: ProvenanceLang = uiLang === "es" || uiLang === "pt" ? uiLang : "en";
  const provenanceSummary = provenance && provenance.length > 0 ? summarizeProvenance(provenance, provLang) : "";

  const toggle = (idx: number) => {
    impact(ImpactFeedbackStyle.Light);
    setExpandedIndex(expandedIndex === idx ? null : idx);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <NidoIcon name="knowledge" size={20} />
          <Text style={styles.headerTitle}>{t(grounding ? TITLE_KEY[grounding] : "sourceFootnotes.title")}</Text>
        </View>
        <Text style={styles.sourceCountBadge}>{shown.length}</Text>
      </View>
      {/* Honesty caption (2026-09-28): the number is the raw cosine
          similarity against the local index — an absolute match-strength
          measure, not confidence. The old fused-relative score rendered a
          weight-scheme-constant "50%" for any lone single-source chunk. */}
      {provenanceSummary ? <Text style={styles.provenanceLine}>{provenanceSummary}</Text> : null}
      {/* Programa bounty, tanda 8: la caja de comprobación enseña lo
          que la fuente dice cuando una cifra de la respuesta discrepa. */}
      {(numberConflicts ?? []).map((conflict, i) => (
        <Text key={`conflict-${i}`} style={styles.provenanceLine}>
          {t("sourceFootnotes.numberConflict", { source: conflict.sourceSentence })}
        </Text>
      ))}
      {shown.some((i) => citations[i].rawScore != null) ? (
        <Text style={styles.relevanceCaption}>{t("sourceFootnotes.relevanceCaption")}</Text>
      ) : null}

      {/* 0.1.117 (UI nueva): las fuentes en una fila de tarjetas que se
          desliza; al tocar una, su extracto se abre debajo de la fila. Las
          mismas opciones que antes (extracto, «Leer la guía entera»). */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipsRow}
        testID="source-cards-row"
      >
        {shown.map((i) => {
          const c = citations[i];
          const isExpanded = expandedIndex === i;
          // Programa bounty, tanda 1: color por fuente — la píldora de
          // cada fuente lleva su acento, el mismo que tiñe su marcador
          // [n] en la respuesta (sourceColors.ts). El número sigue ahí:
          // el color nunca es la única señal.
          const accent = sourceAccent(colors, i);
          // L-16 (gemela de R15 H-5): si otra cita servida
          // trae el mismo título desde OTRA colección, la
          // etiqueta nombra la suya («Informe · Clínica»):
          // sin eso, dos tarjetas idénticas no dicen qué
          // cita es de qué colección. Sin colisión, la
          // etiqueta queda como siempre.
          const collides = shown.map((j) => citations[j]).some(
            (o) =>
              o !== c &&
              o.title === c.title &&
              !!c.collectionName &&
              !!o.collectionName &&
              o.collectionName !== c.collectionName,
          );
          const chipLabel = collides ? `${displaySourceTitle(c.title)} · ${c.collectionName}` : displaySourceTitle(c.title);
          return (
            <Pressable accessibilityRole="button"
              key={i}
              style={[styles.chip, { width: chipWidth }, isExpanded && styles.chipActive]}
              onPress={() => toggle(i)}
              accessibilityState={{ expanded: isExpanded }}
              hitSlop={4}
            >
              {/* 0.1.151 (foto del dueño, Tab A9+ con letra grande): el
                  número, el porcentaje y la flecha compartían fila con el
                  título en 220 px fijos, y al título le quedaban unos 70 px:
                  Android partía «Severe bleeding» a mitad de palabra
                  («Severe b / leeding:..»). Ahora la tarjeta crece con la
                  letra, esas tres piezas van arriba y el título debajo,
                  a todo el ancho de la tarjeta. */}
              <View style={styles.chipHead}>
                <View style={[styles.chipIndexPill, { backgroundColor: accent.subtle }]}>
                  <Text style={[styles.chipIndexText, { color: accent.solid }]}>{i + 1}</Text>
                </View>
                <View style={styles.chipHeadSpacer} />
                {/* rawScore only: the fused relative `score` is for sorting,
                    never for display; rendering it as % manufactured a
                    constant "50%" for lone single-source chunks. Lexical-only
                    chunks have no absolute scale (BM25 unbounded), so they
                    show no percentage rather than a dishonest one. */}
                {c.rawScore != null && (
                  <Text style={styles.scoreText}>{Math.round(c.rawScore * 100)}%</Text>
                )}
                <NidoIcon name={isExpanded ? "chev-up" : "chev-down"} size={12} />
              </View>
              <Text style={styles.chipTitle} numberOfLines={3}>
                {chipLabel}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {expandedIndex !== null && citations[expandedIndex] ? (() => {
        const c = citations[expandedIndex];
        return (
          <View style={styles.snippetBox}>
            <View style={styles.snippetMeta}>
              <Text style={styles.snippetPackTag}>{`${expandedIndex + 1} · ${t("sourceFootnotes.localIndex")}`}</Text>
            </View>
            <Text style={styles.snippetText} numberOfLines={6}>
              {c.body}
            </Text>
            {parsePackChunkId(c.chunkId) ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t("sourceFootnotes.readWhole")}
                onPress={() => setReaderChunkId(c.chunkId)}
                hitSlop={6}
              >
                <Text style={styles.readWhole}>{t("sourceFootnotes.readWhole")}</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })() : null}
      <SourceReader chunkId={readerChunkId} onClose={() => setReaderChunkId(null)} />
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => StyleSheet.create({
  container: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
    gap: 6,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  provenanceLine: {
    ...typography.ui.caption,
    color: colors.text.secondary,
    fontWeight: "600",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  headerTitle: {
    ...typography.ui.caption,
    color: kitColors(colors.id).accentText,
    fontWeight: "700",
    ...SPARE,
  },
  relevanceCaption: {
    ...typography.ui.caption,
    color: colors.text.dim,
  },
  sourceCountBadge: {
    ...typography.ui.caption,
    color: colors.text.muted,
    backgroundColor: colors.bg.subtle,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radii.xs,
  },
  chipsRow: {
    gap: 8,
    paddingRight: 4,
  },
  chip: {
    flexDirection: "column",
    alignItems: "stretch",
    // BUG-3-2026-10-06: color de superficie del tema, legible en los dos modos.
    backgroundColor: colors.bg.card,
    borderColor: colors.border.subtle,
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 52,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 6,
  },
  chipHead: { flexDirection: "row", alignItems: "center", gap: 8 },
  chipHeadSpacer: { flex: 1 },
  chipActive: {
    borderColor: kitColors(colors.id).accent,
    backgroundColor: kitColors(colors.id).accentSoft,
  },
  chipIndexPill: {
    // 0.1.20 (evidencia Tab A9+): con 16px y el estilo caption
    // (lineHeight 15 + font padding de Android) el glifo no cabía y
    // Android recortaba la parte superior de los dígitos (el 2 y el 3
    // se veían cortados). Píldora de 18px y texto con métricas propias.
    // UI común (2026-12-12): con la letra mínima de 12 la píldora pasa a
    // 20px, como el disco de EvidenceFirstCard, para que el dígito quepa.
    // Auditoría 2026-12-15 (MA11): crece con la letra grande en vez de recortar el número.
    minWidth: 20,
    minHeight: 20,
    paddingHorizontal: 3,
    borderRadius: 999,
    backgroundColor: kitColors(colors.id).accentSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  chipIndexText: {
    ...typography.ui.caption,
    color: kitColors(colors.id).accentText,
    fontWeight: "700",
    fontSize: scaledFont(typography, 12),
    lineHeight: scaledFont(typography, 14),
    includeFontPadding: false,
    textAlign: "center",
    textAlignVertical: "center",
    ...SPARE,
  },
  chipTitle: {
    ...typography.ui.caption,
    color: colors.text.heading,
    fontWeight: "600",
  },
  scoreText: {
    ...typography.ui.caption,
    color: kitColors(colors.id).accentText,
    fontWeight: "600",
    // BUG-7-2026-10-06: sin flexShrink:0 el porcentaje se deforma/apreta
    // cuando el título es largo.
    flexShrink: 0,
    ...SPARE,
  },
  snippetBox: {
    backgroundColor: colors.bg.terminal,
    borderColor: colors.border.default,
    borderWidth: 1,
    borderRadius: radii.sm,
    padding: spacing.sm,
    gap: 4,
  },
  snippetMeta: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
  snippetPackTag: {
    flexShrink: 1,
    ...typography.ui.caption,
    color: kitColors(colors.id).accentText,
    fontWeight: "700",
    ...SPARE,
  },
  snippetText: {
    ...typography.ui.caption,
    color: colors.text.secondary,
    lineHeight: scaledFont(typography, 16),
  },
  readWhole: {
    ...typography.ui.caption,
    color: kitColors(colors.id).accentText,
    fontWeight: "700",
    marginTop: 2,
  },
});
