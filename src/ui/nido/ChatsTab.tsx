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
          <Text accessibilityRole="header" style={[styles.cardTitle, styles.emptyText]}>{t("nido.noContactsTitle")}</Text>
          <Text style={[styles.paragraph, styles.emptyText]}>{t("nido.noContactsBody")}</Text>
        </View>
      ) : (
        contacts.map((c) => {
          // A1 (accesibilidad): la línea de estado se compone una
          // sola vez y la usan el subtítulo visual y la etiqueta
          // accesible de la fila. Antes la etiqueta era solo el
          // nombre y el estado (al alcance, verificación, bloqueo)
          // vivía en el punto de color y en el texto, que la
          // etiqueta explícita sustituye para TalkBack: un estado
          // de seguridad quedaba invisible. Una sola fuente para
          // lo que se ve y lo que se oye: no pueden divergir (el
          // patrón de la etiqueta compuesta de PlacesPanel).
          const statusLine =
            (online.has(c.pkHex.toLowerCase()) ? t("nido.online") : t("nido.offline")) +
            (c.verified ? t("nido.verifiedSuffix") : t("nido.unverifiedSuffix")) +
            (c.blockedAt ? t("nido.blockedSuffix") : "");
          return (
            <Pressable
              key={c.pkHex}
              onPress={() => openChat(c)}
              style={styles.contactRow}
              accessibilityRole="button"
              accessibilityLabel={`${c.name}, ${statusLine}`}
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
                <Text style={styles.contactSub}>{statusLine}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          );
        })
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
