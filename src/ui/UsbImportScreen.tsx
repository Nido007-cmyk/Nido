/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que se ve mientras NIDO guarda lo que mandó una computadora por el cable
 * (usbSession.ts). Sale al abrir NIDO, antes del asistente o del chat.
 */
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { catalogName } from "../models/catalogName";
import { MODEL_CATALOG } from "../models/manifest";
import { UsbNoSpace, type UsbNote, type UsbProgress, type UsbResult } from "../models/usbImport";
import { putOffUsb, startUsb } from "../models/usbSession";
import { displayLang, formatBytes } from "../utils/safeFormat";
import { Banner, Button, ProgressBar, space, useKit } from "./kit";
import { NidoIcon } from "./components/icons/NidoIcon";
import { useTransferAwake } from "./useTransferAwake";
import { userFacingError } from "./userFacingError";

interface Props {
  note: UsbNote;
  /** Terminó, o se dejó para luego. */
  onClose: () => void;
}

export function UsbImportScreen({ note, onClose }: Props) {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const phone = note.from === "phone";
  const [progress, setProgress] = useState<UsbProgress | null>(null);
  const [result, setResult] = useState<UsbResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  useTransferAwake(!result && !error);

  const run = useCallback(() => {
    let alive = true;
    setError(null);
    const { result: done, unwatch } = startUsb(note, (p) => alive && setProgress(p));
    done
      .then((r) => alive && setResult(r))
      .catch((e: unknown) => {
        if (alive) setError(e instanceof UsbNoSpace ? t("usbImport.noSpace", { size: formatBytes(e.needed, lang, 1) }) : userFacingError(t, e, i18n.language));
      });
    return () => {
      alive = false;
      unwatch();
    };
  }, [note, t, lang, i18n.language]);
  useEffect(run, [run]);

  const text = { color: kit.c.textSecondary };
  const left = Object.entries(result?.leftOut ?? {});
  const nameOf = (file: string) => {
    const asset = MODEL_CATALOG.find((a) => a.filename.endsWith(`/${file}`));
    return asset ? catalogName(t, asset) : file;
  };
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <NidoIcon name={result ? "check" : "download"} size={32} color={kit.c.accentText} />
      <Text accessibilityRole="header" style={[kit.text("titleLg"), { color: kit.c.textPrimary }]}>
        {t(result ? "usbImport.doneTitle" : phone ? "usbImport.fromPhone.title" : "usbImport.title")}
      </Text>
      <Text style={[kit.text("body"), text]}>{t(result ? (phone ? "usbImport.fromPhone.doneBody" : "usbImport.doneBody") : phone ? "usbImport.fromPhone.body" : "usbImport.body")}</Text>

      {!result && !error && (
        <View style={styles.block} accessibilityLiveRegion="polite">
          <ProgressBar
            label={progress?.state === "copying" && progress.asset ? catalogName(t, progress.asset) : t(progress ? "usbImport.preparing" : "usbImport.reading")}
            value={progress?.state === "copying" && progress.total > 0 ? progress.done / progress.total : undefined}
            testID="usb-progress"
          />
          {progress?.state === "copying" && (
            <Text style={[kit.text("caption"), text]}>{t("usbImport.count", { done: formatBytes(progress.done, lang, 1), total: formatBytes(progress.total, lang, 1) })}</Text>
          )}
        </View>
      )}
      {error && <Banner tone="danger" title={t("usbImport.failedTitle")} message={error} />}
      {left.length > 0 && (
        <Banner tone="warning" title={t("usbImport.leftOutTitle")} message={left.map(([file, why]) => `${nameOf(file)}: ${t(`usbImport.leftOut.${why}`)}`).join("\n")} />
      )}

      <View style={styles.block}>
        {result && <Button label={t("usbImport.start")} onPress={onClose} fullWidth />}
        {error && <Button label={t("usbImport.retry")} icon="refresh" onPress={run} fullWidth />}
        {error && <Button label={t("usbImport.later")} variant="tertiary" onPress={() => void putOffUsb(note).finally(onClose)} fullWidth />}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: "center", padding: space[6], gap: space[3], width: "100%", maxWidth: 560, alignSelf: "center" },
  block: { gap: space[2], marginTop: space[3] },
});
