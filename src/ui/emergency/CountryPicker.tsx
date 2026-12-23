/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * La lista de países de Emergencia. Arriba, el elegido y el de este teléfono:
 * son casi 70 y con prisa nadie baja hasta la «V». Buscar no mira acentos.
 */
import React, { useMemo, useState } from "react";
import { FlatList, Modal, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { deviceRegion } from "../../models/settings";
import { Pressable } from "../components/Pressable";
import { NidoIcon } from "../components/icons/NidoIcon";
import { IconButton } from "../kit/IconButton";
import { TextField } from "../kit/TextField";
import { radius, scrim, space, useKit } from "../kit/theme";
import { matchesSearch } from "../navigation/search";
import { READING_MAX_DP } from "../theme/layout";
import { useKeyboardHeight } from "../useKeyboardHeight";

export interface CountryOption {
  code: string;
  name: string;
  label: string;
}

export function orderCountries(countries: readonly CountryOption[], query: string, selected: string | null, here: string | null): CountryOption[] {
  const found = countries.filter((c) => matchesSearch(query, c.label, c.name));
  if (query.trim() !== "") return found;
  const first = [selected, here].flatMap((code) => found.filter((c) => c.code === code));
  return [...new Set([...first, ...found])];
}

export function CountryPicker({ visible, countries, selected, onChoose, onClose }: {
  visible: boolean;
  countries: readonly CountryOption[];
  selected: string | null;
  onChoose: (code: string) => void;
  onClose: () => void;
}) {
  const kit = useKit();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const [query, setQuery] = useState("");
  const here = deviceRegion();
  const shown = useMemo(() => orderCountries(countries, query, selected, here), [countries, query, selected, here]);
  const leave = (then: () => void) => () => {
    setQuery("");
    then();
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={leave(onClose)}>
      <View style={[styles.backdrop, { backgroundColor: scrim(kit.dark), paddingBottom: keyboard }]}>
        <View style={[styles.sheet, { backgroundColor: kit.c.bgSurface, paddingBottom: keyboard > 0 ? space[2] : space[3] + insets.bottom }]}>
          <View style={styles.head}>
            <Text accessibilityRole="header" style={[kit.text("title"), styles.fill, { color: kit.c.textPrimary }]}>{t("emergency.chooseCountry")}</Text>
            <IconButton icon="close" accessibilityLabel={t("emergency.close")} onPress={leave(onClose)} />
          </View>
          <View style={styles.search}>
            <TextField variant="search" label={t("emergency.searchCountry")} value={query} onChangeText={setQuery} autoCorrect={false} />
          </View>
          <FlatList
            data={shown}
            keyExtractor={(c) => c.code}
            keyboardShouldPersistTaps="handled"
            ListEmptyComponent={<Text style={[kit.text("body"), styles.empty, { color: kit.c.textSecondary }]}>{t("emergency.noCountry")}</Text>}
            renderItem={({ item }) => (
              <Pressable
                onPress={leave(() => onChoose(item.code))}
                style={[styles.row, { borderTopColor: kit.c.divider }]}
                accessibilityRole="radio"
                accessibilityState={{ checked: item.code === selected }}
              >
                <View style={styles.fill}>
                  <Text style={[kit.text("bodyLg"), { color: kit.c.textPrimary }]}>{item.label}</Text>
                  {item.code === here ? <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("emergency.phoneCountry")}</Text> : null}
                </View>
                {item.code === selected ? <NidoIcon name="check" size={18} color={kit.c.accent} /> : null}
              </Pressable>
            )}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end" },
  // Tablet: la hoja se centra en la columna de lectura (theme/layout.ts).
  sheet: { flexShrink: 1, maxHeight: "85%", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, width: "100%", maxWidth: READING_MAX_DP, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", paddingLeft: space[4], paddingRight: space[2], paddingTop: space[3] },
  search: { paddingHorizontal: space[4], paddingBottom: space[3] },
  fill: { flex: 1 },
  row: { minHeight: 56, paddingHorizontal: space[4], paddingVertical: space[2], flexDirection: "row", alignItems: "center", gap: space[3], borderTopWidth: StyleSheet.hairlineWidth },
  empty: { padding: space[4] },
});
