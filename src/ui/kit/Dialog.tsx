/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Diálogo modal: título, texto y de una a tres acciones apiladas (la
 * principal arriba). Sirve para confirmar (dos acciones) y para aprobar
 * con tres (quien llama da los textos). Atrás de Android lo cierra con
 * onDismiss. Funde al abrir; con «Quitar animaciones» aparece sin más.
 */
import React from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button, type ButtonVariant } from "./Button";
import { radius, scrim, space, useKit } from "./theme";
import { useReducedMotion } from "./useReducedMotion";

export type DialogAction = { label: string; onPress: () => void; variant?: ButtonVariant; testID?: string };

export type DialogProps = {
  visible: boolean;
  title: string;
  message?: string;
  actions: [DialogAction] | [DialogAction, DialogAction] | [DialogAction, DialogAction, DialogAction];
  onDismiss: () => void;
  children?: React.ReactNode;
  testID?: string;
};

export function Dialog({ visible, title, message, actions, onDismiss, children, testID }: DialogProps) {
  const kit = useKit();
  const reduced = useReducedMotion();
  return (
    <Modal visible={visible} transparent animationType={reduced ? "none" : "fade"} onRequestClose={onDismiss} statusBarTranslucent>
      <View style={[styles.scrim, { backgroundColor: scrim(kit.dark) }]}>
        <View
          testID={testID}
          accessibilityViewIsModal
          style={[styles.card, { backgroundColor: kit.dark ? kit.c.bgRaised : kit.c.bgSurface, borderColor: kit.c.borderDefault }, kit.shadow("overlay")]}
        >
          {/* Con un teclado conectado, Android da el foco a lo primero que lo admite, que
              era la acción principal: el espacio de quien estaba escribiendo la aceptaba. */}
          <View focusable importantForAccessibility="no" style={styles.firstFocus} testID="dialog-first-focus" />
          <Text accessibilityRole="header" style={[kit.text("title"), { color: kit.c.textPrimary }]}>
            {title}
          </Text>
          {message ? (
            // Un texto largo, o la letra grande, se desplaza: los botones no se salen de la pantalla.
            <ScrollView style={styles.message} bounces={false}>
              <Text style={[kit.text("body"), { color: kit.c.textSecondary }]}>{message}</Text>
            </ScrollView>
          ) : null}
          {children}
          <View style={styles.actions}>
            {actions.map((a, i) => (
              <Button key={a.label} label={a.label} onPress={a.onPress} variant={a.variant ?? (i === 0 ? "primary" : "secondary")} fullWidth testID={a.testID} />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, justifyContent: "center", padding: space[6] },
  card: { borderRadius: radius.xl, borderWidth: 1, padding: space[6], gap: space[3], maxWidth: 520, maxHeight: "88%", width: "100%", alignSelf: "center" },
  // De un punto y no de cero: Android no da el foco a lo que no tiene tamaño.
  firstFocus: { position: "absolute", width: 1, height: 1 },
  message: { flexGrow: 0, flexShrink: 1 },
  actions: { gap: space[2], marginTop: space[2] },
});
