/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useMemo, useState } from "react";
import { Image, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { PrivateTextInput } from "../components/PrivateTextInput";
import { useTranslation } from "react-i18next";
import { Pressable } from "../components/Pressable";
import { useTheme } from "../theme";
import type { Colors } from "../theme/colors";
import type { Typography } from "../theme/typography";
import { kitColors } from "../kit/colors";
import { calmSpacing } from "../theme/calm";
import { cardinalOf } from "../../maps/heading";
import { arrowAngle, kindsPresent, legendFor, nearestPlaces, type Place, type PlaceNear } from "../../maps/places";
import { formatDecimal, type DisplayLang } from "../../utils/safeFormat";
import { POI_SYMBOLS, POI_SYMBOLS_V2 } from "./poiSymbols";
import {
  SampleAccuracy,
  SampleArea,
  SampleBuildings,
  SampleHighwayNumber,
  SampleLocal,
  SampleMotorway,
  SampleNorth,
  SampleOneWay,
  SampleOtherAreas,
  SamplePedestrianPath,
  SampleRoad,
  SampleRoute,
  SampleWater,
  SampleYou,
} from "./LegendSamples";
import type { RouteStep } from "../../maps/routing";
import { isSearchable, orderHits, searchScored, type SearchHit } from "../../maps/search";

/**
 * Mapas sin red, 0.1.151 (pasada del dueño en la Tab A9+: «dónde están las
 * leyendas o cómo se navega a los lugares»).
 *
 * - PlacesCard: los puntos de ayuda más cercanos del pack, por clase, con
 *   distancia y dirección; «Ir» los marca en el mapa y empieza la guía.
 * - LegendCard: la leyenda completa del mapa en cuatro grupos (tú y tu
 *   ruta, ayuda y servicios, calles y caminos, zonas y edificios), con
 *   muestras fieles a lo que el constructor dibuja y solo las clases de
 *   lugar que el pack abierto contiene; los packs de constructores 1 y 2
 *   conservan su leyenda antigua, solo de color.
 */

const GOAL_RED = "#B42318";

export function formatDistance(meters: number, lang: DisplayLang): string {
  if (!Number.isFinite(meters)) return "?";
  if (meters < 1000) return `${Math.max(1, Math.round(meters / 5) * 5)} m`;
  if (meters < 10000) return `${formatDecimal(meters / 1000, lang, 1)} km`;
  return `${Math.round(meters / 1000)} km`;
}

type T = (k: string, o?: Record<string, unknown>) => string;

/** El texto de un paso: «Gira a la derecha en Speedway Blvd». */
export function stepText(step: RouteStep, t: T, destination: string): string {
  if (step.kind === "arrive") return t("mapScreen.route.step.arriveNamed", { street: destination });
  return step.street
    ? t(`mapScreen.route.step.${step.kind}Named`, { street: step.street })
    : t(`mapScreen.route.step.${step.kind}`);
}

/** La distancia dicha en voz alta: «120 metros», «1,5 kilómetros». */
export function spokenDistance(meters: number, lang: DisplayLang, t: T): string {
  if (meters < 1000) {
    const n = meters < 100 ? Math.max(5, Math.round(meters / 5) * 5) : Math.round(meters / 10) * 10;
    return t("mapScreen.route.meters", { n });
  }
  return t("mapScreen.route.km", { n: formatDecimal(meters / 1000, lang, 1) });
}

export function placeTitle(p: Place, t: (k: string) => string): string {
  return p.name || t(`mapScreen.poi.${p.kind}`);
}

export function Arrow({ angle, size, color }: { angle: number; size: number; color: string }) {
  return (
    <View style={{ width: size, height: size, alignItems: "center", justifyContent: "center", transform: [{ rotate: `${angle}deg` }] }}>
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: size * 0.32,
          borderRightWidth: size * 0.32,
          borderBottomWidth: size * 0.62,
          borderLeftColor: "transparent",
          borderRightColor: "transparent",
          borderBottomColor: color,
        }}
      />
      <View style={{ width: size * 0.2, height: size * 0.28, backgroundColor: color, marginTop: -1 }} />
    </View>
  );
}

export function PlacesCard({
  places,
  fix,
  headingDeg,
  lang,
  onGo,
}: {
  places: readonly Place[];
  fix: { latitude: number; longitude: number } | null;
  headingDeg: number | null;
  lang: DisplayLang;
  onGo: (p: Place) => void;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const kinds = useMemo(() => kindsPresent(places), [places]);
  const [kind, setKind] = useState<string | null>(null);
  // M-113: los cercanos se calculan una vez por (lugares, fijo,
  // clase), como kindsPresent ya hacía con las clases: antes se
  // recorrían todos los lugares en cada render de la tarjeta.
  const list: PlaceNear[] = useMemo(
    () => (fix ? nearestPlaces(places, fix.latitude, fix.longitude, { kind, limit: 6 }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [places, fix?.latitude, fix?.longitude, kind],
  );
  return (
    <View style={styles.card} testID="map-places">
      <Text style={styles.cardTitle} accessibilityRole="header">{t("mapScreen.places.title")}</Text>
      <View style={styles.chips}>
        {[null, ...kinds].map((k) => {
          const on = kind === k;
          const label = k ? t(`mapScreen.poi.${k}`) : t("mapScreen.places.all");
          return (
            <Pressable
              key={k ?? "all"}
              onPress={() => setKind(k)}
              style={[styles.chip, on && styles.chipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
            >
              {k ? <Image source={POI_SYMBOLS[k]} style={styles.chipIcon} /> : null}
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      {!fix ? <Text style={styles.muted}>{t("mapScreen.places.needFix")}</Text> : null}
      {list.map((p) => {
        const title = placeTitle(p, (k) => t(k));
        const distance = formatDistance(p.distanceM, lang);
        const cardinal = t(`mapScreen.cardinal.${cardinalOf(p.bearingDeg)}`);
        const kindLabel = t(`mapScreen.poi.${p.kind}`);
        return (
          <View key={`${p.kind}|${p.lat}|${p.lon}|${p.name}`} style={styles.placeRow}>
            <Image source={POI_SYMBOLS[p.kind]} style={styles.placeIcon} accessibilityIgnoresInvertColors />
            <View style={styles.placeText}>
              <Text style={styles.placeName}>{title}</Text>
              <Text style={styles.muted}>
                {p.name ? `${kindLabel} · ` : ""}
                {t("mapScreen.places.where", { distance, cardinal })}
              </Text>
            </View>
            <Arrow angle={arrowAngle(p.bearingDeg, headingDeg)} size={28} color={colors.text.secondary} />
            <Pressable
              onPress={() => onGo(p)}
              style={styles.goBtn}
              accessibilityRole="button"
              accessibilityLabel={t("mapScreen.places.goA11y", { name: title, distance, cardinal })}
            >
              <Text style={styles.actionText}>{t("mapScreen.places.go")}</Text>
            </Pressable>
          </View>
        );
      })}
      {fix && list.length === 0 ? <Text style={styles.muted}>{t("mapScreen.places.none")}</Text> : null}
      <Text style={styles.muted}>{t("mapScreen.places.straightLine")}</Text>
    </View>
  );
}

/**
 * Buscar un lugar o una calle del mapa, sin red. Al elegir un resultado,
 * empieza la guía hacia él (ruta por calles si el pack la trae).
 */
export function SearchCard({
  places,
  streets,
  hasPlaces = true,
  hasStreets = true,
  fix,
  lang,
  onNeedStreets,
  onPick,
}: {
  places: readonly Place[];
  streets: ReadonlyArray<{ name: string; lat: number; lon: number }>;
  /** M-108: el pack abierto trae lugares (su metadata lo dice). */
  hasPlaces?: boolean;
  /** M-108: el pack abierto trae red de calles (su metadata lo dice). */
  hasStreets?: boolean;
  fix: { latitude: number; longitude: number } | null;
  lang: DisplayLang;
  onNeedStreets?: () => void;
  onPick: (hit: SearchHit) => void;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const [q, setQ] = useState("");
  const kindLabel = useCallback((k: string) => t(`mapScreen.poi.${k}`), [t]);
  // M-108: se busca solo en la fuente que el pack trae; la que falta
  // da cero aciertos por construcción y el «no hay nada» vuelve a ser
  // verdad de lo buscado. Memorizadas para que el [] de la fuente
  // ausente no rompa la memoria de M-102 en cada render.
  const effPlaces = useMemo(() => (hasPlaces ? places : []), [hasPlaces, places]);
  const effStreets = useMemo(() => (hasStreets ? streets : []), [hasStreets, streets]);
  // M-102: la puntuación depende de la consulta y del corpus, no del
  // fijo; el fijo solo reordena los aciertos ya calculados por
  // distancia. Antes, cada fijo del GPS re-ejecutaba la búsqueda
  // entera (y cada nombre se volvía a plegar en cada comparación).
  const scored = useMemo(() => searchScored(q, effPlaces, effStreets, kindLabel), [q, effPlaces, effStreets, kindLabel]);
  const hits = useMemo(
    () => orderHits(scored, fix ? { lat: fix.latitude, lon: fix.longitude } : null),
    [scored, fix?.latitude, fix?.longitude],
  );
  return (
    <View style={styles.card} testID="map-search">
      <PrivateTextInput
        value={q}
        onChangeText={setQ}
        onFocus={onNeedStreets}
        maxLength={80}
        placeholder={t("mapScreen.search.placeholder")}
        placeholderTextColor={colors.text.secondary}
        accessibilityLabel={t("mapScreen.search.placeholder")}
        style={styles.searchInput}
        returnKeyType="search"
        autoCorrect={false}
      />
      {hits.map((h, i) => {
        const title = h.name || t(`mapScreen.poi.${h.kind}`);
        const what = h.source === "street" ? t("mapScreen.search.street") : t(`mapScreen.poi.${h.kind}`);
        const where = h.distanceM !== null ? ` · ${formatDistance(h.distanceM, lang)}` : "";
        return (
          <Pressable
            key={`${h.source}|${h.name}|${h.lat}|${h.lon}|${i}`}
            onPress={() => {
              setQ("");
              onPick(h);
            }}
            style={styles.placeRow}
            accessibilityRole="button"
            accessibilityLabel={`${title}, ${what}${where}`}
          >
            {h.source === "place" && POI_SYMBOLS[h.kind] ? (
              <Image source={POI_SYMBOLS[h.kind]} style={styles.placeIcon} />
            ) : (
              <View style={styles.streetIcon}>
                <View style={styles.streetIconLine} />
              </View>
            )}
            <View style={styles.placeText}>
              <Text style={styles.placeName}>{title}</Text>
              <Text style={styles.muted}>
                {what}
                {where}
              </Text>
            </View>
          </Pressable>
        );
      })}
      {isSearchable(q) && hits.length === 0 ? <Text style={styles.muted}>{t("mapScreen.search.none")}</Text> : null}
      {!isSearchable(q) ? <Text style={styles.muted}>{t("mapScreen.search.hint")}</Text> : null}
    </View>
  );
}

export function LegendCard({ builderVersion, places }: { builderVersion: number | null; places?: readonly Place[] }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  const { width } = useWindowDimensions();
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const modern = builderVersion !== null && builderVersion >= 3;
  // En tableta las filas van a dos columnas; en el teléfono, a una.
  const wide = width >= 600;

  if (!modern) {
    // Packs de los constructores 1 y 2 (o sin versión): la leyenda
    // antigua tal cual, solo de color, con su nota. No promete ni un
    // símbolo que ese pack no dibuje.
    const kinds = legendFor(builderVersion);
    return (
      <View style={styles.card} testID="map-legend">
        <Text style={styles.cardTitle} accessibilityRole="header">{t("mapScreen.legend.title")}</Text>
        <View style={styles.legendRow}>
          <View style={styles.legendSample}>
            <View style={styles.youDot} />
          </View>
          <Text style={styles.legendText}>{t("mapScreen.legend.you")}</Text>
        </View>
        <View style={styles.legendRow}>
          <View style={styles.legendSample}>
            <View style={styles.goalRing} />
          </View>
          <Text style={styles.legendText}>{t("mapScreen.legend.goal")}</Text>
        </View>
        {kinds.map((k) => (
          <View key={k.id} style={styles.legendRow}>
            <View style={styles.legendSample}>
              <Image source={POI_SYMBOLS_V2[k.id]} style={styles.legendIcon} />
            </View>
            <Text style={styles.legendText}>{t(`mapScreen.poi.${k.id}`)}</Text>
          </View>
        ))}
        <Text style={styles.muted}>{t("mapScreen.legend.oldPack")}</Text>
      </View>
    );
  }

  // Solo las clases que el pack abierto contiene de verdad (la pantalla
  // pasa los lugares cargados; sin ellos no se filtra nada).
  const present = places ? new Set(kindsPresent(places)) : null;
  const has = (id: string) => present === null || present.has(id);

  const row = (key: string, sample: React.ReactNode, label: string, note?: string) => (
    <View key={key} style={[styles.legendRow, wide ? styles.legendRowHalf : null]}>
      <View style={styles.legendSample}>{sample}</View>
      <View style={styles.legendTextWrap}>
        <Text style={styles.legendLabel}>{label}</Text>
        {note ? <Text style={styles.muted}>{note}</Text> : null}
      </View>
    </View>
  );
  const poiRow = (id: string, labelKey?: string) =>
    row(id, <Image source={POI_SYMBOLS[id]} style={styles.legendIcon} accessibilityIgnoresInvertColors />, t(labelKey ?? `mapScreen.poi.${id}`));

  const group = (id: string, titleKey: string, children: React.ReactNode, footer?: string) => {
    const open = !closed.has(id);
    return (
      <View key={id} style={styles.legendGroup}>
        <Pressable
          onPress={() =>
            setClosed((prev) => {
              const next = new Set(prev);
              if (open) next.add(id);
              else next.delete(id);
              return next;
            })
          }
          style={styles.legendGroupHead}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={t(titleKey)}
        >
          <Text style={styles.legendGroupTitle}>{t(titleKey)}</Text>
          <Text style={styles.legendChevron}>{open ? "▾" : "▸"}</Text>
        </Pressable>
        {open ? (
          <>
            <View style={wide ? styles.legendCols : undefined}>{children}</View>
            {footer ? <Text style={styles.muted}>{footer}</Text> : null}
          </>
        ) : null}
      </View>
    );
  };

  // Ayuda y servicios, en el orden de urgencia de la propuesta: primero
  // salud y emergencia, después agua y servicios. Hospital y clínica
  // comparten fila porque en el mapa son el mismo cuadrado con cruz.
  const health: React.ReactNode[] = [];
  if (has("hospital") || has("clinic")) {
    health.push(
      row(
        "hospitalClinic",
        <Image source={POI_SYMBOLS.hospital} style={styles.legendIcon} accessibilityIgnoresInvertColors />,
        t("mapScreen.legend.hospitalClinic"),
        t("mapScreen.legend.hospitalClinicNote"),
      ),
    );
  }
  if (has("defibrillator")) health.push(poiRow("defibrillator"));
  if (has("pharmacy")) health.push(poiRow("pharmacy"));
  if (has("police")) health.push(poiRow("police"));
  if (has("fire_station")) health.push(poiRow("fire_station", "mapScreen.legend.fireStation"));
  if (has("shelter")) health.push(poiRow("shelter", "mapScreen.legend.shelter"));
  if (has("assembly_point")) health.push(poiRow("assembly_point", "mapScreen.legend.assemblyPoint"));
  const services: React.ReactNode[] = [];
  if (has("drinking_water")) services.push(poiRow("drinking_water"));
  if (has("toilets")) services.push(poiRow("toilets"));
  if (has("fuel")) services.push(poiRow("fuel"));
  if (has("supermarket")) services.push(poiRow("supermarket"));
  const helpChildren: React.ReactNode[] = [];
  if (health.length > 0) {
    helpChildren.push(
      <Text key="sub-health" style={styles.legendSubTitle}>{t("mapScreen.legend.healthGroup")}</Text>,
      ...health,
    );
  }
  if (services.length > 0) {
    helpChildren.push(
      <Text key="sub-services" style={styles.legendSubTitle}>{t("mapScreen.legend.servicesGroup")}</Text>,
      ...services,
    );
  }

  return (
    <View style={styles.card} testID="map-legend">
      <Text style={styles.cardTitle} accessibilityRole="header">{t("mapScreen.legend.title")}</Text>
      {group(
        "you",
        "mapScreen.legend.groupYou",
        [
          row("you", <SampleYou />, t("mapScreen.legend.youFacing")),
          row("accuracy", <SampleAccuracy />, t("mapScreen.legend.accuracy")),
          row("route", <SampleRoute />, t("mapScreen.legend.goalRoute")),
          row("north", <SampleNorth />, t("mapScreen.legend.north")),
        ],
        t("mapScreen.legend.straightNote"),
      )}
      {helpChildren.length > 0
        ? group("help", "mapScreen.legend.groupHelp", helpChildren, t("mapScreen.legend.poiNote"))
        : null}
      {group(
        "roads",
        "mapScreen.legend.groupRoads",
        [
          row("motorway", <SampleMotorway />, t("mapScreen.legend.motorway")),
          row("primary", <SampleRoad color="#F5C77E" />, t("mapScreen.legend.primary")),
          row("secondary", <SampleRoad color="#F7E39C" />, t("mapScreen.legend.secondary")),
          row("local", <SampleLocal />, t("mapScreen.legend.local")),
          row("pedestrianPath", <SamplePedestrianPath />, t("mapScreen.legend.pedestrianPath")),
          row("railway", <SampleRoad color="#8C8C8C" height={3} />, t("mapScreen.legend.railway")),
          row("highwayNumber", <SampleHighwayNumber />, t("mapScreen.legend.highwayNumber")),
          row("oneWay", <SampleOneWay />, t("mapScreen.legend.oneWay")),
        ],
        t("mapScreen.legend.oneWayNote"),
      )}
      {group("areas", "mapScreen.legend.groupAreas", [
        row("water", <SampleWater />, t("mapScreen.legend.water")),
        row("park", <SampleArea fill="#CDE6C0" />, t("mapScreen.legend.park")),
        row("woodland", <SampleArea fill="#ADD19E" />, t("mapScreen.legend.woodland")),
        row("buildings", <SampleBuildings />, t("mapScreen.legend.buildings"), t("mapScreen.legend.buildingsNote")),
        row("healthGrounds", <SampleArea fill="#FAE5E5" />, t("mapScreen.legend.healthGrounds")),
        row("schoolGrounds", <SampleArea fill="#FCF4D6" />, t("mapScreen.legend.schoolGrounds")),
        row("otherAreas", <SampleOtherAreas />, t("mapScreen.legend.otherAreas")),
      ])}
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  const pill = {
    minHeight: 48,
    justifyContent: "center" as const,
    alignItems: "center" as const,
    paddingHorizontal: calmSpacing.comfortable,
    borderRadius: 9999,
    backgroundColor: k.accentSoft,
  };
  return StyleSheet.create({
    card: {
      padding: calmSpacing.comfortable,
      borderRadius: 16,
      gap: calmSpacing.tight,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    cardTitle: { ...typography.ui.title, color: colors.text.heading },
    muted: { ...typography.ui.caption, color: colors.text.secondary },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.tight },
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
    chipIcon: { width: 22, height: 22 },
    chipText: { ...typography.ui.caption, color: colors.text.primary },
    chipTextOn: { color: k.accentText, fontWeight: "700" },
    placeRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: calmSpacing.cozy,
      paddingTop: calmSpacing.cozy,
      borderTopWidth: 1,
      borderTopColor: colors.border.default,
    },
    placeIcon: { width: 32, height: 32 },
    placeText: { flex: 1, minWidth: 0 },
    placeName: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    goBtn: pill,
    actionText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    searchInput: {
      ...typography.ui.body,
      color: colors.text.primary,
      minHeight: 48,
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    streetIcon: {
      width: 32,
      height: 32,
      borderRadius: 8,
      backgroundColor: "#F7E39C",
      borderWidth: 2,
      borderColor: "#FFFFFF",
      alignItems: "center",
      justifyContent: "center",
    },
    streetIconLine: { width: 4, height: 22, backgroundColor: "#FFFFFF", borderRadius: 2 },
    legendRow: { flexDirection: "row", alignItems: "center", gap: calmSpacing.cozy, minHeight: 44 },
    legendRowHalf: { flexBasis: "47%", flexGrow: 1 },
    legendCols: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.cozy },
    legendSample: { width: 48, alignItems: "center", justifyContent: "center" },
    legendIcon: { width: 36, height: 36 },
    legendText: { ...typography.ui.body, color: colors.text.primary, flex: 1 },
    legendTextWrap: { flex: 1, minWidth: 0, gap: 2 },
    legendLabel: { ...typography.ui.body, color: colors.text.primary },
    legendGroup: { gap: calmSpacing.tight },
    legendGroupHead: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      // Es un control: la guarda D-01 pide 48, aunque las filas de la
      // leyenda (que no se tocan) midan 44.
      minHeight: 48,
    },
    legendGroupTitle: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    legendChevron: { ...typography.ui.body, color: colors.text.secondary },
    legendSubTitle: {
      ...typography.ui.caption,
      color: colors.text.secondary,
      fontWeight: "700",
      width: "100%",
      marginTop: calmSpacing.tight,
    },
    youDot: {
      width: 18,
      height: 18,
      borderRadius: 9,
      backgroundColor: "#1A73E8",
      borderWidth: 3,
      borderColor: "#FFFFFF",
    },
    goalRing: {
      width: 24,
      height: 24,
      borderRadius: 12,
      borderWidth: 3,
      borderColor: GOAL_RED,
    },
  });
};
