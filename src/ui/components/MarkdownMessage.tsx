/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { Pressable } from "./Pressable";
import { useTranslation } from "react-i18next";
import { NidoIcon } from "./icons/NidoIcon";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { useTheme } from "../theme";
import { kitColors } from "../kit/colors";
import { spacing, radii } from "../theme/spacing";
import type { VerbatimSpan } from "../../rag/provenance";
import { shareText } from "../../utils/systemDialogs";
import { headingText } from "../guideText";

interface Props {
  content: string;
  isStreaming?: boolean;
  /**
   * Programa bounty, tanda 1 (color por fuente): el color de cada
   * fuente por su número de cita — citationColors[0] tiñe «[1]», etc.
   * Sin la lista, los marcadores se pintan como texto normal.
   */
  citationColors?: string[];
  /**
   * T-17 (0.1.99): los tramos del texto que son CITA literal (la
   * guía tal cual, o la frase que el juez sustituyó por la fuente),
   * calculados por provenance.verbatimSpans contra el texto
   * guardado. Un tramo se pinta entre comillas y con fondo
   * sutil del color de su fuente. Sin la prop, el render es el de
   * siempre, byte a byte. Un tramo que no se encuentra tal cual en
   * la línea que se pinta no se marca: sin marca, nunca marca falsa.
   */
  verbatimSpans?: VerbatimSpan[];
}

interface Block {
  type: "text" | "code";
  content: string;
  language?: string;
}

function parseBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = codeBlockRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      blocks.push({
        type: "text",
        content: text.slice(lastIndex, match.index),
      });
    }
    blocks.push({
      type: "code",
      language: match[1]?.trim() || "CODE",
      content: match[2]?.replace(/\n$/, "") || "",
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    blocks.push({
      type: "text",
      content: text.slice(lastIndex),
    });
  }

  return blocks;
}

function CodeBlockView({
  code,
  language,
  colors,
  typography,
}: {
  code: string;
  language?: string;
  colors: any;
  typography: any;
}) {
  const { t } = useTranslation();

  // Abre la hoja de compartir del sistema. No se pinta «compartido»
  // después: Android devuelve éxito aunque se cierre la hoja sin elegir,
  // así que esa promesa no se puede cumplir. Para copiar, el texto del
  // bloque es seleccionable.
  const handleShare = async () => {
    try {
      impact(ImpactFeedbackStyle.Light);
      await shareText(code);
    } catch {
      // La hoja no se pudo abrir: no hay nada que deshacer.
    }
  };

  return (
    <View
      style={[
        styles.codeBlock,
        {
          backgroundColor: colors.bg.terminal,
          borderColor: colors.border.default,
        },
      ]}
    >
      <View
        style={[
          styles.codeHeader,
          {
            backgroundColor: colors.bg.cardElevated,
            borderBottomColor: colors.border.default,
          },
        ]}
      >
        <View style={styles.codeHeaderLeft}>
          <View
            style={[
              styles.codeIndicatorDot,
              { backgroundColor: kitColors(colors.id).accent },
            ]}
          />
          <Text
            style={[
              typography.mono.xs,
              { color: colors.text.secondary, fontWeight: "700" },
            ]}
          >
            {(language || "plaintext").toUpperCase()}
          </Text>
        </View>
        <Pressable accessibilityRole="button"
          accessibilityLabel={t("chatScreen.shareCode")}
          style={[styles.copyBtn, { backgroundColor: colors.bg.subtle }]}
          onPress={handleShare}
          hitSlop={8}
        >
          <NidoIcon name="share" size={14} color={colors.text.secondary} />
          <Text
            style={[
              typography.ui.caption,
              { color: colors.text.secondary, fontWeight: "700" },
            ]}
          >
            {t("chatScreen.shareCode")}
          </Text>
        </Pressable>
      </View>
      <View style={styles.codeBody}>
        <Text
          style={[
            typography.mono.sm,
            { color: colors.text.primary, lineHeight: 19 },
          ]}
          selectable
        >
          {code}
        </Text>
      </View>
    </View>
  );
}

/**
 * Una línea de la respuesta. Memorizada: mientras se escribe solo cambia la
 * última, y las de arriba no se vuelven a trocear ni a pintar.
 */
const MarkdownLine = React.memo(function MarkdownLine({
  line,
  citationColors,
  verbatimSpans,
}: Pick<Props, "citationColors" | "verbatimSpans"> & { line: string }) {
  const { colors, typography } = useTheme();

  const renderInlineParts = (text: string, keyPrefix: string) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[\d+\])/g);
    return parts.map((part, index) => {
      const key = `${keyPrefix}${index}`;
      // Marcador de cita con el color de su fuente (el número manda:
      // quien no distinga el color sigue pudiendo seguir el [n] hasta
      // la píldora del mismo número en las notas de fuentes).
      const cite = /^\[(\d+)\]$/.exec(part);
      if (cite && citationColors) {
        const color = citationColors[Number(cite[1]) - 1];
        if (color) {
          return (
            <Text
              key={key}
              style={[typography.ui.bodyLg, { color, fontWeight: "800" }]}
              selectable
            >
              {part}
            </Text>
          );
        }
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        const codeSnippet = part.slice(1, -1);
        return (
          <Text
            key={key}
            style={[
              typography.mono.sm,
              styles.inlineCode,
              {
                backgroundColor: kitColors(colors.id).bgSunken,
                color: kitColors(colors.id).accentText,
                borderColor: kitColors(colors.id).borderDefault,
              },
            ]}
            selectable
          >
            {codeSnippet}
          </Text>
        );
      }
      if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
        const boldText = part.slice(2, -2);
        return (
          <Text
            key={key}
            style={[
              typography.ui.bodyLg,
              { fontWeight: "800", color: colors.text.heading },
            ]}
            selectable
          >
            {boldText}
          </Text>
        );
      }
      return (
        <Text
          key={key}
          style={[typography.ui.bodyLg, { color: colors.text.primary }]}
          selectable
        >
          {part}
        </Text>
      );
    });
  };

  /**
   * T-17: trocea la línea en tramos normales y tramos de cita. La
   * búsqueda es secuencial y exacta dentro de la línea: un tramo de
   * cita que no aparece tal cual en esta línea no se marca aquí.
   * Sin prop (o sin ningún tramo en la línea), el resultado es el
   * render en línea de siempre.
   */
  const renderInline = (text: string, marker = "") => {
    if (!verbatimSpans || verbatimSpans.length === 0) return renderInlineParts(text, "");
    const segments: { text: string; span?: VerbatimSpan }[] = [];
    let rest = text;
    for (const span of verbatimSpans) {
      // El número del paso se pinta aparte: si la cita empieza por él, se busca sin él.
      const wanted = marker && span.text.startsWith(marker) ? span.text.slice(marker.length) : span.text;
      const at = rest.indexOf(wanted);
      if (at < 0) continue;
      if (at > 0) segments.push({ text: rest.slice(0, at) });
      segments.push({ text: wanted, span });
      rest = rest.slice(at + wanted.length);
    }
    if (rest.length > 0) segments.push({ text: rest });
    if (!segments.some((s) => s.span)) return renderInlineParts(text, "");
    const out: React.ReactNode[] = [];
    segments.forEach((seg, i) => {
      if (!seg.span) {
        out.push(...renderInlineParts(seg.text, `s${i}-`));
        return;
      }
      const citeColor =
        seg.span.n != null && citationColors ? citationColors[seg.span.n - 1] : undefined;
      const backgroundColor =
        citeColor && /^#[0-9A-Fa-f]{6}$/.test(citeColor) ? `${citeColor}26` : colors.bg.subtle;
      out.push(
        <Text key={`v${i}`} style={{ backgroundColor }}>
          <Text style={[typography.ui.bodyLg, { color: colors.text.primary }]}>«</Text>
          {renderInlineParts(seg.text, `v${i}-`)}
          <Text style={[typography.ui.bodyLg, { color: colors.text.primary }]}>»</Text>
        </Text>,
      );
    });
    return out;
  };

  const trimmed = line.trim();
  if (trimmed === "") return <View style={styles.blank} />;
  if (trimmed.startsWith("### ")) {
    return (
      <Text
        accessibilityRole="header"
        style={[
          typography.ui.titleSm,
          { color: kitColors(colors.id).accentText, marginTop: 4, marginBottom: 2 },
        ]}
      >
        {headingText(trimmed.slice(4))}
      </Text>
    );
  }
  if (trimmed.startsWith("## ")) {
    return (
      <Text
        accessibilityRole="header"
        style={[
          typography.ui.title,
          { color: colors.text.heading, marginTop: 6, marginBottom: 2 },
        ]}
      >
        {headingText(trimmed.slice(3))}
      </Text>
    );
  }
  if (trimmed.startsWith("# ")) {
    return (
      <Text
        accessibilityRole="header"
        style={[
          typography.ui.titleLg,
          { color: colors.text.heading, marginTop: 8, marginBottom: 4 },
        ]}
      >
        {headingText(trimmed.slice(2))}
      </Text>
    );
  }
  if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
    return (
      <View style={styles.bulletRow}>
        <Text
          style={[
            typography.ui.body,
            { color: kitColors(colors.id).accentText, fontWeight: "800" },
          ]}
        >
          •
        </Text>
        <Text style={styles.bulletText}>{renderInline(trimmed.slice(2))}</Text>
      </View>
    );
  }
  // Un paso: el número en su columna y el texto a plomo debajo de sí mismo.
  const step = /^(\d{1,3}[.)])\s+(?=\S)/.exec(trimmed);
  if (step) {
    return (
      <View style={styles.bulletRow}>
        <Text style={[typography.ui.bodyLg, styles.stepNumber, { color: kitColors(colors.id).accentText }]}>{step[1]}</Text>
        <Text style={styles.bulletText}>{renderInline(trimmed.slice(step[0].length), step[0])}</Text>
      </View>
    );
  }

  return (
    <Text style={[typography.ui.bodyLg, { color: colors.text.primary }]}>
      {renderInline(line)}
    </Text>
  );
});

export function MarkdownMessage({ content, isStreaming, citationColors, verbatimSpans }: Props) {
  const { colors, typography } = useTheme();
  const blocks = parseBlocks(content);

  return (
    <View style={styles.container}>
      {blocks.map((block, idx) => {
        if (block.type === "code") {
          return (
            <CodeBlockView
              key={idx}
              code={block.content}
              language={block.language}
              colors={colors}
              typography={typography}
            />
          );
        }

        const lines = block.content.split("\n");
        return (
          <View key={idx} style={styles.paragraphContainer}>
            {lines.map((line, lineIdx) => (
              <MarkdownLine key={lineIdx} line={line} citationColors={citationColors} verbatimSpans={verbatimSpans} />
            ))}
          </View>
        );
      })}

      {isStreaming && (
        <View style={styles.cursorRow}>
          <View
            style={[
              styles.streamingCursor,
              { backgroundColor: kitColors(colors.id).accent },
            ]}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  paragraphContainer: {
    gap: 4,
  },
  inlineCode: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radii.xs,
    borderWidth: 1,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingLeft: spacing.xs,
    gap: 6,
    marginVertical: 1,
  },
  bulletText: {
    flex: 1,
  },
  stepNumber: {
    minWidth: 22,
    fontWeight: "800",
  },
  blank: {
    height: 6,
  },
  codeBlock: {
    borderRadius: radii.md,
    overflow: "hidden",
    marginVertical: spacing.xs,
    borderWidth: 1,
  },
  codeHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  codeHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  codeIndicatorDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.xs,
  },
  codeBody: {
    padding: spacing.sm,
  },
  cursorRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  streamingCursor: {
    width: 8,
    height: 18,
    borderRadius: 2,
    opacity: 0.85,
  },
});
