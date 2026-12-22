/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import { copySecret } from "../utils/secretClipboard";
import { Pressable } from "./components/Pressable";
import { NidoIcon } from "./components/icons/NidoIcon";
import { Toast } from "./Toast";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmShadows, calmSpacing } from "./theme/calm";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { deleteDownloadedModel, discardPartialDownload, downloadUntilSettled, getDownloadState, listDownloadStates, subscribeDownloads } from "../services/downloadManager";
import { importMapFromFile } from "../services/mapPackImporter";
import type { MapImportRejection, MapInstallKind } from "../models/mapPackImport";
import { ModelManager } from "../models/ModelManager";
import { formatBytes } from "../models/downloadErrors";
import { catalogDescription } from "../models/catalogDescription";
import { displayLang } from "../utils/safeFormat";
import type { CatalogModel } from "../models/manifest";
import { useGeo } from "../maps/useGeo";
import { openMapPack, type OpenMapPack } from "../maps/mbtiles";
import { mapPacks, packCovers, rankMapPacks } from "../maps/mapPacks";
import { boundsContain } from "../maps/tileMath";
import { formatDecimal as formatLatLon, formatDms } from "../maps/coords";
import { cardinalOf } from "../maps/heading";
import { roundedAccuracyM, type GeoStatus } from "../maps/geoStatus";
import { TileMapView } from "./maps/TileMapView";
import { CompassRose } from "./maps/CompassRose";
import { NavigationView } from "./maps/NavigationView";
import { cameraHeading, splitRouteAt } from "../maps/navMath";
import { LegendCard, PlacesCard, SearchCard, placeTitle, spokenDistance, stepText } from "./maps/PlacesPanel";
import { streetIndex } from "../maps/search";
import { useGuideAwake } from "./maps/useGuideAwake";
import { fixIsStale, useNavigation } from "./maps/useNavigation";
import type { TravelMode } from "../maps/routing";
import { speakAloud, stopSpeaking } from "../voice/tts";
import { arrived, builderVersionOf, distanceM, type Place } from "../maps/places";

/**
 * Mapas sin red: la pantalla. El mapa sale de un pack descargado (MBTiles
 * firmado y comprobado antes de abrirlo), la posición del GPS del propio
 * teléfono y el rumbo de su brújula. Nada de esta pantalla usa la red: la
 * única descarga es la del pack, por el mismo embudo que los modelos.
 */

const modelManager = new ModelManager();

type OpenState =
  | { kind: "none" }
  | { kind: "opening"; id: string }
  | { kind: "open"; pack: OpenMapPack }
  | { kind: "failed"; id: string };

const STATUS_KEY: Record<GeoStatus, string> = {
  checking: "mapScreen.status.checking",
  "need-permission": "mapScreen.status.needPermission",
  blocked: "mapScreen.status.blocked",
  "approximate-only": "mapScreen.status.approximateOnly",
  "gps-off": "mapScreen.status.gpsOff",
  "no-gps": "mapScreen.status.noGps",
  searching: "mapScreen.status.searching",
  "last-known": "mapScreen.status.lastKnown",
  live: "mapScreen.status.live",
  error: "mapScreen.status.error",
};

export function MapScreen({ onClose }: { onClose: () => void }) {
  const { colors, typography } = useTheme();
  const styles = useMemo(() => getStyles(colors, typography), [colors, typography]);
  const { t, i18n } = useTranslation();
  const lang = displayLang(i18n.language);
  const geo = useGeo(true);
  const [toast, setToast] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const [present, setPresent] = useState<Record<string, boolean>>({});
  // 0.1.151: el mapa de Tucson cambia de versión (constructor 6, con
  // rutas). El de la 0.1.150, si son los bytes verificados al bajarlo,
  // sigue abriéndose sin red (modelTrust.isUpdatablePack); la fila dice
  // que hay versión nueva y ofrece «Actualizar».
  const [outdated, setOutdated] = useState<Record<string, boolean>>({});
  // «Agregar mapa» en curso: el selector y la comprobación de un
  // fichero de cientos de megas tardan; un segundo toque no debe
  // abrir otro selector encima.
  const [addingMap, setAddingMap] = useState(false);
  // Tras actualizar el mapa que está en pantalla, se vuelve a abrir para
  // leer el archivo nuevo (el abierto seguía siendo el viejo).
  const [reopen, setReopen] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState<OpenState>({ kind: "none" });
  const [recenter, setRecenter] = useState(0);
  const [showCredits, setShowCredits] = useState(false);
  // La leyenda va pegada al mapa, bajo su botón; nace abierta.
  const [legendOpen, setLegendOpen] = useState(true);
  const openRef = useRef<OpenMapPack | null>(null);
  // 0.1.151, «Lugares cerca»: los puntos del pack abierto, el lugar al que
  // se va y la señal para encuadrarlo en el mapa.
  const [places, setPlaces] = useState<Place[]>([]);
  const [target, setTarget] = useState<Place | null>(null);
  const [focus, setFocus] = useState(0);
  const [travelMode, setTravelMode] = useState<TravelMode>("foot");
  // Búsqueda: los nombres de calle de la red del pack, al primer uso.
  const [streets, setStreets] = useState<Array<{ name: string; lat: number; lon: number }>>([]);
  const [voiceGuide, setVoiceGuide] = useState(false);
  const voiceRef = useRef(voiceGuide);
  voiceRef.current = voiceGuide;
  const { height: windowHeight } = useWindowDimensions();
  // El mapa ocupa algo más de la mitad de la pantalla (antes 340 fijos).
  const mapHeight = Math.max(340, Math.round(windowHeight * 0.55));

  const catalog = useMemo(() => mapPacks(), []);
  const here = geo.fix ? { lat: geo.fix.latitude, lon: geo.fix.longitude } : null;
  const ranked = useMemo(
    () => rankMapPacks(catalog, here),
    // Reordenar solo cuando la posición cambia de verdad (cada ~0,01°).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, here ? Math.round(here.lat * 100) : null, here ? Math.round(here.lon * 100) : null]
  );

  const refreshPresence = useCallback(async () => {
    const next: Record<string, boolean> = {};
    const old: Record<string, boolean> = {};
    for (const asset of catalog) {
      try {
        const st = await modelManager.statusOf(asset);
        old[asset.id] = !st.present && st.outdated === true;
        next[asset.id] = st.present || old[asset.id];
      } catch (e) {
        console.warn(`[maps] no se pudo comprobar ${asset.id}: ${e instanceof Error ? e.message : String(e)}`);
        next[asset.id] = false;
      }
    }
    setPresent(next);
    setOutdated(old);
  }, [catalog]);

  // M-107: los ids en descarga vistos en el aviso anterior; la
  // presencia se refresca cuando un id SALE del conjunto (la descarga
  // se asentó: terminó, falló o se canceló), no en cada tick.
  const downloadingRef = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    void refreshPresence();
    return subscribeDownloads(() => {
      setTick((n) => n + 1);
      const now = new Set(listDownloadStates().filter(({ state }) => state.downloading).map(({ assetId }) => assetId));
      const settled = [...downloadingRef.current].some((id) => !now.has(id));
      downloadingRef.current = now;
      if (settled) void refreshPresence();
    });
  }, [refreshPresence]);

  // Sin elección del usuario, se enseña el primer pack descargado según el
  // orden (el que cubre dónde estás, si lo hay).
  const shownId = selectedId ?? ranked.find((p) => present[p.id])?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    const previous = openRef.current;
    openRef.current = null;
    if (previous) void previous.close();
    const asset = shownId ? catalog.find((p) => p.id === shownId) : undefined;
    if (!asset) {
      setOpen({ kind: "none" });
      return;
    }
    setOpen({ kind: "opening", id: asset.id });
    void openMapPack(asset).then((res) => {
      if (cancelled) {
        if (res.ok) void res.pack.close();
        return;
      }
      if (res.ok) {
        openRef.current = res.pack;
        setOpen({ kind: "open", pack: res.pack });
        // M-114: cambiar de pack no corta la guía si el destino sigue
        // dentro del mapa nuevo; se limpia solo si queda fuera (guiar
        // hacia un punto que el mapa nuevo no cubre sería la mentira).
        setTarget((prev) => (prev && boundsContain(res.pack.meta.bounds, prev.lon, prev.lat) ? prev : null));
        setPlaces([]);
        setStreets([]);
        void res.pack.places().then((list) => {
          if (!cancelled && openRef.current === res.pack) setPlaces(list);
        });
      } else {
        console.warn(`[maps] no se pudo abrir ${asset.id}: ${res.reason}${res.detail ? ` (${res.detail})` : ""}`);
        setOpen({ kind: "failed", id: asset.id });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shownId, catalog, reopen]);

  useEffect(
    () => () => {
      const last = openRef.current;
      openRef.current = null;
      if (last) void last.close();
    },
    []
  );

  const handleClose = () => {
    impact(ImpactFeedbackStyle.Light);
    onClose();
  };

  const download = useCallback(
    async (asset: CatalogModel) => {
      impact(ImpactFeedbackStyle.Medium);
      // M-3 (auditoría en solo lectura, 2026-12-16): startDownload acaba
      // con el primer intento; si un reintento automático terminaba la
      // descarga después, la pantalla no se enteraba hasta volver a
      // abrirla. downloadUntilSettled la arranca y espera a que se asiente.
      const error = await downloadUntilSettled(asset);
      await refreshPresence();
      if (!error) {
        setSelectedId(asset.id);
        setReopen((n) => n + 1);
      }
    },
    [refreshPresence]
  );

  const remove = useCallback(
    async (asset: CatalogModel) => {
      impact(ImpactFeedbackStyle.Light);
      if (open.kind === "open" && open.pack.id === asset.id) {
        openRef.current = null;
        await open.pack.close();
        setOpen({ kind: "none" });
      }
      if (selectedId === asset.id) setSelectedId(null);
      // M-106 + D-08: primero se descarta el parcial (cancela la
      // descarga del asset aunque la lanzara otra pantalla, borra su
      // staging y suelta su wake lock); luego el borrado por la vía de
      // descargas, que limpia el reintento y el estado. Sin lo primero,
      // la descarga huérfana acababa en sizeMismatch sobre un pack ya
      // borrado.
      await discardPartialDownload(asset);
      await deleteDownloadedModel(asset);
      await refreshPresence();
      setToast(t("mapScreen.packs.removed"));
    },
    [open, selectedId, refreshPresence, t]
  );

  // Pasada como usuario (2026-12-16): «Borrar» quitaba el mapa al primer
  // toque, sin preguntar, y un pack son decenas de megas que hay que volver
  // a bajar con red. Ahora pregunta, como las tarjetas del catálogo.
  const confirmRemove = useCallback(
    (asset: CatalogModel) => {
      impact(ImpactFeedbackStyle.Medium);
      Alert.alert(t("mapScreen.packs.removeTitle"), t("mapScreen.packs.removeMessage", { size: formatBytes(asset.sizeBytes, lang) }), [
        { text: t("common.cancel"), style: "cancel" },
        { text: t("mapScreen.packs.remove"), style: "destructive", onPress: () => void remove(asset) },
      ]);
    },
    [remove, t, lang]
  );

  // «Agregar mapa» (2026-12-21): la persona trae el fichero del pack
  // (por ejemplo, el .mbtiles de una página de descargas) y la puerta
  // lo verifica contra el catálogo firmado antes de instalarlo. La
  // confirmación enseña qué mapa es y si entra nuevo o actualiza el
  // que hay; la puerta no copia nada antes de que la persona acepte.
  const confirmMapImport = useCallback(
    (entry: CatalogModel, kind: Exclude<MapInstallKind, "up-to-date">) =>
      new Promise<boolean>((resolve) => {
        Alert.alert(
          t(kind === "update" ? "mapScreen.packs.addUpdateTitle" : "mapScreen.packs.addTitle"),
          t(kind === "update" ? "mapScreen.packs.addUpdateBody" : "mapScreen.packs.addBody", { name: entry.label ?? entry.id }),
          [
            { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
            { text: t("common.confirm"), onPress: () => resolve(true) },
          ],
          { onDismiss: () => resolve(false) }
        );
      }).then(async (accepted) => {
        // N-04: con una descarga a medias de este mismo mapa, el fichero
        // entraba y el parcial (cientos de megas) se quedaba en el
        // teléfono; y si seguía bajando, acababa pisando lo instalado.
        if (accepted) {
          await discardPartialDownload(entry).catch((e: unknown) =>
            console.warn(`[maps] parcial sin limpiar: ${e instanceof Error ? e.message : String(e)}`)
          );
        }
        return accepted;
      }),
    [t]
  );

  const addMap = useCallback(async () => {
    if (addingMap) return;
    impact(ImpactFeedbackStyle.Medium);
    setAddingMap(true);
    try {
      const outcome = await importMapFromFile(confirmMapImport);
      if (outcome.status === "imported" || outcome.status === "updated") {
        await refreshPresence();
        setSelectedId(outcome.entry.id);
        setReopen((n) => n + 1);
        setToast(
          t(outcome.status === "imported" ? "mapScreen.packs.added" : "mapScreen.packs.addUpdated", {
            name: outcome.entry.label ?? outcome.entry.id,
          })
        );
      } else if (outcome.status === "already-current") {
        setToast(t("mapScreen.packs.addCurrent", { name: outcome.entry.label ?? outcome.entry.id }));
      } else if (outcome.status === "rejected") {
        const key: Record<MapImportRejection, string> = {
          "not-signed-by-us": "mapScreen.packs.addNotSigned",
          "not-a-map-pack": "mapScreen.packs.addNotPack",
          damaged: "mapScreen.packs.addDamaged",
          "too-large": "mapScreen.packs.addTooLarge",
        };
        setToast(t(key[outcome.reason]));
      }
      // «cancelled»: silencio; fue la propia persona la que salió.
    } catch (e) {
      console.warn(`[maps] no se pudo agregar el mapa: ${e instanceof Error ? e.message : String(e)}`);
      setToast(t("mapScreen.packs.addFailed"));
    } finally {
      setAddingMap(false);
    }
  }, [addingMap, confirmMapImport, refreshPresence, t]);

  // 0.1.151: si Android ya no enseña su diálogo, se explica qué tocar en
  // Ajustes y se abre solo si la persona quiere (antes NIDO saltaba a
  // Ajustes sin aviso y parecía que se cerraba).
  const askLocation = useCallback(async () => {
    const result = await geo.requestPermission();
    if (result !== "needs-settings") return;
    Alert.alert(t("mapScreen.permission.settingsTitle"), t("mapScreen.permission.settingsBody"), [
      { text: t("common.cancel"), style: "cancel" },
      { text: t("mapScreen.action.openAppSettings"), onPress: geo.openAppSettings },
    ]);
  }, [geo, t]);

  const copyCoords = useCallback(async () => {
    if (!geo.fix) return;
    try {
      // P-04: las coordenadas precisas son un secreto (dicen dónde
      // está la persona): se copian con copySecret, que las marca
      // sensibles y las retira a los 60 s, no en plano.
      await copySecret(formatLatLon(geo.fix.latitude, geo.fix.longitude));
      setToast(t("mapScreen.action.copied"));
    } catch (e) {
      console.warn(`[maps] no se pudo copiar: ${e instanceof Error ? e.message : String(e)}`);
    }
  }, [geo.fix, t]);

  const fix = geo.fix;
  const pack = open.kind === "open" ? open.pack : null;
  // La leyenda filtra por las clases del pack solo cuando la lista ya
  // llegó; sin tabla de lugares (o aún cargando) no se filtra nada.
  const legendPlaces = pack && pack.meta.poiCount != null && places.length > 0 ? places : undefined;
  const outside = !!(pack && fix && !boundsContain(pack.meta.bounds, fix.longitude, fix.latitude));
  const heading = geo.heading;
  const headingDeg = heading ? (Number.isFinite(heading.declinationDeg) ? heading.trueDeg : heading.magneticDeg) : null;
  // M-115: la navegación recibe la viveza y la edad del fijo desde
  // geo (fixLive y fixAgeMs, expuestos por useGeo con esta partida;
  // la edad se mide desde que el fijo LLEGÓ, la vara de M-2, nunca
  // restando la hora de los satélites al reloj del sistema).
  const navFix = fix
    ? { latitude: fix.latitude, longitude: fix.longitude, accuracyM: fix.accuracyM, live: geo.fixLive, ageMs: geo.fixAgeMs }
    : null;
  // Rutas por calles (constructor 4): ruta, progreso y avisos de cada paso.
  const nav = useNavigation(pack, target, navFix, travelMode, (step, distance) => {
    if (!voiceRef.current || !target) return;
    const tt = (k: string, o?: Record<string, unknown>) => (o ? t(k, o) : t(k));
    const text = stepText(step, tt, placeTitle(target, (k) => t(k)));
    const said = distance > 15 ? t("mapScreen.route.voiceIn", { distance: spokenDistance(distance, lang, tt), text }) : text;
    // V-7: los avisos de ruta van con la voz del sistema, como la
    // práctica de RCP: con Kokoro, el reposo de 45 s del motor
    // soltaba el modelo entre avisos separados y cada aviso lo
    // reabría, pagando la apertura en el momento de avisar.
    void speakAloud(said, undefined, { systemVoiceOnly: true });
  });
  // N-10: la guía no se calla porque se apague la pantalla a mitad de camino.
  const reached = !!(target && fix && arrived(distanceM(fix.latitude, fix.longitude, target.lat, target.lon), fix.accuracyM ?? null));
  useGuideAwake(target !== null && !reached, fix);
  useEffect(() => () => stopSpeaking(), []);
  // La navegación: la cámara sigue a la persona hasta que arrastra el mapa.
  // De fábrica el norte queda arriba (los nombres de las calles van dibujados
  // en el mapa y girados se leerían al revés); girar es una elección.
  const [following, setFollowing] = useState(true);
  const [headingUp, setHeadingUp] = useState(false);
  useEffect(() => {
    if (target) setFollowing(true);
  }, [target]);
  const camera = useRef<number | null>(null);
  camera.current = headingUp ? cameraHeading(camera.current, headingDeg, travelMode, fix?.speedMps) : null;
  const canFollow = target !== null && following && fix !== null && !outside && !fixIsStale(navFix);
  const rotateDeg = canFollow ? camera.current : null;
  const follow = useMemo(() => (canFollow ? { rotateDeg } : null), [canFollow, rotateDeg]);
  // El corte entre lo andado y lo que falta avanza de cinco en cinco metros:
  // no se repinta la ruta entera con cada posición.
  const alongStep = nav.progress ? Math.floor(nav.progress.along / 5) * 5 : 0;
  const routePoints = nav.route?.points ?? null;
  const parts = useMemo(() => (routePoints ? splitRouteAt(routePoints, alongStep) : null), [routePoints, alongStep]);
  const breakFollow = useCallback(() => setFollowing(false), []);
  // Los créditos viven en la pantalla del mapa, fuera de la navegación.
  const openCredits = useCallback(() => {
    Alert.alert(t("mapScreen.credits.title"), t("mapScreen.credits.body"));
  }, [t]);
  const compassUnsure = heading && (heading.accuracy === "unreliable" || heading.accuracy === "low");

  const statusAction = (() => {
    switch (geo.status) {
      case "need-permission":
        return { label: t("mapScreen.action.allow"), onPress: () => void askLocation() };
      case "approximate-only":
        return geo.preciseBlocked
          ? { label: t("mapScreen.action.openAppSettings"), onPress: geo.openAppSettings }
          : { label: t("mapScreen.action.allowPrecise"), onPress: () => void askLocation() };
      case "blocked":
        return { label: t("mapScreen.action.openAppSettings"), onPress: geo.openAppSettings };
      case "gps-off":
        return { label: t("mapScreen.action.openGpsSettings"), onPress: geo.openGpsSettings };
      default:
        return null;
    }
  })();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <NidoIcon name="compass" size={20} />
          <Text style={styles.title} accessibilityRole="header">{t("mapScreen.title")}</Text>
        </View>
        <Pressable onPress={handleClose} hitSlop={8} style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel={t("common.done")}>
          <Text style={styles.closeBtnText}>{t("common.done")}</Text>
        </Pressable>
      </View>

      {target && pack ? (
        <NavigationView
          target={target}
          fix={navFix}
          headingDeg={headingDeg}
          lang={lang}
          nav={nav}
          mode={travelMode}
          onMode={(m) => {
            impact(ImpactFeedbackStyle.Light);
            setTravelMode(m);
          }}
          voice={voiceGuide}
          onVoice={(on) => {
            impact(ImpactFeedbackStyle.Light);
            setVoiceGuide(on);
            if (!on) stopSpeaking();
          }}
          onStop={() => {
            impact(ImpactFeedbackStyle.Light);
            setTarget(null);
            stopSpeaking();
          }}
          following={following}
          onResume={() => {
            impact(ImpactFeedbackStyle.Light);
            setFollowing(true);
          }}
          headingUp={headingUp}
          onHeadingUp={
            geo.hasCompass
              ? (on) => {
                  impact(ImpactFeedbackStyle.Light);
                  setHeadingUp(on);
                  if (on) setFollowing(true);
                }
              : undefined
          }
          mapTurnedDeg={rotateDeg}
        >
          <TileMapView
            pack={pack}
            fix={fix}
            headingDeg={headingDeg}
            recenterSignal={0}
            attribution={t("mapScreen.attribution")}
            onOpenCredits={openCredits}
            target={target}
            focusSignal={focus}
            route={parts?.left ?? null}
            routeDone={parts?.done ?? null}
            follow={follow}
            onFollowBreak={breakFollow}
            goalPin
          />
        </NavigationView>
      ) : (
      <ScrollView contentContainerStyle={styles.body}>
        {pack && (pack.meta.poiCount != null || pack.meta.graphVersion != null) ? (
          <SearchCard
            places={places}
            streets={streets}
            hasPlaces={pack.meta.poiCount != null}
            hasStreets={pack.meta.graphVersion != null}
            fix={fix}
            lang={lang}
            onNeedStreets={() => {
              if (streets.length > 0) return;
              void pack.router().then((r) => {
                if (r && openRef.current === pack) setStreets(streetIndex(r.graph));
              });
            }}
            onPick={(h) => {
              impact(ImpactFeedbackStyle.Medium);
              setTarget({ kind: h.kind, name: h.name, lat: h.lat, lon: h.lon });
              setFocus((n) => n + 1);
            }}
          />
        ) : null}
        <View style={[styles.mapBox, { height: mapHeight }]}>
          {pack ? (
            <TileMapView
              pack={pack}
              fix={fix}
              headingDeg={headingDeg}
              recenterSignal={recenter}
              attribution={t("mapScreen.attribution")}
              onOpenCredits={() => setShowCredits(true)}
              onLongPress={(lat, lon) => {
                impact(ImpactFeedbackStyle.Medium);
                setTarget({ kind: "pin", name: t("mapScreen.search.pin"), lat, lon });
                setFocus((n) => n + 1);
              }}
            />
          ) : (
            <View style={styles.mapEmpty}>
              <Text style={styles.muted}>
                {open.kind === "failed"
                  ? t("mapScreen.map.openFailed")
                  : open.kind === "opening"
                    ? t("mapScreen.status.checking")
                    : t("mapScreen.map.empty")}
              </Text>
            </View>
          )}
          <View style={styles.overlay} pointerEvents="box-none">
            <View style={styles.roseWrap}>
              <CompassRose headingDeg={headingDeg} size={80} />
            </View>
            {pack && fix ? (
              <Pressable
                onPress={() => setRecenter((n) => n + 1)}
                style={styles.recenterBtn}
                accessibilityRole="button"
                accessibilityLabel={t("mapScreen.action.recenter")}
              >
                <Text style={styles.recenterText}>{t("mapScreen.action.recenter")}</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
        {outside ? <Text style={styles.notice}>{t("mapScreen.map.outside")}</Text> : null}

        {pack ? (
          <>
            <View style={styles.legendBtnRow}>
              <Pressable
                onPress={() => setLegendOpen((v) => !v)}
                style={styles.actionBtn}
                accessibilityRole="button"
                accessibilityState={{ expanded: legendOpen }}
                accessibilityLabel={t("mapScreen.legend.button")}
              >
                <Text style={styles.actionText}>
                  {t("mapScreen.legend.button")} {legendOpen ? "▾" : "▸"}
                </Text>
              </Pressable>
            </View>
            {legendOpen ? <LegendCard builderVersion={builderVersionOf(pack.meta.builder)} places={legendPlaces} /> : null}
          </>
        ) : null}

        {pack && places.length > 0 ? (
          <PlacesCard
            places={places}
            fix={fix}
            headingDeg={headingDeg}
            lang={lang}
            onGo={(p) => {
              impact(ImpactFeedbackStyle.Medium);
              setTarget(p);
              setFocus((n) => n + 1);
            }}
          />
        ) : null}
        {pack && places.length === 0 && pack.meta.poiCount === null ? (
          <Text style={styles.muted}>{t("mapScreen.places.oldPack")}</Text>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardText} accessibilityLiveRegion="polite">{t(STATUS_KEY[geo.status])}</Text>
          {statusAction ? (
            <Pressable onPress={statusAction.onPress} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={statusAction.label}>
              <Text style={styles.actionText}>{statusAction.label}</Text>
            </Pressable>
          ) : null}
          {fix ? (
            <>
              <Text style={styles.coords} selectable>{formatLatLon(fix.latitude, fix.longitude)}</Text>
              <Text style={styles.cardText} selectable>{formatDms(fix.latitude, fix.longitude)}</Text>
              <Text style={styles.muted}>{t("mapScreen.gps.accuracy", { meters: roundedAccuracyM(fix.accuracyM) })}</Text>
              {typeof fix.mslAltitudeM === "number" ? (
                <Text style={styles.muted}>{t("mapScreen.gps.altitudeMsl", { meters: Math.round(fix.mslAltitudeM) })}</Text>
              ) : typeof fix.ellipsoidAltitudeM === "number" ? (
                <Text style={styles.muted}>{t("mapScreen.gps.altitudeEllipsoid", { meters: Math.round(fix.ellipsoidAltitudeM) })}</Text>
              ) : null}
              {typeof fix.speedMps === "number" && fix.speedMps > 0.5 ? (
                <Text style={styles.muted}>{t("mapScreen.gps.speed", { kmh: Math.round(fix.speedMps * 3.6) })}</Text>
              ) : null}
              <Pressable onPress={() => void copyCoords()} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={t("mapScreen.action.copy")}>
                <Text style={styles.actionText}>{t("mapScreen.action.copy")}</Text>
              </Pressable>
            </>
          ) : null}
          {/* M-1 (auditoría en solo lectura): -1 es «aún no se sabe», no un número. */}
          {geo.gps && geo.gps.enabled && geo.gps.satellitesVisible >= 0 && geo.gps.satellitesUsed >= 0 ? (
            <Text style={styles.muted}>{t("mapScreen.gps.satellites", { used: geo.gps.satellitesUsed, visible: geo.gps.satellitesVisible })}</Text>
          ) : null}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("mapScreen.compass.title")}</Text>
          {!geo.hasCompass ? (
            <Text style={styles.cardText}>{t("mapScreen.compass.none")}</Text>
          ) : heading && headingDeg !== null ? (
            <>
              <Text style={styles.coords}>
                {t("mapScreen.compass.heading", {
                  degrees: Math.round(headingDeg) % 360,
                  cardinal: t(`mapScreen.cardinal.${cardinalOf(headingDeg)}`),
                })}
              </Text>
              <Text style={styles.muted}>
                {Number.isFinite(heading.declinationDeg) ? t("mapScreen.compass.trueNorth") : t("mapScreen.compass.magneticNorth")}
              </Text>
              {compassUnsure ? <Text style={styles.notice}>{t("mapScreen.compass.calibrate")}</Text> : null}
            </>
          ) : (
            <Text style={styles.muted}>{t("mapScreen.status.checking")}</Text>
          )}
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>{t("mapScreen.packs.title")}</Text>
          {ranked.length === 0 ? <Text style={styles.cardText}>{t("mapScreen.packs.none")}</Text> : null}
          {ranked.map((asset) => {
            const dl = getDownloadState(asset.id);
            const isPresent = present[asset.id] ?? false;
            const covers = here ? packCovers(asset, here.lat, here.lon) : false;
            const showing = shownId === asset.id && open.kind === "open";
            return (
              <View key={asset.id} style={styles.packRow}>
                <Text style={styles.packName}>{asset.label}</Text>
                {asset.description ? <Text style={styles.muted}>{catalogDescription(t, asset)}</Text> : null}
                {covers ? <Text style={styles.covers}>{t("mapScreen.packs.covers")}</Text> : null}
                {dl?.downloading ? (
                  <Text style={styles.muted}>{t("mapScreen.packs.downloading", { percent: Math.round((dl.progress ?? 0) * 100) })}</Text>
                ) : null}
                {outdated[asset.id] && !dl?.downloading ? (
                  <Text style={styles.notice}>{t("mapScreen.packs.outdated")}</Text>
                ) : null}
                {dl?.error && !dl.downloading ? (
                  <Text style={styles.notice}>{t("mapScreen.packs.failed", { error: dl.error })}</Text>
                ) : null}
                <View style={styles.packActions}>
                  {isPresent ? (
                    <>
                      {showing ? (
                        <Text style={styles.covers}>{t("mapScreen.packs.showing")}</Text>
                      ) : (
                        <Pressable onPress={() => setSelectedId(asset.id)} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={`${t("mapScreen.packs.use")}: ${asset.label}`}>
                          <Text style={styles.actionText}>{t("mapScreen.packs.use")}</Text>
                        </Pressable>
                      )}
                      {outdated[asset.id] && !dl?.downloading ? (
                        <Pressable
                          onPress={() => void download(asset)}
                          style={styles.actionBtn}
                          accessibilityRole="button"
                          accessibilityLabel={`${t("mapScreen.packs.update", { size: formatBytes(asset.sizeBytes, lang) })}: ${asset.label}`}
                        >
                          <Text style={styles.actionText}>{t("mapScreen.packs.update", { size: formatBytes(asset.sizeBytes, lang) })}</Text>
                        </Pressable>
                      ) : null}
                      {dl?.downloading ? null : (
                        <Pressable onPress={() => confirmRemove(asset)} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={`${t("mapScreen.packs.remove")}: ${asset.label}`}>
                          <Text style={styles.actionText}>{t("mapScreen.packs.remove")}</Text>
                        </Pressable>
                      )}
                    </>
                  ) : dl?.downloading ? null : (
                    <Pressable
                      onPress={() => void download(asset)}
                      style={styles.actionBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`${t("mapScreen.packs.download", { size: formatBytes(asset.sizeBytes, lang) })}: ${asset.label}`}
                    >
                      <Text style={styles.actionText}>{t("mapScreen.packs.download", { size: formatBytes(asset.sizeBytes, lang) })}</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
          <Text style={styles.muted}>{t("mapScreen.packs.addHint")}</Text>
          <View style={styles.packActions}>
            <Pressable
              onPress={() => void addMap()}
              style={styles.actionBtn}
              accessibilityRole="button"
              accessibilityLabel={t("mapScreen.packs.add")}
              disabled={addingMap}
            >
              <Text style={styles.actionText}>{addingMap ? t("mapScreen.packs.addChecking") : t("mapScreen.packs.add")}</Text>
            </Pressable>
          </View>
        </View>

        {showCredits ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t("mapScreen.credits.title")}</Text>
            <Text style={styles.cardText}>{t("mapScreen.credits.body")}</Text>
            {pack?.meta.osmDataDate ? <Text style={styles.muted}>{t("mapScreen.credits.date", { date: pack.meta.osmDataDate })}</Text> : null}
            <Text style={styles.muted}>{t("mapScreen.credits.where")}</Text>
            {pack ? (
              <>
                <Text style={styles.muted}>{t("mapScreen.credits.pack")}</Text>
                <Text style={styles.muted} selectable>{pack.meta.attribution}</Text>
                <Text style={styles.muted} selectable>{pack.meta.license}</Text>
              </>
            ) : null}
            <Pressable onPress={() => setShowCredits(false)} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={t("mapScreen.action.closeCredits")}>
              <Text style={styles.actionText}>{t("mapScreen.action.closeCredits")}</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={() => setShowCredits(true)} style={styles.linkBtn} accessibilityRole="button" accessibilityLabel={t("mapScreen.action.credits")}>
            <Text style={styles.linkText}>{t("mapScreen.action.credits")}</Text>
          </Pressable>
        )}

        <Text style={styles.offline}>{t("mapScreen.offline")}</Text>
      </ScrollView>
      )}
      <Toast message={toast} onHide={() => setToast(null)} />
    </View>
  );
}

const getStyles = (colors: Colors, typography: Typography) => {
  const k = kitColors(colors.id);
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg.black },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: calmSpacing.comfortable,
      paddingVertical: calmSpacing.comfortable,
      borderBottomWidth: 1,
      borderBottomColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
      ...calmShadows.none,
    },
    headerLeft: { flexDirection: "row", alignItems: "center", gap: calmSpacing.cozy, flex: 1 },
    title: { ...typography.ui.title, color: colors.text.heading },
    closeBtn: {
      paddingHorizontal: calmSpacing.cozy,
      paddingVertical: calmSpacing.tight,
      borderRadius: 9999,
      minHeight: 48,
      justifyContent: "center",
      backgroundColor: k.accentSoft,
    },
    closeBtnText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    body: { padding: calmSpacing.comfortable, gap: calmSpacing.comfortable, paddingBottom: calmSpacing.generous },
    mapBox: {
      borderRadius: 16,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    mapEmpty: { flex: 1, alignItems: "center", justifyContent: "center", padding: calmSpacing.comfortable },
    overlay: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, justifyContent: "space-between", padding: calmSpacing.cozy },
    roseWrap: { alignSelf: "flex-end" },
    recenterBtn: {
      alignSelf: "flex-start",
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      backgroundColor: k.accentSoft,
      marginBottom: calmSpacing.generous,
    },
    recenterText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    card: {
      padding: calmSpacing.comfortable,
      borderRadius: 16,
      gap: calmSpacing.tight,
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    cardTitle: { ...typography.ui.title, color: colors.text.heading },
    cardText: { ...typography.ui.body, color: colors.text.primary },
    coords: { ...typography.ui.title, color: colors.text.heading },
    muted: { ...typography.ui.caption, color: colors.text.secondary },
    notice: { ...typography.ui.caption, color: k.accentText },
    covers: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    actionBtn: {
      alignSelf: "flex-start",
      minHeight: 48,
      justifyContent: "center",
      paddingHorizontal: calmSpacing.comfortable,
      borderRadius: 9999,
      backgroundColor: k.accentSoft,
    },
    actionText: { ...typography.ui.caption, color: k.accentText, fontWeight: "700" },
    legendBtnRow: { flexDirection: "row", justifyContent: "flex-end" },
    packRow: { gap: calmSpacing.tight, paddingTop: calmSpacing.cozy, borderTopWidth: 1, borderTopColor: colors.border.default },
    packName: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    packActions: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.cozy, alignItems: "center" },
    linkBtn: { minHeight: 48, justifyContent: "center", alignSelf: "flex-start" },
    linkText: { ...typography.ui.caption, color: k.accentText, textDecorationLine: "underline" },
    offline: { ...typography.ui.caption, color: colors.text.secondary },
  });
};
