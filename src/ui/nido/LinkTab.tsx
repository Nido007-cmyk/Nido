/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Pestaña «Enlace» de NIDO.
 * Antes en línea en NidoScreen; se llama en el mismo render.
 */

import { View, Text, ScrollView, ActivityIndicator } from "react-native";
import { Pressable } from "../components/Pressable";
import type { Colors } from "../theme/colors";
import type { NidoScreenStyles } from "../NidoScreen.styles";
import type { useTranslation } from "react-i18next";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface LinkTabContext {
  styles: NidoScreenStyles;
  t: TFunction;
  serverStatus: { alive: boolean; acceptedCount: number; lastAcceptAt: number; } | null;
  nearby: string[];
  handleConnect: (alias: string) => Promise<void>;
  connecting: string | null;
  colors: Colors;
}

export function renderLinkTab(ctx: LinkTabContext) {
  const {
    styles,
    t,
    serverStatus,
    nearby,
    handleConnect,
    connecting,
    colors,
  } = ctx;
  return (
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.serverTitle")}</Text>
        <Text style={styles.paragraph}>
          {serverStatus === null
            ? t("nido.serverUnknown")
            : serverStatus.alive
              ? t("nido.serverActive", { count: serverStatus.acceptedCount })
              : t("nido.serverInactive")}
        </Text>
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.nearbyTitle")}</Text>
        <Text style={styles.paragraph}>{t("nido.nearbyBody")}</Text>
        {nearby.length === 0 ? (
          <Text style={styles.paragraph}>{t("nido.searching")}</Text>
        ) : (
          nearby.map((alias) => (
            <View key={alias} style={styles.contactRowStatic}>
              <View style={styles.contactInfo}>
                <Text style={styles.contactName}>{alias}</Text>
              </View>
              <Pressable
                onPress={() => void handleConnect(alias)}
                disabled={connecting !== null}
                style={[styles.smallBtn, connecting !== null && styles.btnDisabled]}
        accessibilityRole="button"
        accessibilityLabel={t("nido.connectButton")}
              >
                {connecting === alias ? (
                  <ActivityIndicator size="small" color={colors.text.primary} />
                ) : (
                  <Text style={styles.smallBtnText}>{t("nido.connectButton")}</Text>
                )}
              </Pressable>
            </View>
          ))
        )}
      </View>
      <View style={styles.card}>
        <Text accessibilityRole="header" style={styles.cardTitle}>{t("nido.privacyTitle")}</Text>
        <Text style={styles.paragraph}>{t("nido.privacyBody")}</Text>
      </View>
    </ScrollView>
  );
}
