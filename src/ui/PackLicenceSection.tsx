/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * «Licencia y fuentes» de un paquete instalado: lo que el paquete dice de
 * sí mismo (su tabla meta), dentro de la propia pantalla. Se lee al
 * abrirlo, no antes, y no abre nada fuera de la app: el enlace de la
 * licencia es texto para copiar.
 */
import React, { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Pressable } from "./components/Pressable";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { fontFamilies } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";
import { displayLang, formatShortDate } from "../utils/safeFormat";
import { readPackLicence } from "../rag/packs";
import type { PackLicence } from "../rag/packLicence";

type State = { kind: "closed" } | { kind: "loading" } | { kind: "shown"; licence: PackLicence | null } | { kind: "failed" };

export function PackLicenceSection({ packId }: { packId: string }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const kc = kitColors(colors.id);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const [state, setState] = useState<State>({ kind: "closed" });

  const toggle = useCallback(() => {
    if (state.kind !== "closed") {
      setState({ kind: "closed" });
      return;
    }
    setState({ kind: "loading" });
    readPackLicence(packId)
      .then((licence) => setState({ kind: "shown", licence }))
      // Un fallo al leer el paquete se dice como fallo, no como «no trae datos».
      .catch(() => setState({ kind: "failed" }));
  }, [packId, state.kind]);

  const open = state.kind !== "closed";
  const licence = state.kind === "shown" ? state.licence : null;
  const day = licence?.builtDay ? formatShortDate(new Date(`${licence.builtDay}T12:00:00Z`), lang) : null;

  return (
    <View style={styles.wrap}>
      <Pressable
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={t(open ? "packLicence.close" : "packLicence.open")}
        testID={`pack-licence-${packId}`}
        style={styles.btn}
      >
        <Text style={[styles.btnText, { color: kc.accentText }]}>{t(open ? "packLicence.close" : "packLicence.open")}</Text>
      </Pressable>
      {state.kind === "failed" && (
        <View style={styles.box}>
          <Text style={styles.body}>{t("packLicence.failed")}</Text>
        </View>
      )}
      {state.kind === "shown" && (
        <View style={styles.box}>
          {licence === null ? (
            <Text style={styles.body}>{t("packLicence.none")}</Text>
          ) : (
            <>
              {licence.license && <Row label={t("packLicence.license")} value={licence.license} styles={styles} />}
              {licence.licenseUrl && <Row label={t("packLicence.licenseUrl")} value={licence.licenseUrl} styles={styles} />}
              {licence.attribution && <Row label={t("packLicence.attribution")} value={licence.attribution} styles={styles} />}
              {licence.source && <Row label={t("packLicence.source")} value={licence.source} styles={styles} />}
              {day && <Row label={t("packLicence.built")} value={day} styles={styles} />}
            </>
          )}
        </View>
      )}
    </View>
  );
}

function Row({ label, value, styles }: { label: string; value: string; styles: ReturnType<typeof getStyles> }) {
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.body} selectable>{value}</Text>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) =>
  StyleSheet.create({
    wrap: { marginTop: 4, marginHorizontal: 4 },
    btn: { minHeight: 48, justifyContent: "center" },
    btnText: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 14), fontWeight: "600" },
    box: { borderWidth: 1, borderColor: colors.border.default, backgroundColor: colors.bg.surface, borderRadius: 12, padding: 12, gap: 10 },
    row: { gap: 2 },
    label: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 12), fontWeight: "700", color: colors.text.secondary },
    body: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 14), color: colors.text.primary },
  });
