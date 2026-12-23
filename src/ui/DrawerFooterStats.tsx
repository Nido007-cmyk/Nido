/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useEffect, useMemo, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import { type DisplayLang, displayLang, formatDecimal, formatGiB } from "../utils/safeFormat";
import { useTranslation } from "react-i18next";
import * as FileSystem from "expo-file-system/legacy";
import { getMemoryInfo, getDeviceTotalRamBytes, getStorageInfo } from "ram-monitor";
import { getLastQueryStats, subscribeQueryStats } from "../services/telemetry";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { radii } from "./theme/spacing";
import { fontFamilies } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { SPARE } from "./kit/theme";

function formatGB(bytes: number, lang: DisplayLang): string {
  return formatGiB(bytes, lang, 1);
}

function MiniBar({
  fraction,
  over,
  color,
}: {
  fraction: number;
  over: boolean;
  color: string;
}) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);

  return (
    <View style={styles.track}>
      <View
        style={[
          styles.fill,
          { width: `${Math.min(fraction, 1) * 100}%`, backgroundColor: color },
          over && styles.fillOver,
        ]}
      />
    </View>
  );
}

/** `visible`: el menú vive montado aunque esté cerrado; cerrado no se mide nada. */
export function DrawerFooterStats({ visible = true }: { visible?: boolean }) {
  const { colors, typography } = useTheme();
  const kc = kitColors(colors.id);
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);

  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  // Telemetría honesta (auditoría 0.1.106, orden del dueño «esos datos
  // se miden realmente»): cada cifra es la medición de lo que su
  // etiqueta afirma, leída de la fuente del sistema.
  // - RAM: RSS real del proceso (módulo nativo) sobre la RAM TOTAL
  //   real del aparato (ActivityManager.totalMem vía ram-monitor).
  //   Antes el denominador era RAM_BUDGET_BYTES (12 GB), el tope de
  //   la auditoría bounty: medía el proceso contra un presupuesto,
  //   no contra el aparato.
  // - DISCO: el disco real del aparato, con el tamaño y lo libre que dice
  //   Android en Ajustes (getStorageInfo). Antes numeraba solo los archivos
  //   del catálogo de NIDO contra el tope de 50 GB. La fila no enseña
  //   cifra hasta que la primera medición real llega.
  // - tok/s: solo la última tasa con generación real; un turno sin
  //   generación (guía literal, texto seguro) registra 0 y no debe
  //   fabricar un «0,0 tok/s» ni borrar la última tasa verdadera.
  const [disk, setDisk] = useState<{ used: number; total: number } | null>(null);
  const [rssBytes, setRssBytes] = useState(0);
  const [totalRamBytes, setTotalRamBytes] = useState(0);
  const [tokPerSec, setTokPerSec] = useState<number | null>(() => {
    const last = getLastQueryStats()?.tokPerSec;
    return last != null && last > 0 ? last : null;
  });

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    async function poll() {
      try {
        const device = getStorageInfo();
        const [total, free] = device
          ? [device.totalBytes, device.freeBytes]
          : await Promise.all([FileSystem.getTotalDiskCapacityAsync(), FileSystem.getFreeDiskStorageAsync()]);
        if (!cancelled && total > 0) {
          setDisk({ used: Math.max(0, total - free), total });
        }
      } catch {
        // Sin lectura del sistema no se enseña cifra: la fila queda fuera.
      }
      try {
        if (!cancelled) {
          setRssBytes(getMemoryInfo().rssBytes);
          setTotalRamBytes(getDeviceTotalRamBytes());
        }
      } catch {
        // Native module not linked
      }
    }
    void poll();
    const id = setInterval(() => void poll(), 5000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [visible]);
  useEffect(
    () =>
      subscribeQueryStats((s) => {
        if (s.tokPerSec > 0) setTokPerSec(s.tokPerSec);
      }),
    [],
  );

  const ramFraction = totalRamBytes > 0 ? rssBytes / totalRamBytes : 0;
  const storageFraction = disk && disk.total > 0 ? disk.used / disk.total : 0;

  return (
    <View style={styles.container}>
      {/* 0.1.119 (foto del dueño, Tab A9+ con letra grande): con
          «RAM (NIDO)» la etiqueta, la barra y la cifra ya no cabían en
          una fila: la cifra se cortaba («3.3..») y la barra desaparecía.
          Ahora cada medida va en dos líneas: etiqueta y cifra arriba, la
          barra debajo a todo el ancho.
          0.1.151 (foto del dueño, 2026-12-16): aun así, con la letra del
          sistema grande «RAM (NIDO)» y la cifra no cabían juntas y la
          cifra se recortaba por los dos lados («.3 GiB / 3...»). La fila
          ahora envuelve: si no caben, la cifra baja ENTERA a la línea de
          abajo, alineada a la derecha, sin puntos suspensivos. */}
      <View style={styles.stat}>
        <View style={styles.row}>
          <Text style={styles.label} numberOfLines={1}>{t("drawerFooterStats.ram")}</Text>
          <Text style={styles.value} testID="drawer-ram-value">
            {totalRamBytes > 0
              ? `${formatGB(rssBytes, lang)} / ${formatGB(totalRamBytes, lang)}`
              : formatGB(rssBytes, lang)}
          </Text>
        </View>
        <MiniBar
          fraction={ramFraction}
          over={ramFraction > 1}
          color={kc.accentText}
        />
      </View>
      {disk != null && (
        <View style={styles.stat}>
          <View style={styles.row}>
            <Text style={styles.label} numberOfLines={1}>{t("drawerFooterStats.disk")}</Text>
            <Text style={styles.value} testID="drawer-disk-value">
              {`${formatGB(disk.used, lang)} / ${formatGB(disk.total, lang)}`}
            </Text>
          </View>
          <MiniBar
            fraction={storageFraction}
            over={storageFraction > 1}
            color={kc.accentGold}
          />
        </View>
      )}
      {tokPerSec != null && (
        <View style={styles.tokRow}>
          <View style={styles.tokDot} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <Text style={styles.tokLine}>
            {t("drawerFooterStats.lastQuery", { rate: formatDecimal(tokPerSec, lang, 1) })}
          </Text>
        </View>
      )}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
  container: {
    paddingTop: 10,
    paddingBottom: 16,
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border.subtle,
  },
  stat: { gap: 4 },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: 8 },
  label: {
    ...typography.ui.caption,
    color: colors.text.dim,
    // 0.1.106 (Defecto D): la etiqueta va ENTERA en su línea. El
    // ancho fijo de 28 px la partía en vertical, letra por letra
    // («R A M», «DI SC O»), junto a la barra: sin ancho, sin
    // encoger, y la barra y el valor ceden lo que haga falta.
    flexShrink: 0,
    fontWeight: "700",
    ...SPARE,
  },
  track: {
    alignSelf: "stretch",
    height: 5,
    borderRadius: radii.xs,
    backgroundColor: colors.bg.modalOverlay,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  fill: { height: "100%", borderRadius: radii.xs },
  fillOver: { backgroundColor: k.buttonDangerBg },
  value: {
    ...typography.ui.caption,
    color: colors.text.muted,
    fontVariant: ["tabular-nums"],
    // 0.1.119: la cifra ya no comparte fila con la barra. 0.1.151: no
    // encoge para hacerle sitio a la etiqueta (se recortaba); si no
    // cabe, la fila envuelve y la cifra pasa entera a su propia línea.
    flexShrink: 0,
    flexGrow: 1,
    maxWidth: "100%",
    textAlign: "right",
  },
  tokRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  tokDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: k.accentGold,
  },
  // Auditoría UI (2026-12-15): texto junto a un icono en fila; sin encogerse, al envolver se salía por la derecha.
  tokLine: {
    flexShrink: 1,
    ...typography.mono.xs,
    fontSize: scaledFont(typography, 12),
    color: k.accentText,
    fontWeight: "600",
    ...SPARE,
  },
});
};
