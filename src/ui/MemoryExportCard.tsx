/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * MemoryExportCard — export the memory as an encrypted file and import
 * it back (docs/MEMORY_EXPORT.md). Lives in Settings › Backup, under the
 * full backup.
 *
 * Export: device unlock (the same gate as showing the backup key) →
 * the memory is encrypted with age to a key made for this export → the
 * key is shown once, in an in-window layer with FLAG_SECURE (like
 * BackupKeyModal), copyable with copySecret → the person shares the
 * file or saves it to a folder. NIDO keeps neither the key nor, once
 * the layer closes, the file.
 *
 * Import: pick the .age file → paste the key → the file is decrypted
 * and validated whole → confirm with the counts → merge.
 */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, Alert, BackHandler, ScrollView, ActivityIndicator } from "react-native";
import { PrivateTextInput } from "./components/PrivateTextInput";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import { makeSurfaces } from "./theme/surfaces";
import { copySecret } from "../utils/secretClipboard";
import { useSecureScreen } from "./useSecureScreen";
import { b64Decode, b64Encode } from "../security/age";
import { scaledFont } from "./theme/scaledFont";

/** expo-file-system wants padded base64; age.ts writes it unpadded. */
const padded = (b64: string) => b64 + "=".repeat((4 - (b64.length % 4)) % 4);

interface ExportState {
  identity: string;
  uri: string;
  name: string;
  counts: { facts: number; people: number; notes: number; reminders: number; preferences: number; dailyLog: number };
}

/**
 * The card (two buttons, for the Backup section) and its layer (for the
 * screen's root container, next to BackupKeyModal: an absolute layer
 * inside a ScrollView would scroll away and miss the window's
 * FLAG_SECURE surface). Split so each goes where it belongs.
 */
export function useMemoryExport(): { card: React.ReactElement; layer: React.ReactElement | null } {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState<ExportState | null>(null);
  const [importFile, setImportFile] = useState<{ uri: string; bytes: Uint8Array } | null>(null);
  const [keyText, setKeyText] = useState("");
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const layerOpen = exported !== null || importFile !== null;
  useSecureScreen(layerOpen);

  const deleteQuietly = async (uri: string) => {
    try {
      const FS = await import("expo-file-system/legacy");
      await FS.deleteAsync(uri, { idempotent: true });
    } catch {
      /* best-effort */
    }
  };

  const closeExport = useCallback(() => {
    if (exported) void deleteQuietly(exported.uri);
    setExported(null);
    setCopied(false);
  }, [exported]);

  const closeImport = useCallback(() => {
    if (importFile) void deleteQuietly(importFile.uri);
    setImportFile(null);
    setKeyText("");
  }, [importFile]);

  useEffect(() => {
    if (!layerOpen) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (exported) closeExport();
      else closeImport();
      return true;
    });
    return () => sub.remove();
  }, [layerOpen, exported, closeExport, closeImport]);

  const handleExport = async () => {
    if (busy) return;
    // The key is a secret like the backup key: same gate, same rule
    // (m-65): without a screen lock it isn't shown, so no export.
    const { unlockForSecret } = await import("../security/biometricGate");
    let noLock: boolean;
    try {
      noLock = (await unlockForSecret(t("memoryExport.unlockReason"))) === "no-lock";
    } catch {
      return;
    }
    if (noLock) {
      Alert.alert(t("backup.keyNeedsLockTitle"), t("memoryExport.needsLock"), [{ text: t("backup.understood") }]);
      return;
    }
    setBusy(true);
    try {
      const [{ exportMemoryEncrypted }, { memoryExportFileName }, FS] = await Promise.all([
        import("../security/memoryExport"),
        import("../security/memoryExport.pure"),
        import("expo-file-system/legacy"),
      ]);
      const result = await exportMemoryEncrypted();
      const name = memoryExportFileName(new Date());
      const uri = `${FS.cacheDirectory}${name}`;
      await FS.writeAsStringAsync(uri, padded(b64Encode(result.file)), { encoding: FS.EncodingType.Base64 });
      setExported({ identity: result.identity, uri, name, counts: result.counts });
    } catch {
      Alert.alert(t("memoryExport.errorTitle"), t("memoryExport.exportFailed"));
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async () => {
    if (!exported) return;
    try {
      await copySecret(exported.identity);
      setCopied(true);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 4000);
    } catch {
      /* no confirmation if the copy failed */
    }
  };

  const handleShare = async () => {
    if (!exported) return;
    try {
      const Sharing = await import("expo-sharing");
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert(t("memoryExport.errorTitle"), t("backup.sharingUnavailable"));
        return;
      }
      await Sharing.shareAsync(exported.uri, { mimeType: "application/octet-stream", dialogTitle: exported.name });
    } catch {
      Alert.alert(t("memoryExport.errorTitle"), t("memoryExport.shareFailed"));
    }
  };

  const handleSaveToFolder = async () => {
    if (!exported) return;
    try {
      const FS = await import("expo-file-system/legacy");
      const perms = await FS.StorageAccessFramework.requestDirectoryPermissionsAsync();
      if (!perms.granted) return;
      const dest = await FS.StorageAccessFramework.createFileAsync(perms.directoryUri, exported.name, "application/octet-stream");
      const content = await FS.readAsStringAsync(exported.uri, { encoding: FS.EncodingType.Base64 });
      await FS.writeAsStringAsync(dest, content, { encoding: FS.EncodingType.Base64 });
      Alert.alert(t("memoryExport.savedTitle"), t("memoryExport.savedBody", { name: exported.name }));
    } catch {
      Alert.alert(t("memoryExport.errorTitle"), t("memoryExport.shareFailed"));
    }
  };

  const handlePickImport = async () => {
    if (busy) return;
    let pickedUri: string | null = null;
    try {
      const DocumentPicker = await import("expo-document-picker");
      const picked = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      if (picked.canceled) return;
      const FS = await import("expo-file-system/legacy");
      const uri = picked.assets[0].uri;
      pickedUri = uri;
      // Auditoría 2026-12-15 (MS8): el tope de tamaño se mira ANTES de leer
      // el archivo entero en memoria (antes solo después, al descifrarlo).
      const { MAX_IMPORT_FILE_BYTES } = await import("../security/memoryExport");
      const info = await FS.getInfoAsync(uri).catch(() => null); // silencio-justificado: sin info se usa el tamaño que da el selector
      const size = picked.assets[0].size ?? (info?.exists ? info.size ?? 0 : 0);
      if (size > MAX_IMPORT_FILE_BYTES) {
        void deleteQuietly(uri);
        Alert.alert(t("memoryExport.errorTitle"), t("memoryExport.importErrors.tooLarge"));
        return;
      }
      const b64 = await FS.readAsStringAsync(uri, { encoding: FS.EncodingType.Base64 });
      setImportFile({ uri, bytes: b64Decode(b64.replace(/(?<!=)=+$/, "").replace(/\s+/g, "")) });
    } catch {
      // Auditoría 2026-12-15 (MS3): sin importación, la copia no se queda.
      if (pickedUri) void deleteQuietly(pickedUri);
      Alert.alert(t("memoryExport.errorTitle"), t("memoryExport.importErrors.damaged"));
    }
  };

  const handleImport = async () => {
    if (!importFile || busy) return;
    setBusy(true);
    try {
      const { decryptMemoryFile, importMemory, MemoryImportError } = await import("../security/memoryExport");
      let memory;
      try {
        memory = decryptMemoryFile(importFile.bytes, keyText);
      } catch (e) {
        const code = e instanceof MemoryImportError ? e.code : "damaged";
        // i18n keys are camelCase: "wrong-key" → importErrors.wrongKey.
        const key = code.replace(/-([a-z])/g, (_m: string, c: string) => c.toUpperCase());
        Alert.alert(t("memoryExport.errorTitle"), t(`memoryExport.importErrors.${key}`));
        return;
      }
      const confirmBody = t("memoryExport.importConfirmBody", {
        facts: memory.facts.length,
        people: memory.people.length,
        notes: memory.notes.length,
        reminders: memory.reminders.length,
      });
      const confirmed = await new Promise<boolean>((resolve) =>
        Alert.alert(t("memoryExport.importConfirmTitle"), confirmBody, [
          { text: t("backup.cancel"), style: "cancel", onPress: () => resolve(false) },
          { text: t("memoryExport.importConfirm"), onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) }),
      );
      if (!confirmed) return;
      const { scheduleReminderNotification } = await import("../notify/notifications");
      const result = await importMemory(memory, (id, text, at, repeat) => scheduleReminderNotification(id, text, at, repeat));
      closeImport();
      Alert.alert(
        t("memoryExport.importedTitle"),
        t("memoryExport.importedBody", {
          facts: result.facts,
          people: result.people,
          notes: result.notes,
          reminders: result.reminders,
          preferences: result.preferences,
          dailyLog: result.dailyLog,
          skipped: result.skipped,
        }),
      );
    } catch {
      Alert.alert(t("memoryExport.errorTitle"), t("memoryExport.importFailed"));
    } finally {
      setBusy(false);
    }
  };

  const ui = makeSurfaces(colors, typography);
  const styles = StyleSheet.create({
    card: { gap: 8, marginTop: 16 },
    title: { ...ui.body, fontWeight: "700" },
    desc: ui.body,
    button: ui.primaryButton,
    buttonText: ui.primaryButtonText,
    buttonSecondary: ui.secondaryButton,
    buttonSecondaryText: ui.secondaryButtonText,
    overlay: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 1000,
      elevation: 1000,
      backgroundColor: colors.bg.modalOverlay,
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    box: { borderRadius: 20, padding: 20, width: "100%", maxWidth: 420, maxHeight: "100%", backgroundColor: colors.bg.card },
    scroll: { flexShrink: 1 },
    boxTitle: { ...typography.ui.title, fontWeight: "700", marginBottom: 8, color: colors.text.primary },
    boxText: { ...typography.ui.body, color: colors.text.primary },
    key: { fontSize: scaledFont(typography, 13), fontFamily: "monospace", lineHeight: scaledFont(typography, 18), color: colors.text.primary, marginVertical: 12 },
    warn: { ...typography.ui.body, color: kc.dangerText, fontWeight: "bold", marginTop: 8 },
    input: {
      ...typography.ui.body,
      fontFamily: "monospace",
      borderWidth: 1,
      borderColor: colors.border.default,
      borderRadius: 12,
      padding: 12,
      marginVertical: 12,
      minHeight: 80,
      color: colors.text.primary,
      textAlignVertical: "top",
    },
    buttons: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginTop: 16 },
    note: { ...typography.ui.body, marginTop: 8, fontWeight: "600", color: colors.text.primary },
  });

  const card = (
      <View style={styles.card}>
        <Text style={styles.title}>{t("memoryExport.title")}</Text>
        <Text style={styles.desc}>{t("memoryExport.desc")}</Text>
        <Pressable style={styles.button} onPress={handleExport} disabled={busy} accessibilityRole="button" accessibilityLabel={t("memoryExport.exportButton")}>
          {busy && !importFile ? <ActivityIndicator color={kc.buttonPrimaryText} /> : <Text style={styles.buttonText}>{t("memoryExport.exportButton")}</Text>}
        </Pressable>
        <Pressable style={styles.buttonSecondary} onPress={handlePickImport} disabled={busy} accessibilityRole="button" accessibilityLabel={t("memoryExport.importButton")}>
          <Text style={styles.buttonSecondaryText}>{t("memoryExport.importButton")}</Text>
        </Pressable>
      </View>
  );

  const layer = exported ? (
        <View style={styles.overlay} accessibilityViewIsModal>
          <View style={styles.box}>
            <ScrollView style={styles.scroll} showsVerticalScrollIndicator persistentScrollbar>
              <Text style={styles.boxTitle}>{t("memoryExport.keyTitle")}</Text>
              <Text style={styles.boxText}>
                {t("memoryExport.exportedBody", {
                  facts: exported.counts.facts,
                  people: exported.counts.people,
                  notes: exported.counts.notes,
                  reminders: exported.counts.reminders,
                  preferences: exported.counts.preferences,
                  dailyLog: exported.counts.dailyLog,
                })}
              </Text>
              <Text selectable style={styles.key}>{exported.identity}</Text>
              <Text style={styles.boxText}>{t("memoryExport.keyExplain")}</Text>
              <Text style={styles.warn}>{t("memoryExport.keyWarning")}</Text>
            </ScrollView>
            <View style={styles.buttons}>
              <Pressable style={styles.button} onPress={handleCopy} accessibilityRole="button" accessibilityLabel={t("backup.copyKey")}>
                <Text style={styles.buttonText}>{t("backup.copyKey")}</Text>
              </Pressable>
              <Pressable style={styles.button} onPress={handleShare} accessibilityRole="button" accessibilityLabel={t("memoryExport.shareFile")}>
                <Text style={styles.buttonText}>{t("memoryExport.shareFile")}</Text>
              </Pressable>
              <Pressable style={styles.buttonSecondary} onPress={handleSaveToFolder} accessibilityRole="button" accessibilityLabel={t("backup.saveToDownloads")}>
                <Text style={styles.buttonSecondaryText}>{t("backup.saveToDownloads")}</Text>
              </Pressable>
              <Pressable style={styles.buttonSecondary} onPress={closeExport} accessibilityRole="button" accessibilityLabel={t("memoryExport.done")}>
                <Text style={styles.buttonSecondaryText}>{t("memoryExport.done")}</Text>
              </Pressable>
            </View>
            {copied && <Text style={styles.note} accessibilityLiveRegion="polite">{t("backup.keyCopiedNote")}</Text>}
          </View>
        </View>
  ) : importFile ? (
        <View style={styles.overlay} accessibilityViewIsModal>
          <View style={styles.box}>
            <Text style={styles.boxTitle}>{t("memoryExport.importTitle")}</Text>
            <Text style={styles.boxText}>{t("memoryExport.importPrompt")}</Text>
            <PrivateTextInput
              style={styles.input}
              value={keyText}
              onChangeText={setKeyText}
              placeholder="AGE-SECRET-KEY-1…"
              placeholderTextColor={colors.text.secondary}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="off"
              importantForAutofill="no"
              multiline
              accessibilityLabel={t("memoryExport.keyFieldLabel")}
            />
            <View style={styles.buttons}>
              <Pressable style={styles.button} onPress={handleImport} disabled={busy || keyText.trim() === ""} accessibilityRole="button" accessibilityLabel={t("memoryExport.importConfirm")}>
                {busy ? <ActivityIndicator color={kc.buttonPrimaryText} /> : <Text style={styles.buttonText}>{t("memoryExport.importConfirm")}</Text>}
              </Pressable>
              <Pressable style={styles.buttonSecondary} onPress={closeImport} accessibilityRole="button" accessibilityLabel={t("backup.cancel")}>
                <Text style={styles.buttonSecondaryText}>{t("backup.cancel")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
  ) : null;

  return { card, layer };
}
