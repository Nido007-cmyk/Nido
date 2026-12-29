/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La ficha de la persona, para quien la esté ayudando. En Emergencia sale
 * también con NIDO bloqueado, y solo con lo que ella dejó a la vista.
 */
import React, { useEffect, useState } from "react";
import { Linking, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { OpenCard } from "../../family/family";
import { loadOpenCard } from "../../family/familyStore";
import { openAndExpectReturn } from "../../utils/systemDialogs";
import { NidoIcon } from "../components/icons/NidoIcon";
import { Banner } from "../kit/Banner";
import { Button } from "../kit/Button";
import { Card } from "../kit/Card";
import { space, useKit } from "../kit/theme";

export function MyCardView({ card, testID }: { card: OpenCard; testID?: string }) {
  const kit = useKit();
  const { t } = useTranslation();
  const [failed, setFailed] = useState<string | null>(null);
  const call = (phone: string) => {
    setFailed(null);
    openAndExpectReturn(() => Linking.openURL(`tel:${phone.replace(/[^\d+]/g, "")}`)).catch(() => setFailed(phone));
  };
  return (
    <Card testID={testID} style={styles.card}>
      <View style={styles.head}>
        <NidoIcon name="heart-pulse" size={22} />
        <Text accessibilityRole="header" style={[kit.text("title"), styles.flex, { color: kit.c.textPrimary }]}>
          {t("family.card.shown")}
        </Text>
      </View>
      {card.fields.map((f) => (
        <View key={f.field} accessible>
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t(`family.card.fields.${f.field}`)}</Text>
          <Text style={[kit.text("body"), { color: kit.c.textPrimary }]}>{f.text}</Text>
        </View>
      ))}
      {card.contacts.map((c, i) => (
        <View key={i} style={styles.contact}>
          <View style={styles.flex} accessible>
            <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("family.card.callMine")}</Text>
            <Text style={[kit.text("body"), { color: kit.c.textPrimary }]}>{[c.name, c.phone].filter(Boolean).join(" · ")}</Text>
          </View>
          {c.phone ? <Button label={t("emergency.call")} icon="phone" variant="secondary" accessibilityHint={c.name} onPress={() => call(c.phone)} testID={`my-card-call-${i}`} /> : null}
        </View>
      ))}
      {failed ? <Banner tone="warning" message={t("emergency.callFailed", { number: failed })} /> : null}
    </Card>
  );
}

/** La parte abierta, leída del teléfono. Si no hay, no se pinta nada. */
export function MyOpenCard() {
  const [card, setCard] = useState<OpenCard | null>(null);
  useEffect(() => {
    let live = true;
    void loadOpenCard().then((c) => {
      if (live) setCard(c);
    });
    return () => {
      live = false;
    };
  }, []);
  return card ? <MyCardView card={card} testID="emergency-my-card" /> : null;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: { gap: space[2] },
  head: { flexDirection: "row", alignItems: "center", gap: space[2] },
  contact: { flexDirection: "row", alignItems: "center", gap: space[3] },
});
