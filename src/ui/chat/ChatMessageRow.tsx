/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Fila de un mensaje del chat (antes el renderItem en línea de ChatScreen).
 *
 * Se llama desde el renderItem de la lista, en el mismo render que antes:
 * el árbol que ve React no cambia.
 */

import { View, Text, Linking } from "react-native";
import { Pressable } from "../components/Pressable";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { NidoMascot } from "../components/calm/NidoMascot";
import { groundingBadge } from "./groundingBadge";
import { verbatimSpans } from "../../rag/provenance";
import { ProcessingIndicator, ProcessingStatus } from "../ProcessingIndicator";
import { MarkdownMessage } from "../components/MarkdownMessage";
import { splitInlineBullets } from "../../services/answerFormat";
import { ReasoningPeek } from "../components/ReasoningPeek";
import { splitThinking } from "../../services/thinking";
import { cleanCitations } from "../../services/citations";
import { SourceFootnotes } from "../components/SourceFootnotes";
import { ProvenanceLine } from "../components/ProvenanceLine";
import { EvidenceFirstCard } from "../components/EvidenceFirstCard";
import { sourceAccent } from "../components/sourceColors";
import { interruptionCause } from "../../diagnostics/crashReport";
import type { Colors } from "../theme/colors";
import type { Dispatch, SetStateAction } from "react";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import { crashReportOnce } from "./chatScreenModel";
import type { Message } from "./chatScreenModel";
import type { useTranslation } from "react-i18next";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface ChatMessageRowContext {
  processing: { messageId: string; status: ProcessingStatus; label?: string | undefined; icon?: IconName | undefined; } | null;
  generating: boolean;
  shownReasoning: Set<string>;
  reuseMessage: (text: string) => void;
  styles: ChatScreenStyles;
  colors: Colors;
  toggleReasoning: (id: string) => void;
  t: TFunction;
  crimsonTextColor: string;
  setGuideReaderChunkId: Dispatch<SetStateAction<string | null>>;
  amberTextColor: string;
  retryLastMessage: () => void;
  rateMessage: (id: string, rating: "up" | "down") => Promise<void>;
  reportMessage: (id: string) => void;
  toggleListen: (id: string, text: string) => void;
  speakingId: string | null;
  copyMessage: (id: string, text: string) => Promise<void>;
  copiedMessageId: string | null;
}

export function renderChatMessage(item: Message, ctx: ChatMessageRowContext) {
  const {
    processing,
    generating,
    shownReasoning,
    reuseMessage,
    styles,
    colors,
    toggleReasoning,
    t,
    crimsonTextColor,
    setGuideReaderChunkId,
    amberTextColor,
    retryLastMessage,
    rateMessage,
    reportMessage,
    toggleListen,
    speakingId,
    copyMessage,
    copiedMessageId,
  } = ctx;
  const showProcessing =
    item.text === "" && processing?.messageId === item.id && processing.status !== "generating";
  const isStreamingThis = generating && item.role === "assistant" && processing?.messageId === item.id;
  const split = item.role === "assistant" ? splitThinking(item.text) : null;
  // Sources are attached when the reply finishes, so clean invented citations only then.
  const shownText = split
    ? isStreamingThis
      ? split.answer
      : splitInlineBullets(cleanCitations(split.answer, item.citations?.length))
    : item.text;
  const reasoningShown = shownReasoning.has(item.id);

  return (
    <Pressable accessibilityRole="button"
      onLongPress={item.role === "user" ? () => reuseMessage(item.text) : undefined}
      delayLongPress={350}
      style={[
        // Asymmetric professional design (2026-10-05 research):
        // - User: bubble (squircle, max 75%)
        // - Assistant: full-width flowing text, no bubble, no label
        item.role === "user"
          ? [
              styles.bubble,
              styles.userBubble,
              { backgroundColor: colors.emerald[500] },
            ]
          : [
              styles.assistantContainer,
            ],
      ]}
    >
      {/* Rediseño 2026-10-10: sin etiqueta «Tú» (la posición y el color
          ya dicen quién habla). NIDO lleva su mascota como avatar. */}
      {item.role === "assistant" && <NidoMascot role="brand" size={26} />}
      {/* 0.1.117 (UI nueva): una respuesta fija con números que
          llamar se pinta como tarjeta de emergencia (borde y fondo
          carmesí suaves), para que no se confunda con texto del modelo. */}
      <View style={item.role === "assistant" ? [styles.assistantBody, item.calls && item.calls.length > 0 && styles.safetyCard] : styles.userBody}>

      {showProcessing ? (
        <ProcessingIndicator
          status={processing!.status as Exclude<ProcessingStatus, "idle">}
          label={processing!.label}
          icon={processing!.icon}
        />
      ) : (
        <>
          {/* Programa bounty, tanda 1: evidencia primero — la
              fuente principal encima de la respuesta. Solo
              existe al cerrar (se calcula con las citas), así
              que durante el streaming no aparece ni empuja. */}
          {item.role === "assistant" && item.evidenceFirst ? (
            <EvidenceFirstCard card={item.evidenceFirst} />
          ) : null}
          {split?.thinking && reasoningShown && (
            <Text style={[styles.reasoningText, { color: colors.text.dim, borderLeftColor: colors.border.default }]}>
              {split.thinking}
            </Text>
          )}
          {split?.thinkingInProgress && !split.answer && isStreamingThis ? (
            <ReasoningPeek
              thinking={split.thinking ?? ""}
              expanded={reasoningShown}
              onToggle={() => toggleReasoning(item.id)}
            />
          ) : split?.thinkingInProgress && !split.answer ? (
            // Ended (stopped or out of tokens) while still reasoning.
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 8 }}>
              <NidoIcon name="thinking" size={14} color={colors.text.dim} />
              <Text style={[styles.reasoningText, { color: colors.text.dim, borderLeftColor: colors.border.default, marginBottom: 0, flex: 1 }]}>
                {t("chatScreen.reasoningUnfinished")}
              </Text>
            </View>
          ) : (
            item.role === "user" ? (
              <Text style={[styles.userText, { color: colors.text.inverse }]}>{shownText}</Text>
            ) : (
              <MarkdownMessage
                content={shownText}
                isStreaming={isStreamingThis}
                citationColors={item.citations?.map((_, i) => sourceAccent(colors, i).solid)}
                verbatimSpans={
                  // T-17 (0.1.99): las citas literales se marcan
                  // dentro del párrafo solo con el turno ya
                  // asentado: a mitad de streaming el texto es
                  // parcial y la procedencia aún no existe. La
                  // alineación va contra el texto guardado, con
                  // sus citas; lo que no alinee, no se marca.
                  !isStreamingThis && item.provenance
                    ? verbatimSpans(item.provenance, split?.answer ?? item.text)
                    : undefined
                }
              />
            )
          )}
        </>
      )}

      {item.calls && item.calls.length > 0 && (
        <View style={styles.callRow}>
          {item.calls.map((c, i) => (
            <Pressable
              key={`${c.tel}-${i}`}
              accessibilityRole="button"
              accessibilityLabel={t("emergency.callA11y", { number: c.value, label: c.label })}
              onPress={() => {
                impact(ImpactFeedbackStyle.Medium);
                // Abre el marcador con el número escrito; la llamada la hace la persona.
                void Linking.openURL(c.tel).catch(() => {});
              }}
              style={[
                styles.callBtn,
                i === 0
                  ? { backgroundColor: colors.crimson[500], borderColor: colors.crimson[500] }
                  : { backgroundColor: colors.bg.surface, borderColor: colors.border.default },
              ]}
            >
              <Text style={[styles.callBtnText, { color: i === 0 ? colors.text.inverse : crimsonTextColor }]}>
                {`${t("emergency.call")} ${c.value}`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {item.guideChunkId ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            setGuideReaderChunkId(item.guideChunkId ?? null);
          }}
          style={[styles.callBtn, { alignSelf: "flex-start", marginTop: 8, backgroundColor: colors.emerald[500], borderColor: colors.emerald[500] }]}
        >
          <Text style={[styles.callBtnText, { color: colors.text.inverse }]}>{t("chatScreen.openFullGuide")}</Text>
        </Pressable>
      ) : null}

      {/* 0.1.117 (UI nueva): la franja dice lo que la
          comprobación de fundamentación dio (groundingBadge.ts).
          Solo en la sesión en curso: al reabrir no hay citas ni
          veredicto guardados y la franja no sale. */}
      {(() => {
        if (isStreamingThis) return null;
        const badge = groundingBadge(item.grounding, item.numberConflicts, item.citations?.length ?? 0);
        if (!badge) return null;
        const verified = badge.tone === "verified";
        return (
          <View
            testID="chat-grounding-badge"
            style={[
              styles.groundingBadge,
              verified
                ? { backgroundColor: colors.emerald.bgSubtle, borderColor: colors.emerald.border }
                : { backgroundColor: colors.amber.bgSubtle, borderColor: colors.amber.border },
            ]}
          >
            <NidoIcon name={verified ? "success" : "warning"} size={14} color={verified ? colors.text.accentEmerald : amberTextColor} />
            <Text style={[styles.groundingBadgeText, { color: verified ? colors.text.accentEmerald : amberTextColor }]}>
              {t(badge.key)}
            </Text>
          </View>
        );
      })()}

      {item.citations && item.citations.length > 0 && (
        <SourceFootnotes citations={item.citations} grounding={item.grounding} provenance={item.provenance} numberConflicts={item.numberConflicts} />
      )}

      {/* Auditoría 0.1.138 (H-02): una respuesta reabierta trae su
          procedencia guardada pero no sus citas; sin esto, la
          línea «de dónde sale cada frase» no volvía. */}
      {(!item.citations || item.citations.length === 0) &&
        !isStreamingThis &&
        item.provenance &&
        item.provenance.length > 0 && <ProvenanceLine provenance={item.provenance} />}

      {/* Honest no-result (2026-09-28): deterministic note when
          retrieval was attempted and returned zero chunks. Gated
          on non-empty text so stopped/empty replies don't show it. */}
      {item.noSourcesFound && item.text.length > 0 && (
        <View style={[styles.stoppedBadge, { backgroundColor: colors.amber.bgSubtle, borderColor: colors.amber.border }]}>
          <Text style={[styles.stoppedTag, { color: amberTextColor }]}>{t("chatScreen.noRelevantOfflineSources")}</Text>
        </View>
      )}

      {item.stopped && (
        <View style={[styles.stoppedBadge, styles.stoppedBadgeRow, { backgroundColor: colors.amber.bgSubtle, borderColor: colors.amber.border }]}>
          <NidoIcon name="stop" size={12} color={amberTextColor} />
          <Text style={[styles.stoppedTag, { color: amberTextColor }]}>{t("chatScreen.stoppedByUser")}</Text>
        </View>
      )}

      {item.timedOut && (
        // §4D glyph mapping (2026-10-05): ⏱ → NidoIcon "warning".
        // Amber attention tag; meaning preserved, no longer text-only.
        <View style={[styles.stoppedBadge, styles.stoppedBadgeRow, { backgroundColor: colors.amber.bgSubtle, borderColor: colors.amber.border }]}>
          <NidoIcon name="warning" size={12} color={amberTextColor} />
          <Text style={[styles.stoppedTag, { color: amberTextColor }]}>{t("chatScreen.stageTimedOut")}</Text>
        </View>
      )}

      {item.interrupted && (
        <View style={[styles.stoppedBadge, styles.stoppedBadgeRow, { backgroundColor: colors.amber.bgSubtle, borderColor: colors.amber.border }]}>
          <NidoIcon name="pause" size={12} color={amberTextColor} />
          <Text style={[styles.stoppedTag, { color: amberTextColor }]}>
            {interruptionCause(item.createdAt ?? Number.NaN, crashReportOnce()) === "memory"
              ? t("chatScreen.interruptedMemory")
              : t("chatScreen.interrupted")}
          </Text>
        </View>
      )}

      {/* FASE D6: Botón retry explícito para mensajes de error.
          El usuario no tiene que reescribir el mensaje. */}
      {item.role === "assistant" && item.failed && (
        <Pressable
          onPress={retryLastMessage}
          disabled={generating}
          hitSlop={8}
          style={[
            styles.retryBtn,
            { backgroundColor: colors.emerald.bgSubtle, borderColor: colors.emerald.border },
            generating && { opacity: 0.5 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t("chatScreen.retry")}
        >
          <NidoIcon name="refresh" size={14} color={colors.emerald[600]} />
          <Text style={[styles.retryBtnText, { color: colors.emerald[600] }]}>
            {t("chatScreen.retry")}
          </Text>
        </Pressable>
      )}

      {item.role === "assistant" && item.text.length > 0 && !item.failed && (
        <View style={[styles.bubbleFooter, { borderTopColor: colors.border.subtle }]}>
          <Pressable accessibilityRole="button"
            onPress={() => rateMessage(item.id, "up")}
            hitSlop={6}
            accessibilityLabel={t("chatScreen.rateUp")}
            accessibilityState={{ selected: item.feedback === "up" }}
            style={[
              styles.footerBtn,
              {
                backgroundColor:
                  item.feedback === "up" ? colors.emerald.bgSubtle : colors.bg.subtle,
                borderColor:
                  item.feedback === "up" ? colors.emerald.border : colors.border.subtle,
              },
            ]}
          >
            <Text
              style={[
                styles.footerGlyph,
                {
                  color:
                    item.feedback === "up" ? colors.text.accentEmerald : colors.text.dim,
                },
              ]}
            >
              ▲
            </Text>
            {item.feedback === "up" && (
              <Text
                style={[
                  styles.footerBtnLabel,
                  { color: colors.text.accentEmerald },
                ]}
              >
                {t("chatScreen.rateHelpful", "Helpful")}
              </Text>
            )}
          </Pressable>

          <Pressable accessibilityRole="button"
            onPress={() => rateMessage(item.id, "down")}
            hitSlop={6}
            accessibilityLabel={t("chatScreen.rateDown")}
            accessibilityState={{ selected: item.feedback === "down" }}
            style={[
              styles.footerBtn,
              {
                backgroundColor:
                  item.feedback === "down" ? colors.crimson.bgSubtle : colors.bg.subtle,
                borderColor:
                  item.feedback === "down" ? colors.crimson.border : colors.border.subtle,
              },
            ]}
          >
            <Text
              style={[
                styles.footerGlyph,
                {
                  color:
                    item.feedback === "down" ? colors.crimson[400] : colors.text.dim,
                },
              ]}
            >
              ▼
            </Text>
            {item.feedback === "down" && (
              <Text
                style={[
                  styles.footerBtnLabel,
                  { color: colors.crimson[400] },
                ]}
              >
                {t("chatScreen.rateUnhelpful", "Unhelpful")}
              </Text>
            )}
          </Pressable>

          {/* Cierre Play (tanda 2): «Reportar» vive en todas las
              respuestas, no solo tras un pulgar abajo: cualquier
              contenido de la IA se puede señalar. Si ya se
              reportó, el botón enseña el estado y no reenvía. */}
          <Pressable accessibilityRole="button"
            onPress={() => { if (!item.reported) reportMessage(item.id); }}
            hitSlop={6}
            accessibilityLabel={item.reported ? t("chatScreen.reportAnswerDone") : t("chatScreen.reportAnswer")}
            accessibilityHint={t("chatScreen.reportAnswerHint")}
            style={[styles.footerBtn, { backgroundColor: colors.bg.subtle, borderColor: colors.border.subtle }]}
          >
            <Text style={[styles.footerBtnLabel, { color: colors.text.dim }]}>
              {item.reported ? t("chatScreen.reportAnswerDone") : t("chatScreen.reportAnswer")}
            </Text>
          </Pressable>

          <View style={styles.footerSpacer} />

          {/* 0.1.117 (UI nueva): «Escuchar» lee esta respuesta con
              la voz del teléfono (sin internet); otra vez, para. */}
          {!isStreamingThis && (
            <Pressable accessibilityRole="button"
              onPress={() => toggleListen(item.id, shownText)}
              hitSlop={6}
              accessibilityLabel={speakingId === item.id ? t("chatScreen.stopListeningA11y") : t("chatScreen.listenA11y")}
              accessibilityState={{ selected: speakingId === item.id }}
              testID="chat-listen"
              style={[
                styles.footerBtn,
                {
                  backgroundColor: speakingId === item.id ? colors.emerald.bgSubtle : colors.bg.subtle,
                  borderColor: speakingId === item.id ? colors.emerald.border : colors.border.subtle,
                },
              ]}
            >
              <NidoIcon name={speakingId === item.id ? "stop" : "play"} size={12} color={speakingId === item.id ? colors.text.accentEmerald : colors.text.dim} />
              <Text style={[styles.footerBtnLabel, { color: speakingId === item.id ? colors.text.accentEmerald : colors.text.secondary }]}>
                {speakingId === item.id ? t("chatScreen.stopListening") : t("chatScreen.listen")}
              </Text>
            </Pressable>
          )}

          {split?.thinking && (
            <Pressable accessibilityRole="button"
              onPress={() => toggleReasoning(item.id)}
              hitSlop={6}
              accessibilityLabel={reasoningShown ? t("chatScreen.hideReasoning") : t("chatScreen.showReasoning")}
              style={[
                styles.footerBtn,
                {
                  backgroundColor: reasoningShown ? colors.emerald.bgSubtle : colors.bg.subtle,
                  borderColor: reasoningShown ? colors.emerald.border : colors.border.subtle,
                },
              ]}
            >
              <NidoIcon name="thinking" size={12} color={colors.text.dim} />
            </Pressable>
          )}

          <Pressable accessibilityRole="button"
            onPress={() => copyMessage(item.id, shownText)}
            hitSlop={6}
            accessibilityLabel={t("chatScreen.copyResponse")}
            style={[
              styles.footerBtn,
              {
                backgroundColor:
                  copiedMessageId === item.id ? colors.emerald.bgSubtle : colors.bg.subtle,
                borderColor:
                  copiedMessageId === item.id ? colors.emerald.border : colors.border.subtle,
              },
            ]}
          >
            <NidoIcon
              name={copiedMessageId === item.id ? "check" : "copy"}
              size={12}
              color={copiedMessageId === item.id ? colors.text.accentEmerald : colors.text.dim}
            />
            {copiedMessageId === item.id && (
              <Text
                style={[
                  styles.footerBtnLabel,
                  { color: colors.text.accentEmerald },
                ]}
              >
                {t("chatScreen.copied", "Copied")}
              </Text>
            )}
          </Pressable>
        </View>
      )}
      </View>
    </Pressable>
  );
}
