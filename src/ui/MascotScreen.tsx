/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * Tu mascota: arriba NIDO, vivo y grande; debajo, su guardarropa.
 *
 * Se empieza por los conjuntos ya combinados y de ahí se cambia pieza por
 * pieza. Cada toque se ve puesto al momento y se guarda solo: no hay botón de
 * guardar. En una tablet, NIDO se queda a la izquierda y las opciones a la
 * derecha.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Image, PixelRatio, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ADDON_OPTIONS, FABRIC_COLOR, HATS, isAddon, isOfficial, LIGHT_COLOR, MASCOT_PARTS, OFFICIAL_LOOK, OUTFITS, PART_ORDER, SET_ORDER, splitOption, surpriseLook, wearSet, wearsSet, WOOL_COLOR, type MascotLook, type MascotPart, type MascotSet } from "../mascot/look";
import { impact, ImpactFeedbackStyle } from "../services/haptics";
import { Pressable } from "./components/Pressable";
import { NidoIcon } from "./components/icons/NidoIcon";
import { Button } from "./kit/Button";
import { useReducedMotion } from "./kit/useReducedMotion";
import { fontFace, radius, space, TOUCH, useKit } from "./kit/theme";
import { Toast } from "./kit/Toast";
import { TopBar } from "./kit/TopBar";
import { MASCOT_THUMBS } from "./mascot/layers.generated";
import { saveHidden, saveLook, useMascotHidden, useMascotLook, useMascotUntouched } from "./mascot/lookStore";
import { ListRow } from "./kit/ListRow";
import { MascotFigure } from "./mascot/MascotFigure";
import { ExtrasRow } from "./mascot/ExtrasRow";
import { getExtras, useExtras } from "./mascot/extras";
import { HOP_REACH } from "./mascot/hop";
import { useScreenReader } from "./kit/useScreenReader";

/** Desde este ancho, NIDO y las opciones van uno al lado de las otras. */
const SIDE_BY_SIDE = 720;

type Tab = "sets" | MascotPart;
const TABS: readonly Tab[] = ["sets", ...PART_ORDER];
/** Lo que viene en varios colores: se elige la prenda y, aparte, su color. */
const COLORED: Partial<Record<MascotPart, Readonly<Record<string, readonly string[]>>>> = { outfit: OUTFITS, hat: HATS };

/** Mezcla el color de la prenda con el del fondo: el escenario acompaña lo que lleva puesto. */
export function stageColor(hex: string, base: string, amount: number): string {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [a, b] = [rgb(hex), rgb(base)];
  return `#${a.map((v, i) => Math.round(v * amount + b[i] * (1 - amount)).toString(16).padStart(2, "0")).join("")}`;
}

/** Las piezas están pintadas a 720 px: más allá de estirarlas un cuarto se ven borrosas (auditoría de la mascota, 2026-12-25, F7). */
const ART_PX = 720 * 1.25;

/**
 * El tamaño de NIDO en el escenario: cabe a lo ancho, deja encima y debajo el
 * aire de su salto (F1: antes 12 dp fijos, y en un teléfono alto el brote
 * subía hasta la barra) y no se estira hasta verse borroso.
 */
export function editorFigure(stageWidth: number, stageRoom: number, pixelRatio: number): number {
  const fits = Math.min(stageWidth * 0.86, 360, stageRoom - HOP_ROOM * 2, stageRoom / (1 + 2 * HOP_REACH), ART_PX / pixelRatio);
  return Math.max(0, Math.round(fits));
}

/** Lo que dice el lector de pantalla tras un cambio: las partes que cambiaron, con su nombre. */
export function describeChange(before: MascotLook, after: MascotLook, t: TFunction): string {
  const name = (part: MascotPart, option: string) => {
    if (!COLORED[part]) return t(`mascot.options.${part}.${option}`);
    const { kind, color } = splitOption(option);
    const shape = t(`mascot.options.${part}.${kind}`);
    return color ? `${shape} ${t(`mascot.colors.${color}`).toLocaleLowerCase()}` : shape;
  };
  const changed = PART_ORDER.filter((p) => before[p] !== after[p]).map((p) => `${t(`mascot.parts.${p}`)}: ${name(p, after[p])}`);
  return changed.length ? t("mascot.nowWearing", { list: changed.join(", ") }) : "";
}

/** Lo que enseña cada opción: su muestra pintada, una pieza suelta o un color. */
type Sample = { image: number | { uri: string }; fill?: boolean } | { color: string; ring?: boolean } | null;
function sampleOf(part: MascotPart, option: string): Sample {
  if (part === "wool") return { color: WOOL_COLOR[option as MascotLook["wool"]] };
  if (part === "light") return { color: LIGHT_COLOR[option as MascotLook["light"]], ring: true };
  const key = `${part}-${option}`;
  // Las muestras de los complementos llegan con su paquete.
  const extra = getExtras().thumbs[key];
  const thumb: number | { uri: string } | undefined = MASCOT_THUMBS[key] ?? (extra ? { uri: extra } : undefined);
  return thumb === undefined ? null : { image: thumb, fill: part === "outfit" || part === "hat" || part === "scene" };
}

export function MascotScreen({ onClose }: { onClose: () => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const look = useMascotLook();
  const [tab, setTab] = useState<Tab>("sets");
  const [cheer, setCheer] = useState({ times: 0, smiling: true });
  const [failed, setFailed] = useState(false);
  const hidden = useMascotHidden();

  // Al entrar por primera vez queda apuntado: el chat deja de ofrecer «Vísteme».
  const untouched = useMascotUntouched();
  useEffect(() => {
    if (untouched) saveLook(look).catch(() => {}); // silencio-justificado: solo se volverá a ofrecer
  }, [untouched, look]);

  const reader = useScreenReader();
  const wear = useCallback(
    (next: MascotLook) => {
      impact(ImpactFeedbackStyle.Light);
      // Si lo que cambia es la cara o los ojos, se queda con ellos a la vista: sonreír los taparía.
      setCheer(({ times }) => ({ times: times + 1, smiling: next.face === look.face && next.eyes === look.eyes }));
      saveLook(next).catch(() => setFailed(true));
      // Con lector de pantalla NIDO no se ve: se dice cómo quedó (auditoría de la mascota, 2026-12-25, F8).
      const said = describeChange(look, next, t);
      if (reader && said) AccessibilityInfo.announceForAccessibility(said);
    },
    [look, reader, t],
  );

  const wide = width >= SIDE_BY_SIDE;
  const stageWidth = wide ? Math.round(width * 0.42) : width;
  const room = (wide ? width - stageWidth : width) - space[3] * 2;
  // En vertical se ven dos filas enteras de conjuntos (una, si el teléfono es muy bajo) y el resto es para NIDO.
  const [stageRoom, setStageRoom] = useState(Math.round(height * 0.36));
  // Lo que ocupan la barra, las pestañas, el interruptor y los botones, medido: con la letra grande crece
  // (auditoría de la mascota, 2026-12-25, F6). Hasta medirlo, lo de siempre agrandado por la letra.
  // La altura se lee al momento: React Native recicla el evento y, cuando corre la función de setFrame, nativeEvent ya es null.
  const [frame, setFrame] = useState<Record<"top" | "tabs" | "bottom", number> | null>(null);
  const measured = frame ? frame.top + frame.tabs + frame.bottom : Math.round(FRAME * Math.max(1, PixelRatio.getFontScale())) + insets.bottom;
  const row = rowHeight(room, SETS_IDEAL, SETS_LEAST);
  const shelf = row * (height - insets.top - measured - row * 2 >= STAGE_LEAST ? 2 : 1);
  const figure = editorFigure(stageWidth, stageRoom, PixelRatio.get());
  const stage = useMemo(() => stageColor(FABRIC_COLOR[look.outfit], kit.c.bgPage, kit.dark ? 0.26 : 0.2), [look.outfit, kit.c.bgPage, kit.dark]);

  const scene = (
    <View style={[styles.stage, { backgroundColor: stage }, wide ? { width: stageWidth } : styles.fill]} onLayout={(e) => setStageRoom(e.nativeEvent.layout.height)}>
      {figure > 0 && <MascotFigure look={look} size={figure} mood="waving" playful cheer={cheer} testID="mascot-stage" />}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: kit.c.bgPage }]}>
      <View testID="mascot-frame-top" onLayout={(e) => { const h = e.nativeEvent.layout.height; setFrame((f) => ({ tabs: 0, bottom: 0, ...f, top: h })); }}>
        <TopBar title={t("mascot.title")} subtitle={t("mascot.subtitle")} onBack={onClose} />
      </View>
      <View style={wide ? styles.row : styles.column}>
        {scene}
        <View style={wide ? styles.fill : undefined}>
          <View testID="mascot-frame-tabs" onLayout={(e) => { const h = e.nativeEvent.layout.height; setFrame((f) => ({ top: 0, bottom: 0, ...f, tabs: h })); }}>
            <PartTabs tab={tab} onPick={setTab} />
          </View>
          <View style={wide ? styles.fill : { height: shelf }}>{tab === "sets" ? <Sets look={look} room={room} onWear={wear} /> : <Options key={tab} part={tab} look={look} room={room} onWear={wear} />}</View>
          {/* 2026-12-23: esconder a NIDO en toda la app. De fábrica, apagado: NIDO se ve. Aquí sigue a la vista, para poder volver a encenderlo. */}
          <View testID="mascot-frame-bottom" onLayout={(e) => { const h = e.nativeEvent.layout.height; setFrame((f) => ({ top: 0, tabs: 0, ...f, bottom: h })); }}>
          <ListRow
            title={t("mascot.hide.title")}
            subtitle={t("mascot.hide.desc")}
            toggle={{ value: hidden, onValueChange: (v) => void saveHidden(v).catch(() => setFailed(true)) }}
            divider={false}
            testID="mascot-hide"
          />
          <View style={[styles.actions, { borderTopColor: kit.c.divider, paddingBottom: space[3] + insets.bottom }]}>
            <Button label={t("mascot.surprise")} icon="wizard" variant="secondary" onPress={() => wear(surpriseLook(look, Math.random, getExtras().ready))} style={styles.action} />
            <Button label={t("mascot.reset")} variant="tertiary" disabled={isOfficial(look)} onPress={() => wear(OFFICIAL_LOOK)} style={styles.action} />
          </View>
          </View>
        </View>
      </View>
      {failed && <Toast message={t("mascot.notSaved")} onHide={() => setFailed(false)} />}
    </View>
  );
}

/** Las pestañas. La que se toca queda centrada: si asomaba por el borde, se ve entera y se ve que hay más. */
function PartTabs({ tab, onPick }: { tab: Tab; onPick: (tab: Tab) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const still = useReducedMotion();
  const row = useRef<ScrollView>(null);
  const width = useRef(0);
  const places = useRef(new Map<Tab, { x: number; width: number }>());
  const pick = (p: Tab) => {
    onPick(p);
    const at = places.current.get(p);
    if (at) row.current?.scrollTo({ x: Math.max(0, at.x - (width.current - at.width) / 2), animated: !still });
  };
  return (
    <ScrollView
      ref={row}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.tabBar}
      contentContainerStyle={styles.tabs}
      onLayout={(e) => {
        width.current = e.nativeEvent.layout.width;
      }}
      accessibilityRole="tablist"
      accessibilityLabel={t("mascot.partsLabel")}
    >
      {TABS.map((p) => {
        const selected = p === tab;
        return (
          <Pressable
            key={p}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={t(`mascot.parts.${p}`)}
            onPress={() => pick(p)}
            onLayout={(e) => {
              places.current.set(p, e.nativeEvent.layout);
            }}
            style={[styles.tab, selected && { borderBottomColor: kit.c.accent }]}
          >
            <Text style={[kit.text("label"), selected && fontFace("sans", 700), { color: selected ? kit.c.textPrimary : kit.c.textSecondary }]}>{t(`mascot.parts.${p}`)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Lo que mide la muestra de un conjunto y lo que mide la de una pieza, y cuántas caben como poco. */
const [SETS_IDEAL, SETS_LEAST, PIECES_IDEAL, PIECES_LEAST] = [124, 3, 96, 4];
/** La barra de arriba, las pestañas, el interruptor de esconderlo y los botones de abajo, hasta medirlos. */
const FRAME = 272;
const STAGE_LEAST = 130;
/** El aire que necesita para saltar sin salirse del escenario. */
const HOP_ROOM = 12;
const TILE_MOST = 148;
const labelHeight = () => Math.ceil(18 * PixelRatio.getFontScale()) + space[1];

const columnsFor = (room: number, ideal: number, least: number): number => Math.max(least, Math.floor(room / ideal));
/** Una fila: la muestra, su nombre y el aire de alrededor. */
const rowHeight = (room: number, ideal: number, least: number): number => Math.min(TILE_MOST, Math.floor(room / columnsFor(room, ideal, least)) - space[1] * 2) + labelHeight() + space[3];

/**
 * Las opciones, en filas enteras: ocupan justo lo que hay y al soltar se para
 * siempre en una fila. NIDO nunca se ve cortado por el borde.
 */
function Shelf({ room, ideal, least, at, children }: { room: number; ideal: number; least: number; at: number; children: (cell: { width: number; height: number; tile: number }) => React.ReactNode[] }) {
  const [tall, setTall] = useState(() => rowHeight(room, ideal, least) * 2);
  const list = useRef<ScrollView>(null);
  const columns = columnsFor(room, ideal, least);
  const rows = Math.max(1, Math.floor((tall + 1) / rowHeight(room, ideal, least)));
  const height = Math.floor(tall / rows);
  const width = Math.floor(room / columns);
  const tile = Math.max(0, Math.min(TILE_MOST, width - space[1] * 2, height - labelHeight() - space[3]));
  const first = Math.max(0, Math.floor(at / columns) - rows + 1);
  // Al abrir se ve lo que lleva puesto.
  useEffect(() => {
    if (height > 0 && first > 0) list.current?.scrollTo({ y: first * height, animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [height]);
  return (
    <View style={styles.fill} onLayout={(e) => setTall(Math.floor(e.nativeEvent.layout.height))}>
      {height > 0 && (
        <ScrollView ref={list} snapToInterval={height} decelerationRate="fast" persistentScrollbar contentContainerStyle={[styles.grid, { paddingBottom: tall - rows * height }]} testID="mascot-shelf">
          {children({ width, height, tile })}
        </ScrollView>
      )}
    </View>
  );
}

/** Los conjuntos: ropa, sombrero, objeto y cara de una vez. */
function Sets({ look, room, onWear }: { look: MascotLook; room: number; onWear: (l: MascotLook) => void }) {
  const { t } = useTranslation();
  return (
    <Shelf room={room} ideal={SETS_IDEAL} least={SETS_LEAST} at={SET_ORDER.findIndex((s) => wearsSet(look, s))}>
      {(cell) =>
        SET_ORDER.map((s: MascotSet) => (
          <Tile key={s} label={t(`mascot.parts.sets`)} name={t(`mascot.sets.${s}`)} sample={{ image: MASCOT_THUMBS[`set-${s}`] }} full selected={wearsSet(look, s)} cell={cell} onPress={() => onWear(wearSet(look, s))} />
        ))
      }
    </Shelf>
  );
}

/** Una pieza: sus opciones y, si la que lleva viene en varios colores, los colores arriba. */
function Options({ part, look, room, onWear }: { part: MascotPart; look: MascotLook; room: number; onWear: (l: MascotLook) => void }) {
  const kit = useKit();
  const { t } = useTranslation();
  const kinds = COLORED[part];
  const label = t(`mascot.parts.${part}`);
  const put = (option: string) => onWear({ ...look, [part]: option });
  // Los complementos se ofrecen cuando están descargados; mientras, la fila de abajo dice cuánto pesan.
  const { ready: addons } = useExtras();
  const offers = ADDON_OPTIONS[part] !== undefined;
  const extrasRow = offers ? <ExtrasRow /> : null;
  if (!kinds) {
    const options = (MASCOT_PARTS[part] as readonly string[]).filter((o) => addons || !isAddon(part, o));
    // Las caras se enseñan con el personaje entero: piden una muestra más grande.
    const whole = part === "face";
    return (
      <>
      <Shelf room={room} ideal={whole ? SETS_IDEAL : PIECES_IDEAL} least={whole ? SETS_LEAST : PIECES_LEAST} at={options.indexOf(look[part])}>
        {(cell) => options.map((option) => <Tile key={option} label={label} name={t(`mascot.options.${part}.${option}`)} sample={sampleOf(part, option)} full={whole} selected={look[part] === option} cell={cell} onPress={() => put(option)} />)}
      </Shelf>
      {extrasRow}
      </>
    );
  }
  const worn = splitOption(look[part]);
  const colors = kinds[worn.kind];
  return (
    <>
      <View style={[styles.colors, { borderBottomColor: kit.c.divider }]} accessibilityRole="radiogroup" accessibilityLabel={t("mascot.color")}>
        {colors.length > 1 ? (
          colors.map((c) => {
            const on = c === worn.color;
            return (
              <Pressable key={c} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${t("mascot.color")}: ${t(`mascot.colors.${c}`)}`} onPress={() => put(`${worn.kind}-${c}`)} style={styles.dotTouch}>
                <View style={[styles.dotRing, on && { borderColor: kit.c.accent }]}>
                  <View style={[styles.dot, { backgroundColor: FABRIC_COLOR[`${worn.kind}-${c}`], borderColor: kit.c.borderStrong }]} />
                </View>
              </Pressable>
            );
          })
        ) : (
          <Text style={[kit.text("label"), { color: kit.c.textSecondary }]}>{t(`mascot.options.${part}.${worn.kind}`)}</Text>
        )}
      </View>
      <Shelf room={room} ideal={PIECES_IDEAL} least={PIECES_LEAST} at={Object.keys(kinds).indexOf(worn.kind)}>
        {(cell) =>
          Object.entries(kinds)
            .filter(([kind]) => addons || !isAddon(part, kind))
            .map(([kind, tones]) => {
            const on = kind === worn.kind;
            const option = on ? look[part] : tones.length ? `${kind}-${tones[0]}` : kind;
            return <Tile key={kind} label={label} name={t(`mascot.options.${part}.${kind}`)} sample={sampleOf(part, option)} selected={on} cell={cell} onPress={() => put(option)} />;
          })
        }
      </Shelf>
      {extrasRow}
    </>
  );
}

function Tile({ label, name, sample, selected, cell, full, onPress }: { label: string; name: string; sample: Sample; selected: boolean; cell: { width: number; height: number; tile: number }; full?: boolean; onPress: () => void }) {
  const kit = useKit();
  return (
    <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={`${label}: ${name}`} onPress={onPress} style={[styles.cell, { width: cell.width, height: cell.height }]}>
      <View style={[styles.tile, { width: cell.tile, height: cell.tile, backgroundColor: kit.c.bgSurface, borderColor: selected ? kit.c.accent : kit.c.borderDefault }, selected && styles.tileOn]}>
        {sample === null ? (
          <NidoIcon name="close" size={22} color={kit.c.textSecondary} />
        ) : "color" in sample ? (
          <View style={[styles.swatch, sample.ring ? { borderColor: sample.color, borderWidth: 7 } : { backgroundColor: sample.color, borderColor: kit.c.borderStrong, borderWidth: StyleSheet.hairlineWidth }]} />
        ) : (
          <Image source={sample.image} style={full ? styles.whole : sample.fill ? styles.garment : styles.piece} resizeMode="contain" fadeDuration={0} />
        )}
        {selected && (
          <View style={[styles.badge, { backgroundColor: kit.c.accent, borderColor: kit.c.bgPage }]}>
            <NidoIcon name="check" size={12} color={kit.c.textOnAccent} goldColor={kit.c.textOnAccent} />
          </View>
        )}
      </View>
      <Text numberOfLines={1} style={[kit.text("caption"), styles.name, { color: selected ? kit.c.textPrimary : kit.c.textSecondary }]}>
        {name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { flex: 1 },
  row: { flex: 1, flexDirection: "row" },
  stage: { alignItems: "center", justifyContent: "center" },
  fill: { flex: 1 },
  tabBar: { flexGrow: 0, flexShrink: 0 },
  tabs: { paddingHorizontal: space[3] },
  tab: { minHeight: TOUCH, paddingHorizontal: space[3], justifyContent: "center", borderBottomWidth: 3, borderBottomColor: "transparent" },
  colors: { minHeight: TOUCH + space[1], flexDirection: "row", alignItems: "center", paddingHorizontal: space[4], borderBottomWidth: StyleSheet.hairlineWidth },
  dotTouch: { width: TOUCH, height: TOUCH, borderRadius: TOUCH / 2, alignItems: "center", justifyContent: "center" },
  dotRing: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: "transparent", alignItems: "center", justifyContent: "center" },
  dot: { width: 26, height: 26, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth },
  grid: { flexDirection: "row", flexWrap: "wrap", paddingHorizontal: space[3] },
  cell: { alignItems: "center", justifyContent: "center" },
  tile: { borderRadius: radius.lg, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  tileOn: { borderWidth: 2 },
  swatch: { width: "54%", aspectRatio: 1, borderRadius: radius.pill },
  piece: { width: "84%", height: "84%" },
  garment: { width: "100%", height: "100%" },
  whole: { width: "92%", height: "92%" },
  badge: { position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: 11, borderWidth: 2, alignItems: "center", justifyContent: "center" },
  name: { marginTop: space[1], textAlign: "center" },
  actions: { flexDirection: "row", gap: space[2], paddingHorizontal: space[4], paddingTop: space[3], borderTopWidth: StyleSheet.hairlineWidth },
  action: { flex: 1 },
});
