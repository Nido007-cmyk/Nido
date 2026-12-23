/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { Alert } from "./kit/alert";
import { Pressable } from "./components/Pressable";
import { type DisplayLang, displayLang, formatBytes } from "../utils/safeFormat";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { spacing, radii } from "./theme/spacing";
import { PACK_IMPORT_MAX_BYTES, PACK_ORIGIN_LABEL, type PackOrigin } from "../models/packImport";
import {
  importPackFromFile,
  listImportedPacks,
  removeImportedPack,
  type ImportedPackItem,
  type PackImportRejectionReason,
} from "../services/packImporter";
import { activeEmbeddingModel } from "../rag/embeddingSwitch";
import { fontFamilies } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { SPARE } from "./kit/theme";

function formatMB(bytes: number, lang: DisplayLang): string {
  return formatBytes(bytes, lang, 1);
}

/** A.3 chain for each rejection reason (too-large interpolates its cap). */
const REJECTION_KEYS: Record<PackImportRejectionReason, string> = {
  "missing-manifest": "packImport.missingManifest",
  "hash-mismatch": "packImport.hashMismatch",
  "not-signed-by-us": "packImport.notSignedByUs",
  "not-a-pack": "packImport.notAPack",
  damaged: "packImport.damaged",
  "too-large": "packImport.tooLarge",
  "insufficient-storage": "packImport.insufficientStorage",
};

/**
 * The signed-pack door in Settings > Knowledge Base (Pieza A, PI-1/PI-3/
 * PI-4): the "add a pack from a file" gesture, and the packs this door
 * verified, each with the origin mark of the key that signed it. Packs
 * that arrived any other way carry no mark here — the word "signed" is
 * only ever shown for packs that passed the door's verification (AI-05).
 * Catalog-named packs (the Esencial) present on their catalog card, not
 * here (packImporter.listImportedPacks).
 */
export function ImportedPacksSection() {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [items, setItems] = useState<ImportedPackItem[]>([]);
  const [busy, setBusy] = useState(false);
  // 0.1.87 (pieza 4): la huella del modelo de búsqueda activo, para
  // avisar cuando un pack importado se embebió con el otro modelo,
  // como ya hace CorpusSettingsTab con el catálogo. Sin la huella
  // (no leída aún, o el modelo no resuelve) el aviso calla: no se
  // afirma un desajuste que no se puede comprobar.
  const [activeSha256, setActiveSha256] = useState<string | null>(null);
  useEffect(() => {
    activeEmbeddingModel()
      .then((m) => setActiveSha256(m.sha256))
      .catch(() => {});
  }, []);

  const refresh = useCallback(() => {
    listImportedPacks()
      .then(setItems)
      .catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);

  /** A.3 chain 3, shown BEFORE anything is copied, naming who signed. */
  const confirmWithDialog = useCallback(
    (origin: PackOrigin) =>
      new Promise<boolean>((resolve) => {
        Alert.alert(
          t("packImport.confirmTitle"),
          t("packImport.confirmBody", { origin: PACK_ORIGIN_LABEL[origin] }),
          [
            { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
            { text: t("common.add"), onPress: () => resolve(true) },
          ],
          { onDismiss: () => resolve(false) }
        );
      }),
    [t]
  );

  const onAdd = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const outcome = await importPackFromFile(confirmWithDialog);
      if (outcome.status === "rejected") {
        const key = REJECTION_KEYS[outcome.reason];
        Alert.alert(
          outcome.reason === "too-large"
            ? t(key, { max: String(Math.round(PACK_IMPORT_MAX_BYTES / (1024 * 1024))) })
            : t(key)
        );
      }
      refresh();
    } catch {
      Alert.alert(t("packImport.failed"));
    } finally {
      setBusy(false);
    }
  }, [busy, confirmWithDialog, refresh, t]);

  const onRemove = useCallback(
    (item: ImportedPackItem) => {
      Alert.alert(t("packImport.removeAction"), t("packImport.removeConfirmBody"), [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("packImport.removeAction"),
          style: "destructive",
          onPress: () => {
            removeImportedPack(item.filename)
              .catch(() => {})
              .finally(refresh);
          },
        },
      ]);
    },
    [refresh, t]
  );

  return (
    <View>
      <View style={styles.headingRow}>
        <Text style={[styles.sectionHeading, { color: colors.text.dim }]}>{t("packImport.addedHeading")}</Text>
        {/* 0.1.88: aquí ya no hay botón del lector. Lo hubo en el
            encabezado (pieza 5 de la 0.1.87) y era la tercera copia
            en la misma pantalla de Biblioteca; cada superficie
            conserva UNA apertura: la banda final de la pestaña y el
            botón de CorpusSettingsTab en Ajustes. */}
      </View>
      <View style={styles.list}>
        {items.map((item) => (
          <View key={item.filename} style={styles.card}>
            <Text style={styles.label}>{item.name}</Text>
            <Text style={styles.signedBy}>
              {t("packImport.signedBy", { origin: PACK_ORIGIN_LABEL[item.origin] })}
            </Text>
            <Text style={styles.meta}>
              {formatMB(item.sizeBytes, lang)} • {item.filename}
            </Text>
            {item.embeddingModelSha256 && activeSha256 && item.embeddingModelSha256 !== activeSha256 ? (
              <Text style={styles.otherModelNote}>{t("multilingual.packOtherModel")}</Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("packImport.removeAction")}
              style={styles.removeBtn}
              onPress={() => onRemove(item)}
            >
              <Text style={styles.removeBtnText}>{t("packImport.removeAction")}</Text>
            </Pressable>
          </View>
        ))}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("packImport.addButton")}
          style={[styles.addBtn, busy && styles.disabled]}
          onPress={onAdd}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator size="small" color={kc.accent} />
          ) : (
            <Text style={styles.addBtnText}>{t("packImport.addButton")}</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    sectionHeading: {
      fontFamily: fontFamilies.sans,
      fontSize: scaledFont(typography, 12),
      fontWeight: "700",
      // 0.1.118 (UI nueva): minúscula de frase, nada en MAYÚSCULAS.
      letterSpacing: 0.2,
      marginHorizontal: 16,
      marginTop: 12,
      ...SPARE,
    },
    headingRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingRight: 16 },
    list: { padding: 12, gap: 10 },
    card: {
      backgroundColor: colors.bg.cardElevated,
      borderRadius: radii.lg,
      padding: spacing.md,
      gap: spacing.sm,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    label: {
      ...typography.ui.titleSm,
      color: colors.text.heading,
    },
    signedBy: {
      ...typography.ui.caption,
      color: k.accentText,
      fontWeight: "700",
    },
    meta: {
      ...typography.ui.caption,
      color: colors.text.dim,
    },
    otherModelNote: {
      ...typography.ui.caption,
      color: colors.text.secondary,
    },
    removeBtn: {
      alignSelf: "flex-start",
      // Auditoría 2026-12-15 (MA7): zona táctil mínima de 48.
      minHeight: 48,
      justifyContent: "center",
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: radii.sm,
      backgroundColor: colors.bg.subtle,
    },
    removeBtnText: {
      ...typography.ui.caption,
      color: k.dangerText,
      fontWeight: "600",
      ...SPARE,
    },
    addBtn: {
      backgroundColor: k.accentSoft,
      borderColor: k.accent,
      borderWidth: 1,
      borderRadius: 9999,
      paddingHorizontal: 14,
      paddingVertical: 8,
      minHeight: 48,
      justifyContent: "center",
      alignItems: "center",
    },
    addBtnText: {
      ...typography.ui.titleSm,
      fontSize: scaledFont(typography, 12),
      color: k.accentText,
      ...SPARE,
    },
    disabled: { opacity: 0.4 },
  });
};
