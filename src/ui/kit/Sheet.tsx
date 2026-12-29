/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Hoja inferior: sube desde abajo con su asa, radio xl arriba y
 * contenido libre. Con «Quitar animaciones» aparece sin deslizar. Con el
 * teclado abierto sube por encima de él: si no, tapa el botón de abajo.
 */
import React from "react";
import { Modal, StyleSheet, Text, View } from "react-native";
import { Pressable } from "../components/Pressable";
import { useTranslation } from "react-i18next";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { IconButton } from "./IconButton";
import { radius, scrim, space, useKit } from "./theme";
import { useReducedMotion } from "./useReducedMotion";
import { useKeyboardHeight } from "../useKeyboardHeight";

export type SheetProps = {
  visible: boolean;
  title: string;
  onDismiss: () => void;
  children: React.ReactNode;
  testID?: string;
};

export function Sheet({ visible, title, onDismiss, children, testID }: SheetProps) {
  const kit = useKit();
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const keyboard = useKeyboardHeight();
  // La hoja llega hasta el borde de abajo, y el alto del teclado no cuenta la
  // barra de gestos: sin sumarla, tapaba la mitad del botón (tablet emulada).
  const bar = React.useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  return (
    <Modal visible={visible} transparent animationType={reduced ? "none" : "slide"} onRequestClose={onDismiss} statusBarTranslucent>
      <View style={[styles.root, { paddingBottom: keyboard > 0 ? keyboard + bar : 0 }]} testID={testID ? `${testID}-root` : undefined}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: scrim(kit.dark) }]}
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityLabel={t("common.close")}
          android_ripple={null}
        />
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[styles.sheet, { backgroundColor: kit.dark ? kit.c.bgRaised : kit.c.bgSurface, borderColor: kit.c.borderDefault }, kit.shadow("overlay"), keyboard > 0 && { paddingBottom: space[3] }]}
        >
          <View style={[styles.handle, { backgroundColor: kit.c.borderStrong }]} />
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[kit.text("title"), styles.title, { color: kit.c.textPrimary }]}>
              {title}
            </Text>
            <IconButton icon="close" accessibilityLabel={t("common.close")} onPress={onDismiss} />
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  sheet: { flexShrink: 1, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderWidth: 1, padding: space[4], paddingBottom: space[8], gap: space[3] },
  handle: { width: 36, height: 4, borderRadius: 2, alignSelf: "center", marginBottom: space[1] },
  head: { flexDirection: "row", alignItems: "center", gap: space[2] },
  title: { flex: 1 },
});
