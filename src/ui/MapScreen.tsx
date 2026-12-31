/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Alert } from "./kit/alert";
import { TopBar } from "./kit/TopBar";
import { useTranslation } from "react-i18next";
import { copySecret } from "../utils/secretClipboard";
import { Pressable } from "./components/Pressable";
import { Toast } from "./Toast";
import { useTheme } from "./theme";
import { kitColors } from "./kit/colors";
import type { Colors } from "./theme/colors";
import type { Typography } from "./theme/typography";
import { calmSpacing } from "./theme/calm";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { deleteDownloadedModel, discardPartialDownload, downloadUntilSettled, getDownloadState, listDownloadStates, subscribeDownloads } from "../services/downloadManager";
import { importMapFromFile } from "../services/mapPackImporter";
import type { MapImportRejection, MapInstallKind } from "../models/mapPackImport";
import { ModelManager } from "../models/ModelManager";
import { formatBytes } from "../models/downloadErrors";
import { catalogDescription } from "../models/catalogDescription";
import { catalogName } from "../models/catalogName";
import { displayLang, formatInt } from "../utils/safeFormat";
import type { CatalogModel } from "../models/manifest";
import { useGeo, type CompassState, type HeadingState } from "../maps/useGeo";
import { derivedSource, useSource, type Source } from "../maps/source";
import { openMapPack, type OpenMapPack } from "../maps/mbtiles";
import { groupMapPacks, mapPackBounds, mapPacks, packCovers, rankMapPacks, type MapCountry } from "../maps/mapPacks";
import { boundsContain, type Bounds } from "../maps/tileMath";
import type { ScoredHit } from "../maps/search";
import { formatShortLength, formatSpeed } from "../maps/distance";
import { formatDecimal as formatLatLon, formatDms } from "../maps/coords";
import { cardinalOf } from "../maps/heading";
import { roundedAccuracyM, type GeoStatus } from "../maps/geoStatus";
import { TileMapView, type MapTap } from "./maps/TileMapView";
import { NidoIcon } from "./components/icons/NidoIcon";
import { CompassRose } from "./maps/CompassRose";
import { NavigationView, type StartFrom } from "./maps/NavigationView";
import { cameraHeading, walkedPart } from "../maps/navMath";
import { DestinationCard, MapFoot } from "./maps/DestinationCard";
import { LegendCard, placeTitle, spokenDistance, stepText } from "./maps/PlacesPanel";
import { SharePoint, type PointToShare } from "./maps/SharePoint";
import { useGuideAwake } from "./maps/useGuideAwake";
import { fixIsStale, useNavigation } from "./maps/useNavigation";
import type { GeoPoint, TravelMode } from "../maps/routing";
import { speakAloud, stopSpeaking } from "../voice/tts";
import { NEIGHBOUR_REACH_M, placesAround } from "../maps/neighbourPlaces";
import { arrived, builderVersionOf, distanceM, nearestPlaces, type Place } from "../maps/places";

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
  | { kind: "failed"; id: string; reason: "missing" | "untrusted" | "not-a-map-pack" | "error" };

const STATUS_KEY: Record<GeoStatus, string> = {
  checking: "mapScreen.status.checking",
  "need-permission": "mapScreen.status.needPermission",
  blocked: "mapScreen.status.blocked",
  "approximate-only": "mapScreen.status.approximateOnly",
  "gps-off": "mapScreen.status.gpsOff",
  "no-gps": "mapScreen.status.noGps",
  unavailable: "mapScreen.status.unavailable",
  searching: "mapScreen.status.searching",
  "last-known": "mapScreen.status.lastKnown",
  live: "mapScreen.status.live",
  error: "mapScreen.status.error",
};

/** El constructor dibuja los lugares desde este zoom: antes, un toque no puede referirse a uno. */
const PLACES_ZOOM = 14;
/** Hasta dónde llega un dedo, en puntos de pantalla. */
const TAP_REACH = 24;
/** Las distancias de la lista se rehacen al moverse esto, no con cada temblor del GPS. */
const STEADY_M = 10;

/** B-2 y B-4: lo que dice la brújula mientras no hay lectura. */
function roseState(hasCompass: boolean, compass: CompassState | undefined): "waiting" | "none" | "failed" {
  if (!hasCompass || compass === "none") return "none";
  return compass === "failed" ? "failed" : "waiting";
}

/** La rosa y la tarjeta de la brújula: lo único de esta pantalla que cambia con cada giro. */
function LiveRose({ heading, state }: { heading: Source<number | null>; state: "waiting" | "none" | "failed" }) {
  return <CompassRose headingDeg={useSource(heading)} size={80} unknown={state} />;
}

type Styles = ReturnType<typeof getStyles>;

function CompassReading({ heading, state, styles }: { heading: Source<HeadingState | null>; state: "waiting" | "none" | "failed"; styles: Styles }) {
  const { t } = useTranslation();
  const h = useSource(heading);
  // B-2 y B-3: sin lectura, lo que pasa con la brújula (no «Comprobando el GPS.»).
  if (!h) {
    const key = state === "none" ? "mapScreen.compass.none" : state === "failed" ? "mapScreen.compass.failed" : "mapScreen.compass.waiting";
    return <Text style={state === "waiting" ? styles.muted : styles.cardText}>{t(key)}</Text>;
  }
  return (
    <>
      <Text style={styles.coords}>
        {t("mapScreen.compass.heading", {
          degrees: Math.round(h.trueDeg) % 360,
          cardinal: t(`mapScreen.cardinal.${cardinalOf(h.trueDeg)}`),
        })}
      </Text>
      <Text style={styles.muted}>
        {Number.isFinite(h.declinationDeg) ? t("mapScreen.compass.trueNorth") : t("mapScreen.compass.magneticNorth")}
      </Text>
      {h.accuracy === "unreliable" || h.accuracy === "low" ? <Text style={styles.notice}>{t("mapScreen.compass.calibrate")}</Text> : null}
    </>
  );
}

export function MapScreen({
  onClose,
  openAt = null,
}: {
  onClose: () => void;
  /** Un punto que llegó en un mensaje: se abre el mapa que lo cubre y se enseña. */
  openAt?: Place | null;
}) {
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
  // MN-6: la zona que trae de verdad el fichero de cada pack ya abierto. Con
  // una versión vieja instalada, la del catálogo (la nueva) puede ser mayor:
  // decir «cubre el lugar» o abrir un punto con ella sería prometer de más.
  const [fileBounds, setFileBounds] = useState<Record<string, Bounds>>({});
  // M-114: el destino de una guía que se paró porque el mapa que se abrió no lo cubre.
  const [lostTarget, setLostTarget] = useState<{ place: Place; map: CatalogModel } | null>(null);
  // MN-2: el pack trae red de calles y no se pudo leer (se dice, no se calla).
  const [streetsBroken, setStreetsBroken] = useState(false);
  const [recenter, setRecenter] = useState(0);
  const [showCredits, setShowCredits] = useState(false);
  // La leyenda va pegada al mapa, bajo su botón; nace abierta.
  const [legendOpen, setLegendOpen] = useState(true);
  const openRef = useRef<OpenMapPack | null>(null);
  // 0.1.151, «Lugares cerca»: los puntos del pack abierto, el lugar al que
  // se va y la señal para encuadrarlo en el mapa.
  const [places, setPlaces] = useState<Place[]>([]);
  /** Los de los mapas vecinos que hay en el teléfono: el hospital más cercano puede estar en el de al lado. */
  const [around, setAround] = useState<Place[]>([]);
  const [target, setTarget] = useState<Place | null>(null);
  const [focus, setFocus] = useState(0);
  const [travelMode, setTravelMode] = useState<TravelMode>("foot");
  // El punto tocado en el mapa, y la salida elegida a mano para ver una ruta
  // sin estar ahí (2026-12-21: con el mapa de San Diego abierto desde
  // Arizona, «Ir» no podía enseñar más que una flecha de cientos de km).
  const [marked, setMarked] = useState<Place | null>(null);
  const [start, setStart] = useState<GeoPoint | null>(null);
  /** Lo que se manda a un contacto: un punto, o «me», dónde está la persona. */
  const [sharing, setSharing] = useState<PointToShare | "me" | null>(null);
  const [asked, setAsked] = useState<Place | null>(openAt);
  /** Los países de la lista de mapas que la persona abrió o cerró a mano. */
  const [countryOpen, setCountryOpen] = useState<Partial<Record<MapCountry, boolean>>>({});
  const centerRef = useRef<(() => GeoPoint) | null>(null);
  const [voiceGuide, setVoiceGuide] = useState(false);
  const voiceRef = useRef(voiceGuide);
  voiceRef.current = voiceGuide;
  const { height: windowHeight } = useWindowDimensions();
  // El mapa ocupa algo más de la mitad de la pantalla (antes 340 fijos).
  const mapHeight = Math.max(340, Math.round(windowHeight * 0.55));

  const catalog = useMemo(() => mapPacks(), []);
  const here = geo.fix ? { lat: geo.fix.latitude, lon: geo.fix.longitude } : null;
  // MN-6: la zona de un pack es la de su fichero si ya se abrió; si no, la del catálogo.
  const zoneOf = useCallback((p: CatalogModel): Bounds | null => fileBounds[p.id] ?? mapPackBounds(p), [fileBounds]);
  const covers = useCallback(
    (p: CatalogModel, lat: number, lon: number) => {
      const b = fileBounds[p.id];
      return b ? boundsContain(b, lon, lat) : packCovers(p, lat, lon);
    },
    [fileBounds]
  );
  // MN-6: la versión nueva del pack cubre el punto y la que hay en el
  // teléfono, no: hay que actualizarlo para verlo.
  const updateCovers = useCallback(
    (p: CatalogModel, lat: number, lon: number) => outdated[p.id] === true && !!fileBounds[p.id] && !covers(p, lat, lon) && packCovers(p, lat, lon),
    [outdated, fileBounds, covers]
  );
  const ranked = useMemo(
    () => rankMapPacks(catalog, here, zoneOf),
    // Reordenar solo cuando la posición cambia de verdad (cada ~0,01°).
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, zoneOf, here ? Math.round(here.lat * 100) : null, here ? Math.round(here.lon * 100) : null]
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

  // Un punto pedido que cubren varios mapas: el instalado donde queda más
  // adentro y, si no hay ninguno, el mejor para bajar.
  const askedCovering = asked ? rankMapPacks(catalog, asked, zoneOf).filter((p) => covers(p, asked.lat, asked.lon)) : [];
  const askedPack = askedCovering.find((p) => present[p.id]) ?? askedCovering[0];
  // Sin elección del usuario, se enseña el primer pack descargado según el
  // orden (el que cubre dónde estás, si lo hay).
  const autoId = (askedPack && present[askedPack.id] ? askedPack.id : null) ?? selectedId ?? ranked.find((p) => present[p.id])?.id ?? null;
  // M-114 y MN-3: con un destino elegido (o una guía en marcha), el mapa en
  // pantalla no cambia solo: ni porque la posición entre en otro mapa, ni
  // porque acabe de bajarse otro. Solo cambia si el que se enseña desaparece.
  const heldRef = useRef<string | null>(null);
  const held = target !== null && heldRef.current !== null && present[heldRef.current] === true ? heldRef.current : null;
  const shownId = held ?? autoId;
  heldRef.current = shownId;
  const targetRef = useRef(target);
  targetRef.current = target;
  const shownRef = useRef(shownId);
  shownRef.current = shownId;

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
        const fileZone = res.pack.meta.bounds;
        setFileBounds((m) => {
          const b = m[asset.id];
          return b && b.west === fileZone.west && b.south === fileZone.south && b.east === fileZone.east && b.north === fileZone.north
            ? m
            : { ...m, [asset.id]: fileZone };
        });
        setStreetsBroken(false);
        // M-114: cambiar de pack no corta la guía si el destino sigue
        // dentro del mapa nuevo; se limpia solo si queda fuera (guiar
        // hacia un punto que el mapa nuevo no cubre sería la mentira), y
        // entonces se dice, para que la guía no desaparezca sin más.
        const inside = <P extends GeoPoint>(p: P | null) => (p && boundsContain(fileZone, p.lon, p.lat) ? p : null);
        const lost = targetRef.current && !inside(targetRef.current) ? targetRef.current : null;
        if (lost) {
          stopSpeaking();
          setLostTarget({ place: lost, map: asset });
        }
        setTarget(inside);
        setStart(inside);
        setMarked(null);
        setPlaces([]);
        void res.pack.places().then((list) => {
          if (!cancelled && openRef.current === res.pack) setPlaces(list);
        });
      } else {
        console.warn(`[maps] no se pudo abrir ${asset.id}: ${res.reason}${res.detail ? ` (${res.detail})` : ""}`);
        setOpen({ kind: "failed", id: asset.id, reason: res.reason });
        // B-12: si el fichero ya no está (o no pasa la puerta), la fila de
        // la lista se pone al día y ofrece bajarlo, en vez de «Borrar».
        if (res.reason === "missing" || res.reason === "untrusted") void refreshPresence();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [shownId, catalog, reopen, refreshPresence]);

  useEffect(
    () => () => {
      const last = openRef.current;
      openRef.current = null;
      if (last) void last.close();
    },
    []
  );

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
        if (shownRef.current === asset.id) {
          // El mapa en pantalla es el que se actualizó: se relee el fichero nuevo.
          setReopen((n) => n + 1);
        } else if (targetRef.current !== null) {
          // MN-3: a mitad de una guía, otro mapa que acaba de bajarse no
          // se pone en pantalla ni la corta: se avisa y queda en la lista.
          setToast(t("mapScreen.packs.readyLater", { name: catalogName(t, asset) }));
        } else {
          setSelectedId(asset.id);
          setReopen((n) => n + 1);
        }
      }
    },
    [refreshPresence, t]
  );

  const remove = useCallback(
    async (asset: CatalogModel) => {
      impact(ImpactFeedbackStyle.Light);
      // B-11: el borrado se llama con `void` desde la alerta: un fallo
      // aquí no lo veía nadie y el mapa seguía en la lista sin decir por qué.
      try {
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
        setToast(t("mapScreen.packs.removed"));
      } catch (e) {
        console.warn(`[maps] no se pudo borrar ${asset.id}: ${e instanceof Error ? e.message : String(e)}`);
        setToast(t("mapScreen.packs.removeFailed"));
      } finally {
        // Lo que haya quedado en el teléfono, tal cual: la fila no miente.
        await refreshPresence().catch(() => undefined); // silencio-justificado: refreshPresence ya avisa de cada mapa que no pudo comprobar
      }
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
          t(kind === "update" ? "mapScreen.packs.addUpdateBody" : "mapScreen.packs.addBody", { name: catalogName(t, entry) }),
          [
            { text: t("common.cancel"), style: "cancel", onPress: () => resolve(false) },
            { text: t(kind === "update" ? "common.update" : "common.add"), onPress: () => resolve(true) },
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
            name: catalogName(t, outcome.entry),
          })
        );
      } else if (outcome.status === "already-current") {
        setToast(t("mapScreen.packs.addCurrent", { name: catalogName(t, outcome.entry) }));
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
  // El rumbo no es estado de esta pantalla: cambia hasta 20 veces por segundo
  // y lo lee solo quien gira (source.ts). trueDeg ya es el magnético si aún
  // no hay posición con la que corregirlo.
  const heading = useMemo(() => derivedSource(geo.heading, (h) => (h ? h.trueDeg : null)), [geo.heading]);
  // M-115: la navegación recibe la viveza y la edad del fijo desde
  // geo (fixLive y fixAgeMs, expuestos por useGeo con esta partida;
  // la edad se mide desde que el fijo LLEGÓ, la vara de M-2, nunca
  // restando la hora de los satélites al reloj del sistema).
  const navFix = fix
    ? { latitude: fix.latitude, longitude: fix.longitude, accuracyM: fix.accuracyM, live: geo.fixLive, ageMs: geo.fixAgeMs }
    : null;
  const fixNow = geo.fixLive && !fixIsStale(navFix);
  // Con red de calles, quien no está en el mapa puede tocar de dónde saldría.
  const canPickStart = pack?.meta.graphVersion != null;
  const from: StartFrom = start ? "chosen" : !canPickStart ? "gps" : outside ? "outside" : fix ? "gps" : "waiting";
  // La ruta sale del punto elegido o de la posición, si está en este mapa.
  const routeFix = useMemo(() => (start ? { latitude: start.lat, longitude: start.lon, live: true, ageMs: 0 } : null), [start]);
  // Rutas por calles (constructor 4): ruta, progreso y avisos de cada paso.
  const nav = useNavigation(pack, target, routeFix ?? (from === "outside" ? null : navFix), travelMode, start, (step, distance) => {
    // Mirando una ruta de antemano no se da ninguna indicación en voz alta.
    if (!voiceRef.current || !target || start) return;
    const tt = (k: string, o?: Record<string, unknown>) => (o ? t(k, o) : t(k));
    const text = stepText(step, tt, placeTitle(target, (k) => t(k)), (m) => spokenDistance(m, lang, tt));
    const said = distance > 15 ? t("mapScreen.route.voiceIn", { distance: spokenDistance(distance, lang, tt), text }) : text;
    // V-7: los avisos de ruta van con la voz del sistema, como la
    // práctica de RCP: con Kokoro, el reposo de 45 s del motor
    // soltaba el modelo entre avisos separados y cada aviso lo
    // reabría, pagando la apertura en el momento de avisar.
    void speakAloud(said, undefined, { systemVoiceOnly: true });
  });
  // N-10: la guía no se calla porque se apague la pantalla a mitad de camino.
  const reached = !!(target && fix && arrived(distanceM(fix.latitude, fix.longitude, target.lat, target.lon), fix.accuracyM ?? null));
  // MN-5: fuera del mapa no hay guía que seguir (falta tocar la salida): la pantalla se apaga como siempre.
  useGuideAwake(target !== null && !start && !reached && !outside, fix);
  useEffect(() => () => stopSpeaking(), []);
  // La navegación: la cámara sigue a la persona hasta que arrastra el mapa.
  // De fábrica el norte queda arriba (los nombres de las calles van dibujados
  // en el mapa y girados se leerían al revés); girar es una elección.
  const [following, setFollowing] = useState(true);
  const [headingUp, setHeadingUp] = useState(false);
  useEffect(() => {
    if (target) setFollowing(true);
  }, [target]);
  const motion = useRef({ mode: travelMode, speed: fix?.speedMps });
  motion.current = { mode: travelMode, speed: fix?.speedMps };
  const camera = useMemo(
    () => derivedSource<number | null, number | null>(heading, (deg, prev) => cameraHeading(prev, deg, motion.current.mode, motion.current.speed)),
    // Al volver a encender el giro se empieza sin rumbo retenido.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [heading, headingUp]
  );
  const canFollow = target !== null && !start && following && fix !== null && !outside && !fixIsStale(navFix);
  const turned = canFollow && headingUp ? camera : null;
  const follow = useMemo(() => (canFollow ? { turn: turned } : null), [canFollow, turned]);
  // Lo andado avanza de cinco en cinco metros: no se repinta con cada posición.
  const alongStep = nav.progress && !start ? Math.floor(nav.progress.along / 5) * 5 : 0;
  const routePoints = nav.route?.points ?? null;
  const walked = useMemo(() => (routePoints ? walkedPart(routePoints, alongStep) : null), [routePoints, alongStep]);
  const breakFollow = useCallback(() => setFollowing(false), []);

  // Tu posición para medir distancias, si está en este mapa: cambia al moverte
  // de verdad, no con cada fijo del GPS.
  const steady = useRef<GeoPoint | null>(null);
  if (!fix || outside) steady.current = null;
  else if (!steady.current || distanceM(steady.current.lat, steady.current.lon, fix.latitude, fix.longitude) >= STEADY_M) {
    steady.current = { lat: fix.latitude, lon: fix.longitude };
  }
  const hereInMap = steady.current;

  const goTo = useCallback((place: Place) => {
    impact(ImpactFeedbackStyle.Medium);
    setLostTarget(null);
    setMarked(null);
    setStart(null);
    setSharing(null);
    setTarget(place);
    setFocus((n) => n + 1);
  }, []);
  // Un lugar que está en el mapa de al lado: se abre ese mapa y queda marcado, con su «Ir aquí».
  const goAnywhere = useCallback(
    (place: Place) => {
      if (pack && !boundsContain(pack.meta.bounds, place.lon, place.lat)) setAsked(place);
      else goTo(place);
    },
    [goTo, pack]
  );
  const aroundLat = here ? Math.round(here.lat * 100) / 100 : null;
  const aroundLon = here ? Math.round(here.lon * 100) / 100 : null;
  useEffect(() => {
    let cancelled = false;
    setAround([]);
    if (!pack || aroundLat === null || aroundLon === null) return;
    const zone = pack.meta.bounds;
    void placesAround(pack.id, { lat: aroundLat, lon: aroundLon }, (p) => boundsContain(zone, p.lon, p.lat), NEIGHBOUR_REACH_M, {
      packs: catalog,
      installed: async (p) => present[p.id] === true,
      openPack: async (p) => {
        const r = await openMapPack(p);
        return r.ok ? r.pack : null;
      },
    }).then(
      (list) => {
        if (!cancelled) setAround(list);
      },
      (e: unknown) => console.warn(`[maps] lugares de los mapas vecinos: ${e instanceof Error ? e.message : String(e)}`)
    );
    return () => {
      cancelled = true;
    };
  }, [pack, aroundLat, aroundLon, catalog, present]);
  const mapCenter = useCallback(() => centerRef.current?.() ?? null, []);
  // MN-2: un pack que trae red de calles y devuelve null es que no se pudo leer.
  const streetsOf = useCallback(async () => {
    if (!pack) return null;
    const router = await pack.router();
    if (openRef.current === pack) setStreetsBroken(router === null && pack.meta.graphVersion != null);
    return router;
  }, [pack]);
  const warmStreets = useCallback(() => void streetsOf(), [streetsOf]);
  const searchPack = useCallback(
    async (query: string, near: GeoPoint | null, limit: number, onNamed?: (hits: ScoredHit[]) => void) => {
      if (!pack) return [];
      // MN-9: los nombres (SQLite, al momento) no esperan a que se monte la
      // red de calles, y un fallo de las calles no se lleva los nombres.
      const named = pack.named(query, (k) => t(`mapScreen.poi.${k}`), near);
      void named.then((hits) => onNamed?.(hits), () => undefined);
      const [byName, streets] = await Promise.allSettled([named, streetsOf().then((r) => r?.searchStreets(query, near, limit) ?? [])]);
      if (streets.status === "rejected") {
        console.warn(`[maps] calles: ${streets.reason instanceof Error ? streets.reason.message : String(streets.reason)}`);
      }
      return [...(byName.status === "fulfilled" ? byName.value : []), ...(streets.status === "fulfilled" ? streets.value : [])];
    },
    [pack, t, streetsOf]
  );
  const pinName = t("mapScreen.search.pin");
  const goToPoint = useCallback((lat: number, lon: number) => goTo({ kind: "pin", name: pinName, lat, lon }), [goTo, pinName]);
  const markPoint = useCallback(
    (at: MapTap) => {
      impact(ImpactFeedbackStyle.Light);
      const near = at.zoom >= PLACES_ZOOM ? nearestPlaces(places, at.lat, at.lon, { limit: 1 })[0] : undefined;
      const touched = near && near.distanceM <= TAP_REACH * at.metersPerPoint;
      setMarked(
        touched
          ? { kind: near.kind, name: near.name, lat: near.lat, lon: near.lon }
          : { kind: "pin", name: pinName, lat: at.lat, lon: at.lon }
      );
    },
    [places, pinName]
  );
  const pickStart = useCallback((at: MapTap) => {
    impact(ImpactFeedbackStyle.Medium);
    setStart({ lat: at.lat, lon: at.lon });
    setFocus((n) => n + 1);
  }, []);
  const openCreditsCard = useCallback(() => setShowCredits(true), []);
  // El punto de un mensaje queda tocado en el mapa, con su «Ir aquí»: ir es
  // cosa de la persona, no de quien se lo mandó.
  useEffect(() => {
    if (!asked || !pack || !boundsContain(pack.meta.bounds, asked.lon, asked.lat)) return;
    // El punto queda marcado en el mapa que lo trae de verdad (MN-6).
    setSelectedId(pack.id);
    setMarked(asked);
    setFocus((n) => n + 1);
    setAsked(null);
  }, [asked, pack]);
  const sharePlace = useCallback((place: Place) => {
    impact(ImpactFeedbackStyle.Light);
    setSharing({ place });
  }, []);
  const closeSharing = useCallback(() => setSharing(null), []);
  const clearMark = useCallback(() => setMarked(null), []);
  // Los créditos viven en la pantalla del mapa, fuera de la navegación.
  const openCredits = useCallback(() => {
    Alert.alert(t("mapScreen.credits.title"), t("mapScreen.credits.body"));
  }, [t]);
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

  // Sin ningún mapa en el teléfono, lo primero es la lista para bajar uno: antes
  // un marco vacío ocupaba la pantalla y la lista quedaba fuera de la vista.
  const noMap = open.kind === "none";
  const shownAsset = pack ? catalog.find((p) => p.id === pack.id) : undefined;
  // MN-6: el punto de un mensaje cae en la versión nueva de un mapa que está instalado en su versión vieja.
  const askedOld = asked ? catalog.find((p) => present[p.id] && updateCovers(p, asked.lat, asked.lon)) : undefined;
  const packRow = (asset: CatalogModel) => {
    const dl = getDownloadState(asset.id);
    const isPresent = present[asset.id] ?? false;
    // MN-6: «cubre el lugar» con la zona del fichero que hay, no la del catálogo nuevo.
    const coversHere = here ? covers(asset, here.lat, here.lon) : false;
    const showing = shownId === asset.id && open.kind === "open";
    return (
      <View key={asset.id} style={styles.packRow}>
        <Text style={styles.packName}>{catalogName(t, asset)}</Text>
        {asset.description ? <Text style={styles.muted}>{catalogDescription(t, asset)}</Text> : null}
        {coversHere ? <Text style={styles.covers}>{t("mapScreen.packs.covers")}</Text> : null}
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
                <Pressable onPress={() => setSelectedId(asset.id)} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={`${t("mapScreen.packs.use")}: ${catalogName(t, asset)}`}>
                  <Text style={styles.actionText}>{t("mapScreen.packs.use")}</Text>
                </Pressable>
              )}
              {outdated[asset.id] && !dl?.downloading ? (
                <Pressable
                  onPress={() => void download(asset)}
                  style={styles.actionBtn}
                  accessibilityRole="button"
                  accessibilityLabel={`${t("mapScreen.packs.update", { size: formatBytes(asset.sizeBytes, lang) })}: ${catalogName(t, asset)}`}
                >
                  <Text style={styles.actionText}>{t("mapScreen.packs.update", { size: formatBytes(asset.sizeBytes, lang) })}</Text>
                </Pressable>
              ) : null}
              {dl?.downloading ? null : (
                <Pressable onPress={() => confirmRemove(asset)} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={`${t("mapScreen.packs.remove")}: ${catalogName(t, asset)}`}>
                  <Text style={styles.actionText}>{t("mapScreen.packs.remove")}</Text>
                </Pressable>
              )}
            </>
          ) : dl?.downloading ? null : (
            <Pressable
              onPress={() => void download(asset)}
              style={styles.actionBtn}
              accessibilityRole="button"
              accessibilityLabel={`${t("mapScreen.packs.download", { size: formatBytes(asset.sizeBytes, lang) })}: ${catalogName(t, asset)}`}
            >
              <Text style={styles.actionText}>{t("mapScreen.packs.download", { size: formatBytes(asset.sizeBytes, lang) })}</Text>
            </Pressable>
          )}
        </View>
      </View>
    );
  };
  // Con mapas de varios países, uno por sección: abierta la de donde estás o la de los mapas que tienes.
  const groups = groupMapPacks(ranked);
  const packsCard = (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>{t("mapScreen.packs.title")}</Text>
      {noMap ? <Text style={styles.cardText}>{t("mapScreen.map.empty")}</Text> : null}
      {ranked.length === 0 ? <Text style={styles.cardText}>{t("mapScreen.packs.none")}</Text> : null}
      {groups.length > 1
        ? groups.map(({ country, packs: mine }) => {
            const onPhone = mine.filter((p) => present[p.id]).length;
            const name = t(`mapScreen.packs.country.${country}`);
            const count = t("mapScreen.packs.count", { count: mine.length });
            const have = onPhone > 0 ? t("mapScreen.packs.onPhone", { count: onPhone }) : null;
            const matters = (p: CatalogModel): boolean => {
              const dl = getDownloadState(p.id);
              return present[p.id] === true || !!dl?.downloading || !!dl?.error || (here !== null && covers(p, here.lat, here.lon));
            };
            const isOpen = countryOpen[country] ?? mine.some(matters);
            return (
              <View key={country} style={styles.country}>
                <Pressable
                  onPress={() => setCountryOpen((prev) => ({ ...prev, [country]: !isOpen }))}
                  style={styles.countryBtn}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: isOpen }}
                  accessibilityLabel={[name, count, have].filter(Boolean).join(", ")}
                >
                  <View style={styles.countryText}>
                    <Text style={styles.countryName}>{name}</Text>
                    <Text style={styles.muted}>{have ? `${count} · ${have}` : count}</Text>
                  </View>
                  <NidoIcon name={isOpen ? "chev-up" : "chev-down"} size={16} color={colors.text.secondary} />
                </Pressable>
                {isOpen ? mine.map(packRow) : null}
              </View>
            );
          })
        : ranked.map(packRow)}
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
  );

  return (
    <View style={styles.container}>
      <TopBar title={t("mapScreen.title")} onBack={onClose} />

      {target && pack ? (
        <NavigationView
          target={target}
          fix={routeFix ?? navFix}
          from={from}
          onUseGps={
            fix && !outside
              ? () => {
                  impact(ImpactFeedbackStyle.Light);
                  setStart(null);
                  setFollowing(true);
                }
              : undefined
          }
          heading={heading}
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
            setStart(null);
            setSharing(null);
            stopSpeaking();
          }}
          onShare={() => (sharing ? closeSharing() : sharePlace(target))}
          extra={sharing && sharing !== "me" ? <SharePoint what={sharing} onClose={closeSharing} /> : null}
          following={following || from !== "gps"}
          onResume={() => {
            impact(ImpactFeedbackStyle.Light);
            setFollowing(true);
          }}
          headingUp={headingUp}
          onHeadingUp={
            geo.hasCompass && from === "gps"
              ? (on) => {
                  impact(ImpactFeedbackStyle.Light);
                  setHeadingUp(on);
                  if (on) setFollowing(true);
                }
              : undefined
          }
          turned={turned ?? undefined}
        >
          <TileMapView
            pack={pack}
            fix={fix}
            heading={heading}
            recenterSignal={0}
            attribution={t("mapScreen.attribution")}
            onOpenCredits={openCredits}
            target={target}
            start={start}
            focusSignal={focus}
            route={routePoints}
            routeDone={walked}
            routeTail={nav.route?.tail ?? null}
            follow={follow}
            onFollowBreak={breakFollow}
            onTap={from === "gps" ? undefined : pickStart}
          />
        </NavigationView>
      ) : (
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {streetsBroken ? (
          <Text style={styles.notice} accessibilityLiveRegion="polite">{t("mapScreen.search.streetsFailed")}</Text>
        ) : null}
        {pack && (pack.meta.poiCount != null || pack.meta.graphVersion != null) ? (
          <DestinationCard
            places={around.length > 0 ? [...places, ...around] : places}
            hasIndex={pack.meta.graphVersion != null || pack.meta.namedCount != null}
            here={hereInMap}
            mapCenter={mapCenter}
            heading={heading}
            lang={lang}
            searchPack={searchPack}
            onTyping={warmStreets}
            onGo={goAnywhere}
          />
        ) : null}
        {noMap ? packsCard : (
        <View style={[styles.mapBox, { height: mapHeight }]}>
          <View style={styles.mapArea}>
          {pack ? (
            <TileMapView
              pack={pack}
              fix={fix}
              heading={heading}
              recenterSignal={recenter}
              attribution={t("mapScreen.attribution")}
              onOpenCredits={openCreditsCard}
              marked={marked}
              focusSignal={focus}
              onTap={markPoint}
              onLongPress={goToPoint}
              centerRef={centerRef}
            />
          ) : (
            <View style={styles.mapEmpty}>
              {/* B-3: abriendo el mapa no es «Comprobando el GPS.». B-12: un fallo
                  pasajero no pide borrar el mapa: se ofrece volver a abrirlo. */}
              <Text style={styles.muted} accessibilityLiveRegion="polite">
                {open.kind === "failed"
                  ? t(open.reason === "error" ? "mapScreen.map.openError" : open.reason === "missing" ? "mapScreen.map.openMissing" : "mapScreen.map.openFailed")
                  : t("mapScreen.map.opening")}
              </Text>
              {open.kind === "failed" && open.reason === "error" ? (
                <Pressable
                  onPress={() => setReopen((n) => n + 1)}
                  style={styles.actionBtn}
                  accessibilityRole="button"
                  accessibilityLabel={t("mapScreen.action.reopen")}
                >
                  <Text style={styles.actionText}>{t("mapScreen.action.reopen")}</Text>
                </Pressable>
              ) : null}
            </View>
          )}
          <View style={styles.overlay} pointerEvents="box-none">
            <View style={styles.roseWrap}>
              <LiveRose heading={heading} state={roseState(geo.hasCompass, geo.compass)} />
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
          {pack ? <MapFoot point={marked} here={hereInMap} lang={lang} onGo={goTo} onShare={sharePlace} onClear={clearMark} /> : null}
        </View>
        )}
        {sharing && sharing !== "me" ? <SharePoint what={sharing} onClose={closeSharing} /> : null}
        {asked && !(askedPack && present[askedPack.id]) ? (
          <Text style={styles.notice} accessibilityLiveRegion="polite">
            {askedOld
              ? t("mapScreen.share.oldMap", { map: catalogName(t, askedOld) })
              : askedPack
                ? t("mapScreen.share.otherMap", { map: catalogName(t, askedPack) })
                : t("mapScreen.share.noMap", { point: formatLatLon(asked.lat, asked.lon) })}
          </Text>
        ) : null}
        {outside ? (
          <Text style={styles.notice}>{shownAsset && fix && updateCovers(shownAsset, fix.latitude, fix.longitude) ? t("mapScreen.map.outsideOld", { map: catalogName(t, shownAsset) }) : t("mapScreen.map.outside")}</Text>
        ) : null}
        {lostTarget ? (
          <Text style={styles.notice} accessibilityLiveRegion="polite">{t("mapScreen.nav.lostTarget", { place: placeTitle(lostTarget.place, (k) => t(k)), map: catalogName(t, lostTarget.map) })}</Text>
        ) : null}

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
              <Text style={styles.muted}>{t("mapScreen.gps.accuracy", { length: formatShortLength(roundedAccuracyM(fix.accuracyM), lang) })}</Text>
              {typeof fix.mslAltitudeM === "number" ? (
                <Text style={styles.muted}>{t("mapScreen.gps.altitudeMsl", { length: formatShortLength(fix.mslAltitudeM, lang) })}</Text>
              ) : typeof fix.ellipsoidAltitudeM === "number" ? (
                <Text style={styles.muted}>{t("mapScreen.gps.altitudeEllipsoid", { length: formatShortLength(fix.ellipsoidAltitudeM, lang) })}</Text>
              ) : null}
              {typeof fix.speedMps === "number" && fix.speedMps > 0.5 ? (
                <Text style={styles.muted}>{t("mapScreen.gps.speed", { speed: formatSpeed(fix.speedMps) })}</Text>
              ) : null}
              <View style={styles.packActions}>
                <Pressable onPress={() => void copyCoords()} style={styles.actionBtn} accessibilityRole="button" accessibilityLabel={t("mapScreen.action.copy")}>
                  <Text style={styles.actionText}>{t("mapScreen.action.copy")}</Text>
                </Pressable>
                {/* Solo la posición de ahora: una de hace un rato mandaría a la gente a otro sitio. */}
                {fixNow ? (
                  <Pressable
                    onPress={() => {
                      impact(ImpactFeedbackStyle.Light);
                      setSharing("me");
                    }}
                    style={styles.actionBtn}
                    accessibilityRole="button"
                    accessibilityLabel={t("mapScreen.share.mine")}
                  >
                    <Text style={styles.actionText}>{t("mapScreen.share.mine")}</Text>
                  </Pressable>
                ) : null}
              </View>
              {sharing === "me" ? (
                <SharePoint
                  what={{
                    place: { kind: "pin", name: "", lat: fix.latitude, lon: fix.longitude },
                    mine: { accuracyM: fix.accuracyM, live: fixNow },
                  }}
                  onClose={closeSharing}
                />
              ) : null}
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
          ) : (
            <>
              {/* Con un mapa abierto, la rosa va encima de él. */}
              {noMap ? <LiveRose heading={heading} state={roseState(geo.hasCompass, geo.compass)} /> : null}
              <CompassReading heading={geo.heading} state={roseState(geo.hasCompass, geo.compass)} styles={styles} />
            </>
          )}
        </View>

        {noMap ? null : packsCard}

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
                {/* B-14: la procedencia que trae el pack (docs/MAPS.md dice que se enseña). */}
                {pack.meta.source ? <Text style={styles.muted} selectable>{t("mapScreen.credits.source", { source: pack.meta.source })}</Text> : null}
                {pack.meta.builder ? <Text style={styles.muted} selectable>{t("mapScreen.credits.builder", { builder: pack.meta.builder })}</Text> : null}
                {pack.meta.tileCount != null ? (
                  <Text style={styles.muted}>{t("mapScreen.credits.tiles", { tiles: formatInt(pack.meta.tileCount, lang) })}</Text>
                ) : null}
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
    body: { padding: calmSpacing.comfortable, gap: calmSpacing.comfortable, paddingBottom: calmSpacing.generous },
    mapBox: {
      borderRadius: 16,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: colors.border.default,
      backgroundColor: colors.bg.cardElevated,
    },
    mapArea: { flex: 1 },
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
    country: { borderTopWidth: 1, borderTopColor: colors.border.default },
    countryBtn: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: calmSpacing.cozy, paddingVertical: calmSpacing.cozy },
    countryText: { flex: 1 },
    countryName: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    packRow: { gap: calmSpacing.tight, paddingTop: calmSpacing.cozy, borderTopWidth: 1, borderTopColor: colors.border.default },
    packName: { ...typography.ui.body, color: colors.text.heading, fontWeight: "700" },
    packActions: { flexDirection: "row", flexWrap: "wrap", gap: calmSpacing.cozy, alignItems: "center" },
    linkBtn: { minHeight: 48, justifyContent: "center", alignSelf: "flex-start" },
    linkText: { ...typography.ui.caption, color: k.accentText, textDecorationLine: "underline" },
    offline: { ...typography.ui.caption, color: colors.text.secondary },
  });
};
