/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Barra de escritura del chat (antes en línea en ChatScreen): campo,
 * foto, dictado, tono, investigación, enviar y emergencia.
 */

import { View, Text, ActivityIndicator, Image } from "react-native";
import { Pressable } from "../components/Pressable";
import { PrivateTextInput as TextInput } from "../components/PrivateTextInput";
import { NidoIcon } from "../components/icons/NidoIcon";
import { isEmergencyText } from "../../routing/emergencyGate";
import { toFallbackLang } from "../../agent/loop/fallbackText";
import { VoiceInputButton } from "../VoiceInputButton";
import type { Colors } from "../theme/colors";
import { kitColors } from "../kit/colors";
import type { Dispatch, RefObject, SetStateAction } from "react";
import { type InputSource } from "../../agent/input/provenance";
import { PersonalityId } from "../../constants/personalities";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import type { useTranslation } from "react-i18next";

type TFunction = ReturnType<typeof useTranslation>["t"];
type ChatI18n = ReturnType<typeof useTranslation>["i18n"];

export interface ChatComposerContext {
  styles: ChatScreenStyles;
  colors: Colors;
  gutter: number;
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
  voiceInputEnabled: boolean;
  setDictating: (busy: boolean) => void;
  inputValueRef: RefObject<string>;
  updateInput: (next: string, source?: InputSource | undefined) => void;
  inputRef: RefObject<TextInput | null>;
  input: string;
  handleSend: () => void;
  stopGeneration: () => Promise<void>;
  stopping: boolean;
  i18n: ChatI18n;
  handleEmergencySend: () => Promise<void>;
}

export function renderChatComposer(ctx: ChatComposerContext) {
  const {
    styles,
    colors,
    gutter,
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
    dictating,
    voiceInputEnabled,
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
  } = ctx;
  // UI común (fase 2, chat): chips y botones con los colores del kit.
  const k = kitColors(colors.id);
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
              <Text numberOfLines={1} style={[styles.stagedText, { color: colors.text.primary }]}>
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
              <Text numberOfLines={2} style={[styles.stagedText, { color: colors.text.primary }]}>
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
      {/* 0.1.55: tono e investigación, junto a donde se escribe (antes, en la cabecera y en Ajustes). */}
      <View style={styles.modeChips}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("chatHeader.cycleTone")}
          onPress={cycleTone}
          disabled={generating}
          hitSlop={4}
          style={[styles.modeChip, { borderColor: k.borderStrong, backgroundColor: k.bgSurface }]}
        >
          <Text style={[styles.modeChipText, { color: colors.text.primary }]} numberOfLines={1}>
            {t("chatScreen.toneChip", { tone: t(`personalities.${personalityId}.label`) })}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: deepResearchEnabled }}
          accessibilityLabel={t("chatHeader.deepResearch")}
          onPress={() => void toggleDeepResearch()}
          disabled={generating}
          hitSlop={4}
          style={[
            styles.modeChip,
            deepResearchEnabled
              ? { borderColor: k.accent, backgroundColor: k.accentSoft }
              : { borderColor: k.borderStrong, backgroundColor: k.bgSurface },
          ]}
        >
          <NidoIcon name="deep-research" size={14} />
          <Text style={[styles.modeChipText, { color: deepResearchEnabled ? k.accentText : k.textPrimary }]}>
            {t("chatScreen.researchChip")}
          </Text>
        </Pressable>
      </View>
      <View style={[styles.inputRow, { backgroundColor: colors.bg.input, borderColor: colors.border.default }]}>
        {/* 0.1.126: añadir una foto para preguntar sobre ella. */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("chatScreen.photo.add")}
          onPress={() => void pickPhoto()}
          disabled={!ready || generating || dictating}
          hitSlop={8}
          style={[styles.photoBtn, (!ready || generating || dictating) && { opacity: 0.4 }]}
          testID="chat-add-photo"
        >
          <NidoIcon name="add" size={20} color={k.accentText} />
        </Pressable>
        {voiceInputEnabled && (
          <VoiceInputButton
            disabled={!ready || generating}
            onBusyChange={setDictating}
            onTranscript={(text) => {
              // 0.1.38: el micrófono del chat es entrada de órdenes (dictado).
              const prev = inputValueRef.current;
              updateInput(prev ? `${prev} ${text}` : text, "dictated");
            }}
          />
        )}
        <TextInput
          ref={inputRef}
          style={[styles.input, { color: colors.text.primary }]}
          value={input}
          onChangeText={(next) => updateInput(next)}
          placeholder={t("chatScreen.inputPlaceholder")}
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
          maxLength={4000}
        />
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
        {!generating && (
          <Pressable accessibilityRole="button"
            style={[styles.sendBtn, (!ready || dictating || (!input.trim() && !pendingPhoto)) && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!ready || dictating || (!input.trim() && !pendingPhoto)}
            hitSlop={8}
            accessibilityLabel={t("chatScreen.sendMessage")}
          >
            <NidoIcon name="send" size={18} color={k.buttonPrimaryText} />
          </Pressable>
        )}
      </View>
      <View style={styles.privacyHint}>
        <NidoIcon name="security" size={11} color={colors.text.dim} />
        <Text style={[styles.privacyHintText, { color: colors.text.dim }]}>
          {t("chatScreen.privacyHint")}
        </Text>
      </View>
    </View>
  );
}
