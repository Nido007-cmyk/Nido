/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Ideas para preguntar: las seis a la vista, y tocar una la deja escrita.
 *
 * Antes salían de una en una, con «Anterior», «Usar esta sugerencia»,
 * «Siguiente», «Descartar» en rojo y una casilla: cinco botones para leer seis
 * frases. Los ejemplos son contenido propio de NIDO (i18n) y sus respuestas
 * están probadas en chatComposition.test.ts.
 */
import React, { useState } from "react";
import { ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { setHidePromptIdeas } from "../models/settings";
import type { IconName } from "./components/icons/NidoIcon";
import { Checkbox } from "./kit/Checkbox";
import { ListRow } from "./kit/ListRow";
import { Sheet } from "./kit/Sheet";

export interface PromptIdea {
  category: string;
  prompt: string;
}

/** Un icono por idea, en su orden. */
const ICONS: readonly IconName[] = ["memory", "models", "knowledge", "clock", "flame", "security"];

interface Props {
  onUsePrompt: (prompt: string) => void;
  onDismiss: () => void;
}

export function PromptIdeas({ onUsePrompt, onDismiss }: Props) {
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const ideas = t("promptIdeasCarousel.items", { returnObjects: true }) as PromptIdea[];
  const [hide, setHide] = useState(false);
  // La casilla vale igual si se cierra que si se usa una idea.
  const remember = () => {
    if (hide) setHidePromptIdeas(true).catch((e: unknown) => console.warn("[ideas] hide:", e instanceof Error ? e.message : e));
  };
  return (
    <Sheet
      visible
      title={t("promptIdeasCarousel.title")}
      onDismiss={() => {
        remember();
        onDismiss();
      }}
      testID="prompt-ideas"
    >
      <ScrollView style={{ maxHeight: Math.round(height * 0.6) }} contentContainerStyle={styles.list}>
        {ideas.map((idea, i) => (
          <ListRow
            key={idea.category}
            icon={ICONS[i] ?? "ideas"}
            title={idea.category}
            subtitle={idea.prompt}
            divider={i < ideas.length - 1}
            onPress={() => {
              impact(ImpactFeedbackStyle.Medium);
              remember();
              onUsePrompt(idea.prompt);
            }}
          />
        ))}
      </ScrollView>
      <Checkbox checked={hide} onChange={setHide} label={t("promptIdeasCarousel.dontShowAgain")} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  // El renglón ya trae su margen; la hoja, el suyo.
  list: { marginHorizontal: -8 },
});
