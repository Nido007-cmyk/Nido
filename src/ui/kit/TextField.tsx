/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Campo de texto del kit, siempre sobre PrivateTextInput (teclado sin
 * aprendizaje). Una línea, varias, búsqueda o secreto. Borde fuerte (3:1
 * o más), foco con borde de 2 en el color de foco, y el error va escrito
 * debajo con icono, nunca solo en rojo.
 */
import React, { forwardRef, useState } from "react";
import { StyleSheet, Text, View, type TextInput, type TextInputProps } from "react-native";
import { PrivateTextInput } from "../components/PrivateTextInput";
import { NidoIcon } from "../components/icons/NidoIcon";
import { radius, space, TOUCH, useKit } from "./theme";

export type TextFieldProps = Omit<TextInputProps, "style" | "secureTextEntry" | "multiline"> & {
  label: string;
  variant?: "single" | "multi" | "search" | "secret";
  error?: string;
  hint?: string;
};

export const TextField = forwardRef<TextInput, TextFieldProps>(function TextField(
  { label, variant = "single", error, hint, onFocus, onBlur, editable = true, ...rest },
  ref,
) {
  const kit = useKit();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? kit.c.danger : focused ? kit.c.focusRing : kit.c.fieldBorder;
  return (
    <View style={styles.wrap}>
      <Text style={[kit.text("label"), { color: kit.c.textPrimary }]}>{label}</Text>
      <View
        style={[
          styles.box,
          variant === "multi" && styles.multi,
          { borderColor, borderWidth: focused || error ? 2 : 1, backgroundColor: kit.c.fieldBg },
          !editable && styles.disabled,
        ]}
      >
        {variant === "search" ? <NidoIcon name="search" size={20} color={kit.c.textTertiary} goldColor={kit.c.textTertiary} /> : null}
        <PrivateTextInput
          ref={ref}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          accessibilityState={{ disabled: !editable }}
          editable={editable}
          multiline={variant === "multi"}
          secureTextEntry={variant === "secret"}
          returnKeyType={variant === "search" ? "search" : rest.returnKeyType}
          placeholderTextColor={kit.c.textTertiary}
          selectionColor={kit.c.accent}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[kit.text("body"), styles.input, variant === "multi" && styles.multiInput, { color: kit.c.textPrimary }]}
          {...rest}
        />
      </View>
      {error ? (
        <View style={styles.msg} accessibilityLiveRegion="polite">
          <NidoIcon name="error" size={16} color={kit.c.dangerText} goldColor={kit.c.dangerText} />
          <Text style={[kit.text("caption"), styles.msgText, { color: kit.c.dangerText }]}>{error}</Text>
        </View>
      ) : hint ? (
        <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: { gap: space[1] },
  box: { minHeight: TOUCH, borderRadius: radius.md, flexDirection: "row", alignItems: "center", paddingHorizontal: space[3], gap: space[2] },
  multi: { minHeight: TOUCH * 2, alignItems: "flex-start", paddingVertical: space[2] },
  input: { flex: 1, paddingVertical: space[2] },
  multiInput: { textAlignVertical: "top" },
  msg: { flexDirection: "row", gap: space[1], alignItems: "flex-start" },
  msgText: { flex: 1 },
  disabled: { opacity: 0.45 },
});
