/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Vista que bloquea NIDO cuando se pierde la clave de identidad (F-2).
 * Antes en línea en NidoScreen; se llama en el mismo render.
 */

import { View, Text, ScrollView, ActivityIndicator } from "react-native";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { impact, ImpactFeedbackStyle } from "../../services/haptics";
import type { Colors } from "../theme/colors";
import type { NidoScreenStyles } from "../NidoScreen.styles";
import type { useTranslation } from "react-i18next";
import type { P2PIdentityRecoveryViewModel } from "../p2pIdentityRecovery";
import { kitColors } from "../kit/colors";

type TFunction = ReturnType<typeof useTranslation>["t"];

export interface IdentityKeyLossContext {
  styles: NidoScreenStyles;
  readingGutter: number;
  t: TFunction;
  vm: P2PIdentityRecoveryViewModel;
  onClose: () => void;
  handleIdentityRecovery: () => Promise<void>;
  recoveryBusy: boolean;
  colors: Colors;
}

export function renderIdentityKeyLoss(ctx: IdentityKeyLossContext) {
  const {
    styles,
    readingGutter,
    t,
    vm,
    onClose,
    handleIdentityRecovery,
    recoveryBusy,
    colors,
  } = ctx;
  return (
    <View style={[styles.container, { paddingHorizontal: readingGutter }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <NidoIcon name="warning" size={20} />
          <Text accessibilityRole="header" style={styles.title}>{t(vm.copy.title)}</Text>
        </View>
        <Pressable
          onPress={() => {
            impact(ImpactFeedbackStyle.Light);
            onClose();
          }}
          hitSlop={8}
          style={styles.closeBtn}
          accessibilityRole="button"
          accessibilityLabel={t("common.done")}
        >
          <Text style={styles.closeBtnText}>{t("common.done")}</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.keyLossBody}>
        <Text accessibilityRole="header" style={styles.keyLossTitle}>{t(vm.copy.title)}</Text>
        <Text style={styles.keyLossText}>{t(vm.copy.whatHappened)}</Text>
        <Text style={styles.keyLossText}>{t(vm.copy.consequence)}</Text>
        <Text style={styles.keyLossText}>{t(vm.copy.archived)}</Text>
        <Text style={styles.keyLossMeta}>
          {t(vm.copy.lostIdentityLabel)}: {vm.pkHex.slice(0, 16)}…
        </Text>
        <Pressable
          onPress={() => void handleIdentityRecovery()}
          disabled={recoveryBusy}
          style={[styles.keyLossButton, recoveryBusy && styles.keyLossButtonDisabled]}
          accessibilityRole="button"
          accessibilityLabel={t(vm.copy.recoverButton)}
        >
          {recoveryBusy ? (
            <ActivityIndicator size="small" color={kitColors(colors.id).buttonPrimaryText} />
          ) : (
            <Text style={styles.keyLossButtonText}>{t(vm.copy.recoverButton)}</Text>
          )}
        </Pressable>
        {recoveryBusy ? <Text style={styles.keyLossText}>{t(vm.copy.recovering)}</Text> : null}
      </ScrollView>
    </View>
  );
}
