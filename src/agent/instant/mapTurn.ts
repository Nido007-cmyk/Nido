/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * mapTurn.ts: contesta con el mapa descargado y el GPS, sin red. La posición
 * se lee una vez, se usa para la cuenta y no se guarda ni se envía.
 */
import { formatDistance, formatShortLength, formatTravelTime } from "../../maps/distance";
import { mapPacks, packCovers, rankMapPacks } from "../../maps/mapPacks";
import { boundsContain } from "../../maps/tileMath";
import type { OpenMapPack } from "../../maps/mbtiles";
import { nearestAcross } from "../../maps/neighbourPlaces";
import { bearingDeg, distanceM, nearestPlaces, type Place } from "../../maps/places";
import { orderHits, searchScored } from "../../maps/search";
import type { CatalogModel } from "../../models/manifest";
import { howFarFrom } from "./apart";
import { headingText, mapFailText, placeLine, readMapQuestion, type FoundPlace, type MapFail, type MapQuestion } from "./mapQuestion";
import { tr, type InstantCtx, type Lang } from "./text";

/** La respuesta y, si la hay, a dónde lleva el botón «Ver en el mapa». */
export interface MapAnswer {
  text: string;
  lang: Lang;
  map?: { at: Place | null };
  /** Lo pidió con «abre el mapa»: se abre sin esperar al botón. */
  open?: boolean;
}

export interface MapDeps {
  /** Dónde está el teléfono; pide el permiso si hace falta. */
  locate(): Promise<{ ok: true; lat: number; lon: number; accuracyM: number } | { ok: false; why: MapFail }>;
  /** Los mapas del catálogo y si están en el teléfono. */
  installed(asset: CatalogModel): Promise<boolean>;
  openPack(asset: CatalogModel): Promise<OpenMapPack | null>;
  /** «Farmacia», «Hospital»: el nombre de la clase en el idioma de la respuesta. */
  label(poi: string, l: Lang): string;
  mapName(asset: CatalogModel, l: Lang): string;
  /** Una lectura de la brújula: rumbo del borde de arriba, verdadero si hubo ubicación para corregirlo. */
  heading?(): Promise<{ ok: true; deg: number; shaky: boolean } | { ok: false; why: "no-compass" | "timeout" }>;
}

const FEW = 3;
const ON_SITE_M = 40;

async function packFor(deps: MapDeps, at: { lat: number; lon: number }): Promise<{ asset: CatalogModel | null; have: boolean }> {
  // De los que cubren el punto, el que deja a la persona más lejos del borde: ahí están los lugares de alrededor.
  const covering = rankMapPacks(mapPacks(), at).filter((p) => packCovers(p, at.lat, at.lon));
  for (const p of covering) if (await deps.installed(p)) return { asset: p, have: true };
  return { asset: covering[0] ?? null, have: false };
}

/** La calle más cercana con nombre: la primera de un paseo de un par de manzanas. */
async function streetNear(pack: OpenMapPack, at: { lat: number; lon: number }): Promise<string | null> {
  const router = await pack.router().catch(() => null); // silencio-justificado: sin red de calles se contesta con las coordenadas
  if (!router) return null;
  for (const [dLat, dLon] of [[0.0015, 0], [0, 0.0015], [-0.0015, 0]] as const) {
    const out = await router.route(at, { lat: at.lat + dLat, lon: at.lon + dLon }, "foot").catch(() => null); // silencio-justificado: se prueba otro rumbo y, si no, van las coordenadas
    if (out?.status !== "ready") continue;
    const named = out.route.steps.find((s) => s.street);
    if (named?.street) return named.street;
  }
  return null;
}

const found = (p: Place, at: { lat: number; lon: number }): FoundPlace => ({
  ...p,
  distanceM: distanceM(at.lat, at.lon, p.lat, p.lon),
  bearingDeg: bearingDeg(at.lat, at.lon, p.lat, p.lon),
});

async function nearest(pack: OpenMapPack, openId: string, poi: string, at: { lat: number; lon: number }, deps: MapDeps, l: Lang): Promise<FoundPlace[]> {
  // Lo más cercano puede estar en el mapa de al lado.
  const opts = { kind: poi, limit: FEW };
  const near = await nearestAcross(nearestPlaces(await pack.places(), at.lat, at.lon, opts), openId, at, opts, { packs: mapPacks(), installed: deps.installed, openPack: deps.openPack });
  if (near.length > 0) return near;
  // Las clases que no son de ayuda (hoteles, bancos, restaurantes) están en el índice de nombres.
  const label = (k: string) => deps.label(k, l);
  const hits = (await pack.named(label(poi), label, at)).filter((h) => h.hit.kind === poi).map((h) => found(h.hit, at));
  return hits.sort((a, b) => a.distanceM - b.distanceM).slice(0, FEW);
}

/** El sitio que nombra la frase: el que mejor casa y, a igualdad, el más cercano. */
async function named(pack: OpenMapPack, name: string, at: { lat: number; lon: number }, deps: MapDeps, l: Lang): Promise<FoundPlace[]> {
  const label = (k: string) => deps.label(k, l);
  const router = await pack.router().catch(() => null); // silencio-justificado: sin red de calles se busca solo entre los lugares
  const [places, others, streets] = await Promise.all([
    pack.places(),
    pack.named(name, label, at),
    router ? router.searchStreets(name, at, 5) : Promise.resolve([]),
  ]);
  const hits = orderHits([...searchScored(name, places, [], label), ...others, ...streets], at, 6);
  return hits.map((h) => found({ kind: h.kind, name: h.name, lat: h.lat, lon: h.lon }, at));
}

/** «Por la calle: 3 km, 38 min a pie o 9 min en coche.» */
async function byStreet(pack: OpenMapPack, at: { lat: number; lon: number }, to: Place, l: Lang): Promise<string> {
  // Un destino del mapa vecino no tiene calles en este.
  if (pack.meta?.bounds && !boundsContain(pack.meta.bounds, to.lon, to.lat)) return "";
  const router = await pack.router().catch(() => null); // silencio-justificado: sin rutas se da la distancia en línea recta
  if (!router) return "";
  const foot = await router.route(at, to, "foot").catch(() => null); // silencio-justificado: la ruta es un añadido a la respuesta
  const car = await router.route(at, to, "car").catch(() => null); // silencio-justificado: la ruta es un añadido a la respuesta
  const f = foot?.status === "ready" ? foot.route : null;
  const c = car?.status === "ready" ? car.route : null;
  if (!f && !c) return "";
  const m = (f ?? c)!.meters;
  const walk = f && f.seconds < 4 * 3600 ? `${formatTravelTime(f.seconds, l)} ${tr(l, "a pie", "on foot", "a pé")}` : "";
  const drive = c ? `${formatTravelTime(c.seconds, l)} ${tr(l, "en coche", "by car", "de carro")}` : "";
  const both = [walk, drive].filter(Boolean).join(tr(l, " o ", " or ", " ou "));
  return tr(l, `Por la calle son ${formatDistance(m, l)}: ${both}, sin contar el tráfico.`, `By street it's ${formatDistance(m, l)}: ${both}, not counting traffic.`, `Pela rua são ${formatDistance(m, l)}: ${both}, sem contar o trânsito.`);
}

const seeMap = (l: Lang, plural = false): string =>
  plural
    ? tr(l, "Las distancias son en línea recta. En el mapa, toca «Ir» para la ruta.", "Distances are in a straight line. On the map, tap “Go” for the route.", "As distâncias são em linha reta. No mapa, toque em «Ir» para a rota.")
    : tr(l, "Toca «Ver en el mapa» y luego «Ir» para que te guíe.", "Tap “See on the map” and then “Go” and I'll guide you.", "Toque em «Ver no mapa» e depois em «Ir» para eu guiar você.");

export async function answerMapQuestion(q: MapQuestion, deps: MapDeps): Promise<MapAnswer> {
  const l = q.lang;
  if (q.kind === "open") return { lang: l, text: tr(l, "Aquí tienes el mapa y la brújula. Funcionan sin internet.", "Here are the map and the compass. They work without internet.", "Aqui estão o mapa e a bússola. Funcionam sem internet."), map: { at: null }, open: true };
  if (q.kind === "heading") {
    const r = deps.heading ? await deps.heading() : ({ ok: false, why: "no-compass" } as const);
    if (r.ok) return { lang: l, text: headingText(q.want, r.deg, r.shaky, l), map: { at: null } };
    if (r.why === "no-compass")
      return { lang: l, text: tr(l, "Este aparato no tiene brújula, así que no sé hacia dónde miras. De día ayuda el sol: sale por el este y se pone por el oeste.", "This device has no compass, so I can't tell which way you're facing. In daytime the sun helps: it rises in the east and sets in the west.", "Este aparelho não tem bússola, então não sei para onde você está olhando. De dia o sol ajuda: nasce no leste e se põe no oeste.") };
    return { lang: l, text: tr(l, "La brújula no respondió a tiempo. Ábrela en «Mapa y brújula», en el menú del chat.", "The compass didn't answer in time. Open it in “Map and compass”, in the chat menu.", "A bússola não respondeu a tempo. Abra em «Mapa e bússola», no menu do chat."), map: { at: null } };
  }
  const where = await deps.locate();
  if (!where.ok) return { lang: l, text: mapFailText(where.why, l) };
  const at = { lat: where.lat, lon: where.lon };
  if (q.kind === "go" && !q.poi) {
    // Una ciudad lejana no está en el mapa de esta: se contesta la distancia.
    const far = howFarFrom(at, q.name, l);
    if (far) return { lang: l, text: far };
  }
  const { asset, have } = await packFor(deps, at);
  const opened = asset && have ? await deps.openPack(asset) : null;
  // La zona del catálogo puede ser más grande que la del fichero que hay en el
  // teléfono (un mapa de una versión anterior). Se mira la del fichero abierto:
  // si no llega hasta aquí, no se busca en él y se dice que hay que actualizarlo.
  const outdated = !!opened && !!opened.meta?.bounds && !boundsContain(opened.meta.bounds, at.lon, at.lat);
  if (outdated) await opened!.close().catch(() => undefined); // silencio-justificado: cerrar el mapa que no se usa es de mejor esfuerzo
  const pack = outdated ? null : opened;
  const updateLine = (a: CatalogModel) =>
    tr(
      l,
      `Tu «${deps.mapName(a, l)}» es de una versión anterior que no llega hasta aquí. Actualízalo en Mapas para que cubra este lugar.`,
      `Your “${deps.mapName(a, l)}” is an older version that doesn't reach this spot. Update it in Maps so it covers this place.`,
      `Seu «${deps.mapName(a, l)}» é de uma versão anterior que não chega até aqui. Atualize-o em Mapas para cobrir este lugar.`
    );
  try {
    if (q.kind === "where") {
      const street = pack ? await streetNear(pack, at) : null;
      const area = pack ? (await pack.named(deps.label("area", l), (k) => deps.label(k, l), at)).map((h) => found(h.hit, at)).filter((h) => h.kind === "area" && h.distanceM < 2500).sort((a, b) => a.distanceM - b.distanceM)[0] : undefined;
      const coords = `${at.lat.toFixed(5)}, ${at.lon.toFixed(5)}`;
      const margin = formatShortLength(Math.max(1, where.accuracyM), l);
      const lines: string[] = [];
      if (street) lines.push(tr(l, `Estás cerca de **${street}**${area ? `, por ${area.name}` : ""}.`, `You're near **${street}**${area ? `, around ${area.name}` : ""}.`, `Você está perto de **${street}**${area ? `, na região de ${area.name}` : ""}.`));
      lines.push(tr(l, `Tus coordenadas: **${coords}**, con un margen de ${margin}.`, `Your coordinates: **${coords}**, give or take ${margin}.`, `Suas coordenadas: **${coords}**, com margem de ${margin}.`));
      if (outdated && asset) lines.push(updateLine(asset));
      else if (!pack && asset) lines.push(tr(l, `Con «${deps.mapName(asset, l)}» descargado también te digo la calle.`, `With “${deps.mapName(asset, l)}” downloaded I can also tell you the street.`, `Com «${deps.mapName(asset, l)}» baixado também digo a rua.`));
      return { lang: l, text: lines.join("\n"), map: { at: { kind: "pin", name: "", ...at } } };
    }
    if (outdated && asset) return { lang: l, text: updateLine(asset), map: { at: null } };
    if (!pack) return { lang: l, text: mapFailText("no-map", l, asset ? { map: deps.mapName(asset, l) } : {}), map: { at: null } };
    if (q.kind === "nearest" || q.poi) {
      const poi = q.poi!;
      const label = deps.label(poi, l);
      const hits = await nearest(pack, asset!.id, poi, at, deps, l);
      if (hits.length === 0) return { lang: l, text: tr(l, `En ${deps.mapName(asset!, l)} no hay nada marcado como «${label}» cerca de ti.`, `${deps.mapName(asset!, l)} has nothing marked as “${label}” near you.`, `Em ${deps.mapName(asset!, l)} não há nada marcado como «${label}» perto de você.`), map: { at: null } };
      const urgent = poi === "hospital" ? tr(l, "Si es una emergencia, llama primero: el número está en la pestaña Emergencia.", "If this is an emergency, call first: the number is in the Emergency tab.", "Se for uma emergência, ligue primeiro: o número está na aba Emergência.") : "";
      if (q.kind === "go") {
        const p = hits[0];
        const route = await byStreet(pack, at, p, l);
        return { lang: l, text: [`${placeLine(p, label, l)}.`, route, urgent, seeMap(l)].filter(Boolean).join("\n"), map: { at: p } };
      }
      const list = hits.map((p, i) => `${i + 1}. ${placeLine(p, label, l)}`).join("\n");
      return { lang: l, text: [`${label}:`, list, urgent, seeMap(l, true)].filter(Boolean).join("\n\n"), map: { at: hits[0] } };
    }
    const hits = await named(pack, q.name, at, deps, l);
    if (hits.length === 0) return { lang: l, text: mapFailText("not-found", l, { what: q.said, map: deps.mapName(asset!, l) }), map: { at: null } };
    const p = hits[0];
    const label = p.kind === "street" ? "" : deps.label(p.kind, l);
    if (p.distanceM < ON_SITE_M) return { lang: l, text: tr(l, `Ya estás ahí: **${p.name || label}**.`, `You're already there: **${p.name || label}**.`, `Você já está lá: **${p.name || label}**.`), map: { at: p } };
    return { lang: l, text: [`${placeLine(p, label, l)}.`, await byStreet(pack, at, p, l), seeMap(l)].filter(Boolean).join("\n"), map: { at: p } };
  } finally {
    await pack?.close().catch(() => undefined); // silencio-justificado: cerrar el mapa tras contestar es de mejor esfuerzo
  }
}

export async function mapTurn(raw: string, ctx: Pick<InstantCtx, "uiLang">, deps: () => Promise<MapDeps>): Promise<MapAnswer | null> {
  const q = readMapQuestion(raw, ctx.uiLang);
  return q ? answerMapQuestion(q, await deps()) : null;
}
