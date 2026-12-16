/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Interruptor del kit: el de Android con los colores de la marca y su
 * nombre accesible obligatorio.
 */
import React from "react";
import { Switch as RNSwitch } from "react-native";
import { useKit } from "./theme";

export type SwitchProps = {
  value: boolean;
  onValueChange: (v: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
};

export function Switch({ value, onValueChange, accessibilityLabel, disabled, testID }: SwitchProps) {
  const { c } = useKit();
  return (
    <RNSwitch
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      trackColor={{ false: c.borderStrong, true: c.accent }}
      thumbColor={c.bgSurface}
      ios_backgroundColor={c.borderStrong}
      testID={testID}
    />
  );
}
