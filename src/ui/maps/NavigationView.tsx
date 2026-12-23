/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { cardinalOf } from "../../maps/heading";
import { progressFraction } from "../../maps/navMath";
import { formatTravelTime } from "../../maps/distance";
import { arrived, arrowAngle, nearestPlaces, type Place } from "../../maps/places";
import { remainingSeconds, type Route, type RouteStep, type TravelMode } from "../../maps/routing";
import { createSource, derivedSource, useSource, type Source } from "../../maps/source";
import { formatClock, type DisplayLang } from "../../utils/safeFormat";
import { Pressable } from "../components/Pressable";
import { kitColors } from "../kit/colors";
import { useTheme } from "../theme";
import { calmSpacing } from "../theme/calm";
import type { Colors } from "../theme/colors";
import { scaledFont } from "../theme/scaledFont";
import type { Typography } from "../theme/typography";
import { ManeuverIcon } from "./ManeuverIcon";
import { GOAL_RED } from "./MapPin";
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

type T = (k: string, o?: Record<string, unknown>) => string;

/**
 * De dónde se sale. "gps": de la posición. "outside": la posición está fuera
 * del mapa abierto. "waiting": el GPS todavía no ha dado ninguna. "chosen": de
 * un punto tocado en el mapa; no es una guía en vivo, es ver la ruta antes.
 */
export type StartFrom = "gps" | "outside" | "waiting" | "chosen";

const NOT_TURNED = createSource<number | null>(null);

/** La flecha hacia delante. Con la guía, es lo único de estas bandas que se repinta con la brújula. */
function AimArrow({ bearing, heading }: { bearing: number; heading: Source<number | null> }) {
  return <Arrow angle={arrowAngle(bearing, useSource(heading))} size={56} color={GOAL_RED} />;
}

/** Dónde queda el norte cuando el mapa gira con la persona. */
function NorthMark({ turned }: { turned: Source<number | null> }) {
  const { colors, typography } = useTheme();
  const { t } = useTranslation();
  const deg = useSource(turned);
  if (deg === null) return null;
  return (
    <View style={{ alignItems: "center" }} testID="nav-north">
      <View style={{ transform: [{ rotate: `${-deg}deg` }] }}>
        <Arrow angle={0} size={26} color={GOAL_RED} />
      </View>
      <Text style={{ ...typography.ui.caption, color: colors.text.secondary, fontWeight: "700" }}>{t("mapScreen.nav.north")}</Text>
    </View>
  );
}

/** Todos los pasos de la ruta. No cambia mientras se camina: se pinta una vez por ruta. */
const StepList = React.memo(function StepList({ route, destination, lang }: { route: Route; destination: string; lang: DisplayLang }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t } = useTranslation();
  return (
    <View testID="nav-steps">
      {route.steps.map((s, i) => (
        <View key={`${s.at}|${i}`} style={styles.stepRow} accessible>
          <ManeuverIcon kind={s.kind} size={28} color={s.kind === "arrive" ? GOAL_RED : colors.text.heading} />
          <Text style={[styles.text, styles.stepText]}>{stepText(s, (k, o) => (o ? t(k, o) : t(k)), destination, (m) => formatDistance(m, lang))}</Text>
          <Text style={styles.muted}>{i === 0 ? "" : formatDistance(s.at - route.steps[i - 1].at, lang)}</Text>
        </View>
      ))}
    </View>
  );
});

export function NavigationView({
  target,
  fix,
  from = "gps",
  onUseGps,
  heading,
  lang,
  nav,
  mode,
  onMode,
  voice,
  onVoice,
  onStop,
  onShare,
  extra,
  following = true,
  onResume,
  headingUp = false,
  onHeadingUp,
  turned = NOT_TURNED,
  now = () => new Date(),
  children,
}: {
  target: Place;
  fix: { latitude: number; longitude: number; accuracyM?: number | null; live?: boolean; ageMs?: number | null } | null;
  from?: StartFrom;
  /** Volver de un punto tocado en el mapa a la posición del GPS, si se puede. */
  onUseGps?: () => void;
  heading: Source<number | null>;
  lang: DisplayLang;
  nav?: NavState;
  mode?: TravelMode;
  onMode?: (m: TravelMode) => void;
  voice?: boolean;
  onVoice?: (on: boolean) => void;
  onStop: () => void;
  /** Mandarle el destino a un contacto. */
  onShare?: () => void;
  /** Lo que se abre en la franja de abajo (a quién mandárselo). */
  extra?: React.ReactNode;
  /** El mapa sigue a la persona; si no, se ofrece «Seguirme». */
  following?: boolean;
  onResume?: () => void;
  /** El mapa gira con la persona (apagado de fábrica: los nombres van dibujados en el mapa). */
  headingUp?: boolean;
  onHeadingUp?: (on: boolean) => void;
  /** Cuánto está girado el mapa ahora, para señalar el norte. */
  turned?: Source<number | null>;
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
  const done = near && from === "gps" ? arrived(near.distanceM, fix?.accuracyM ?? null) : false;
  const [showSteps, setShowSteps] = useState(false);
  const noCompass = useSource(useMemo(() => derivedSource(heading, (deg) => deg === null), [heading]));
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
      const next = routed.route.points.find((q) => q.at > routed.p.along + 15);
      // MN-7: pasado el final de la calle, lo que queda va en recto al lugar.
      if (!next && routed.route.tail) return near;
      const ahead = next ?? routed.route.points[routed.route.points.length - 1];
      return nearestPlaces([{ kind: target.kind, name: "", lat: ahead.lat, lon: ahead.lon }], fix.latitude, fix.longitude, { limit: 1 })[0];
    }
    return near;
  })();
  const cardinal = near ? t(`mapScreen.cardinal.${cardinalOf(near.bearingDeg)}`) : "";
  const distance = routed ? formatDistance(routed.p.remaining, lang) : near ? formatDistance(near.distanceM, lang) : "";
  const say = (m: number) => formatDistance(m, lang);
  const nextText = routed?.p.next ? stepText(routed.p.next, tt, title, say) : "";
  const nextDistance = routed?.p.next ? formatDistance(routed.p.toNext, lang) : "";
  const later = routed?.p.next ? routed.route.steps.find((s) => s.at > (routed.p.next as RouteStep).at) : undefined;
  const time = routed ? formatTravelTime(remainingSeconds(routed.route, routed.p.remaining), lang) : "";
  const a11y = !near
    ? t("mapScreen.guide.noFix", { name: title })
    : done
      ? t("mapScreen.guide.arrived", { name: title })
      : routed && nextText
        ? `${t("mapScreen.route.in", { distance: nextDistance })}: ${nextText}. ${t("mapScreen.route.summary", { time, distance })}`
        : t("mapScreen.guide.a11y", { name: title, distance, cardinal });
  // Sin una salida en este mapa no hay ruta que calcular: se dice cómo darla.
  const startText =
    from === "chosen" ? t("mapScreen.nav.preview") : from === "outside" ? t("mapScreen.nav.outside") : from === "waiting" ? t("mapScreen.nav.waiting") : null;
  const statusText = (() => {
    // MN-1: ya en el sitio no hay ruta que buscar: «Ya llegaste» basta.
    if (done) return null;
    switch (nav?.status) {
      case "computing":
        return t("mapScreen.route.computing");
      case "no-graph":
        return t("mapScreen.route.noGraph");
      case "graph-failed":
        return t("mapScreen.route.graphFailed");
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
            <AimArrow bearing={aim.bearingDeg} heading={heading} />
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
                {later ? <Text style={styles.muted}>{t("mapScreen.route.then", { text: stepText(later, tt, title, say) })}</Text> : null}
              </>
            ) : (
              <>
                <Text style={styles.step}>{title}</Text>
                <Text style={styles.big}>{t("mapScreen.guide.distance", { distance, cardinal })}</Text>
                {from === "gps" ? <Text style={styles.muted}>{noCompass ? t("mapScreen.guide.noCompass") : t("mapScreen.guide.howTo")}</Text> : null}
              </>
            )}
            {statusText ? <Text style={styles.muted}>{statusText}</Text> : null}
            {startText ? <Text style={styles.muted} testID="nav-start-from">{startText}</Text> : null}
            {nav?.stale === true || fixIsStale(fix) ? <Text style={styles.muted}>{t("mapScreen.guide.stale")}</Text> : null}
          </View>
          <NorthMark turned={turned} />
        </View>
      </ScrollView>

      <View style={styles.map}>{children}</View>

      <ScrollView style={[styles.band, styles.bottom, { maxHeight: height * 0.34 }]} contentContainerStyle={styles.bottomBody} testID="nav-bottom">
        {routed && !done ? (
          <>
            <View style={styles.summary}>
              <Text style={styles.big}>{t("mapScreen.route.summary", { time, distance })}</Text>
              {from === "gps" ? <Text style={styles.muted}>{t("mapScreen.nav.eta", { time: eta })}</Text> : null}
            </View>
            <View style={styles.track} testID="nav-progress">
              <View style={[styles.trackDone, { width: `${Math.round(done01 * 100)}%` }]} />
            </View>
          </>
        ) : null}
        <View style={styles.pills}>
          {pill("stop", t("mapScreen.guide.stop"), onStop)}
          {from === "chosen" && onUseGps ? pill("gps", t("mapScreen.nav.useGps"), onUseGps) : null}
          {!following && onResume ? pill("resume", t("mapScreen.nav.resume"), onResume) : null}
          {onShare ? pill("share", t("mapScreen.share.button"), onShare) : null}
          {routed && !done ? pill("steps", t("mapScreen.nav.steps"), () => setShowSteps(!showSteps), showSteps) : null}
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
        {extra}
        {showSteps && routed && !done ? <StepList route={routed.route} destination={title} lang={lang} /> : null}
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
    stepRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: calmSpacing.cozy,
      minHeight: 44,
      borderTopWidth: 1,
      borderTopColor: colors.border.default,
    },
    stepText: { ...typography.ui.body, color: colors.text.primary },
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
