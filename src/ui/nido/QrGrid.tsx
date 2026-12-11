/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * QR del enlace de NIDO, dibujado con Views (antes dentro de NidoScreen).
 */

import React, { useMemo } from "react";
import { View } from "react-native";
import QRCode from "qrcode";
import { useTheme } from "../theme";
import { getStyles } from "../NidoScreen.styles";

/** QR dibujado con Views (qrcode es JS puro: sin dependencias nativas). */
export function QrGrid({ text, size = 216 }: { text: string; size?: number }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const modules = useMemo(() => {
    try {
      const qr = QRCode.create(text, { errorCorrectionLevel: "M" });
      const n = qr.modules.size as number;
      const data = qr.modules.data as Uint8Array | number[];
      return { n, data };
    } catch {
      return null;
    }
  }, [text]);
  if (!modules) return null;
  const cell = size / modules.n;
  const rows: React.ReactNode[] = [];
  for (let r = 0; r < modules.n; r++) {
    const cells: React.ReactNode[] = [];
    for (let c = 0; c < modules.n; c++) {
      const dark = modules.data[r * modules.n + c] === 1;
      cells.push(
        <View
          key={c}
          style={{ width: cell, height: cell, backgroundColor: dark ? "#111" : "#fff" }}
        />,
      );
    }
    rows.push(
      <View key={r} style={{ flexDirection: "row" }}>
        {cells}
      </View>,
    );
  }
  return (
    <View style={[styles.qrBox, { width: size + 24, height: size + 24 }]}>
      <View style={{ width: size, height: size }}>{rows}</View>
    </View>
  );
}
