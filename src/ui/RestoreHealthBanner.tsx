/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * RestoreHealthBanner: auditoría de la casa sobre la 0.1.146 (B-2).
 *
 * Tras restaurar un respaldo, el primer arranque comprueba que la base
 * restaurada abra y pase PRAGMA integrity_check. Si pasa, se borra la
 * copia de antes (como desde la 0.1.47). Si no pasa, antes no se decía
 * nada: la copia de antes quedaba en el teléfono sin que nadie supiera
 * que existía. Ahora este aviso ofrece volver a ella con un toque. La app
 * debe reiniciarse después, igual que tras restaurar.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing } from "./theme/calm";
import { makeSurfaces } from "./theme/surfaces";
import { checkRestoredDatabases, rollbackLastRestore } from "../security/backup";

type Phase = { kind: "hidden" } | { kind: "offer"; bases: Array<"memory" | "knowledge"> } | { kind: "busy" } | { kind: "done" } | { kind: "failed" };

export function RestoreHealthBanner() {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const [phase, setPhase] = useState<Phase>({ kind: "hidden" });
  const [bases, setBases] = useState<Array<"memory" | "knowledge">>([]);

  useEffect(() => {
    let cancelled = false;
    void checkRestoredDatabases().then((h) => {
      if (cancelled || h.state !== "unhealthy") return;
      setBases(h.bases);
      setPhase({ kind: "offer", bases: h.bases });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const rollback = useCallback(async () => {
    setPhase({ kind: "busy" });
    try {
      await rollbackLastRestore(bases);
      setPhase({ kind: "done" });
    } catch (e) {
      console.warn("[restore] rollbackLastRestore:", e);
      setPhase({ kind: "failed" });
    }
  }, [bases]);

  if (phase.kind === "hidden") return null;

  return (
    <View style={styles.card} accessibilityRole="alert" testID="restore-health-banner">
      <Text style={styles.title}>{t("backup.restoreUnhealthyTitle")}</Text>
      <Text style={styles.body}>
        {phase.kind === "done"
          ? t("backup.restoreRolledBack")
          : phase.kind === "failed"
            ? t("backup.restoreRollbackFailed")
            : t("backup.restoreUnhealthyBody")}
      </Text>
      {(phase.kind === "offer" || phase.kind === "busy") && (
        <View style={styles.row}>
          <Pressable
            style={styles.primary}
            disabled={phase.kind === "busy"}
            onPress={() => void rollback()}
            accessibilityRole="button"
            accessibilityLabel={t("backup.restoreRollbackButton")}
            testID="restore-rollback"
          >
            <Text style={styles.primaryText}>{t("backup.restoreRollbackButton")}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const ui = makeSurfaces(colors, typography);
  return StyleSheet.create({
    card: { ...ui.card, marginHorizontal: calmSpacing.cozy, marginTop: calmSpacing.cozy },
    title: ui.sectionLabel,
    body: ui.body,
    row: { flexDirection: "row", gap: calmSpacing.cozy, marginTop: calmSpacing.cozy, flexWrap: "wrap" },
    primary: ui.primaryButton,
    primaryText: ui.primaryButtonText,
  });
};
