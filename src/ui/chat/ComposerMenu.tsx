/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * El «+» de la caja de escribir: una foto, explicar un papel, investigar a fondo y el tono.
 *
 * Antes eran tres pastillas y un botón fijos, y en un teléfono ocupaban dos
 * filas encima del texto. Lo que se enciende se sigue viendo en la caja.
 */
import React, { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { NidoIcon } from "../components/icons/NidoIcon";
import { Pressable } from "../components/Pressable";
import type { ChatScreenStyles } from "../ChatScreen.styles";
import { ListRow } from "../kit/ListRow";
import { Sheet } from "../kit/Sheet";
import { useKit } from "../kit/theme";

interface Props {
  busy: boolean;
  canPhoto: boolean;
  tone: string;
  research: boolean;
  onPhoto: () => void;
  onPaper: () => void;
  onResearch: () => void;
  onTone: () => void;
  styles: ChatScreenStyles;
}

export function ComposerMenu({ busy, canPhoto, tone, research, onPhoto, onPaper, onResearch, onTone, styles }: Props) {
  const kit = useKit();
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("chatScreen.more.title")}
        accessibilityState={{ expanded: open, disabled: busy }}
        onPress={() => setOpen(true)}
        disabled={busy}
        hitSlop={8}
        style={[styles.photoBtn, busy && { opacity: 0.4 }]}
        testID="composer-more"
      >
        <NidoIcon name="add" size={20} color={kit.c.accentText} />
      </Pressable>
      <Sheet visible={open} title={t("chatScreen.more.title")} onDismiss={close} testID="composer-menu">
        <View>
          <ListRow
            icon="photo"
            title={t("chatScreen.more.photo")}
            subtitle={t("chatScreen.more.photoHint")}
            disabled={!canPhoto}
            onPress={() => {
              close();
              onPhoto();
            }}
            testID="chat-add-photo"
          />
          <ListRow
            icon="summary"
            title={t("chatScreen.more.paper")}
            subtitle={t("chatScreen.more.paperHint")}
            onPress={() => {
              close();
              onPaper();
            }}
            testID="composer-paper"
          />
          <ListRow icon="deep-research" title={t("chatScreen.more.research")} subtitle={t("chatScreen.more.researchHint")} toggle={{ value: research, onValueChange: onResearch }} testID="composer-research" />
          <ListRow icon="chat" title={t("chatScreen.more.tone")} value={tone} onPress={onTone} divider={false} testID="composer-tone" />
        </View>
      </Sheet>
    </>
  );
}
