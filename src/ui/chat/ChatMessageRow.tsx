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

import React from "react";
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
import { kitColors } from "../kit/colors";
import type { Dispatch, SetStateAction } from "react";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import { crashReportOnce } from "./chatScreenModel";
import type { Message } from "./chatScreenModel";
import type { useTranslation } from "react-i18next";
import { openAndExpectReturn } from "../../utils/systemDialogs";
import type { Place } from "../../maps/places";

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
  dangerTextColor: string;
  setGuideReaderChunkId: Dispatch<SetStateAction<string | null>>;
  warningTextColor: string;
  retryLastMessage: () => void;
  rateMessage: (id: string, rating: "up" | "down") => Promise<void>;
  reportMessage: (id: string) => void;
  toggleListen: (id: string, text: string) => void;
  speakingId: string | null;
  /** V-3: el modo conversación está vivo; «Escuchar» no compite. */
  handsFreeActive: boolean;
  copyMessage: (id: string, text: string) => Promise<void>;
  copiedMessageId: string | null;
  showMapAt: (at: Place | null) => void;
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
    dangerTextColor,
    setGuideReaderChunkId,
    warningTextColor,
    retryLastMessage,
    rateMessage,
    reportMessage,
    toggleListen,
    speakingId,
    handsFreeActive,
    copyMessage,
    copiedMessageId,
    showMapAt,
  } = ctx;
  // UI común (fase 2, chat): colores con significado desde los tokens del kit.
  const k = kitColors(colors.id);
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
    <Pressable
      // Auditoría 2026-12-15 (MA6): solo la burbuja de la persona tiene
      // acción (mantener para reutilizar el texto). La respuesta de NIDO
      // no es un botón; y la acción se ofrece también al lector de
      // pantalla con su nombre.
      accessibilityRole={item.role === "user" ? "button" : undefined}
      accessibilityActions={item.role === "user" ? [{ name: "longpress", label: t("chatScreen.reuseMessageA11y") }] : undefined}
      onAccessibilityAction={
        item.role === "user"
          ? (e) => {
              if (e.nativeEvent.actionName === "longpress") reuseMessage(item.text);
            }
          : undefined
      }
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
              { backgroundColor: k.accent },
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
              <Text style={[styles.userText, { color: k.textOnAccent }]}>{shownText}</Text>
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
                void openAndExpectReturn(() => Linking.openURL(c.tel)).catch(() => {});
              }}
              style={[
                styles.callBtn,
                i === 0
                  ? { backgroundColor: k.buttonDangerBg, borderColor: k.buttonDangerBg }
                  : { backgroundColor: colors.bg.surface, borderColor: colors.border.default },
              ]}
            >
              <Text style={[styles.callBtnText, { color: i === 0 ? k.buttonDangerText : dangerTextColor }]}>
                {`${t("emergency.call")} ${c.value}`}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {item.map ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            showMapAt(item.map?.at ?? null);
          }}
          style={[styles.callBtn, { alignSelf: "flex-start", marginTop: 8, backgroundColor: k.buttonPrimaryBg, borderColor: k.buttonPrimaryBg }]}
        >
          <Text style={[styles.callBtnText, { color: k.buttonPrimaryText }]}>{t("chatScreen.seeOnMap")}</Text>
        </Pressable>
      ) : null}

      {item.guideChunkId ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            setGuideReaderChunkId(item.guideChunkId ?? null);
          }}
          style={[styles.callBtn, { alignSelf: "flex-start", marginTop: 8, backgroundColor: k.buttonPrimaryBg, borderColor: k.buttonPrimaryBg }]}
        >
          <Text style={[styles.callBtnText, { color: k.buttonPrimaryText }]}>{t("chatScreen.openFullGuide")}</Text>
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
                ? { backgroundColor: k.accentSoft, borderColor: k.accent }
                : { backgroundColor: k.warningSoft, borderColor: k.warningIcon },
            ]}
          >
            <NidoIcon name={verified ? "success" : "warning"} size={14} color={verified ? k.accentText : warningTextColor} />
            <Text style={[styles.groundingBadgeText, { color: verified ? k.accentText : warningTextColor }]}>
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
        <View style={[styles.stoppedBadge, { backgroundColor: k.warningSoft, borderColor: k.warningIcon }]}>
          <Text style={[styles.stoppedTag, { color: warningTextColor }]}>{t("chatScreen.noRelevantOfflineSources")}</Text>
        </View>
      )}

      {item.stopped && (
        <View style={[styles.stoppedBadge, styles.stoppedBadgeRow, { backgroundColor: k.warningSoft, borderColor: k.warningIcon }]}>
          <NidoIcon name="stop" size={12} color={warningTextColor} />
          <Text style={[styles.stoppedTag, { color: warningTextColor }]}>{t("chatScreen.stoppedByUser")}</Text>
        </View>
      )}

      {item.timedOut && (
        // §4D glyph mapping (2026-10-05): ⏱ → NidoIcon "warning".
        // Amber attention tag; meaning preserved, no longer text-only.
        <View style={[styles.stoppedBadge, styles.stoppedBadgeRow, { backgroundColor: k.warningSoft, borderColor: k.warningIcon }]}>
          <NidoIcon name="warning" size={12} color={warningTextColor} />
          <Text style={[styles.stoppedTag, { color: warningTextColor }]}>{t("chatScreen.stageTimedOut")}</Text>
        </View>
      )}

      {item.interrupted && (
        <View style={[styles.stoppedBadge, styles.stoppedBadgeRow, { backgroundColor: k.warningSoft, borderColor: k.warningIcon }]}>
          <NidoIcon name="pause" size={12} color={warningTextColor} />
          <Text style={[styles.stoppedTag, { color: warningTextColor }]}>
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
            { backgroundColor: k.accentSoft, borderColor: k.accent },
            generating && { opacity: 0.5 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={t("chatScreen.retry")}
        >
          <NidoIcon name="refresh" size={14} color={k.accentText} />
          <Text style={[styles.retryBtnText, { color: k.accentText }]}>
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
                  item.feedback === "up" ? k.accentSoft : colors.bg.subtle,
                borderColor:
                  item.feedback === "up" ? k.accent : colors.border.subtle,
              },
            ]}
          >
            <NidoIcon
              name="thumb-up"
              size={16}
              color={item.feedback === "up" ? k.accentText : colors.text.dim}
            />
            {item.feedback === "up" && (
              <Text
                style={[
                  styles.footerBtnLabel,
                  { color: k.accentText },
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
                  item.feedback === "down" ? k.dangerSoft : colors.bg.subtle,
                borderColor:
                  item.feedback === "down" ? k.danger : colors.border.subtle,
              },
            ]}
          >
            <NidoIcon
              name="thumb-down"
              size={16}
              color={item.feedback === "down" ? k.dangerText : colors.text.dim}
            />
            {item.feedback === "down" && (
              <Text
                style={[
                  styles.footerBtnLabel,
                  { color: k.dangerText },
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
              disabled={handsFreeActive}
              hitSlop={6}
              accessibilityLabel={speakingId === item.id ? t("chatScreen.stopListeningA11y") : t("chatScreen.listenA11y")}
              accessibilityState={{ selected: speakingId === item.id, disabled: handsFreeActive }}
              testID="chat-listen"
              style={[
                styles.footerBtn,
                {
                  backgroundColor: speakingId === item.id ? k.accentSoft : colors.bg.subtle,
                  borderColor: speakingId === item.id ? k.accent : colors.border.subtle,
                },
                handsFreeActive ? { opacity: 0.5 } : null,
              ]}
            >
              <NidoIcon name={speakingId === item.id ? "stop" : "play"} size={12} color={speakingId === item.id ? k.accentText : colors.text.dim} />
              <Text style={[styles.footerBtnLabel, { color: speakingId === item.id ? k.accentText : colors.text.secondary }]}>
                {speakingId === item.id ? t("chatScreen.stopListening") : t("chatScreen.listen")}
              </Text>
            </Pressable>
          )}

          {split?.thinking && (
            <Pressable accessibilityRole="button"
              onPress={() => toggleReasoning(item.id)}
              hitSlop={6}
              accessibilityLabel={reasoningShown ? t("chatScreen.hideReasoning") : t("chatScreen.showReasoning")}
              accessibilityState={{ expanded: reasoningShown }}
              style={[
                styles.footerBtn,
                {
                  backgroundColor: reasoningShown ? k.accentSoft : colors.bg.subtle,
                  borderColor: reasoningShown ? k.accent : colors.border.subtle,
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
                  copiedMessageId === item.id ? k.accentSoft : colors.bg.subtle,
                borderColor:
                  copiedMessageId === item.id ? k.accent : colors.border.subtle,
              },
            ]}
          >
            <NidoIcon
              name={copiedMessageId === item.id ? "check" : "copy"}
              size={12}
              color={copiedMessageId === item.id ? k.accentText : colors.text.dim}
            />
            {copiedMessageId === item.id && (
              <Text
                style={[
                  styles.footerBtnLabel,
                  { color: k.accentText },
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

/**
 * Auditoría de la casa sobre la 0.1.146 (C-04): cada token de una
 * respuesta volvía a pintar TODAS las filas de la conversación, porque
 * renderChatMessage es una función y el contexto es un objeto nuevo en
 * cada render. La fila memoizada solo se vuelve a pintar si cambia su
 * mensaje o algo del contexto que la afecte a ella: el estado de proceso
 * de ESA fila, si su razonamiento está abierto, si es la que suena o la
 * recién copiada. El resto del contexto se compara por identidad (los
 * callbacks de ChatScreen son useCallback).
 */
const ROW_SCOPED: ReadonlySet<keyof ChatMessageRowContext> = new Set([
  "processing",
  "shownReasoning",
  "speakingId",
  "copiedMessageId",
] as Array<keyof ChatMessageRowContext>);

function rowView(item: Message, ctx: ChatMessageRowContext) {
  const p = ctx.processing && ctx.processing.messageId === item.id ? ctx.processing : null;
  return {
    status: p?.status ?? null,
    label: p?.label ?? null,
    icon: p?.icon ?? null,
    reasoning: ctx.shownReasoning.has(item.id),
    speaking: ctx.speakingId === item.id,
    copied: ctx.copiedMessageId === item.id,
  };
}

export function sameChatRow(
  a: { item: Message; ctx: ChatMessageRowContext },
  b: { item: Message; ctx: ChatMessageRowContext },
): boolean {
  if (a.item !== b.item) return false;
  for (const key of Object.keys(b.ctx) as Array<keyof ChatMessageRowContext>) {
    if (ROW_SCOPED.has(key)) continue;
    if (a.ctx[key] !== b.ctx[key]) return false;
  }
  const va = rowView(a.item, a.ctx);
  const vb = rowView(b.item, b.ctx);
  return (Object.keys(va) as Array<keyof typeof va>).every((k) => va[k] === vb[k]);
}

export const ChatMessageRow = React.memo(function ChatMessageRow({
  item,
  ctx,
}: {
  item: Message;
  ctx: ChatMessageRowContext;
}) {
  return renderChatMessage(item, ctx);
}, sameChatRow);
