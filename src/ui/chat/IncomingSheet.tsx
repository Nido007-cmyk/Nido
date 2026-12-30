/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Lo que llega de otra app: fotos y PDF compartidos, o el texto que la persona
 * seleccionó. NIDO no adivina qué se quería: pregunta, con un toque por
 * respuesta. Nada se lee ni se envía hasta que se elige.
 */
import React from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import type { SharedFile } from "../../services/launchActions";
import { ListRow } from "../kit/ListRow";
import { Sheet } from "../kit/Sheet";
import { useKit } from "../kit/theme";

export type Incoming = { files: SharedFile[]; failed: number } | { text: string };

/** Lo que se puede hacer con el texto seleccionado. El orden es el de la hoja. */
export const SELECTION_CHOICES = ["explain", "summarize", "translate", "ask"] as const;
export type SelectionChoice = (typeof SELECTION_CHOICES)[number];

export type FilesChoice = "paper" | "photo" | "documents";

/** Lo que vale para estos ficheros. La pregunta sobre una foto es de una sola. */
export function filesChoices(files: readonly SharedFile[]): FilesChoice[] {
  if (files.length === 0) return [];
  return files.length === 1 && files[0].kind === "image" ? ["paper", "photo", "documents"] : ["paper", "documents"];
}

interface Props {
  incoming: Incoming | null;
  onFiles: (choice: FilesChoice, files: SharedFile[]) => void;
  onText: (choice: SelectionChoice, text: string) => void;
  onDismiss: () => void;
}

const FILE_ICON = { paper: "summary", photo: "photo", documents: "knowledge" } as const;
const TEXT_ICON = { explain: "ideas", summarize: "summary", translate: "language", ask: "chat" } as const;

export function IncomingSheet({ incoming, onFiles, onText, onDismiss }: Props) {
  const kit = useKit();
  const { t } = useTranslation();
  const files = incoming && "files" in incoming ? incoming : null;
  const text = incoming && "text" in incoming ? incoming.text : null;
  const choices = files ? filesChoices(files.files) : [];
  return (
    <Sheet visible={incoming !== null} title={t(files ? "incoming.filesTitle" : "incoming.textTitle")} onDismiss={onDismiss} testID="incoming-sheet">
      {files ? (
        <>
          <Text style={[kit.text("body"), { color: kit.c.textSecondary }]} numberOfLines={2}>
            {files.files.length === 1 ? files.files[0].name || t("incoming.oneFile") : t("incoming.manyFiles", { n: files.files.length })}
          </Text>
          {files.failed > 0 ? <Text style={[kit.text("caption"), { color: kit.c.dangerText }]}>{t("incoming.someFailed", { n: files.failed })}</Text> : null}
          <View>
            {choices.map((c, i) => (
              <ListRow key={c} icon={FILE_ICON[c]} title={t(`incoming.files.${c}.title`)} subtitle={t(`incoming.files.${c}.hint`)} divider={i < choices.length - 1} onPress={() => onFiles(c, files.files)} testID={`incoming-${c}`} />
            ))}
          </View>
        </>
      ) : null}
      {text !== null ? (
        <>
          <Text style={[kit.text("body"), { color: kit.c.textSecondary }]} numberOfLines={3} testID="incoming-text">
            {text}
          </Text>
          <View>
            {SELECTION_CHOICES.map((c, i) => (
              <ListRow key={c} icon={TEXT_ICON[c]} title={t(`incoming.text.${c}.title`)} divider={i < SELECTION_CHOICES.length - 1} onPress={() => onText(c, text)} testID={`incoming-${c}`} />
            ))}
          </View>
          <Text style={[kit.text("caption"), { color: kit.c.textSecondary }]}>{t("incoming.textNote")}</Text>
        </>
      ) : null}
    </Sheet>
  );
}
