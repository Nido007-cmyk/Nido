/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barra de escritura del chat (antes en línea en ChatScreen): campo,
 * foto, dictado, tono, investigación, enviar y emergencia.
 */

import { memo } from "react";
import { View, Text, ActivityIndicator, Image, StyleSheet } from "react-native";
import { Pressable } from "../components/Pressable";
import { PrivateTextInput as TextInput } from "../components/PrivateTextInput";
import { NidoIcon } from "../components/icons/NidoIcon";
import { isEmergencyText } from "../../routing/emergencyGate";
import { isBlankMessageText } from "./blankText";
import { toFallbackLang } from "../../agent/loop/fallbackText";
import { ComposerMenu } from "./ComposerMenu";
import { VoiceInputButton, type DictationPhase } from "../VoiceInputButton";
import type { Colors } from "../theme/colors";
import { kitColors } from "../kit/colors";
import { roughWidth } from "../textFit";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { type InputSource } from "../../agent/input/provenance";
import { PersonalityId } from "../../constants/personalities";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import type { useTranslation } from "react-i18next";
import type { HandsFreeState } from "../../voice/handsFree";
import type { IconName } from "../components/icons/iconRegistry";

/** Lo que cabe en un mensaje escrito o pegado. */
export const MAX_INPUT_CHARS = 4000;

type TFunction = ReturnType<typeof useTranslation>["t"];
type ChatI18n = ReturnType<typeof useTranslation>["i18n"];

export interface ChatComposerContext {
  styles: ChatScreenStyles;
  colors: Colors;
  gutter: number;
  /** Lo que cabe en una línea, en dp de letra sin agrandar. */
  lineRoom: number;
  pendingPhoto: { uri: string; name: string; } | null;
  t: TFunction;
  dropPhoto: () => void;
  staged: { text: string; lang: string; deep: boolean; label: string; runText: string; draft: string; } | null;
  runStaged: () => void;
  ready: boolean;
  generating: boolean;
  recordChipDrop: (reason: "text_edited" | "lang_changed" | "mode_changed" | "new_chat" | "session_switch" | "dismissed" | "stale_on_tap") => void;
  setStaged: Dispatch<SetStateAction<{ text: string; lang: string; deep: boolean; label: string; runText: string; draft: string; } | null>>;
  cycleTone: () => Promise<void>;
  personalityId: PersonalityId;
  deepResearchEnabled: boolean;
  toggleDeepResearch: () => Promise<void>;
  pickPhoto: () => Promise<void>;
  dictating: boolean;
  /** Lo que hace el micrófono: se lee en el cuadro de texto mientras está vacío. */
  dictationPhase?: DictationPhase;
  voiceInputEnabled: boolean;
  /** V-9: la entrada de voz está disponible en este teléfono (la misma disponibilidad que usa el botón de dictado). */
  voiceAvailable: boolean;
  setDictating: (busy: boolean, phase?: DictationPhase) => void;
  inputValueRef: RefObject<string>;
  updateInput: (next: string, source?: InputSource | undefined) => void;
  inputRef: RefObject<TextInput | null>;
  input: string;
  handleSend: () => void;
  stopGeneration: () => Promise<void>;
  stopping: boolean;
  i18n: ChatI18n;
  handleEmergencySend: () => Promise<void>;
  /** Modo conversación (manos libres): "idle" cuando está cerrado. */
  handsFreeState: HandsFreeState;
  startHandsFree: () => void;
  endHandsFree: () => void;
  /** Un aviso breve en la pantalla de chat. */
  showNotice: (text: string) => void;
  openVoiceSettings: () => void;
}

const HANDS_FREE_ICON: Record<Exclude<HandsFreeState, "idle">, IconName> = {
  listening: "mic",
  thinking: "thinking",
  speaking: "play",
};

/**
 * La barra de escritura. Se repinta si cambia algo de lo que enseña, no con
 * cada trozo de la respuesta que se está escribiendo (2026-12-21).
 */
export const ChatComposer = memo(
  function ChatComposer({ ctx }: { ctx: ChatComposerContext }) {
    return renderChatComposer(ctx);
  },
  (a, b) => (Object.keys(b.ctx) as Array<keyof ChatComposerContext>).every((k) => Object.is(a.ctx[k], b.ctx[k])),
);

export function renderChatComposer(ctx: ChatComposerContext) {
  const {
    styles,
    colors,
    gutter,
    lineRoom,
    pendingPhoto,
    t,
    dropPhoto,
    staged,
    runStaged,
    ready,
    generating,
    recordChipDrop,
    setStaged,
    cycleTone,
    personalityId,
    deepResearchEnabled,
    toggleDeepResearch,
    pickPhoto,
    showNotice,
    openVoiceSettings,
    dictating,
    dictationPhase,
    voiceInputEnabled,
    voiceAvailable,
    setDictating,
    inputValueRef,
    updateInput,
    inputRef,
    input,
    handleSend,
    stopGeneration,
    stopping,
    i18n,
    handleEmergencySend,
    handsFreeState,
    startHandsFree,
    endHandsFree,
  } = ctx;
  // UI común (fase 2, chat): chips y botones con los colores del kit.
  const k = kitColors(colors.id);
  // Con la caja vacía, el botón redondo abre la conversación por voz; en cuanto hay algo que enviar, envía.
  const talk = voiceInputEnabled && voiceAvailable && handsFreeState === "idle" && !pendingPhoto && input.length === 0;
  const hint = t("chatScreen.privacyHint");
  const hintInOneLine = roughWidth(hint, Number(StyleSheet.flatten(styles.privacyHintText).fontSize)) + 16 <= lineRoom;

  return (
    <View
      style={[
        styles.inputContainer,
        { backgroundColor: colors.bg.black, borderTopColor: "transparent", paddingHorizontal: gutter },
      ]}
    >
      {pendingPhoto && (
        <View style={styles.stagedWrap}>
          <View style={styles.stagedRow}>
            <View style={[styles.stagedChip, { backgroundColor: colors.bg.input, borderColor: colors.border.default }]}>
              <Image source={{ uri: pendingPhoto.uri }} style={styles.photoThumb} accessibilityIgnoresInvertColors />
              <Text style={[styles.stagedText, { color: colors.text.primary }]}>
                {t("chatScreen.photo.attached")}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("chatScreen.photo.remove")}
              onPress={dropPhoto}
              hitSlop={10}
              style={styles.stagedDismiss}
            >
              <NidoIcon name="close" size={16} color={colors.text.dim} />
            </Pressable>
          </View>
          <Text style={[styles.stagedHint, { color: colors.text.dim }]}>{t("chatScreen.photo.hint")}</Text>
        </View>
      )}
      {staged && (
        <View style={styles.stagedWrap}>
          <View style={styles.stagedRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("chatScreen.staged.runA11y", { action: staged.label })}
              onPress={runStaged}
              disabled={!ready || generating}
              style={[styles.stagedChip, { backgroundColor: colors.bg.input, borderColor: colors.border.default }]}
            >
              <NidoIcon name="play" size={14} color={colors.text.primary} />
              <Text style={[styles.stagedText, { color: colors.text.primary }]}>
                {staged.label}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("chatScreen.staged.dismiss")}
              onPress={() => {
                recordChipDrop("dismissed");
                setStaged(null);
              }}
              hitSlop={10}
              style={styles.stagedDismiss}
            >
              <NidoIcon name="close" size={16} color={colors.text.dim} />
            </Pressable>
          </View>
          <Text style={[styles.stagedHint, { color: colors.text.dim }]}>
            {t(staged.draft ? "chatScreen.staged.hintDraft" : "chatScreen.staged.hint")}
          </Text>
        </View>
      )}
      {/* Modo conversación: qué está haciendo NIDO y cómo cerrarlo. */}
      {handsFreeState !== "idle" && (
        <View
          testID="hands-free-banner"
          accessibilityLiveRegion="polite"
          style={[styles.stagedWrap, styles.stagedRow]}
        >
          <View style={[styles.stagedChip, { backgroundColor: k.accentSoft, borderColor: k.accent }]}>
            <NidoIcon name={HANDS_FREE_ICON[handsFreeState]} size={16} color={k.accentText} />
            <View style={{ flexShrink: 1 }}>
              <Text style={[styles.stagedText, { color: k.accentText }]}>
                {t(`chatScreen.handsFree.${handsFreeState}`)}
              </Text>
              <Text style={[styles.stagedHint, { color: colors.text.dim }]}>
                {t("chatScreen.handsFree.hint")}
              </Text>
            </View>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("chatScreen.handsFree.endA11y")}
            onPress={endHandsFree}
            hitSlop={8}
            testID="hands-free-end"
            style={[styles.modeChip, { borderColor: k.borderStrong, backgroundColor: k.bgSurface }]}
          >
            <NidoIcon name="close" size={14} color={colors.text.primary} />
            <Text style={[styles.modeChipText, { color: colors.text.primary }]}>{t("chatScreen.handsFree.end")}</Text>
          </Pressable>
        </View>
      )}
      {/* Lo que está encendido se ve y se apaga aquí; lo demás vive en el «+». */}
      {deepResearchEnabled && (
        <View style={styles.modeChips}>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: true, disabled: generating }}
            accessibilityLabel={t("chatHeader.deepResearch")}
            onPress={() => void toggleDeepResearch()}
            disabled={generating}
            hitSlop={4}
            testID="composer-research-on"
            style={[styles.modeChip, { borderColor: k.accent, backgroundColor: k.accentSoft }]}
          >
            <NidoIcon name="deep-research" size={14} />
            <Text style={[styles.modeChipText, { color: k.accentText }]}>{t("chatScreen.researchChip")}</Text>
            <NidoIcon name="close" size={14} color={k.accentText} />
          </Pressable>
        </View>
      )}
      {/* N-11: la caja corta en 4000 caracteres; lo pegado de más se perdía sin decirlo. */}
      {input.length >= MAX_INPUT_CHARS && (
        <Text style={[styles.chatFullText, { color: colors.text.secondary, paddingBottom: 6 }]} accessibilityLiveRegion="polite" testID="chat-input-full">
          {t("chatScreen.inputFull")}
        </Text>
      )}
      <View style={[styles.inputRow, { backgroundColor: colors.bg.input, borderColor: colors.border.default }]}>
        <ComposerMenu
          busy={generating || dictating}
          canPhoto={ready}
          styles={styles}
          tone={t(`personalities.${personalityId}.label`)}
          research={deepResearchEnabled}
          onPhoto={() => void pickPhoto()}
          onResearch={() => void toggleDeepResearch()}
          onTone={() => void cycleTone()}
        />
        <TextInput
          ref={inputRef}
          style={[styles.input, { color: colors.text.primary }]}
          value={input}
          onChangeText={(next) => updateInput(next)}
          placeholder={t(dictationPhase ? `voiceInputAlert.${dictationPhase}Label` : "chatScreen.inputPlaceholder")}
          placeholderTextColor={colors.text.dim}
          // Programa bounty, tanda 2: se puede ESCRIBIR durante la
          // generación (antes: editable solo sin generar), para que
          // una emergencia se pueda teclear sin esperar. Enviar
          // sigue cerrado (handleSend no entra generando); la única
          // salida es el botón de emergencia de abajo.
          editable={ready}
          onSubmitEditing={handleSend}
          returnKeyType="send"
          multiline={true}
          maxLength={MAX_INPUT_CHARS}
        />
        {voiceInputEnabled && (
          <VoiceInputButton
            disabled={!ready || generating || handsFreeState !== "idle"}
            onBusyChange={setDictating}
            onNotice={showNotice}
            onOpenVoiceSettings={openVoiceSettings}
            onTranscript={(text) => {
              // 0.1.38: el micrófono del chat es entrada de órdenes (dictado).
              const prev = inputValueRef.current;
              updateInput(prev ? `${prev} ${text}` : text, "dictated");
            }}
          />
        )}
        {generating && (
          <Pressable accessibilityRole="button"
            style={styles.stopBtn}
            onPress={stopGeneration}
            disabled={stopping}
            hitSlop={8}
            accessibilityLabel={t("chatScreen.stopGeneration")}
          >
            {stopping ? (
              <ActivityIndicator color={colors.text.primary} size="small" />
            ) : (
              <NidoIcon name="stop" size={16} color={k.bgPage} />
            )}
          </Pressable>
        )}
        {/* Programa bounty, tanda 2: el envío de emergencia solo
            existe mientras se genera Y lo tecleado es una
            emergencia para las rutas fijas; en cualquier otro
            momento la fila es la de siempre. */}
        {generating && isEmergencyText(input, toFallbackLang(i18n.resolvedLanguage ?? i18n.language)) ? (
          <Pressable accessibilityRole="button"
            style={styles.emergencySendBtn}
            onPress={() => void handleEmergencySend()}
            hitSlop={8}
            accessibilityLabel={t("chatScreen.emergencySend")}
          >
            <NidoIcon name="send" size={16} color={k.buttonDangerText} />
          </Pressable>
        ) : null}
        {!generating && talk && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("chatScreen.handsFree.chipA11y")}
            onPress={startHandsFree}
            disabled={!ready || dictating}
            hitSlop={8}
            testID="hands-free-start"
            style={[styles.sendBtn, (!ready || dictating) && styles.sendBtnDisabled]}
          >
            <NidoIcon name="voice" size={20} color={k.buttonPrimaryText} />
          </Pressable>
        )}
        {!generating && !talk && (
          <Pressable accessibilityRole="button"
            style={[styles.sendBtn, (!ready || dictating || (isBlankMessageText(input) && !pendingPhoto)) && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!ready || dictating || (isBlankMessageText(input) && !pendingPhoto)}
            hitSlop={8}
            accessibilityLabel={t("chatScreen.sendMessage")}
          >
            <NidoIcon name="send" size={18} color={k.buttonPrimaryText} />
          </Pressable>
        )}
      </View>
      <View style={styles.privacyHint}>
        {/* En dos líneas (letra grande) el escudo se quedaba solo en la orilla. */}
        {hintInOneLine && <NidoIcon name="security" size={11} color={colors.text.dim} />}
        <Text style={[styles.privacyHintText, { color: colors.text.dim }]}>
          {hint}
        </Text>
      </View>
    </View>
  );
}
