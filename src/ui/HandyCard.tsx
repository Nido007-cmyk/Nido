/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * NIDO a mano: poner el widget y elegir a NIDO como asistente del teléfono.
 *
 * Lo que Android no deja saber no se inventa: si no dice quién es el asistente,
 * la fila no enseña ningún estado; si la pantalla de inicio no acepta widgets
 * ofrecidos, se explica cómo ponerlo a mano.
 */
import React, { useCallback, useEffect, useState } from "react";
import { AppState, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { canPinWidget, chooseAssistant, isPhoneAssistant, pinWidget } from "../services/launchActions";
import { Banner } from "./kit/Banner";
import { ListRow } from "./kit/ListRow";
import { space, useKit } from "./kit/theme";

export function HandyCard() {
  const kit = useKit();
  const { t } = useTranslation();
  const [assistant, setAssistant] = useState<boolean | null>(null);
  const [offersWidget, setOffersWidget] = useState(false);
  const [trouble, setTrouble] = useState<"assistant" | "widget" | null>(null);

  const refresh = useCallback(() => {
    setAssistant(isPhoneAssistant());
    setOffersWidget(canPinWidget());
  }, []);
  useEffect(() => {
    refresh();
    // Al volver de la pantalla de Android se vuelve a mirar.
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  const go = (what: "assistant" | "widget", open: () => Promise<void>) => () => {
    setTrouble(null);
    open().catch((e: unknown) => {
      console.warn(`[a mano] ${what}: ${e instanceof Error ? e.message : String(e)}`);
      setTrouble(what);
    });
  };

  return (
    <View style={styles.box}>
      <ListRow
        icon="add"
        title={t("handy.widget.title")}
        subtitle={t(offersWidget ? "handy.widget.hint" : "handy.widget.byHand")}
        onPress={offersWidget ? go("widget", () => pinWidget()) : undefined}
        testID="handy-widget"
      />
      <ListRow
        icon="voice"
        title={t("handy.assistant.title")}
        subtitle={t(assistant ? "handy.assistant.on" : "handy.assistant.hint")}
        value={assistant ? t("handy.assistant.yes") : undefined}
        onPress={go("assistant", () => chooseAssistant())}
        divider={false}
        testID="handy-assistant"
      />
      <View style={styles.notes}>
        {trouble ? <Banner tone="warning" message={t(trouble === "widget" ? "handy.widget.byHand" : "handy.assistant.failed")} testID="handy-trouble" /> : null}
        <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("handy.other")}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ box: { gap: space[2] }, notes: { gap: space[2], paddingHorizontal: space[4], paddingBottom: space[3] } });
