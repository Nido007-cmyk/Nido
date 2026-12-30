/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La fila de los complementos en el editor: descargarlos, ver cómo va y borrarlos.
 * El tamaño se ve antes de pulsar. Se descargan del catálogo firmado como los
 * demás paquetes (verificados por su huella) y se instalan aquí mismo.
 */
import React, { useEffect, useState, useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import * as FileSystem from "expo-file-system/legacy";
import { MODEL_CATALOG, type CatalogModel } from "../../models/manifest";
import { deleteDownloadedModel, downloadUntilSettled, getDownloadState, subscribeDownloads } from "../../services/downloadManager";
import { Button } from "../kit/Button";
import { space, useKit } from "../kit/theme";
import { installExtras, removeExtras, useExtras } from "./extras";

/** La entrada del catálogo. Sin ella (un catálogo sin complementos) no hay fila. */
export const EXTRAS_ASSET: CatalogModel | undefined = MODEL_CATALOG.find((m) => m.kind === "mascot" && m.id === "mascot-extras");

/** El tamaño, como lo lee una persona: «1,2 MB». */
export function sizeLabel(bytes: number, lang: string): string {
  return `${(bytes / 1e6).toLocaleString(lang, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;
}

export function ExtrasRow() {
  const kit = useKit();
  const { t, i18n } = useTranslation();
  const { ready } = useExtras();
  const asset = EXTRAS_ASSET;
  const state = useSyncExternalStore(subscribeDownloads, () => (asset ? getDownloadState(asset.id) : undefined));
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => setFailed(false), [ready]);
  if (!asset) return null;
  const size = sizeLabel(asset.sizeBytes, i18n.language);

  const download = async () => {
    setFailed(false);
    setBusy(true);
    const error = await downloadUntilSettled(asset);
    const done = error === null && (await installExtras(`${FileSystem.documentDirectory}${asset.filename}`)).ok;
    setBusy(false);
    setFailed(!done);
  };
  const remove = async () => {
    setBusy(true);
    await removeExtras();
    // Lo instalado ya está borrado; si el paquete descargado no se deja borrar, lo dice el registro y el borrado total lo quita.
    await deleteDownloadedModel(asset).catch((e: unknown) => console.warn("[mascota] no se pudo borrar el paquete descargado:", e instanceof Error ? e.message : e));
    setBusy(false);
  };

  const going = busy || state?.downloading === true;
  const percent = Math.round((state?.progress ?? 0) * 100);
  return (
    <View style={[styles.row, { borderTopColor: kit.c.divider }]} testID="mascot-extras">
      <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("mascot.extras.what")}</Text>
      {failed && <Text style={[kit.text("caption"), { color: kit.c.dangerText }]}>{t("mascot.extras.failed")}</Text>}
      {ready ? (
        <Button label={t("mascot.extras.remove", { size })} variant="tertiary" icon="delete" loading={busy} onPress={remove} testID="mascot-extras-remove" />
      ) : (
        <Button label={going ? t("mascot.extras.downloading", { percent }) : t("mascot.extras.download", { size })} variant="secondary" icon="download" loading={going} disabled={going} onPress={download} testID="mascot-extras-download" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space[2], marginTop: space[2], gap: space[1] },
});
