/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Vista de una conversación con otro NIDO.
 * Antes en línea en NidoScreen; se llama en el mismo render.
 */

import { View, Text, FlatList, ActivityIndicator } from "react-native";
import { Pressable } from "../components/Pressable";
import { PrivateTextInput as TextInput } from "../components/PrivateTextInput";
import { NidoIcon } from "../components/icons/NidoIcon";
import { DISAPPEAR_OPTIONS_SEC } from "../../p2p/store";
import type { Colors } from "../theme/colors";
import type { NidoScreenStyles } from "../NidoScreen.styles";
import type { NidoNotice, NoticeSetter } from "./nidoScreenModel";
import type { Dispatch, ReactNode, RefObject, SetStateAction } from "react";
import { type P2PContact, type P2PStoredMessage } from "../../p2p/store";
import type { useTranslation } from "react-i18next";
import type React from "react";
import { kitColors } from "../kit/colors";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface ConversationContext {
  styles: NidoScreenStyles;
  keyboardHeight: number;
  readingGutter: number;
  setPeer: Dispatch<SetStateAction<P2PContact | null>>;
  t: TFunction;
  isOnline: boolean;
  colors: Colors;
  peer: P2PContact;
  sessionV5: boolean;
  v5Warning: boolean;
  chainAlert: boolean;
  pqStatus: "verified" | "failed" | "waiting" | "pinned" | "none";
  setShowTimerPicker: Dispatch<SetStateAction<boolean>>;
  timerLabel: (sec: number) => string;
  disappearSec: number;
  panicSlot: ReactNode;
  showTimerPicker: boolean;
  chooseTimer: (sec: number) => Promise<void>;
  notice: NidoNotice | null;
  setNotice: NoticeSetter;
  contacts: P2PContact[];
  handleVerifyContact: (c: P2PContact) => Promise<void>;
  listRef: RefObject<FlatList<P2PStoredMessage> | null>;
  messages: P2PStoredMessage[];
  renderMessage: ({ item }: { item: P2PStoredMessage; }) => React.JSX.Element;
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
  handleSend: () => Promise<void>;
  sending: boolean;
}

export function renderConversation(ctx: ConversationContext) {
  const {
    styles,
    keyboardHeight,
    readingGutter,
    setPeer,
    t,
    isOnline,
    colors,
    peer,
    sessionV5,
    v5Warning,
    chainAlert,
    pqStatus,
    setShowTimerPicker,
    timerLabel,
    disappearSec,
    panicSlot,
    showTimerPicker,
    chooseTimer,
    notice,
    setNotice,
    contacts,
    handleVerifyContact,
    listRef,
    messages,
    renderMessage,
    draft,
    setDraft,
    handleSend,
    sending,
  } = ctx;
  return (
    <View style={[styles.container, { paddingBottom: keyboardHeight, paddingHorizontal: readingGutter }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => setPeer(null)}
          hitSlop={8}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel={t("nido.back")}
        >
          <Text style={styles.backBtnText}>{t("nido.back")}</Text>
        </Pressable>
        <View style={styles.peerTitleWrap}>
          <View style={styles.peerTitleRow}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: isOnline ? kitColors(colors.id).accent : colors.text.dim },
              ]}
            />
            <Text style={styles.peerName} numberOfLines={1}>
              {peer.name}
            </Text>
          </View>
          <Text style={styles.peerSub}>
            {isOnline ? t("nido.online") : t("nido.offlineQueued")}
            {isOnline && sessionV5 ? ` · ${t(pqStatus === "verified" ? "nido.pqActive" : "nido.v5Active")}` : ""}
          </Text>
          {pqStatus === "failed" ? <Text style={styles.v5Warning}>{t("nido.pqFailed", { name: peer.name })}</Text> : null}
          {pqStatus === "waiting" ? <Text style={styles.v5Warning}>{t("nido.pqWaiting", { name: peer.name })}</Text> : null}
          {isOnline && v5Warning && pqStatus !== "failed" ? <Text style={styles.v5Warning}>{t("nido.v5Missing")}</Text> : null}
          {chainAlert ? <Text style={styles.v5Warning}>{t("nido.chainMissing", { name: peer.name })}</Text> : null}
        </View>
        <Pressable
          onPress={() => setShowTimerPicker((v) => !v)}
          hitSlop={8}
          style={styles.timerBtn}
          accessibilityRole="button"
          accessibilityLabel={`${t("nido.disappearTitle")}: ${timerLabel(disappearSec)}`}
        >
          <Text style={styles.timerBtnText}>
            {t("nido.disappearShort", {
              value: disappearSec === 0 ? t("nido.disappearOffShort") : timerLabel(disappearSec),
            })}
          </Text>
        </Pressable>
        {panicSlot}
      </View>
      {showTimerPicker ? (
        <View style={styles.timerPicker}>
          <Text accessibilityRole="header" style={styles.timerPickerTitle}>{t("nido.disappearTitle")}</Text>
          <View style={styles.timerChips}>
            {DISAPPEAR_OPTIONS_SEC.map((sec) => (
              <Pressable
                key={sec}
                onPress={() => void chooseTimer(sec)}
                style={[styles.timerChip, sec === disappearSec && styles.timerChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: sec === disappearSec }}
                accessibilityLabel={timerLabel(sec)}
              >
                <Text style={[styles.timerChipText, sec === disappearSec && styles.timerChipTextActive]}>
                  {timerLabel(sec)}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.timerPickerHint}>{t("nido.disappearHint")}</Text>
        </View>
      ) : null}
      {notice ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={notice.text}
          onPress={() => setNotice(null)}
          style={styles.noticeRow}
        >
          {notice.icon ? <NidoIcon name={notice.icon} size={14} color={colors.text.primary} /> : null}
          <Text style={styles.notice}>{notice.text}</Text>
        </Pressable>
      ) : null}
      {/* T-13 (M-23): si la huella de este contacto aún no se ha
          comparado, la conversación lo dice y lleva al cotejo. El
          estado se lee del contacto VIVO de la lista, no de la foto
          con la que se abrió la conversación: al verificar, el aviso
          desaparece solo. El texto del aviso es a la vez la
          explicación de la fricción (sin modal aparte). */}
      {(() => {
        const live = contacts.find((c) => c.pkHex.toLowerCase() === peer.pkHex.toLowerCase());
        if (!live || live.verified) return null;
        return (
          <View style={styles.unverifiedBanner}>
            <Text style={styles.unverifiedBannerText}>
              {t("nido.unverifiedBanner", { name: live.name })}
            </Text>
            <Pressable
              onPress={() => void handleVerifyContact(live)}
              style={styles.smallBtn}
              accessibilityRole="button"
              accessibilityLabel={t("nido.verifyContact", { name: live.name })}
            >
              <Text style={styles.smallBtnText}>{t("nido.verify")}</Text>
            </Pressable>
          </View>
        );
      })()}
      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        renderItem={renderMessage}
        contentContainerStyle={styles.chatList}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
      />
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={t("nido.messagePlaceholder")}
          placeholderTextColor={colors.text.muted}
          multiline
          maxLength={4000}
        />
        <Pressable
          onPress={handleSend}
          disabled={sending || !draft.trim()}
          style={[styles.sendBtn, (!draft.trim() || sending) && styles.sendBtnDisabled]}
          accessibilityRole="button"
          accessibilityLabel={t("nido.sendMessage")}
        >
          {sending ? (
            <ActivityIndicator size="small" color={colors.text.primary} />
          ) : (
            <NidoIcon name="send" size={20} color={kitColors(colors.id).buttonPrimaryText} />
          )}
        </Pressable>
      </View>
    </View>
  );
}
