/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * VersionNoticeCard.tsx: «Hay una versión más nueva de NIDO», arriba de las
 * descargas de Ajustes. Sin aviso que dar, queda el botón para preguntar.
 */
import React, { useCallback, useEffect, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { releaseUrl, type LatestVersion } from "../models/latestVersion";
import { APP_VERSION } from "../security/backup";
import { checkLatestVersion, dismissVersionNotice, knownLatestVersion, pendingVersionNotice, subscribeVersionNotice, type VersionCheck } from "../services/versionNotice";
import { openAndExpectReturn } from "../utils/systemDialogs";
import { Pressable } from "./components/Pressable";
import { useTheme } from "./theme";
import { calmSpacing } from "./theme/calm";
import { makeSurfaces } from "./theme/surfaces";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";

export function VersionNoticeCard() {
  const { colors, typography } = useTheme();
  const { t } = useTranslation();
  const styles = React.useMemo(() => getStyles(colors, typography), [colors, typography]);
  const [notice, setNotice] = useState<LatestVersion | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<VersionCheck | "noBrowser" | null>(null);

  useEffect(() => {
    let alive = true;
    const read = () =>
      void pendingVersionNotice().then(
        (n) => alive && setNotice(n),
        (e: unknown) => console.warn("[versionNotice]", e instanceof Error ? e.message : String(e))
      );
    read();
    const off = subscribeVersionNotice(read);
    return () => {
      alive = false;
      off();
    };
  }, []);

  const open = (v: LatestVersion) => void openAndExpectReturn(() => Linking.openURL(releaseUrl(v.tag))).catch(() => setResult("noBrowser"));
  const [left, setLeft] = useState<LatestVersion | null>(null);

  const check = useCallback(async () => {
    setBusy(true);
    setResult(null);
    const r = await checkLatestVersion();
    // La que descartó no vuelve como aviso, pero si la busca a mano puede abrirla.
    setLeft(r === "newer" ? await knownLatestVersion().catch(() => null) : null); // silencio-justificado: sin ella se contesta igual, sin el botón
    setResult(r);
    setBusy(false);
  }, []);

  if (notice) {
    return (
      <View style={styles.card} accessibilityLiveRegion="polite">
        <Text style={styles.title}>{t("versionNotice.title")}</Text>
        <Text style={styles.body}>{t("versionNotice.body", { latest: notice.latestAppVersion, installed: APP_VERSION })}</Text>
        {result === "noBrowser" ? <Text style={styles.status}>{t("versionNotice.noBrowser", { url: releaseUrl(notice.tag) })}</Text> : null}
        <View style={styles.row}>
          <Pressable style={styles.primary} accessibilityRole="button" onPress={() => open(notice)}>
            <Text style={styles.primaryText}>{t("versionNotice.open")}</Text>
          </Pressable>
          <Pressable style={styles.secondary} accessibilityRole="button" onPress={() => void dismissVersionNotice(notice.latestAppVersion)}>
            <Text style={styles.secondaryText}>{t("versionNotice.dismiss")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
  // Descartada y vuelta a buscar a mano: se contesta, sin volver a poner el aviso.
  const said = result === "current" ? "current" : result === "failed" ? "failed" : result === "newer" ? "dismissed" : null;
  return (
    <View style={styles.card}>
      <Text style={styles.body}>{t("versionNotice.installed", { installed: APP_VERSION })}</Text>
      {left && result === "noBrowser" ? <Text style={styles.status}>{t("versionNotice.noBrowser", { url: releaseUrl(left.tag) })}</Text> : null}
      {said ? <Text style={styles.status} accessibilityLiveRegion="polite">{t(`versionNotice.${said}`)}</Text> : null}
      <View style={styles.row}>
        <Pressable style={[styles.secondary, busy && { opacity: 0.5 }]} disabled={busy} accessibilityRole="button" onPress={() => void check()}>
          <Text style={styles.secondaryText}>{t(busy ? "versionNotice.checking" : "versionNotice.check")}</Text>
        </Pressable>
        {left ? (
          <Pressable style={styles.secondary} accessibilityRole="button" onPress={() => open(left)}>
            <Text style={styles.secondaryText}>{t("versionNotice.open")}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const ui = makeSurfaces(colors, typography);
  return StyleSheet.create({
    card: { ...ui.card, marginHorizontal: 12, marginTop: 12 },
    title: ui.sectionLabel,
    body: ui.body,
    status: { ...typography.ui.caption, color: colors.text.secondary, marginTop: calmSpacing.tight },
    row: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.cozy, marginTop: calmSpacing.cozy },
    primary: ui.primaryButton,
    primaryText: ui.primaryButtonText,
    secondary: ui.secondaryButton,
    secondaryText: ui.secondaryButtonText,
  });
};
