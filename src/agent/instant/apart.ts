/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

/**
 * apart.ts: a cuánto está una ciudad de otra, en línea recta. Con las
 * coordenadas de places.ts, que tienen un decimal (unos 5 km de error), así
 * que se redondea a decenas y se dice «unos».
 */
import { usesMiles } from "../../utils/phoneFormat";
import { bearingDeg, distanceM } from "../../maps/places";
import { towards } from "./mapQuestion";
import { findPlace, type Place } from "./places";
import { LANGS, plain, show, strip, tr, type Lang } from "./text";

const M_PER_MILE = 1609.344;

/** «170 km» o «110 millas», redondeado a decenas. */
function roughly(meters: number, l: Lang, comma: boolean): string {
  const miles = usesMiles();
  const n = Math.round(meters / (miles ? M_PER_MILE : 1000) / 10) * 10;
  return miles ? `${show(n, comma)} ${tr(l, "millas", "miles", "milhas")}` : `${show(n, comma)} km`;
}

/** Más cerca de esto, la tabla no tiene detalle bastante: lo dice el mapa. */
const TOO_CLOSE_M = 25_000;

/** «Phoenix está a unos 170 km al noroeste, en línea recta.» o null si no es una ciudad conocida. */
export function howFarFrom(at: { lat: number; lon: number }, name: string, l: Lang, comma = false): string | null {
  const p = findPlace(name);
  if (!p) return null;
  const d = distanceM(at.lat, at.lon, p.lat, p.lon);
  if (d < TOO_CLOSE_M) return null;
  const dir = towards(bearingDeg(at.lat, at.lon, p.lat, p.lon), l);
  const n = `**${p.name[l]}**`;
  return tr(
    l,
    `${n} está a unos ${roughly(d, l, comma)} ${dir}, en línea recta. Por carretera es más.`,
    `${n} is about ${roughly(d, l, comma)} ${dir}, in a straight line. By road it's more.`,
    `${n} fica a uns ${roughly(d, l, comma)} ${dir}, em linha reta. Pela estrada é mais.`,
  );
}

const BETWEEN: Record<Lang, RegExp[]> = {
  es: [
    /^(?:(?:cual es |que |dime )?(?:la )?distancia (?:hay )?(?:entre|de)|que distancia hay (?:entre|de|desde)|cuantos (?:kilometros|km|millas) hay (?:entre|de|desde)|que tan lejos (?:esta|queda)) (.+?) (?:y|a|hasta|de) (.+)$/,
    /^a (?:que distancia|cuantos kilometros|cuantas millas) esta (.+?) de (.+)$/,
  ],
  en: [/^(?:(?:whats |what is )?(?:the )?distance (?:between|from)|how (?:far|many (?:miles|kilometers|km))(?: is it| are there| is)?(?: between| from)?) (.+?) (?:and|to|from) (.+)$/],
  pt: [/^(?:(?:qual (?:e )?)?(?:a )?distancia (?:entre|de)|quantos (?:quilometros|km) (?:ha |tem )?(?:entre|de)) (.+?) (?:e|a|ate) (.+)$/],
};

/** «¿Qué distancia hay entre Madrid y Barcelona?» */
export function between(raw: string, uiLang: Lang, comma = false): { lang: Lang; text: string } | null {
  if (raw.length > 120) return null;
  const p = plain(raw);
  for (const l of [uiLang, ...LANGS.filter((x) => x !== uiLang)]) {
    const s = strip(p, l);
    for (const re of BETWEEN[l]) {
      const m = re.exec(s);
      if (!m) continue;
      const a: Place | null = findPlace(m[1]);
      const b: Place | null = findPlace(m[2]);
      if (!a || !b || a === b) continue;
      const d = distanceM(a.lat, a.lon, b.lat, b.lon);
      if (d < TOO_CLOSE_M) return null;
      return {
        lang: l,
        text: tr(
          l,
          `De ${a.name[l]} a ${b.name[l]} hay unos ${roughly(d, l, comma)} en línea recta. Por carretera es más.`,
          `${a.name[l]} and ${b.name[l]} are about ${roughly(d, l, comma)} apart in a straight line. By road it's more.`,
          `De ${a.name[l]} a ${b.name[l]} são uns ${roughly(d, l, comma)} em linha reta. Pela estrada é mais.`,
        ),
      };
    }
  }
  return null;
}
