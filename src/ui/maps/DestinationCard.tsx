/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { cardinalOf } from "../../maps/heading";
import { arrowAngle, bearingDeg, kindsPresent, nearestPlaces, type Place } from "../../maps/places";
import type { GeoPoint } from "../../maps/routing";
import { isSearchable, orderHits, searchScored, type ScoredHit } from "../../maps/search";
import { useSource, type Source } from "../../maps/source";
import type { DisplayLang } from "../../utils/safeFormat";
import { Pressable } from "../components/Pressable";
import { PrivateTextInput } from "../components/PrivateTextInput";
import { kitColors } from "../kit/colors";
import { useTheme } from "../theme";
import { calmSpacing } from "../theme/calm";
import type { Colors } from "../theme/colors";
import type { Typography } from "../theme/typography";
import { MapPin } from "./MapPin";
import { Arrow, formatDistance, placeTitle } from "./PlacesPanel";
import { POI_SYMBOLS } from "./poiSymbols";

/**
 * «¿A dónde quieres ir?» (2026-12-21, el dueño: «no veo cómo navegar a algún
 * lugar en el mapa»). Los lugares cerca y su botón «Ir» estaban debajo del
 * mapa y de una leyenda de cuarenta filas. Ahora ir a un sitio empieza
 * arriba: se escribe, o se toca una clase y salen los más cercanos. MapFoot,
 * pegado al mapa, es la tercera forma: tocar el propio mapa.
 */

const RESULTS = 8;
/** Mientras se escribe no se busca cada letra. */
const TYPING_MS = 150;

function HeadingArrow({ bearing, heading, color }: { bearing: number; heading: Source<number | null>; color: string }) {
  return <Arrow angle={arrowAngle(bearing, useSource(heading))} size={28} color={color} />;
}

/** El dibujo de un lugar, de una calle o de un punto cualquiera del mapa. */
function PlaceIcon({ place, street }: { place: Place; street?: boolean }) {
  const symbol = POI_SYMBOLS[place.kind];
  if (symbol) return <Image source={symbol} style={staticStyles.icon} accessibilityIgnoresInvertColors />;
  if (street) {
    return (
      <View style={staticStyles.street}>
        <View style={staticStyles.streetLine} />
      </View>
    );
  }
  return (
    <View style={staticStyles.pin}>
      <MapPin height={30} />
    </View>
  );
}

export const DestinationCard = React.memo(function DestinationCard({
  places,
  hasIndex,
  here,
  mapCenter,
  heading,
  lang,
  searchPack,
  onTyping,
  onGo,
}: {
  /** Los lugares del pack abierto; vacío si no los trae. */
  places: readonly Place[];
  /** M-108: el pack trae calles o nombres que buscar (lo dice su metadata). */
  hasIndex: boolean;
  /** Tu posición, si está dentro de este mapa. */
  here: GeoPoint | null;
  /** El centro de lo que se ve: de ahí se mide si no hay posición. */
  mapCenter: () => GeoPoint | null;
  heading: Source<number | null>;
  lang: DisplayLang;
  /**
   * Las calles y lo que tiene nombre en el mapa: se busca en la base, no aquí.
   * MN-9: `onNamed` recibe antes lo que tiene nombre, sin esperar a las calles.
   */
  searchPack: (query: string, from: GeoPoint | null, limit: number, onNamed?: (hits: ScoredHit[]) => void) => Promise<ScoredHit[]>;
  /** Se ha tocado el campo: buen momento para ir cargando las calles. */
  onTyping?: () => void;
  onGo: (place: Place) => void;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<string | null>(null);
  const [center, setCenter] = useState<GeoPoint | null>(null);
  const [streets, setStreets] = useState<{ query: string; hits: ScoredHit[]; done: boolean }>({ query: "", hits: [], done: true });
  const from = here ?? center;
  const kinds = useMemo(() => kindsPresent(places), [places]);
  const searching = isSearchable(query);
  const kindLabel = useCallback((k: string) => t(`mapScreen.poi.${k}`), [t]);

  // M-102: puntuar depende de lo escrito, no de la posición: moverse solo reordena.
  const scoredPlaces = useMemo(() => searchScored(query, places, [], kindLabel), [query, places, kindLabel]);
  useEffect(() => {
    if (!hasIndex || !searching) return;
    let alive = true;
    const timer = setTimeout(() => {
      // MN-9: lo que tiene nombre se enseña en cuanto llega; las calles, después.
      const early = (hits: ScoredHit[]) => {
        if (alive) setStreets((s) => (s.query === query && s.done ? s : { query, hits, done: false }));
      };
      void searchPack(query, from, RESULTS, early)
        .catch((e: unknown) => {
          console.warn(`[maps] búsqueda: ${e instanceof Error ? e.message : String(e)}`);
          return null;
        })
        .then((hits) => {
          // Si la búsqueda entera falla, se queda lo que ya había llegado de ella.
          if (alive) setStreets((s) => ({ query, hits: hits ?? (s.query === query ? s.hits : []), done: true }));
        });
    }, TYPING_MS);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // La posición se lee al buscar; moverse no vuelve a buscar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, searching, hasIndex, searchPack]);
  const streetsPending = hasIndex && searching && (streets.query !== query || !streets.done);
  const rows = useMemo(() => {
    if (searching) {
      const hits = hasIndex && streets.query === query ? [...scoredPlaces, ...streets.hits] : scoredPlaces;
      return orderHits(hits, from, RESULTS).map((h) => ({ place: h as Place, street: h.source === "street", meters: h.distanceM }));
    }
    if (!kind || !from) return [];
    return nearestPlaces(places, from.lat, from.lon, { kind, limit: 6 }).map((p) => ({ place: p as Place, street: false, meters: p.distanceM }));
  }, [searching, scoredPlaces, streets, query, hasIndex, from, kind, places]);

  const measureFromMap = () => {
    if (!here) setCenter(mapCenter());
  };
  const go = (p: Place) => {
    setQuery("");
    setKind(null);
    onGo({ kind: p.kind, name: p.name, lat: p.lat, lon: p.lon });
  };

  return (
    <View style={styles.card} testID="map-search">
      <Text style={styles.title} accessibilityRole="header">{t("mapScreen.search.title")}</Text>
      <PrivateTextInput
        value={query}
        onChangeText={(text) => {
          measureFromMap();
          setQuery(text);
        }}
        onFocus={onTyping}
        maxLength={80}
        placeholder={t("mapScreen.search.placeholder")}
        placeholderTextColor={colors.text.secondary}
        accessibilityLabel={t("mapScreen.search.placeholder")}
        style={styles.input}
        returnKeyType="search"
        autoCorrect={false}
      />
      {kinds.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} keyboardShouldPersistTaps="handled">
          {kinds.map((k) => {
            const on = !searching && kind === k;
            const label = kindLabel(k);
            return (
              <Pressable
                key={k}
                onPress={() => {
                  measureFromMap();
                  setQuery("");
                  setKind(on ? null : k);
                }}
                style={[styles.chip, on && styles.chipOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={label}
              >
                <Image source={POI_SYMBOLS[k]} style={staticStyles.chipIcon} />
                {/* En una línea: a 1,5 px por punto, «Clinic or health center» se partía y perdía la última palabra. */}
                <Text style={[styles.chipText, on && styles.chipTextOn]} numberOfLines={1} ellipsizeMode="clip">{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
      {rows.map(({ place, street, meters }, i) => {
        const title = placeTitle(place, (k) => t(k));
        const what = street ? t("mapScreen.search.street") : kindLabel(place.kind);
        const bearing = from ? bearingDeg(from.lat, from.lon, place.lat, place.lon) : 0;
        const where =
          meters !== null && from
            ? t("mapScreen.places.where", { distance: formatDistance(meters, lang), cardinal: t(`mapScreen.cardinal.${cardinalOf(bearing)}`) })
            : "";
        const detail = [title === what ? "" : what, where].filter(Boolean).join(" · ");
        return (
          <Pressable
            key={`${place.kind}|${place.name}|${place.lat}|${place.lon}|${i}`}
            onPress={() => go(place)}
            style={styles.row}
            accessibilityRole="button"
            accessibilityLabel={`${t("mapScreen.places.go")}: ${[title, detail].filter(Boolean).join(", ")}`}
          >
            <PlaceIcon place={place} street={street} />
            <View style={styles.rowText}>
              <Text style={styles.name}>{title}</Text>
              {detail ? <Text style={styles.muted}>{detail}</Text> : null}
            </View>
            {here && where ? <HeadingArrow bearing={bearing} heading={heading} color={colors.text.secondary} /> : null}
            <View style={styles.go}>
              <Text style={styles.goText}>{t("mapScreen.places.go")}</Text>
            </View>
          </Pressable>
        );
      })}
      {rows.length > 0 && from ? (
        <Text style={styles.muted}>{t(here ? "mapScreen.places.straightLine" : "mapScreen.places.fromCenter")}</Text>
      ) : null}
      {searching && streetsPending && rows.length === 0 ? <Text style={styles.muted}>{t("mapScreen.search.loading")}</Text> : null}
      {searching && !streetsPending && rows.length === 0 ? (
        <Text style={styles.muted} accessibilityLiveRegion="polite">{t("mapScreen.search.none")}</Text>
      ) : null}
      {!searching && rows.length === 0 ? <Text style={styles.muted}>{t(kinds.length > 0 ? "mapScreen.search.hint" : "mapScreen.search.hintStreets")}</Text> : null}
    </View>
  );
});

/** Al pie del mapa, en su propia franja: qué hacer con él, o el punto tocado y su «Ir aquí». */
export function MapFoot({
  point,
  here,
  lang,
  onGo,
  onShare,
  onClear,
}: {
  point: Place | null;
  here: GeoPoint | null;
  lang: DisplayLang;
  onGo: (place: Place) => void;
  /** Mandárselo a un contacto, para encontrarse ahí. */
  onShare: (place: Place) => void;
  onClear: () => void;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  if (!point) {
    return (
      <View style={styles.foot} testID="map-foot">
        <PlaceIcon place={{ kind: "pin", name: "", lat: 0, lon: 0 }} />
        <Text style={[styles.muted, styles.rowText]}>{t("mapScreen.map.tapHint")}</Text>
      </View>
    );
  }
  const title = placeTitle(point, (k) => t(k));
  const near = here ? nearestPlaces([point], here.lat, here.lon, { limit: 1 })[0] : null;
  const detail = [
    point.name && POI_SYMBOLS[point.kind] ? t(`mapScreen.poi.${point.kind}`) : "",
    near
      ? t("mapScreen.places.where", { distance: formatDistance(near.distanceM, lang), cardinal: t(`mapScreen.cardinal.${cardinalOf(near.bearingDeg)}`) })
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={styles.footPoint} testID="map-foot">
      <View style={styles.footRow}>
        <PlaceIcon place={point} />
        <View style={styles.rowText} accessibilityLiveRegion="polite">
          <Text style={styles.name} numberOfLines={2}>{title}</Text>
          {detail ? <Text style={styles.muted}>{detail}</Text> : null}
        </View>
        <Pressable onPress={onClear} style={styles.clear} accessibilityRole="button" accessibilityLabel={t("mapScreen.map.clearPoint")}>
          <Text style={styles.clearText}>✕</Text>
        </Pressable>
      </View>
      <View style={styles.footRow}>
        <Pressable onPress={() => onGo(point)} style={styles.go} accessibilityRole="button" accessibilityLabel={`${t("mapScreen.map.goHere")}: ${title}`}>
          <Text style={styles.goText}>{t("mapScreen.map.goHere")}</Text>
        </Pressable>
        <Pressable onPress={() => onShare(point)} style={styles.go} accessibilityRole="button" accessibilityLabel={`${t("mapScreen.share.button")}: ${title}`}>
          <Text style={styles.goText}>{t("mapScreen.share.button")}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const staticStyles = StyleSheet.create({
  icon: { width: 32, height: 32 },
  chipIcon: { width: 22, height: 22 },
  pin: { width: 32, alignItems: "center" },
  street: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: "#F7E39C",
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  streetLine: { width: 4, height: 22, backgroundColor: "#FFFFFF", borderRadius: 2 },
});

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    card: {
      padding: calmSpacing.comfortable,
      borderRadius: 16,
      gap: calmSpacing.cozy,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    title: { ...typography.ui.title, color: colors.text.heading },
    muted: { ...typography.ui.caption, color: colors.text.secondary },
    input: {
      ...typography.ui.body,
      color: colors.text.primary,
      minHeight: 48,
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    chips: { gap: calmSpacing.tight },
    chip: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: calmSpacing.cozy,
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    chipOn: { backgroundColor: k.accentSoft, borderColor: k.accentText },
    chipText: { ...typography.ui.caption, color: colors.text.primary },
    chipTextOn: { color: k.accentText, fontWeight: "700" },
    row: {
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: calmSpacing.cozy,
      paddingTop: calmSpacing.cozy,
      borderTopWidth: 1,
      borderTopColor: colors.border.default,
    },
    rowText: { flex: 1, minWidth: 0 },
    name: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    go: {
      minHeight: 48,
      minWidth: 48,
      justifyContent: "center",
      alignItems: "center",
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      backgroundColor: k.accentSoft,
    },
    goText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    foot: {
      minHeight: 72,
      flexDirection: "row",
      alignItems: "center",
      gap: calmSpacing.cozy,
      paddingHorizontal: calmSpacing.cozy,
      paddingVertical: calmSpacing.tight,
      borderTopWidth: 1,
      borderTopColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    footPoint: {
      gap: calmSpacing.tight,
      paddingHorizontal: calmSpacing.cozy,
      paddingVertical: calmSpacing.tight,
      borderTopWidth: 1,
      borderTopColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    footRow: { flexDirection: "row", alignItems: "center", gap: calmSpacing.cozy },
    clear: { width: 48, height: 48, borderRadius: 24, alignItems: "center", justifyContent: "center" },
    clearText: { ...typography.ui.title, color: colors.text.secondary },
  });
};
