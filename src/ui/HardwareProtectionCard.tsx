/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * HardwareProtectionCard — "Protección por hardware" en Ajustes → Seguridad.
 * Diseño: docs/design/BLOQUEO_BIOMETRICO_REAL.md (nivel A).
 *
 * Activa/desactiva la bóveda: la llave de la base queda envuelta por una
 * llave del chip seguro de la tablet que solo se abre con el PIN o la
 * huella del dueño. Antes de activar se avisa (en un diálogo) qué pasa si
 * un día se quita el bloqueo de pantalla y se recomienda un respaldo.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { Alert } from "./kit/alert";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing } from "./theme/calm";
import { makeSurfaces } from "./theme/surfaces";
import { errorReason } from "./userFacingError";
import {
  activateVault,
  deactivateVault,
  getStrictLockSeconds,
  isVaultActive,
  setStrictLockSeconds,
  STRICT_LOCK_OPTIONS,
  vaultStatus,
  type VaultStatus,
} from "../security/keyVault";
import { SPARE } from "./kit/theme";

export function HardwareProtectionCard() {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const [status, setStatus] = useState<VaultStatus | null>(null);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  // 0.1.9 (evidencia: la tarjeta no aparecía en las tablets del usuario):
  // antes, cualquier error al leer el estado escondía la tarjeta entera
  // (status = null → return null). Ahora la tarjeta siempre se ve y dice
  // el motivo, para poder diagnosticarlo en el teléfono.
  const [loadError, setLoadError] = useState<string | null>(null);
  const [strictSecs, setStrictSecs] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    // Cada lectura por separado: un fallo en una no esconde las demás.
    try {
      const st = await vaultStatus();
      setStatus(st);
      setLoadError(st ? null : "native-unavailable");
    } catch (e) {
      setStatus(null);
      setLoadError(errorReason(t, e, i18n.language));
    }
    try {
      setActive(await isVaultActive());
    } catch (e) {
      setLoadError(errorReason(t, e, i18n.language));
    }
    try {
      setStrictSecs(await getStrictLockSeconds());
    } catch {
      setStrictSecs(null);
    }
    setLoaded(true);
  }, [t, i18n]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const prompt = useMemo(
    () => ({ title: t("vault.promptTitle"), subtitle: t("vault.promptSubtitle") }),
    [t],
  );
  const verifyPrompt = useMemo(
    () => ({ title: t("vault.promptTitle"), subtitle: t("vault.promptVerify") }),
    [t],
  );

  const describeError = useCallback(
    (e: unknown): string => {
      const code = (e as { code?: string } | null)?.code;
      if (code === "E_NO_RECENT_BACKUP") return t("vault.errNeedBackup");
      if (code === "E_NO_SECURE_LOCK") return t("vault.errNoLock");
      if (code === "E_UNSUPPORTED") return t("vault.errUnsupported");
      if (code === "E_CANCELLED") return t("lockScreen.cancelled");
      if (code === "E_VERIFY_MISMATCH") return t("vault.errVerify");
      return t("vault.errGeneric");
    },
    [t],
  );

  const doActivate = useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      // D9 (29-10-2026): sin un respaldo reciente no se activa.
      const { assertRecentBackup } = await import("../security/vaultBackupGate");
      await assertRecentBackup();
      await activateVault(prompt, verifyPrompt);
      setMessage(t("vault.activated"));
    } catch (e) {
      setMessage(describeError(e));
    } finally {
      setBusy(false);
      await refresh();
    }
  }, [describeError, prompt, verifyPrompt, refresh, t]);

  const confirmActivate = useCallback(() => {
    Alert.alert(t("vault.confirmTitle"), t("vault.confirmBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("vault.confirmActivate"), onPress: () => void doActivate() },
    ]);
  }, [doActivate, t]);

  const confirmDeactivate = useCallback(() => {
    Alert.alert(t("vault.deactivateTitle"), t("vault.deactivateBody"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("vault.deactivate"),
        style: "destructive",
        onPress: async () => {
          setBusy(true);
          setMessage(null);
          try {
            await deactivateVault(prompt);
            setMessage(t("vault.deactivated"));
          } catch (e) {
            setMessage(describeError(e));
          } finally {
            setBusy(false);
            await refresh();
          }
        },
      },
    ]);
  }, [describeError, prompt, refresh, t]);

  const chooseStrict = useCallback(
    (secs: number | null) => {
      const apply = async () => {
        try {
          await setStrictLockSeconds(secs);
          setStrictSecs(secs);
        } catch (e) {
          setMessage(describeError(e));
        }
      };
      if (secs === null) {
        void apply();
        return;
      }
      Alert.alert(t("vault.strictTitle"), t("vault.strictConfirm"), [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("vault.strictEnable"), onPress: () => void apply() },
      ]);
    },
    [describeError, t],
  );

  if (!loaded) return null;
  if (!status) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t("vault.title")}</Text>
        <Text style={styles.paragraph}>{t("vault.body")}</Text>
        <Text style={styles.status}>
          {loadError === "native-unavailable"
            ? t("vault.errUnavailable")
            : t("vault.errStatus", { reason: loadError ?? "?" })}
        </Text>
      </View>
    );
  }

  const levelLabel =
    status.securityLevel === "strongbox"
      ? "StrongBox"
      : status.securityLevel === "tee"
        ? "TEE"
        : status.securityLevel === "software"
          ? t("vault.levelSoftware")
          : "—";

  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t("vault.title")}</Text>
      <Text style={styles.paragraph}>{t("vault.body")}</Text>
      <Text style={styles.status}>
        {active
          ? t("vault.statusActive", { level: levelLabel })
          : status.supported
            ? t("vault.statusInactive")
            : status.apiLevel < 30
              ? t("vault.errUnsupported")
              : t("vault.errNoLock")}
      </Text>
      {message && <Text style={styles.status}>{message}</Text>}
      <View style={styles.row}>
        {active ? (
          <Pressable
            style={styles.secondaryBtn}
            onPress={confirmDeactivate}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={t("vault.deactivate")}
          >
            <Text style={styles.secondaryBtnText}>{t("vault.deactivate")}</Text>
          </Pressable>
        ) : (
          <Pressable
            style={[styles.actionBtn, (!status.supported || busy) && { opacity: 0.5 }]}
            onPress={confirmActivate}
            disabled={!status.supported || busy}
            accessibilityRole="button"
            accessibilityLabel={t("vault.activate")}
          >
            <Text style={styles.actionBtnText}>{busy ? t("lockScreen.unlocking") : t("vault.activate")}</Text>
          </Pressable>
        )}
      </View>
      {active && (
        <View style={styles.strictBox}>
          <Text style={styles.strictTitle}>{t("vault.strictTitle")}</Text>
          <Text style={styles.paragraph}>{t("vault.strictBody")}</Text>
          <View style={styles.row}>
            {[null, ...STRICT_LOCK_OPTIONS].map((secs) => {
              const selected = strictSecs === secs;
              const label =
                secs === null
                  ? t("vault.strictOff")
                  : secs < 60
                    ? t("vault.strictSeconds", { n: String(secs) })
                    : t("vault.strictMinutes", { n: String(secs / 60) });
              return (
                <Pressable
                  key={String(secs)}
                  style={selected ? styles.actionBtn : styles.secondaryBtn}
                  onPress={() => (selected ? undefined : chooseStrict(secs))}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={label}
                >
                  <Text style={selected ? styles.actionBtnText : styles.secondaryBtnText}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      )}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const ui = makeSurfaces(colors, typography);
  return StyleSheet.create({
    card: ui.card,
    cardTitle: ui.sectionLabel,
    paragraph: ui.body,
    status: {
      ...typography.ui.caption,
      color: colors.text.secondary,
      marginTop: calmSpacing.tight,
    },
    row: {
      flexDirection: "row",
      gap: calmSpacing.cozy,
      marginTop: calmSpacing.cozy,
      flexWrap: "wrap",
    },
    actionBtn: ui.primaryButton,
    actionBtnText: ui.primaryButtonText,
    secondaryBtn: {
      ...ui.primaryButton,
      backgroundColor: "transparent",
      borderWidth: 1,
      borderColor: colors.text.secondary,
    },
    strictBox: {
      marginTop: calmSpacing.comfortable,
    },
    strictTitle: {
      ...typography.ui.caption,
      color: colors.text.primary,
      marginBottom: calmSpacing.tight,
    },
    secondaryBtnText: {
      ...ui.primaryButtonText,
      color: colors.text.secondary,
      ...SPARE,
    },
  });
};
