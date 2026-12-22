/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { cardinalOf } from "../../maps/heading";
import { progressFraction } from "../../maps/navMath";
import { arrived, arrowAngle, nearestPlaces, type Place } from "../../maps/places";
import { remainingSeconds, type RouteStep, type TravelMode } from "../../maps/routing";
import { formatClock, type DisplayLang } from "../../utils/safeFormat";
import { Pressable } from "../components/Pressable";
import { kitColors } from "../kit/colors";
import { useTheme } from "../theme";
import { calmSpacing } from "../theme/calm";
import type { Colors } from "../theme/colors";
import { scaledFont } from "../theme/scaledFont";
import type { Typography } from "../theme/typography";
import { ManeuverIcon } from "./ManeuverIcon";
import { Arrow, formatDistance, placeTitle, stepText } from "./PlacesPanel";
import { fixIsStale, type NavState } from "./useNavigation";

/**
 * La navegación (2026-12-21), en tres bandas del propio diseño: arriba el
 * próximo giro, en medio el mapa, abajo lo que falta y los mandos. Nada flota
 * sobre el mapa ni tapa nada (regla del dueño: «que nada se mire overlay»).
 *
 * Con letra muy grande, las bandas se desplazan por dentro en vez de comerse
 * el mapa.
 */

const GOAL_RED = "#B42318";
type T = (k: string, o?: Record<string, unknown>) => string;

export function NavigationView({
  target,
  fix,
  headingDeg,
  lang,
  nav,
  mode,
  onMode,
  voice,
  onVoice,
  onStop,
  following = true,
  onResume,
  headingUp = false,
  onHeadingUp,
  mapTurnedDeg = null,
  now = () => new Date(),
  children,
}: {
  target: Place;
  fix: { latitude: number; longitude: number; accuracyM?: number | null; live?: boolean; ageMs?: number | null } | null;
  headingDeg: number | null;
  lang: DisplayLang;
  nav?: NavState;
  mode?: TravelMode;
  onMode?: (m: TravelMode) => void;
  voice?: boolean;
  onVoice?: (on: boolean) => void;
  onStop: () => void;
  /** El mapa sigue a la persona; si no, se ofrece «Seguirme». */
  following?: boolean;
  onResume?: () => void;
  /** El mapa gira con la persona (apagado de fábrica: los nombres van dibujados en el mapa). */
  headingUp?: boolean;
  onHeadingUp?: (on: boolean) => void;
  /** Cuánto está girado el mapa ahora, para señalar el norte. */
  mapTurnedDeg?: number | null;
  now?: () => Date;
  /** El mapa, en su propia franja. */
  children?: React.ReactNode;
}) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { height } = useWindowDimensions();
  const { t } = useTranslation();
  const tt: T = (k, o) => (o ? t(k, o) : t(k));
  const title = placeTitle(target, (k) => t(k));
  const near = fix ? nearestPlaces([target], fix.latitude, fix.longitude, { limit: 1 })[0] : null;
  const done = near ? arrived(near.distanceM, fix?.accuracyM ?? null) : false;
  const routed = nav?.status === "ready" && nav.route && nav.progress ? { route: nav.route, p: nav.progress } : null;
  // Con ruta, la flecha señala el próximo punto de la ruta; sin ella, el lugar.
  const aim = (() => {
    if (!fix || !near) return null;
    if (routed) {
      // M-109 (defensa): una ruta sin puntos no tiene «adelante» que
      // leer — la flecha señala al lugar, como sin ruta. findRoute ya
      // no las produce; esto blinda contra cualquier ruta construida
      // por otro camino.
      if (routed.route.points.length === 0) return near;
      const ahead = routed.route.points.find((q) => q.at > routed.p.along + 15) ?? routed.route.points[routed.route.points.length - 1];
      return nearestPlaces([{ kind: target.kind, name: "", lat: ahead.lat, lon: ahead.lon }], fix.latitude, fix.longitude, { limit: 1 })[0];
    }
    return near;
  })();
  const angle = aim ? arrowAngle(aim.bearingDeg, headingDeg) : 0;
  const cardinal = near ? t(`mapScreen.cardinal.${cardinalOf(near.bearingDeg)}`) : "";
  const distance = routed ? formatDistance(routed.p.remaining, lang) : near ? formatDistance(near.distanceM, lang) : "";
  const nextText = routed?.p.next ? stepText(routed.p.next, tt, title) : "";
  const nextDistance = routed?.p.next ? formatDistance(routed.p.toNext, lang) : "";
  const later = routed?.p.next ? routed.route.steps.find((s) => s.at > (routed.p.next as RouteStep).at) : undefined;
  const minutes = routed ? Math.max(1, Math.round(remainingSeconds(routed.route, routed.p.remaining) / 60)) : 0;
  const a11y = !near
    ? t("mapScreen.guide.noFix", { name: title })
    : done
      ? t("mapScreen.guide.arrived", { name: title })
      : routed && nextText
        ? `${t("mapScreen.route.in", { distance: nextDistance })}: ${nextText}. ${t("mapScreen.route.summary", { minutes, distance })}`
        : t("mapScreen.guide.a11y", { name: title, distance, cardinal });
  const statusText = (() => {
    switch (nav?.status) {
      case "computing":
        return t("mapScreen.route.computing");
      case "no-graph":
        return t("mapScreen.route.noGraph");
      case "off-network":
        return t("mapScreen.route.offNetwork");
      case "no-route":
        return t(`mapScreen.route.noRoute.${mode ?? "foot"}`);
      default:
        return null;
    }
  })();
  const eta = routed ? formatClock(new Date(now().getTime() + remainingSeconds(routed.route, routed.p.remaining) * 1000), lang) : "";
  const done01 = routed && !done ? progressFraction(routed.p.remaining, routed.route.meters) : 0;
  const pill = (key: string, label: string, onPress: () => void, on?: boolean) => (
    <Pressable
      key={key}
      onPress={onPress}
      style={[styles.pill, on ? styles.pillOn : null]}
      accessibilityRole={on === undefined ? "button" : "switch"}
      accessibilityState={on === undefined ? undefined : { checked: on }}
      accessibilityLabel={label}
    >
      <Text style={styles.pillText}>
        {on ? "✓ " : ""}
        {label}
      </Text>
    </Pressable>
  );
  return (
    <View style={styles.root} testID="map-navigation">
      <ScrollView style={[styles.band, styles.top, { maxHeight: height * 0.34 }]} contentContainerStyle={styles.topBody} testID="nav-top">
        <View style={styles.row} accessible accessibilityLabel={a11y} accessibilityLiveRegion="polite">
          {done ? (
            <ManeuverIcon kind="arrive" size={56} color={GOAL_RED} />
          ) : routed?.p.next && nextText ? (
            <ManeuverIcon kind={routed.p.next.kind} size={56} color={colors.text.heading} />
          ) : aim ? (
            <Arrow angle={angle} size={56} color={GOAL_RED} />
          ) : null}
          <View style={styles.text}>
            {!near ? (
              <>
                <Text style={styles.step}>{title}</Text>
                <Text style={styles.muted}>{t("mapScreen.guide.noFixShort")}</Text>
              </>
            ) : done ? (
              <>
                <Text style={styles.big}>{t("mapScreen.guide.arrivedShort")}</Text>
                <Text style={styles.step}>{title}</Text>
              </>
            ) : routed && nextText ? (
              <>
                <Text style={styles.big}>{t("mapScreen.route.in", { distance: nextDistance })}</Text>
                <Text style={styles.step}>{nextText}</Text>
                {later ? <Text style={styles.muted}>{t("mapScreen.route.then", { text: stepText(later, tt, title) })}</Text> : null}
              </>
            ) : (
              <>
                <Text style={styles.step}>{title}</Text>
                <Text style={styles.big}>{t("mapScreen.guide.distance", { distance, cardinal })}</Text>
                <Text style={styles.muted}>{headingDeg === null ? t("mapScreen.guide.noCompass") : t("mapScreen.guide.howTo")}</Text>
              </>
            )}
            {statusText ? <Text style={styles.muted}>{statusText}</Text> : null}
            {nav?.stale === true || fixIsStale(fix) ? <Text style={styles.muted}>{t("mapScreen.guide.stale")}</Text> : null}
          </View>
          {mapTurnedDeg !== null ? (
            <View style={styles.north} testID="nav-north">
              <View style={{ transform: [{ rotate: `${-mapTurnedDeg}deg` }] }}>
                <Arrow angle={0} size={26} color={GOAL_RED} />
              </View>
              <Text style={styles.northText}>{t("mapScreen.nav.north")}</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>

      <View style={styles.map}>{children}</View>

      <ScrollView style={[styles.band, styles.bottom, { maxHeight: height * 0.34 }]} contentContainerStyle={styles.bottomBody} testID="nav-bottom">
        {routed && !done ? (
          <>
            <View style={styles.summary}>
              <Text style={styles.big}>{t("mapScreen.route.summary", { minutes, distance })}</Text>
              <Text style={styles.muted}>{t("mapScreen.nav.eta", { time: eta })}</Text>
            </View>
            <View style={styles.track} testID="nav-progress">
              <View style={[styles.trackDone, { width: `${Math.round(done01 * 100)}%` }]} />
            </View>
          </>
        ) : null}
        <View style={styles.pills}>
          {pill("stop", t("mapScreen.guide.stop"), onStop)}
          {!following && onResume ? pill("resume", t("mapScreen.nav.resume"), onResume) : null}
          {onVoice ? pill("voice", t("mapScreen.route.voice"), () => onVoice(!voice), !!voice) : null}
          {onHeadingUp ? pill("turn", t("mapScreen.nav.headingUp"), () => onHeadingUp(!headingUp), headingUp) : null}
          {onMode && mode
            ? (["foot", "car"] as const).map((m) => (
                <Pressable
                  key={m}
                  onPress={() => onMode(m)}
                  style={[styles.pill, mode === m ? styles.pillOn : null]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: mode === m }}
                  accessibilityLabel={t(`mapScreen.route.mode.${m}`)}
                >
                  <Text style={styles.pillText}>{t(`mapScreen.route.mode.${m}`)}</Text>
                </Pressable>
              ))
            : null}
        </View>
        {headingUp ? <Text style={styles.muted}>{t("mapScreen.nav.headingUpNote")}</Text> : null}
      </ScrollView>
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    root: { flex: 1 },
    band: { flexGrow: 0, flexShrink: 0, backgroundColor: colors.bg.cardElevated, borderColor: colors.border.default },
    top: { borderBottomWidth: 1 },
    bottom: { borderTopWidth: 1 },
    topBody: { padding: calmSpacing.comfortable },
    bottomBody: { padding: calmSpacing.comfortable, gap: calmSpacing.cozy },
    row: { flexDirection: "row", alignItems: "center", gap: calmSpacing.comfortable },
    text: { flex: 1, minWidth: 0, gap: 2 },
    big: { ...typography.ui.title, fontSize: scaledFont(typography, 26), lineHeight: scaledFont(typography, 32), color: colors.text.heading },
    step: { ...typography.ui.title, color: colors.text.heading },
    muted: { ...typography.ui.caption, color: colors.text.secondary },
    north: { alignItems: "center" },
    northText: { ...typography.ui.caption, color: colors.text.secondary, fontWeight: "700" },
    map: { flex: 1, minHeight: 120 },
    summary: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: calmSpacing.tight },
    track: { height: 6, borderRadius: 3, backgroundColor: colors.border.default, overflow: "hidden" },
    trackDone: { height: 6, borderRadius: 3, backgroundColor: GOAL_RED },
    pills: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.tight },
    pill: {
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    pillOn: { backgroundColor: k.accentSoft, borderColor: k.accentText },
    pillText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
  });
};
