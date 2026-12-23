/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Un grupo de Ajustes: su rótulo y, debajo, sus secciones en una sola tarjeta
 * con renglones. Antes cada sección era una tarjeta suelta, y quince tarjetas
 * iguales no dejaban ver qué iba con qué. Al buscar va sin rótulo.
 */
import React, { createContext } from "react";
import { StyleSheet, Text, View } from "react-native";
import { radius, space, useKit } from "./kit/theme";

/** Dentro de un grupo, una sección no lleva tarjeta propia. */
export const InSettingsGroup = createContext(false);

export function SettingsGroup({ heading, children }: { heading: string | null; children: React.ReactNode }) {
  const kit = useKit();
  // toArray quita lo que el buscador dejó en false.
  const sections = React.Children.toArray(children);
  if (sections.length === 0) return null;
  return (
    <View style={styles.group}>
      {heading ? (
        <Text accessibilityRole="header" style={[kit.text("label"), styles.heading, { color: kit.c.textSecondary }]}>
          {heading}
        </Text>
      ) : null}
      <View style={[styles.card, { backgroundColor: kit.c.cardBg, borderColor: kit.c.cardBorder }]}>
        <InSettingsGroup.Provider value={true}>
          {sections.map((section, i) => (
            <View key={(section as React.ReactElement).key ?? i} style={i > 0 ? { borderTopWidth: 1, borderTopColor: kit.c.divider } : null}>
              {section}
            </View>
          ))}
        </InSettingsGroup.Provider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { marginTop: space[5], marginHorizontal: space[4], gap: space[2] },
  heading: { marginHorizontal: space[1] },
  card: { borderRadius: radius.lg, borderWidth: 1, overflow: "hidden" },
});
