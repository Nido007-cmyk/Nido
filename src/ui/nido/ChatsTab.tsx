/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pestaña «Chats» de NIDO.
 * Antes en línea en NidoScreen; se llama en el mismo render.
 */

import { View, Text, ScrollView } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoMascot } from "../components/calm/NidoMascot";
import type { Colors } from "../theme/colors";
import type { NidoScreenStyles } from "../NidoScreen.styles";
import { type P2PContact } from "../../p2p/store";
import type { useTranslation } from "react-i18next";
import { kitColors } from "../kit/colors";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface ChatsTabContext {
  styles: NidoScreenStyles;
  contacts: P2PContact[];
  t: TFunction;
  openChat: (c: P2PContact) => void;
  online: Set<string>;
  colors: Colors;
}

export function renderChatsTab(ctx: ChatsTabContext) {
  const {
    styles,
    contacts,
    t,
    openChat,
    online,
    colors,
  } = ctx;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      {contacts.length === 0 ? (
        <View style={[styles.card, styles.emptyCard]}>
          <NidoMascot role="guide" size={100} />
          <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.noContactsTitle")}</Text>
          <Text style={styles.paragraph}>{t("nido.noContactsBody")}</Text>
        </View>
      ) : (
        contacts.map((c) => (
          <Pressable
            key={c.pkHex}
            onPress={() => openChat(c)}
            style={styles.contactRow}
            accessibilityRole="button"
            accessibilityLabel={c.name}
          >
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor: online.has(c.pkHex.toLowerCase())
                    ? kitColors(colors.id).accent
                    : colors.text.dim,
                },
              ]}
            />
            <View style={styles.contactInfo}>
              <Text style={styles.contactName}>{c.name}</Text>
              <Text style={styles.contactSub}>
                {online.has(c.pkHex.toLowerCase()) ? t("nido.online") : t("nido.offline")}
                {c.verified ? t("nido.verifiedSuffix") : t("nido.unverifiedSuffix")}
                {c.blockedAt ? t("nido.blockedSuffix") : ""}
              </Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        ))
      )}
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.howItWorksTitle")}</Text>
        <Text style={styles.paragraph}>{t("nido.howItWorksBody")}</Text>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.troubleshootTitle")}</Text>
        <Text style={styles.paragraph}>{t("nido.troubleshootBody")}</Text>
      </View>
    </ScrollView>
  );
}
