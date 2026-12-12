/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tarjeta: plana (solo borde), elevada (sombra en claro, superficie más
 * alta en oscuro) o de aviso (borde ámbar e icono). Una idea por
 * tarjeta; una tarjeta no va dentro de otra.
 */
import React from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { NidoIcon } from "../components/icons/NidoIcon";
import { radius, space, useKit } from "./theme";

export type CardProps = {
  variant?: "flat" | "raised" | "warning";
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Nombre accesible del icono de aviso, cuando lo hay. */
  warningLabel?: string;
  testID?: string;
};

export function Card({ variant = "flat", children, style, warningLabel, testID }: CardProps) {
  const kit = useKit();
  const raisedDark = variant === "raised" && kit.dark;
  return (
    <View
      testID={testID}
      style={[
        styles.card,
        {
          backgroundColor: variant === "warning" ? kit.c.warningSoft : raisedDark ? kit.c.bgRaised : kit.c.cardBg,
          borderColor: variant === "warning" ? kit.c.warningIcon : kit.c.cardBorder,
        },
        variant === "raised" && kit.shadow("raised"),
        variant === "warning" && styles.warning,
        style,
      ]}
    >
      {variant === "warning" ? (
        <NidoIcon name="warning" size={20} color={kit.c.warningIcon} goldColor={kit.c.warningIcon} accessibilityLabel={warningLabel} />
      ) : null}
      {variant === "warning" ? <View style={styles.body}>{children}</View> : children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, borderWidth: 1, padding: space[4] },
  warning: { flexDirection: "row", gap: space[3], alignItems: "flex-start" },
  body: { flex: 1 },
});
