/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Banda de aviso dentro de una pantalla: información, aviso o peligro.
 * Icono, texto y como mucho una acción. Se anuncia al lector cuando
 * aparece.
 */
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { NidoIcon, type IconName } from "../components/icons/NidoIcon";
import { Button } from "./Button";
import { radius, space, useKit, type KitColors } from "./theme";

export type BannerTone = "info" | "warning" | "danger";

export function bannerColors(tone: BannerTone, c: KitColors): { icon: string; fg: string; border: string; bg: string } {
  switch (tone) {
    case "warning":
      return { icon: c.warningIcon, fg: c.textPrimary, border: c.warningIcon, bg: c.warningSoft };
    case "danger":
      return { icon: c.dangerText, fg: c.textPrimary, border: c.danger, bg: c.dangerSoft };
    default:
      return { icon: c.accentText, fg: c.textPrimary, border: c.accent, bg: c.accentSoft };
  }
}

const ICON: Record<BannerTone, IconName> = { info: "info", warning: "warning", danger: "error" };

export type BannerProps = {
  tone?: BannerTone;
  title?: string;
  message: string;
  action?: { label: string; onPress: () => void };
  testID?: string;
};

export function Banner({ tone = "info", title, message, action, testID }: BannerProps) {
  const kit = useKit();
  const col = bannerColors(tone, kit.c);
  return (
    <View
      testID={testID}
      accessibilityLiveRegion={tone === "info" ? "polite" : "assertive"}
      style={[styles.banner, { backgroundColor: col.bg, borderColor: col.border }]}
    >
      <NidoIcon name={ICON[tone]} size={20} color={col.icon} goldColor={col.icon} />
      <View style={styles.body}>
        {title ? <Text style={[kit.text("label"), { color: col.fg }]}>{title}</Text> : null}
        <Text style={[kit.text("body"), { color: col.fg }]}>{message}</Text>
        {action ? (
          <View style={styles.action}>
            <Button label={action.label} onPress={action.onPress} variant={tone === "danger" ? "danger" : "secondary"} />
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: "row", gap: space[3], padding: space[4], borderRadius: radius.md, borderWidth: 1, alignItems: "flex-start" },
  body: { flex: 1, gap: space[1] },
  action: { marginTop: space[2], alignSelf: "flex-start" },
});
