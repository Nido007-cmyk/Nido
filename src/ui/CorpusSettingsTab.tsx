/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useState, useMemo } from "react";
import { View, Text, StyleSheet, FlatList } from "react-native";
import { Pressable } from "./components/Pressable";
import { useTranslation } from "react-i18next";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import { CatalogModel } from "../models/manifest";
import { CatalogItemCard, CatalogRowState } from "./CatalogItemCard";
import { PersonalDocumentsManager } from "./PersonalDocumentsManager";
import { ImportedPacksSection } from "./ImportedPacksSection";
import { MultilingualSearchCard } from "./MultilingualSearchCard";
import { activeEmbeddingModel, embeddingIdForPack } from "../rag/embeddingSwitch";
import { BUNDLED_PACK_BASE_IDS } from "../models/firstRunPacks";
import { fontFamilies } from "./theme/typography";
import type { Typography } from "./theme/typography";
import { scaledFont } from "./theme/scaledFont";

interface Props {
  corpusItems: CatalogModel[];
  getRow: (item: CatalogModel) => CatalogRowState;
  download: (item: CatalogModel) => void;
  remove: (item: CatalogModel) => void;
  /**
   * 0.1.86: abre el lector de guías (la capa de App, sobre el chat).
   * La pasa el sitio de Ajustes (y el asistente la suya en App):
   * es la ÚNICA entrada del lector de esa superficie. La pestaña
   * Biblioteca no la pasa: la suya es la banda final de
   * LibraryScreen (0.1.88), y esta sección llega allí con
   * libraryEntryInside en falso para no repetir la apertura.
   * Hasta la 0.1.87 la prop viajaba también a la Biblioteca y la
   * pantalla enseñaba tres botones iguales; la foto del dueño las
   * contó y mandó dejar una sola, abajo.
   */
  onOpenLibrary?: () => void;
}

/**
 * Knowledge Base settings content: the app's downloadable corpus packs
 * (unchanged, lifted out of ModelSetupScreen for readability) plus
 * PersonalDocumentsManager (also reachable on its own from the drawer as
 * KnowledgeBaseScreen — same component, not duplicated).
 */
export function CorpusSettingsTab({ corpusItems, getRow, download, remove, onOpenLibrary }: Props) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(typography), [typography]);
  const kc = kitColors(colors.id);
  const { t } = useTranslation();
  // Packs with per-model vectors (Wikipedia Vital): offer the variant for the
  // search model in use; an installed variant for the other model stays
  // listed (keyword search only) so it can be removed.
  const [embeddingId, setEmbeddingId] = useState<string | null>(null);
  const refreshEmbedding = useCallback(() => {
    activeEmbeddingModel()
      .then((m) => setEmbeddingId(m.id))
      .catch(() => {});
  }, []);
  useEffect(refreshEmbedding, [refreshEmbedding]);
  const otherModel = (item: CatalogModel) => {
    const forModel = embeddingIdForPack(item.id);
    return forModel !== null && embeddingId !== null && forModel !== embeddingId;
  };
  // Los paquetes que trae la app se instalan solos, uno por buscador: tras cambiar
  // de idioma salían los dos, con el mismo nombre (tablet emulada). El que no se
  // usa ocupa 1 MB y no hay nada que decidir. Los descargados sí se enseñan, para
  // poder borrarlos: el de Wikipedia pesa 156.
  const base = (item: CatalogModel) => item.id.replace(/-e5$/, "");
  const usable = new Set(corpusItems.filter((item) => !otherModel(item) && getRow(item).present).map(base));
  const spare = (item: CatalogModel) => usable.has(base(item)) && (BUNDLED_PACK_BASE_IDS as readonly string[]).includes(base(item));
  const visible = corpusItems.filter((item) => !otherModel(item) || (getRow(item).present && !spare(item)));
  return (
    <View style={{ gap: 4 }}>
      <MultilingualSearchCard onChanged={refreshEmbedding} />
      <Text style={[styles.sectionHeading, { color: colors.text.dim }]}>{t("corpusSettingsTab.downloadablePacks")}</Text>
      <FlatList
        data={visible}
        keyExtractor={(m) => m.id}
        scrollEnabled={false}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <View>
            <CatalogItemCard
              item={item}
              row={getRow(item)}
              isActive={getRow(item).present}
              onDownload={download}
              onUse={() => {}}
              onRemove={remove}
            />
            {otherModel(item) && (
              <Text style={[styles.note, { color: colors.text.secondary }]}>{t("multilingual.packOtherModel")}</Text>
            )}
          </View>
        )}
      />

      {/* 0.1.86: la entrada al lector de guías en uso normal. Hasta
          aquí el lector solo se abría desde la franja del asistente
          de primera vez; con la app ya configurada no había gesto que
          lo abriera. El botón usa la clave ya traducida y solo existe
          cuando el sitio pasa onOpenLibrary (Ajustes): el lector es la
          capa de App, no una segunda copia dentro de esta pestaña. */}
      {onOpenLibrary && (
        <Pressable
          onPress={onOpenLibrary}
          accessibilityRole="button"
          accessibilityLabel={t("guideLibrary.open")}
          style={styles.libraryBtn}
        >
          <Text style={[styles.libraryBtnText, { color: kc.accentText }]}>{t("guideLibrary.open")}</Text>
        </Pressable>
      )}

      {/* Pieza A: the signed-pack door — its own surface, apart from "Tus
          documentos" (a different promise: documents are the user's own
          notes; packs enter only with our signature). */}
      <ImportedPacksSection />

      <Text style={[styles.sectionHeading, { color: colors.text.dim }]}>{t("corpusSettingsTab.yourDocuments")}</Text>
      <PersonalDocumentsManager />
    </View>
  );
}

const getStyles = (typography: Typography) =>
  StyleSheet.create({
  sectionHeading: {
    fontFamily: fontFamilies.sans,
    fontSize: scaledFont(typography, 12),
    fontWeight: "700",
    // 0.1.118 (UI nueva): minúscula de frase, nada en MAYÚSCULAS.
    letterSpacing: 0.2,
    marginHorizontal: 16,
    marginTop: 12,
  },
  list: { padding: 12, gap: 10 },
  note: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 12), marginTop: 4, marginHorizontal: 4 },
  libraryBtn: { marginHorizontal: 16, marginTop: 12, minHeight: 48, justifyContent: "center" },
  libraryBtnText: { fontFamily: fontFamilies.sans, fontSize: scaledFont(typography, 15), fontWeight: "600" },
});
