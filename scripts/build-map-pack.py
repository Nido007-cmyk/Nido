#!/usr/bin/env python3
"""build-map-pack.py: construye un pack de mapa sin red para NIDO.

Mapas sin red (2026-12-16). Lee una zona de OpenStreetMap exportada con
`osmium export -f geojsonseq` y dibuja las teselas raster de un archivo
MBTiles (SQLite) que la app abre sin tocar la red. La casa lo corre en el
flujo map-pack.yml; el resultado se sube a un release BORRADOR y la casa
lo revisa, lo publica y firma su entrada del catálogo. Este script no
firma nada ni conoce ninguna clave.

Constructor 3 (pasada del dueño en la Tab A9+, «el mejor mapa posible»):
nombres de calles a lo largo de la calle desde zoom 15, nombre de cada
punto de ayuda a zoom 16 o más, un símbolo blanco propio en cada clase de
punto (cruz, gota, rayo, llama, escudo, personas) y la tabla `pois` con
cada punto (clase, nombre, latitud, longitud) para la lista «Lugares
cerca» de la app.

Formato del pack (lo comprueba src/maps/mapPackMeta.ts antes de abrirlo):
  * tabla `metadata` con nido_format=nido-map-pack, nido_format_version=1,
    format=png, tile_size=512, minzoom, maxzoom, bounds, center, name,
    attribution («© OpenStreetMap contributors»), license (ODbL 1.0), osm_data_date,
    source, builder y tile_count;
  * tabla `tiles` con el esquema MBTiles 1.3 (filas TMS), PNG de 512 px
    que la app dibuja a 256 puntos: los niveles de zoom significan lo mismo
    que en openstreetmap.org;
  * (constructor 3) tabla `pois` (kind, name, lat, lon) y la clave
    `nido_pois` en metadata con cuántos hay. Un pack sin ella se abre
    igual: la app solo no muestra la lista de lugares.

Constructor 7 (2026-12-20): el mar y las bahías se dibujan. En
OpenStreetMap el agua salada no es un polígono cerrado: la define la
línea de costa (natural=coastline), y el constructor la cose y la cierra
contra los bordes de la zona para formar el polígono del mar. Sin vías
de costa en la zona (Tucson), la ruta no se activa y el pack sale como
con el constructor 6. La cura nació del pack de San Diego: sin ella el
Pacífico y la bahía salían en el color del fondo y las reservas marinas
se pintaban en verde sobre el mar.

Constructor 8 (2026-12-20): nada se encima. El dueño, mirando las
teselas del centro de San Diego, pidió que los nombres y las leyendas
no se hagan overlay. Los símbolos de ayuda se colocan ahora como las
etiquetas, por orden de importancia de la clase y con separación
mínima según el zoom: el que no cabe sin tocar a otro no se dibuja
(sigue en la tabla `pois` y en «Lugares cerca»), y ningún nombre se
escribe encima de un símbolo. Los nombres se colocan por grupos de
prioridad: ciudades y pueblos anclan primero; luego escudos, vías
principales, arteriales, el resto de lugares y zonas, calles menores
y, al final, el nombre de cada punto de ayuda.

Constructor 11 (2026-12-22): todo lo que tiene nombre se puede buscar.
En la app, «balboa park» solo encontraba la calle del mismo nombre: el
pack traía los puntos de ayuda y las calles, nada más. Ahora lleva la
tabla `named` (kind, name, key, lat, lon) con barrios, parques, playas,
museos, aeropuertos, estaciones, cruces de frontera, hoteles, escuelas,
restaurantes, comercios y edificios con nombre. `key` es el nombre y sus
otros nombres (en español, en inglés, el corto, el antiguo) sin acentos ni
mayúsculas, con el mismo pliegue que la app (fold en src/maps/search.ts).
La app de antes no la lee y abre el pack igual.

Constructor 12 (2026-12-29): dos zonas de costa que el 11 no sabía cerrar,
halladas con el mapa de Cuba. Una zona de mar con islas enteras dentro, sin
costa que cruce el borde: el mar es la zona menos las islas, y ese polígono
se armaba mal anidado (TypeError; Isla de la Juventud). Y una punta de
tierra que entra por un solo borde, con mar en las cuatro esquinas: el
constructor no terminaba nunca (Guantánamo). Lo que el 11 sí construía
sale igual, tesela a tesela.

Reproducible: misma entrada, mismos parámetros y misma versión de Pillow
dan los mismos bytes. El resumen que imprime (`content_sha256`) cubre la
metadata y cada tesela, y la prueba de CI construye dos veces y compara.

Solo Python 3 y Pillow (fijado en CI a 13.0.0). Uso:
    python3 scripts/build-map-pack.py --input zona.geojsonseq \
        --output zona.mbtiles --bbox=W,S,E,N --minzoom 10 --maxzoom 16 \
        --name "Zona" --osm-date 2026-12-01 --source "extracto ..."
"""

from __future__ import annotations

import argparse
import gc
import hashlib
import io
import json
import math
import multiprocessing
import os
import re
import sqlite3
import struct
import sys
import unicodedata
from array import array
from types import MappingProxyType

try:
    from PIL import Image, ImageChops, ImageDraw, ImageFont
    import PIL
except ImportError:  # pragma: no cover - el mensaje es la ayuda
    sys.exit("build-map-pack: hace falta Pillow (python3 -m pip install pillow==13.0.0)")

FORMAT = "nido-map-pack"
FORMAT_VERSION = 1
TILE = 512           # píxeles de cada tesela guardada
SS = 2               # sobremuestreo para suavizar bordes (se dibuja a 1024)
MAX_ZOOM = 17        # igual que MAX_PACK_ZOOM en la app
BUFFER = 96          # margen (px de tesela) para que nada se corte en los bordes
INDEX_Z = 12         # rejilla del índice espacial
ATTRIBUTION = "© OpenStreetMap contributors"
LICENSE = ("Map data © OpenStreetMap contributors, Open Database License (ODbL) 1.0: "
           "https://www.openstreetmap.org/copyright")
MAX_LAT = 85.05112878
BUILDER_VERSION = "13"

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_FONT = os.path.join(HERE, "..", "assets", "fonts", "AtkinsonHyperlegibleNextSemiBold.ttf")

# Colores (los del visor: LAND es el fondo de TileMapView).
LAND = (242, 239, 233)
GREEN = (205, 230, 192)
FOREST = (173, 209, 158)
WATER = (170, 211, 223)
WATER_LINE = (120, 180, 205)
BUILDING = (217, 208, 201)
BUILDING_EDGE = (196, 182, 171)
RAIL = (140, 140, 140)
CASING = (190, 182, 172)
# Constructor 5 (revisión con Tucson real): las sendas en un tono más
# suave y fino, y las aceras y pasos de peatones (que repiten la calle de
# al lado) no se dibujan: llenaban el centro de líneas marrones. Siguen en
# la red de rutas a pie.
PATH_SOFT = (200, 172, 150)
PATH_HIDDEN_FOOTWAY = {"sidewalk", "crossing"}
LABEL = (34, 40, 36)
HALO = (255, 255, 255)

# Carreteras: clase -> (zoom mínimo, ancho a z16 en px de tesela, relleno, rango de dibujo)
ROADS = {
    "motorway": (5, 14, (232, 146, 92), 9),
    "trunk": (6, 13, (240, 170, 110), 8),
    "primary": (8, 12, (245, 199, 126), 7),
    "secondary": (9, 11, (247, 227, 156), 6),
    "tertiary": (11, 10, (255, 255, 255), 5),
    "unclassified": (12, 8, (255, 255, 255), 4),
    "residential": (12, 8, (255, 255, 255), 4),
    "living_street": (13, 7, (255, 255, 255), 4),
    "pedestrian": (13, 7, (238, 236, 240), 3),
    "service": (14, 5, (255, 255, 255), 2),
}
for _k in ("motorway", "trunk", "primary", "secondary", "tertiary"):
    ROADS[_k + "_link"] = (ROADS[_k][0] + 2, ROADS[_k][1] * 0.7, ROADS[_k][2], ROADS[_k][3])
PATHS = {"track", "path", "footway", "cycleway", "bridleway", "steps"}

GREEN_TAGS = {
    "landuse": {"grass", "meadow", "recreation_ground", "village_green", "cemetery", "allotments"},
    "leisure": {"park", "garden", "nature_reserve", "pitch", "playground", "golf_course", "dog_park"},
    "natural": {"grassland"},
}

# Constructor 5 (el dueño: «calidad como Google Maps o superior»): zonas de
# uso del suelo con colores suaves, como en los mapas de siempre. Cada zona
# se dibuja bajo los parques y el agua. Un hospital o una escuela dibujados
# como área pintan su recinto además de su símbolo.
LANDUSE = {
    "residential": (236, 233, 227),
    "commercial": (247, 233, 230),
    "retail": (247, 233, 230),
    "industrial": (234, 230, 238),
    "railway": (234, 230, 238),
    "education": (252, 244, 214),
    "health": (250, 229, 229),
    "military": (240, 226, 222),
    "scrub": (229, 233, 210),
    "sand": (243, 236, 214),
    "rock": (232, 228, 222),
    "farmland": (240, 238, 216),
    "parking": (236, 234, 238),
}
LANDUSE_TAGS = [
    ("landuse", {"residential": "residential", "commercial": "commercial", "retail": "retail",
                 "industrial": "industrial", "railway": "railway", "military": "military",
                 "farmland": "farmland", "orchard": "farmland", "vineyard": "farmland",
                 "education": "education"}),
    ("amenity", {"school": "education", "university": "education", "college": "education",
                 "kindergarten": "education", "hospital": "health", "clinic": "health",
                 "parking": "parking"}),
    ("natural", {"scrub": "scrub", "heath": "scrub", "sand": "sand", "bare_rock": "rock", "scree": "rock"}),
]


def landuse_kind(tags: dict) -> str | None:
    for key, table in LANDUSE_TAGS:
        k = table.get(tags.get(key))
        if k:
            return k
    return None


# Nombres de zonas (parques y agua) en su color, desde zoom 14.
AREA_LABEL_MIN_ZOOM = 14
AREA_LABEL_SIZE = 21
PARK_LABEL = (46, 110, 60)
WATER_LABEL = (42, 98, 150)
# Escudos de carretera (ref: «I 10», «AZ 77») en autopistas y vías rápidas.
SHIELD_CLASSES = {"motorway", "trunk", "primary"}
SHIELD_SIZE = 17
SHIELD_REPEAT_PX = 1400
# Flechas de sentido único desde zoom 16.
ONEWAY_MIN_ZOOM = 16
ONEWAY_ARROW = (130, 130, 140)
SHIELD_INK = (40, 46, 60)
FOREST_TAGS = {"landuse": {"forest"}, "natural": {"wood"}}
WATER_AREA = {"natural": {"water", "bay"}, "landuse": {"reservoir", "basin"}, "waterway": {"riverbank", "dock"}}
WATER_LINES = {"river": 10, "canal": 8, "stream": 4, "ditch": 2, "drain": 2}

# Lugares: tipo -> (zoom mínimo, tamaño de letra en px de tesela, prioridad)
PLACES = {
    "city": (5, 34, 0),
    "town": (8, 30, 1),
    "village": (11, 26, 2),
    "suburb": (12, 24, 3),
    "hamlet": (13, 22, 4),
    "neighbourhood": (14, 22, 5),
}

# Puntos de emergencia: (clase para la app, color del cuadrado, símbolo blanco)
#
# Se dibujan como cuadrados de esquinas redondeadas, nunca como círculos,
# y ninguno es azul: en la app, «aquí estás» es un círculo azul con borde
# blanco (#1A73E8, src/ui/maps/TileMapView.tsx), y el primer pack de
# Tucson dibujaba el agua potable y la policía como círculos azules con
# borde blanco, que se podían tomar por la posición (revisión del pack,
# 2026-12-16). scripts/check-map-pack-builder.py lo vigila.
#
# Constructor 3: cada clase lleva su símbolo, porque el color solo no
# bastaba (el desfibrilador y el agua eran dos verdes azulados casi
# iguales). Las clases y colores son los de la leyenda de la app
# (src/maps/places.ts, POI_KINDS); check-map-pack-builder.py los compara.
POIS = {
    ("amenity", "hospital"): ("hospital", (200, 40, 40), "cross"),
    ("amenity", "clinic"): ("clinic", (200, 40, 40), "cross"),
    ("amenity", "pharmacy"): ("pharmacy", (40, 150, 70), "cross"),
    ("amenity", "police"): ("police", (60, 60, 70), "shield"),
    ("amenity", "fire_station"): ("fire_station", (220, 90, 30), "flame"),
    ("emergency", "defibrillator"): ("defibrillator", (190, 30, 120), "bolt"),
    ("amenity", "drinking_water"): ("drinking_water", (0, 100, 100), "drop"),
    ("emergency", "assembly_point"): ("assembly_point", (120, 110, 20), "people"),
    ("amenity", "shelter"): ("shelter", (150, 110, 80), "roof"),
    ("amenity", "toilets"): ("toilets", (110, 70, 150), "door"),
    ("amenity", "fuel"): ("fuel", (110, 70, 40), "pump"),
    ("shop", "supermarket"): ("supermarket", (230, 160, 0), "basket"),
}
# Constructor 6 (revisión del Tucson final, 2026-12-17): 1045 de 1606
# lugares eran «refugios» (amenity=shelter), muchos alineados con las
# paradas de autobús de las avenidas; en el mapa eran casitas marrones por
# todas partes que no son refugios de emergencia. Solo cuentan los que
# OpenStreetMap marca como refugio para personas: cabaña, refugio de
# montaña o de tormenta, abrigo abierto, abrigo en roca.
SHELTER_KEEP = {"basic_hut", "lean_to", "weather_shelter", "rock_shelter"}

# El punto de la posición en la app, para que ningún punto del mapa se le parezca.
GPS_DOT_RGB = (0x1A, 0x73, 0xE8)
POI_MIN_ZOOM = 14
POI_HALF = 15        # medio lado del cuadrado de un punto, en px de tesela
POI_LABEL_MIN_ZOOM = 16
POI_LABEL_SIZE = 20
# Constructor 8: separación mínima entre centros de símbolos de ayuda
# según el zoom (px de tesela). A zoom bajo cabe poco y manda el aire;
# a zoom 16 cabe casi todo. El orden de POIS es el de importancia de la
# clase (salud y emergencias primero): si dos símbolos se enciman,
# queda el primero en ese orden.
POI_ICON_SEP_PX = {14: 64, 15: 48}
POI_ICON_SEP_DEFAULT = 36
POI_RANK = {key: i for i, key in enumerate(POIS)}
STREET_LABEL_MIN_ZOOM = 15
STREET_LABEL_SIZE = 22
STREET_MAJOR_LABEL_MIN_ZOOM = 13
STREET_MAJOR_CLASSES = {"motorway", "trunk", "primary", "secondary"}
# Clases de carretera cuyos nombres se escriben (las de servicio no).
STREET_LABEL_CLASSES = {k for k in ROADS if not k.startswith("service")}
# Constructor 8: grupos de prioridad al colocar los nombres de calles.
STREET_LABEL_MAJOR = {k for k in STREET_LABEL_CLASSES
                      if k in STREET_MAJOR_CLASSES or (k.endswith("_link") and k[:-5] in STREET_MAJOR_CLASSES)}
STREET_LABEL_ARTERIAL = {k for k in STREET_LABEL_CLASSES if k.startswith("tertiary")}
STREET_LABEL_MINOR = STREET_LABEL_CLASSES - STREET_LABEL_MAJOR - STREET_LABEL_ARTERIAL
# Una misma calle se vuelve a nombrar como mucho cada tantos píxeles de mundo.
STREET_REPEAT_PX = 900


# ── Proyección ─────────────────────────────────────────────────────────

def project(lon: float, lat: float) -> tuple[float, float]:
    """Web Mercator normalizado a [0, 1] (x hacia el este, y hacia el sur)."""
    lat = max(-MAX_LAT, min(MAX_LAT, lat))
    x = (lon + 180.0) / 360.0
    s = math.sin(math.radians(lat))
    y = 0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)
    return x, y


def unproject(x: float, y: float) -> tuple[float, float]:
    lon = x * 360.0 - 180.0
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y))))
    return lon, lat


# ── Lectura y clasificación ────────────────────────────────────────────

_FORMAS: dict = {}                  # las formas se repiten: cuatro esquinas, un anillo...
_NADA = MappingProxyType({})        # el `extra` de casi todas: vacío y que nadie puede cambiar


class Feature:
    """Una entidad del mapa. Los puntos van empaquetados y se abren al pedirlos.

    Con listas de tuplas, San Diego–Tijuana (3,5 millones de entidades) ocupaba
    varios gigas, y cada proceso que dibuja acababa con su propia copia: solo
    con leerlas, Python cambia su cuenta de referencias y el sistema duplica la
    página. La máquina se quedaba sin memoria a la hora y pico (2026-12-22)."""

    __slots__ = ("layer", "kind", "name", "rank", "extra", "_puntos", "_forma", "_caja")

    def __init__(self, layer: str, kind: str, rings: list, bbox: tuple, name: str = "", rank: float = 0.0,
                 extra: dict | None = None):
        self.layer = sys.intern(layer)  # green, forest, water, waterline, building, rail, road, path, place, poi
        self.kind = sys.intern(kind)    # subclase (clase de carretera, tipo de lugar...)
        self.name = name
        self.rank = rank
        self.extra = extra or _NADA
        self._caja = struct.pack("4d", *bbox)
        # Polígonos: [[anillo exterior, huecos...], ...]; líneas: [línea, ...]; punto: [[(x, y)]].
        hondo = any(isinstance(a, list) for p in rings for a in p[:1])
        forma = tuple(tuple(map(len, p)) for p in rings) if hondo else tuple(map(len, rings))
        self._forma = _FORMAS.setdefault(forma, forma)
        lineas = [a for p in rings for a in p] if hondo else rings
        self._puntos = array("d", [v for ln in lineas for pt in ln for v in pt]).tobytes()

    @property
    def bbox(self) -> tuple:
        """(minx, miny, maxx, maxy) normalizado."""
        return struct.unpack("4d", self._caja)

    @property
    def rings(self) -> list:
        pts = list(struct.iter_unpack("2d", self._puntos))
        i = 0

        def corta(n: int) -> list:
            nonlocal i
            i += n
            return pts[i - n:i]
        return [[corta(n) for n in p] if isinstance(p, tuple) else corta(p) for p in self._forma]


def _tag_in(tags: dict, table: dict) -> str | None:
    for key, values in table.items():
        v = tags.get(key)
        if v in values:
            return v
    return None


def poi_key(tags: dict) -> str | None:
    """«amenity=hospital» si la entidad es un punto de ayuda; None si no."""
    for (k, v) in POIS:
        if tags.get(k) == v:
            if v == "shelter" and tags.get("shelter_type") not in SHELTER_KEEP:
                return None
            return f"{k}={v}"
    return None


# Constructor 11: qué es cada cosa con nombre, por orden: gana la primera que
# case. Un conjunto vacío admite cualquier valor de esa etiqueta. Las clases
# tienen su palabra en la app (mapScreen.poi.<clase>); mapPackNamed.test.ts
# compara las dos listas.
NAMED = (
    ("border", {"barrier": {"border_control"}, "amenity": {"customs"}}),
    ("area", {"place": {"city", "town", "village", "hamlet", "suburb", "neighbourhood", "quarter", "island", "islet"}}),
    ("airport", {"aeroway": {"aerodrome", "terminal", "heliport"}}),
    ("station", {"railway": {"station", "halt"}, "public_transport": {"station"},
                 "amenity": {"bus_station", "ferry_terminal"}}),
    ("beach", {"natural": {"beach"}}),
    ("attraction", {"tourism": {"attraction", "zoo", "aquarium", "theme_park", "viewpoint"},
                    "leisure": {"water_park", "marina"}, "man_made": {"lighthouse", "pier"}, "historic": set()}),
    ("museum", {"tourism": {"museum", "gallery"}}),
    ("park", {"leisure": {"park", "garden", "nature_reserve", "dog_park", "golf_course"},
              "boundary": {"national_park", "protected_area"}}),
    ("sport", {"leisure": {"stadium", "sports_centre", "ice_rink", "fitness_centre"}}),
    ("school", {"amenity": {"school", "university", "college", "kindergarten", "language_school", "music_school"}}),
    ("library", {"amenity": {"library"}}),
    ("theatre", {"amenity": {"theatre", "cinema", "arts_centre", "events_venue", "conference_centre", "nightclub", "casino"}}),
    ("mall", {"shop": {"mall", "department_store"}, "amenity": {"marketplace"}}),
    ("hotel", {"tourism": {"hotel", "motel", "hostel", "guest_house", "apartment"}}),
    ("camp", {"tourism": {"camp_site", "caravan_site"}}),
    ("office", {"amenity": {"townhall", "courthouse", "embassy", "post_office", "community_centre", "social_facility"},
                "office": {"government", "diplomatic"}}),
    ("bank", {"amenity": {"bank", "bureau_de_change", "money_transfer"}}),
    ("health", {"amenity": {"doctors", "dentist", "veterinary"}, "healthcare": set()}),
    ("food", {"amenity": {"restaurant", "fast_food", "cafe", "bar", "pub", "biergarten", "food_court", "ice_cream"}}),
    ("worship", {"amenity": {"place_of_worship"}}),
    ("charging", {"amenity": {"charging_station"}}),
    ("parking", {"amenity": {"parking"}}),
    ("cemetery", {"landuse": {"cemetery"}, "amenity": {"grave_yard"}}),
    ("peak", {"natural": {"peak", "hill", "cape"}}),
    ("water", {"natural": {"water", "bay", "spring"}, "landuse": {"reservoir"}, "waterway": {"waterfall"}}),
    ("shop", {"shop": set()}),
    ("building", {"building": set()}),
)
# Otros nombres por los que también se busca. El código de aeropuerto cuenta.
OTHER_NAMES = ("name:es", "name:en", "alt_name", "short_name", "official_name", "old_name", "loc_name", "iata")
NAMED_SAME_M = 250   # la misma cosa dibujada dos veces (el punto y su recinto)


def fold(text: str) -> str:
    """El pliegue de fold() en src/maps/search.ts: sin acentos, sin mayúsculas, solo letras y números."""
    plain = "".join(c for c in unicodedata.normalize("NFD", text) if unicodedata.category(c)[0] != "M")
    plain = plain.lower().replace("ß", "ss")
    return " ".join("".join(c if unicodedata.category(c)[0] in "LN" else " " for c in plain).split())


def named_kind(tags: dict) -> str | None:
    """La clase de una cosa con nombre, o None: sin nombre, sin clase, o ya es un punto de ayuda (tabla `pois`)."""
    if not str(tags.get("name") or "").strip() or poi_key(tags):
        return None
    for kind, rules in NAMED:
        for key, values in rules.items():
            v = tags.get(key)
            if v and v != "no" and (not values or v in values):
                return kind
    return None


def named_row(tags: dict, gtype: str, coords) -> tuple | None:
    """(área, clase, nombre, clave de búsqueda, lon, lat), o None."""
    kind = named_kind(tags)
    if not kind or not coords:
        return None
    if gtype == "Point":
        lon, lat, area = float(coords[0]), float(coords[1]), 0.0
    elif gtype in ("Polygon", "MultiPolygon"):
        ring = coords[0] if gtype == "Polygon" else max((p[0] for p in coords), key=len)
        pts = _ring(ring)
        lon, lat = unproject(*_centroid(pts))
        area = (max(p[0] for p in pts) - min(p[0] for p in pts)) * (max(p[1] for p in pts) - min(p[1] for p in pts))
    else:
        return None
    name = " ".join(str(tags["name"]).split())
    folds = []
    for text in [name] + [str(tags[k]) for k in OTHER_NAMES if tags.get(k)]:
        for part in text.split(";"):
            f = fold(part)
            if f and f not in folds:
                folds.append(f)
    if not folds:
        return None
    return area, kind, name, " " + " | ".join(folds), lon, lat


def named_rows(found: list, bbox: tuple) -> list:
    """Las filas de `named`: dentro de la zona, una por cosa, en orden estable."""
    w, s, e, n = bbox
    kept: dict = {}
    rows = []
    # El recinto antes que su punto: su centro es el de verdad.
    for _area, kind, name, key, lon, lat in sorted(found, key=lambda r: (-r[0], r[1:])):
        if not (w <= lon <= e and s <= lat <= n):
            continue
        near = kept.setdefault((kind, fold(name)), [])
        if any(_haversine(lat, lon, a, b) < NAMED_SAME_M for a, b in near):
            continue
        near.append((lat, lon))
        rows.append((kind, name, key, round(lat, 6), round(lon, 6)))
    return sorted(rows)


def classify(tags: dict, gtype: str) -> tuple[str, str] | None:
    area = gtype in ("Polygon", "MultiPolygon")
    line = gtype in ("LineString", "MultiLineString")
    point = gtype == "Point"
    if area:
        if _tag_in(tags, WATER_AREA):
            return "water", "water"
        if _tag_in(tags, FOREST_TAGS):
            return "forest", "forest"
        if _tag_in(tags, GREEN_TAGS):
            return "green", "green"
        if tags.get("building") and tags.get("building") != "no":
            return "building", "building"
    if line:
        ww = tags.get("waterway")
        if ww in WATER_LINES and tags.get("tunnel") not in ("yes", "culvert"):
            return "waterline", ww
        rw = tags.get("railway")
        if rw in ("rail", "light_rail", "narrow_gauge", "tram") and tags.get("tunnel") != "yes":
            return "rail", rw
        hw = tags.get("highway")
        if hw in ROADS and tags.get("tunnel") != "yes":
            return "road", hw
        if hw in PATHS:
            if tags.get("footway") in PATH_HIDDEN_FOOTWAY:
                return None
            return "path", hw
    if point or area:
        place = tags.get("place")
        if place in PLACES and tags.get("name"):
            return "place", place
        key = poi_key(tags)
        if key:
            return "poi", key
    return None


def _ring(coords) -> list:
    return [project(float(c[0]), float(c[1])) for c in coords]


def _centroid(points: list) -> tuple[float, float]:
    """El centro de un área (constructor 11). Antes era la media de sus
    vértices, y un borde muy detallado por un lado tiraba de ella: el nombre
    de un parque o el símbolo de un hospital salían pegados a esa orilla. Si
    el centro de la superficie cae fuera (un recinto en forma de U), el medio
    del tramo interior más ancho a su altura."""
    x0, y0 = points[0]
    area = sx = sy = 0.0
    for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]):
        k = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        area += k
        sx += k * (x1 + x2 - 2 * x0)
        sy += k * (y1 + y2 - 2 * y0)
    if area == 0:
        return (sum(p[0] for p in points) / len(points), sum(p[1] for p in points) / len(points))
    cx, cy = x0 + sx / (3 * area), y0 + sy / (3 * area)
    if _point_in_ring((cx, cy), points):
        return (cx, cy)
    cuts = sorted(x1 + (cy - y1) * (x2 - x1) / (y2 - y1)
                  for (x1, y1), (x2, y2) in zip(points, points[1:] + points[:1]) if (y1 > cy) != (y2 > cy))
    if len(cuts) < 2:
        return (cx, cy)
    left, right = max(zip(cuts[::2], cuts[1::2]), key=lambda p: p[1] - p[0])
    return ((left + right) / 2, cy)


# ── Costa y mar (constructor 7) ────────────────────────────────────
#
# En OpenStreetMap el mar y las bahías no son polígonos cerrados: los
# define la línea de costa (vías natural=coastline), orientada con la
# tierra a la izquierda del sentido de la vía y el agua a la derecha.
# El constructor cose las vías que el extracto trae recortadas a la
# zona, cierra cada cadena contra los bordes de la zona por el lado del
# agua y forma el polígono del mar; un anillo cerrado de costa es una
# isla y entra como hueco. Si la zona no trae vías de costa (Tucson),
# no se genera nada y el pack sale como con el constructor 6.

_COAST_EPS = 1e-9


def _coast_key(p: tuple) -> tuple:
    return (round(p[0] / _COAST_EPS), round(p[1] / _COAST_EPS))


def _same_point(a: tuple, b: tuple) -> bool:
    return abs(a[0] - b[0]) <= _COAST_EPS and abs(a[1] - b[1]) <= _COAST_EPS


def _clip_segment(p: tuple, q: tuple, w: float, s: float, e: float, n: float):
    """Liang-Barsky: el tramo p->q recortado al rectángulo, o None."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    t0, t1 = 0.0, 1.0
    for d, lo, hi, c in ((dx, w, e, p[0]), (dy, s, n, p[1])):
        if d == 0:
            if c < lo or c > hi:
                return None
            continue
        ta, tb = (lo - c) / d, (hi - c) / d
        if ta > tb:
            ta, tb = tb, ta
        t0, t1 = max(t0, ta), min(t1, tb)
        if t0 > t1:
            return None
    return ((p[0] + dx * t0, p[1] + dy * t0), (p[0] + dx * t1, p[1] + dy * t1))


def _clip_line(line: list, w: float, s: float, e: float, n: float) -> list:
    """Recorta una polilínea a la zona: devuelve los trozos que quedan
    dentro, cada uno con sus extremos sobre el borde o en nodos."""
    out: list = []
    cur: list = []
    for i in range(len(line) - 1):
        seg = _clip_segment(line[i], line[i + 1], w, s, e, n)
        if seg is None:
            if len(cur) >= 2:
                out.append(cur)
            cur = []
            continue
        a, b = seg
        if cur and _same_point(cur[-1], a):
            if not _same_point(cur[-1], b):
                cur.append(b)
        else:
            if len(cur) >= 2:
                out.append(cur)
            cur = [a] if _same_point(a, b) else [a, b]
    if len(cur) >= 2:
        out.append(cur)
    return out


def _stitch_chains(lines: list) -> list:
    """Cose los trozos de costa por sus extremos coincidentes.

    Devuelve cadenas (puntos, voto): el voto es el largo firmado de los
    trozos en su sentido original de OpenStreetMap menos el de los
    trozos que hubo que dar la vuelta para coser; su signo dice si la
    cadena cosida conserva el sentido de la convención (tierra a la
    izquierda, agua a la derecha) o va al revés, aunque algún tramo
    suelto venga mal orientado en los datos."""
    segs = []
    for ln in lines:
        if len(ln) >= 2:
            largo = sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(ln, ln[1:]))
            segs.append((list(ln), largo))
    by_start: dict = {}
    by_end: dict = {}
    for i, (pts, _l) in enumerate(segs):
        by_start.setdefault(_coast_key(pts[0]), []).append(i)
        by_end.setdefault(_coast_key(pts[-1]), []).append(i)
    used = [False] * len(segs)
    chains = []
    for i in range(len(segs)):
        if used[i]:
            continue
        used[i] = True
        pts = list(segs[i][0])
        vote = segs[i][1]
        changed = True
        while changed:
            changed = False
            for j in by_start.get(_coast_key(pts[-1]), ()):  # sigue en su sentido
                if not used[j]:
                    used[j] = True
                    pts.extend(segs[j][0][1:])
                    vote += segs[j][1]
                    changed = True
                    break
            if changed:
                continue
            for j in by_end.get(_coast_key(pts[-1]), ()):  # llega dado la vuelta
                if not used[j]:
                    used[j] = True
                    pts.extend(segs[j][0][::-1][1:])
                    vote -= segs[j][1]
                    changed = True
                    break
            if changed:
                continue
            for j in by_end.get(_coast_key(pts[0]), ()):  # precede en su sentido
                if not used[j]:
                    used[j] = True
                    pts = segs[j][0][:-1] + pts
                    vote += segs[j][1]
                    changed = True
                    break
            if changed:
                continue
            for j in by_start.get(_coast_key(pts[0]), ()):  # precede dado la vuelta
                if not used[j]:
                    used[j] = True
                    pts = segs[j][0][::-1][:-1] + pts
                    vote -= segs[j][1]
                    changed = True
                    break
        chains.append((pts, vote))
    return chains


def _boundary_t(p: tuple, w: float, s: float, e: float, n: float):
    """Posición de un punto del borde en el recorrido con el interior a
    la derecha (norte hacia el este, este hacia el sur, sur hacia el
    oeste, oeste hacia el norte), como t en [0, 4); None si no está en
    el borde."""
    x, y = p
    eps = 1e-9
    if abs(y - n) <= eps and w - eps <= x <= e + eps:
        return ((x - w) / (e - w)) % 4.0
    if abs(x - e) <= eps and s - eps <= y <= n + eps:
        return 1.0 + (n - y) / (n - s)
    if abs(y - s) <= eps and w - eps <= x <= e + eps:
        return 2.0 + (e - x) / (e - w)
    if abs(x - w) <= eps and s - eps <= y <= n + eps:
        return 3.0 + (y - s) / (n - s)
    return None


def _boundary_corners(ta: float, tb: float, w: float, s: float, e: float, n: float,
                      clockwise: bool) -> list:
    """Las esquinas de la zona al caminar el borde desde ta hasta tb en
    el sentido pedido (clockwise = t creciente, interior a la derecha)."""
    corner_at = {0: (w, n), 1: (e, n), 2: (e, s), 3: (w, s)}
    total = (tb - ta) % 4.0 if clockwise else (ta - tb) % 4.0
    paso = 1 if clockwise else -1
    k = math.floor(ta) + 1 if clockwise else math.ceil(ta) - 1
    pts = []
    # Constructor 12: como mucho las cuatro. La distancia se medía en módulo 4
    # y, si el hueco las abarca todas (una punta de tierra que entra por un
    # solo borde), la quinta volvía a contar como la primera: un bucle sin fin
    # que llenaba la memoria (Guantánamo, runs 52579622501 y 52579072651).
    for i in range(4):
        dist = (k - ta) * paso + i
        if dist >= total - 1e-9:
            break
        if dist > 1e-9:
            pts.append(corner_at[(k + paso * i) % 4])
    return pts


def _trim_spur(pts: list, w: float, s: float, e: float, n: float) -> list:
    """Si un extremo de la cadena queda dentro de la zona (un espolón de
    ida y vuelta cosido a la cadena: un espigón, un muelle), se corta la
    cadena en el último nodo que se repite o que toca el borde, para no
    perder el resto de la costa por un tramo sin salida."""
    for _ in range(2):
        if _boundary_t(pts[-1], w, s, e, n) is not None:
            return pts
        keys = [_coast_key(p) for p in pts]
        cut = None
        for j in range(len(pts) - 2, 0, -1):
            if keys[j] in keys[:j] or _boundary_t(pts[j], w, s, e, n) is not None:
                cut = j
                break
        if cut is None:
            return pts
        pts = pts[:cut + 1]
    return pts


def _point_in_ring(pt: tuple, ring: list) -> bool:
    x, y = pt
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]
        xj, yj = ring[j]
        if (yi > y) != (yj > y):
            if x < xi + (y - yi) * (xj - xi) / (yj - yi):
                inside = not inside
        j = i
    return inside


def _signed_area(ring: list) -> float:
    """El área con signo: positiva si el anillo gira a la izquierda (contra el reloj)."""
    x0, y0 = ring[0]
    return sum((xa - x0) * (yb - y0) - (xb - x0) * (ya - y0) for (xa, ya), (xb, yb) in zip(ring, ring[1:])) / 2


def sea_features(coast_lines: list, bbox: tuple) -> list:
    """Los polígonos del mar (capa water, clase sea) desde la costa.

    Cada cadena abierta se orienta con el agua a la derecha (el voto
    de _stitch_chains dice si el sentido cosido ya es ese o va al
    revés) y las caras del agua se caminan enteras: cadena, borde con
    el interior a la derecha hasta el inicio de la siguiente cadena,
    esa cadena, y así hasta volver al inicio de la vuelta. Caminar las
    caras, y no cerrar cada cadena por su cuenta, es lo que hace que
    dos orillas que se miran a través de un corte de la zona (las dos
    orillas de una bahía que la zona parte en dos) formen una sola
    cara: cerradas por separado, cada una encerraba también la tierra
    de la otra. Los anillos cerrados de costa son islas y entran como
    huecos del polígono que los contiene. Una cadena que no une dos
    bordes ni se cierra no puede cerrarse con fiabilidad y se deja
    fuera."""
    w, s, e, n = bbox
    lines: list = []
    for ln in coast_lines:
        lines.extend(_clip_line(ln, w, s, e, n))
    islands: list = []
    tierra = 0.0        # área que encierran los anillos: > 0 si es tierra, < 0 si es agua
    sueltas: list = []  # cadenas que ni se cierran ni unen dos bordes
    abiertas: list = []  # (puntos con el agua a la derecha, t del inicio, t del fin)
    for pts, vote in _stitch_chains(lines):
        if len(pts) >= 4 and _same_point(pts[0], pts[-1]):
            ring = pts[:-1]
            if len({(_coast_key(p)) for p in ring}) >= 3:
                islands.append(ring)
                tierra += _signed_area(ring) * (1 if vote >= 0 else -1)
            continue
        pts = _trim_spur(pts, w, s, e, n)
        pts = _trim_spur(pts[::-1], w, s, e, n)[::-1]
        if vote < 0:
            pts = pts[::-1]
        ta = _boundary_t(pts[-1], w, s, e, n)
        tb = _boundary_t(pts[0], w, s, e, n)
        if ta is None or tb is None:
            sueltas.append(pts)
            continue
        abiertas.append((pts, tb, ta))
    outers: list = []
    if abiertas:
        def siguiente(t: float) -> int:
            """La cadena cuyo inicio sale primero al caminar el borde
            con el interior a la derecha desde t (0 si empieza en el
            mismo punto)."""
            mejor, mejor_d = 0, None
            for i in range(len(abiertas)):
                d = (abiertas[i][1] - t) % 4.0
                if mejor_d is None or d < mejor_d:
                    mejor, mejor_d = i, d
            return mejor

        usado = [False] * len(abiertas)
        for i0 in range(len(abiertas)):
            if usado[i0]:
                continue
            ring: list = []
            cur = i0
            while not usado[cur]:
                usado[cur] = True
                pts, _tb, ta = abiertas[cur]
                ring.extend(pts)
                nxt = siguiente(ta)
                ring.extend(_boundary_corners(ta, abiertas[nxt][1], w, s, e, n, clockwise=True))
                cur = nxt
            outers.append(ring)
    polys: list = []
    used: set = set()
    for outer in outers:
        holes = []
        for i, isl in enumerate(islands):
            if i not in used and _point_in_ring(isl[0], outer):
                holes.append(isl)
                used.add(i)
        polys.append([outer] + holes)
    if not polys and islands:
        # Constructor 12: ninguna costa une dos bordes. Con islas enteras
        # dentro, el mar es la zona menos las islas. Si lo que encierran los
        # anillos es agua (una laguna tierra adentro), el agua son ellos: con
        # el rectángulo, la tierra entera saldría azul. Y con una costa rota
        # no se sabe qué lado es mar: se para y se dice dónde.
        if sueltas:
            lon, lat = sueltas[0][0]
            sys.exit(f"build-map-pack: la costa está rota cerca de {lat:.5f},{lon:.5f} "
                     f"({len(sueltas)} tramos sin cerrar) y no se sabe qué lado es mar")
        if tierra >= 0:
            polys = [[[(w, s), (e, s), (e, n), (w, n)]] + islands]
        else:
            polys = [[isl] for isl in islands]
    feats = []
    for poly in polys:
        rings = [[_ring(r) for r in poly]]
        allpts = [p for r in rings[0] for p in r]
        fb = (min(p[0] for p in allpts), min(p[1] for p in allpts),
              max(p[0] for p in allpts), max(p[1] for p in allpts))
        feats.append(Feature("water", "sea", rings, fb))
    return feats


def coast_islands(coast_lines: list) -> list:
    """Las islas enteras de la costa: anillos cerrados, con la tierra dentro."""
    out = []
    for pts, vote in _stitch_chains(coast_lines):
        if len(pts) >= 4 and _same_point(pts[0], pts[-1]) and _signed_area(pts) * (1 if vote >= 0 else -1) > 0:
            out.append(_ring(pts[:-1]))
    return out


def cut_islands(feats: list, islands: list) -> None:
    """Constructor 13: una bahía de OpenStreetMap suele dibujarse sin recortar
    sus cayos, y al rellenarla de agua los tapaba (Golfo de Batabanó). Cada
    isla que cae entera dentro de un área de agua entra como hueco suyo."""
    boxes = [(r, min(p[0] for p in r), min(p[1] for p in r), max(p[0] for p in r), max(p[1] for p in r)) for r in islands]
    for i, f in enumerate(feats):
        if f.layer != "water":
            continue
        x0, y0, x1, y1 = f.bbox
        dentro = [r for r, a, b, c, d in boxes if a >= x0 and b >= y0 and c <= x1 and d <= y1]
        rings = f.rings
        if not dentro or not isinstance(rings[0][0], list):
            continue
        rings = [list(poly) + [r for r in dentro if _point_in_ring(r[0], poly[0])] for poly in rings]
        feats[i] = Feature(f.layer, f.kind, rings, f.bbox, f.name, f.rank, f.extra)


def load_features(path: str, bbox: tuple, named: list | None = None) -> list:
    """Lee GeoJSON-seq (una entidad por línea, con o sin el separador RS).
    En `named` deja, de paso, lo que tiene nombre (constructor 11)."""
    w, s, e, n = bbox
    bx0, by1 = project(w, s)
    bx1, by0 = project(e, n)
    out: list = []
    coast: list = []
    with open(path, "r", encoding="utf-8") as fh:
        for lineno, raw in enumerate(fh, 1):
            raw = raw.strip().lstrip("\x1e").strip()
            if not raw:
                continue
            try:
                feat = json.loads(raw)
            except json.JSONDecodeError as err:
                sys.exit(f"build-map-pack: línea {lineno} no es JSON ({err})")
            geom = feat.get("geometry") or {}
            gtype = geom.get("type")
            tags = feat.get("properties") or {}
            if tags.get("natural") == "coastline" and gtype in ("LineString", "MultiLineString"):
                # La costa no se clasifica: se guarda en crudo (lon/lat)
                # y al final de la lectura se cose el polígono del mar.
                raw = geom.get("coordinates") or []
                for ln in ([raw] if gtype == "LineString" else raw):
                    if len(ln) >= 2:
                        coast.append([(float(c[0]), float(c[1])) for c in ln])
            if named is not None:
                row = named_row(tags, gtype, geom.get("coordinates"))
                if row:
                    named.append(row)
            cls = classify(tags, gtype)
            if not cls and gtype in ("Polygon", "MultiPolygon") and landuse_kind(tags):
                cls = ("landuse", landuse_kind(tags))
            if not cls:
                continue
            layer, kind = cls
            coords = geom.get("coordinates")
            if gtype == "Point":
                parts = [[project(float(coords[0]), float(coords[1]))]]
            elif gtype == "LineString":
                parts = [_ring(coords)]
            elif gtype == "MultiLineString":
                parts = [_ring(c) for c in coords]
            elif gtype == "Polygon":
                parts = [[_ring(r) for r in coords]]
            elif gtype == "MultiPolygon":
                parts = [[_ring(r) for r in poly] for poly in coords]
            else:
                continue
            if layer in ("place", "poi") and gtype != "Point":
                # Un lugar o un hospital dibujado como área: su símbolo va al centro.
                parts = [[_centroid(parts[0][0])]]
            pts = [p for part in parts for ring in (part if isinstance(part[0], list) else [part]) for p in ring]
            if not pts:
                continue
            fb = (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts))
            if fb[2] < bx0 or fb[0] > bx1 or fb[3] < by0 or fb[1] > by1:
                continue
            name = str(tags.get("name") or "")
            extra = {}
            if layer == "road":
                ow = tags.get("oneway")
                implied = kind in ("motorway", "motorway_link") or tags.get("junction") in ("roundabout", "circular")
                if ow in ("yes", "true", "1") or (implied and ow not in ("no", "false", "0")):
                    extra["oneway"] = 1
                elif ow == "-1":
                    extra["oneway"] = -1
                if tags.get("ref"):
                    extra["ref"] = str(tags["ref"])
            if layer in ("green", "water", "forest") and tags.get("leisure") in ("park", "garden", "nature_reserve"):
                extra["label"] = "park"
            if layer == "water" and name:
                extra["label"] = "water"
            rank = 0.0
            if layer == "place":
                try:
                    rank = -float(str(tags.get("population", "0")).replace(" ", "").replace(",", ""))
                except ValueError:
                    rank = 0.0
            out.append(Feature(layer, kind, parts, fb, name, rank, extra))
            # Constructor 5 (revisión del pack de Tucson, 2026-12-16): en
            # OpenStreetMap muchos puntos de ayuda están dibujados como el
            # propio edificio (un parque de bomberos, una comisaría, un
            # hospital). Se clasificaban como edificio y el punto se perdía:
            # Tucson salía con 3 parques de bomberos. Ahora el edificio se
            # dibuja y además su símbolo va al centro.
            if gtype in ("Polygon", "MultiPolygon") and layer != "poi":
                pk = poi_key(tags)
                if pk:
                    c = _centroid(parts[0][0])
                    out.append(Feature("poi", pk, [[c]], (c[0], c[1], c[0], c[1]), name, 0.0))
            # Constructor 5: el recinto de un hospital, una escuela, un
            # barrio o un polígono industrial, como zona de color.
            if gtype in ("Polygon", "MultiPolygon"):
                lu = landuse_kind(tags)
                if lu and layer not in ("water", "forest", "green"):
                    lparts = parts
                    if layer in ("place", "poi"):
                        if gtype == "Polygon":
                            lparts = [[_ring(r) for r in coords]]
                        else:
                            lparts = [[_ring(r) for r in poly] for poly in coords]
                    out.append(Feature("landuse", lu, lparts, fb, name, 0.0))
    if coast:
        cut_islands(out, coast_islands(coast))
        sea = sea_features(coast, bbox)
        out.extend(sea)
        if sea:
            # Una reserva marina cuyo centro cae en el mar lleva su
            # nombre en azul de agua, no en verde de parque: en verde se
            # leía como un parque terrestre flotando sobre el mar. Su
            # relleno verde ya lo tapa el relleno del mar, que se dibuja
            # después (render_tile pinta el agua tras el verde).
            for f in out:
                if f.extra.get("label") == "park":
                    ring = f.rings[0][0] if isinstance(f.rings[0][0], list) else f.rings[0]
                    cx, cy = _centroid(ring)
                    if any(_point_in_ring((cx, cy), poly[0]) for sf in sea for poly in sf.rings):
                        f.extra["label"] = "water"
    return out


class GridIndex:
    """Índice por celdas a zoom INDEX_Z: qué entidades tocan cada celda."""

    def __init__(self, features: list):
        self.cells: dict = {}       # celda → números de entidad, cuatro bytes cada uno
        self.count = len(features)
        n = 2 ** INDEX_Z
        for i, f in enumerate(features):
            x0, y0, x1, y1 = f.bbox
            cx0, cy0 = int(x0 * n), int(y0 * n)
            cx1, cy1 = int(x1 * n), int(y1 * n)
            if (cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 4096:
                self.cells.setdefault("big", array("I")).append(i)
                continue
            for cx in range(cx0, cx1 + 1):
                for cy in range(cy0, cy1 + 1):
                    self.cells.setdefault((cx, cy), array("I")).append(i)

    def query(self, x0: float, y0: float, x1: float, y1: float) -> list:
        n = 2 ** INDEX_Z
        found = set(self.cells.get("big", []))
        cx0, cy0, cx1, cy1 = int(x0 * n), int(y0 * n), int(x1 * n), int(y1 * n)
        if (cx1 - cx0 + 1) * (cy1 - cy0 + 1) > 65536:
            return list(range(self.count))  # tesela de zoom bajo: todas las entidades
        for cx in range(cx0, cx1 + 1):
            for cy in range(cy0, cy1 + 1):
                found.update(self.cells.get((cx, cy), ()))
        return sorted(found)  # orden estable: el de la entrada


# ── Etiquetas (colocadas una vez por zoom, para que casen entre teselas) ──

def font_for(path: str, size: int):
    return ImageFont.truetype(path, size)


def _corners(cx: float, cy: float, w: float, h: float, ang: float) -> list:
    c, sn = math.cos(ang), math.sin(ang)
    out = []
    for dx, dy in ((-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)):
        out.append((cx + dx * c - dy * sn, cy + dx * sn + dy * c))
    return out


def _overlap(a: list, b: list) -> bool:
    """Dos rectángulos girados (4 esquinas cada uno) se tocan (ejes separadores)."""
    for poly in (a, b):
        for i in range(4):
            x1, y1 = poly[i]
            x2, y2 = poly[(i + 1) % 4]
            nx, ny = y2 - y1, x1 - x2
            pa = [nx * x + ny * y for x, y in a]
            pb = [nx * x + ny * y for x, y in b]
            if max(pa) < min(pb) or max(pb) < min(pa):
                return False
    return True


class LabelSpace:
    """Lo ya ocupado por nombres a un zoom, en píxeles de mundo."""

    def __init__(self):
        self.cells: dict = {}
        self.n = 0

    def _keys(self, poly: list):
        xs = [p[0] for p in poly]
        ys = [p[1] for p in poly]
        for gx in range(int(min(xs) // 256), int(max(xs) // 256) + 1):
            for gy in range(int(min(ys) // 256), int(max(ys) // 256) + 1):
                yield (gx, gy)

    def free(self, poly: list) -> bool:
        seen = set()
        for k in self._keys(poly):
            for i, other in self.cells.get(k, ()):
                if i in seen:
                    continue
                seen.add(i)
                if _overlap(poly, other):
                    return False
        return True

    def take(self, poly: list) -> None:
        self.n += 1
        i = self.n
        for k in self._keys(poly):
            self.cells.setdefault(k, []).append((i, poly))


def _aabb(poly: list) -> tuple:
    xs = [p[0] for p in poly]
    ys = [p[1] for p in poly]
    return (min(xs), min(ys), max(xs), max(ys))


def place_labels(features: list, z: int, font_path: str, space: LabelSpace | None = None,
                 prios: set | None = None, seen: dict | None = None) -> list:
    """Coloca los nombres de lugares sin solaparse, en píxeles de mundo.

    Con prios se coloca solo un grupo de prioridades de PLACES
    (constructor 8) y con seen se comparte entre grupos la distancia
    mínima de repetición de un mismo nombre."""
    world = TILE * 2 ** z
    space = space if space is not None else LabelSpace()
    cands = []
    for f in features:
        if f.layer != "place":
            continue
        minz, size, prio = PLACES[f.kind]
        if z < minz or (prios is not None and prio not in prios):
            continue
        cands.append((prio, f.rank, f.name, f, size))
    cands.sort(key=lambda c: (c[0], c[1], c[2]))
    placed: list = []
    measure = ImageDraw.Draw(Image.new("L", (1, 1)))
    seen = seen if seen is not None else {}
    for _prio, _rank, name, f, size in cands:
        x, y = f.rings[0][0]
        px, py = x * world, y * world
        # Revisión con Tucson real: un barrio está en OpenStreetMap como
        # punto y como área, y salía dos veces («Barrio Hollywood» ×2).
        # El mismo nombre no se repite a menos de 800 px.
        if any(math.hypot(px - ox, py - oy) < 800 for ox, oy in seen.get(name, ())):
            continue
        font = font_for(font_path, size)
        l, t, r, b = measure.textbbox((0, 0), name, font=font, stroke_width=3)
        w, h = r - l, b - t
        poly = _corners(px, py, w + 8, h + 8, 0.0)
        if not space.free(poly):
            continue
        space.take(poly)
        seen.setdefault(name, []).append((px, py))
        placed.append((name, px, py, size, _aabb(poly)))
    return placed


def poi_icons(features: list, z: int, space: LabelSpace) -> set:
    """Los símbolos de ayuda que se dibujan a este zoom, sin encimarse.

    Constructor 8: hasta el constructor 7 cada punto de ayuda dibujaba
    su cuadrado siempre, y en las zonas densas (el centro de San Diego
    a zoom 14) los cuadrados se apilaban unos sobre otros. Ahora los
    símbolos se colocan como las etiquetas: por orden de importancia
    de la clase (POI_RANK), cada uno reserva su cuadrado en el espacio
    común si no toca a otro ya colocado ni queda a menos de la
    separación del zoom del centro de otro, y el que no cabe no se
    dibuja (sigue en la tabla `pois` del pack y en «Lugares cerca» de
    la app). Al reservar antes que los nombres, ningún nombre se
    escribe ya encima de un símbolo. Devuelve los id() de las
    entidades aceptadas."""
    if z < POI_MIN_ZOOM:
        return set()
    world = TILE * 2 ** z
    sep = POI_ICON_SEP_PX.get(z, POI_ICON_SEP_DEFAULT)
    r = POI_HALF
    pois = [f for f in features if f.layer == "poi"]
    pois.sort(key=lambda f: (POI_RANK.get(tuple(f.kind.split("=", 1)), 99),
                             f.kind, f.rings[0][0], f.name))
    accepted: set = set()
    centers: list = []
    for f in pois:
        x, y = f.rings[0][0]
        px, py = x * world, y * world
        if any(math.hypot(px - ox, py - oy) < sep for ox, oy in centers):
            continue
        poly = _corners(px, py, 2 * r + 4, 2 * r + 4, 0.0)
        if not space.free(poly):
            continue
        space.take(poly)
        centers.append((px, py))
        accepted.add(id(f))
    return accepted


def poi_labels(features: list, z: int, font_path: str, space: LabelSpace, icons: set | None = None) -> list:
    """Nombre de cada punto de ayuda debajo de su cuadrado (zoom 16 o más).

    Solo llevan nombre los símbolos que se dibujan (los de poi_icons,
    que ya reservaron su cuadrado en el espacio)."""
    if z < POI_LABEL_MIN_ZOOM:
        return []
    world = TILE * 2 ** z
    measure = ImageDraw.Draw(Image.new("L", (1, 1)))
    font = font_for(font_path, POI_LABEL_SIZE)
    r = POI_HALF
    pois = sorted((f for f in features if f.layer == "poi" and (icons is None or id(f) in icons)),
                  key=lambda f: (f.kind, f.rings[0][0], f.name))
    placed: list = []
    for f in pois:
        name = f.name.strip()
        if not name:
            continue
        x, y = f.rings[0][0]
        px, py = x * world, y * world
        l, t, rr, b = measure.textbbox((0, 0), name, font=font, stroke_width=3)
        w, h = rr - l, b - t
        ly = py + r + 7 + h / 2
        poly = _corners(px, ly, w + 6, h + 4, 0.0)
        if not space.free(poly):
            continue
        space.take(poly)
        placed.append((name, px, ly, POI_LABEL_SIZE, _aabb(poly)))
    return placed


def _straight_runs(line: list, max_turn: float = math.radians(22)) -> list:
    """Tramos casi rectos de una línea: (inicio, fin, largo recorrido)."""
    runs = []
    if len(line) < 2:
        return runs
    start = 0
    length = 0.0
    prev_ang = None
    for i in range(1, len(line)):
        (x0, y0), (x1, y1) = line[i - 1], line[i]
        seg = math.hypot(x1 - x0, y1 - y0)
        if seg == 0:
            continue
        ang = math.atan2(y1 - y0, x1 - x0)
        if prev_ang is not None:
            d = abs((ang - prev_ang + math.pi) % (2 * math.pi) - math.pi)
            if d > max_turn:
                runs.append((line[start], line[i - 1], length))
                start = i - 1
                length = 0.0
        length += seg
        prev_ang = ang
    runs.append((line[start], line[-1], length))
    return runs


def area_labels(features: list, z: int, font_path: str, space: LabelSpace) -> list:
    """Nombres de parques y de agua en su color, si la zona es mayor que el nombre."""
    if z < AREA_LABEL_MIN_ZOOM:
        return []
    world = TILE * 2 ** z
    measure = ImageDraw.Draw(Image.new("L", (1, 1)))
    font = font_for(font_path, AREA_LABEL_SIZE)
    cands = []
    for f in features:
        kind = f.extra.get("label") if f.extra else None
        if not kind or not f.name.strip():
            continue
        x0, y0, x1, y1 = f.bbox
        w, h = (x1 - x0) * world, (y1 - y0) * world
        cands.append((-(w * h), f.name.strip(), kind, f, w, h))
    cands.sort(key=lambda c: (c[0], c[1]))
    placed: list = []
    for _area, name, kind, f, w, h in cands:
        l, t, r, b = measure.textbbox((0, 0), name, font=font, stroke_width=3)
        tw, th = r - l, b - t
        if tw > w * 0.9 or th > h * 0.9:
            continue
        ring = f.rings[0][0] if isinstance(f.rings[0][0], list) else f.rings[0]
        cx, cy = _centroid(ring)
        px, py = cx * world, cy * world
        poly = _corners(px, py, tw + 8, th + 6, 0.0)
        if not space.free(poly):
            continue
        space.take(poly)
        placed.append((name, px, py, AREA_LABEL_SIZE, _aabb(poly), PARK_LABEL if kind == "park" else WATER_LABEL))
    return placed


def shield_text(ref: str) -> str:
    """«I 10;US 89» → «I-10»: la primera, con guion entre letras y número.
    Vacío si no queda ninguna carretera de hoy."""
    # «US 80 Historic» ya no es carretera: en el centro de San Diego, su escudo
    # haría creer que la US-80 pasa por ahí. La calle conserva su nombre.
    alive = [r.strip() for r in ref.split(";") if not re.search(r"\b(historic(al)?|hist|old)\b", r, re.I)]
    first = next((r for r in alive if r), "")
    # «County Highway S21» → «CR S21», como el resto de las del condado (antes «County H»).
    first = re.sub(r"^County\s+(?:Highway|Road|Route)\s+", "CR ", first, flags=re.I)
    m = re.match(r"([A-Za-z]{1,4})\s*-?\s*(\d+[A-Za-z]?)\b", first)
    if not m:
        return first[:8]
    # «I 8 Business» es la calle que entra al pueblo, no la autopista.
    business = " BUS" if re.search(r"\bbus(iness)?\b", first, re.I) else ""
    return f"{m.group(1).upper()}-{m.group(2)}{business}"


def shield_labels(features: list, z: int, font_path: str, space: LabelSpace) -> list:
    """Escudos con el número de la carretera, a lo largo de autopistas y vías rápidas."""
    world = TILE * 2 ** z
    measure = ImageDraw.Draw(Image.new("L", (1, 1)))
    font = font_for(font_path, SHIELD_SIZE)
    cands = []
    for f in features:
        if f.layer != "road" or f.kind not in SHIELD_CLASSES or z < ROADS[f.kind][0] + 1:
            continue
        text = shield_text((f.extra or {}).get("ref") or "")
        if not text:
            continue
        for line in f.rings:
            pts = [(x * world, y * world) for (x, y) in line]
            segs = [math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]) for i in range(len(pts) - 1)]
            total = sum(segs)
            if total < 60:
                continue
            # Puntos a lo largo de la vía (no en sus extremos), cada ~SHIELD_REPEAT_PX.
            n = max(1, int(total // SHIELD_REPEAT_PX))
            for k in range(n):
                target = total * (k + 0.5) / n
                walked = 0.0
                for i, sl in enumerate(segs):
                    if walked + sl >= target and sl > 0:
                        t = (target - walked) / sl
                        cands.append((-ROADS[f.kind][3], text,
                                      pts[i][0] + t * (pts[i + 1][0] - pts[i][0]),
                                      pts[i][1] + t * (pts[i + 1][1] - pts[i][1])))
                        break
                    walked += sl
    cands.sort(key=lambda c: (c[0], c[1], c[2], c[3]))
    done: dict = {}
    placed: list = []
    for _rank, text, px, py in cands:
        if any(math.hypot(px - ox, py - oy) < SHIELD_REPEAT_PX for ox, oy in done.get(text, ())):
            continue
        l, t, r, b = measure.textbbox((0, 0), text, font=font)
        w, h = r - l + 12, b - t + 8
        poly = _corners(px, py, w + 4, h + 4, 0.0)
        if not space.free(poly):
            continue
        space.take(poly)
        done.setdefault(text, []).append((px, py))
        placed.append((text, px, py, w, h, _aabb(poly)))
    return placed


def street_labels(features: list, z: int, font_path: str, space: LabelSpace,
                  classes: set | None = None, done: dict | None = None) -> list:
    """Nombres de calles a lo largo de la calle (zoom 15 o más), sin solaparse.

    Con classes se coloca solo un grupo de prioridad (constructor 8) y
    con done se comparte entre grupos la distancia de repetición de un
    mismo nombre, para que una calle que cambia de clase a mitad de su
    recorrido no se nombre dos veces pegada."""
    if z < STREET_MAJOR_LABEL_MIN_ZOOM:
        return []
    world = TILE * 2 ** z
    measure = ImageDraw.Draw(Image.new("L", (1, 1)))
    font = font_for(font_path, STREET_LABEL_SIZE)
    cands = []
    for f in features:
        if f.layer != "road" or f.kind not in (classes if classes is not None else STREET_LABEL_CLASSES) or not f.name.strip() or z < ROADS[f.kind][0]:
            continue
        # Las vías principales llevan nombre desde zoom 13, como en los
        # mapas de referencia; las demás, desde zoom 15.
        if z < STREET_LABEL_MIN_ZOOM and f.kind not in STREET_MAJOR_CLASSES:
            continue
        for line in f.rings:
            pts = [(x * world, y * world) for (x, y) in line]
            for a, b, length in _straight_runs(pts):
                chord = math.hypot(b[0] - a[0], b[1] - a[1])
                if chord < 40 or chord < 0.95 * length:
                    continue
                cands.append((-ROADS[f.kind][3], -chord, f.name.strip(), a, b))
    cands.sort(key=lambda c: (c[0], c[1], c[2], c[3], c[4]))
    widths: dict = {}
    done = done if done is not None else {}
    placed: list = []
    for _rank, negchord, name, a, b in cands:
        if name not in widths:
            l, t, r, bb = measure.textbbox((0, 0), name, font=font, stroke_width=3)
            widths[name] = (r - l, bb - t)
        w, h = widths[name]
        if -negchord < w + 24:
            continue
        ang = math.atan2(b[1] - a[1], b[0] - a[0])
        # Siempre legible: el texto nunca queda boca abajo.
        if ang > math.pi / 2:
            ang -= math.pi
        elif ang <= -math.pi / 2:
            ang += math.pi
        chord = -negchord
        # Varias posiciones a lo largo del tramo: si el centro choca con otro
        # nombre (un cruce), se prueba más allá.
        for frac in (0.5, 0.3, 0.7, 0.15, 0.85):
            half = (w / 2 + 12) / chord
            if frac - half < 0 or frac + half > 1:
                continue
            cx, cy = a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac
            if any(math.hypot(cx - ox, cy - oy) < STREET_REPEAT_PX for ox, oy in done.get(name, ())):
                break
            poly = _corners(cx, cy, w + 10, h + 4, ang)
            if not space.free(poly):
                continue
            space.take(poly)
            done.setdefault(name, []).append((cx, cy))
            placed.append((name, cx, cy, ang, _aabb(poly)))
            break
    return placed


# ── Dibujo ─────────────────────────────────────────────────────────────

def width_at(base16: float, z: int) -> float:
    """Ancho de línea en px de tesela: base a z16, la mitad por nivel hacia afuera, con mínimo."""
    return max(1.0, base16 * (2 ** ((z - 16) * 0.6)))


def draw_oneway_arrows(draw, line: list, direction: int, z: int) -> None:
    """Pequeñas flechas en el sentido de la calle, cada ~140 px de tesela."""
    step = 140 * SS
    half = 5 * SS
    carried = step / 2
    for i in range(len(line) - 1):
        (x0, y0), (x1, y1) = line[i], line[i + 1]
        seg = math.hypot(x1 - x0, y1 - y0)
        if seg == 0:
            continue
        ux, uy = (x1 - x0) / seg, (y1 - y0) / seg
        if direction < 0:
            ux, uy = -ux, -uy
        t = carried
        while t < seg:
            cx, cy = x0 + (x1 - x0) * (t / seg), y0 + (y1 - y0) * (t / seg)
            tip = (cx + ux * half, cy + uy * half)
            back = (cx - ux * half, cy - uy * half)
            nx, ny = -uy * half * 0.7, ux * half * 0.7
            draw.line([back, tip], fill=ONEWAY_ARROW, width=max(1, SS))
            draw.line([(tip[0] - ux * half * 0.8 + nx, tip[1] - uy * half * 0.8 + ny), tip,
                       (tip[0] - ux * half * 0.8 - nx, tip[1] - uy * half * 0.8 - ny)], fill=ONEWAY_ARROW, width=max(1, SS))
            t += step
        carried = t - seg


_STREET_IMG_CACHE: dict = {}


def street_label_image(name: str, ang: float, font_path: str):
    """El nombre de una calle ya girado, a escala de dibujo (RGBA)."""
    key = (name, round(ang, 6))
    hit = _STREET_IMG_CACHE.get(key)
    if hit is not None:
        return hit
    font = font_for(font_path, STREET_LABEL_SIZE * SS)
    measure = ImageDraw.Draw(Image.new("L", (1, 1)))
    l, t, r, b = measure.textbbox((0, 0), name, font=font, stroke_width=3 * SS)
    pad = 4 * SS
    w, h = r - l + 2 * pad, b - t + 2 * pad
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    ImageDraw.Draw(im).text((w / 2, h / 2), name, font=font, fill=LABEL + (255,), anchor="mm",
                            stroke_width=3 * SS, stroke_fill=HALO + (255,))
    im = im.rotate(-math.degrees(ang), resample=Image.Resampling.BICUBIC, expand=True)
    if len(_STREET_IMG_CACHE) > 4096:
        _STREET_IMG_CACHE.clear()
    _STREET_IMG_CACHE[key] = im
    return im


def draw_glyph(draw, glyph: str, cx: float, cy: float, r: float) -> None:
    """El símbolo blanco de cada clase de punto, dentro de su cuadrado."""
    W = HALO
    a = r * 0.62
    if glyph == "cross":
        t = max(2, round(r * 0.28))
        draw.rectangle((cx - a, cy - t / 2, cx + a, cy + t / 2), fill=W)
        draw.rectangle((cx - t / 2, cy - a, cx + t / 2, cy + a), fill=W)
    elif glyph == "drop":
        rr = a * 0.62
        draw.ellipse((cx - rr, cy + a * 0.05 - rr, cx + rr, cy + a * 0.05 + rr), fill=W)
        draw.polygon([(cx, cy - a), (cx - rr * 0.95, cy - rr * 0.1), (cx + rr * 0.95, cy - rr * 0.1)], fill=W)
    elif glyph == "bolt":
        draw.polygon([(cx + a * 0.25, cy - a), (cx - a * 0.55, cy + a * 0.12), (cx - a * 0.02, cy + a * 0.12),
                      (cx - a * 0.25, cy + a), (cx + a * 0.55, cy - a * 0.12), (cx + a * 0.02, cy - a * 0.12)], fill=W)
    elif glyph == "flame":
        # Tres lenguas de fuego: no se confunde con la gota del agua.
        draw.polygon([(cx - a * 0.7, cy + a * 0.85), (cx - a * 0.75, cy - a * 0.15), (cx - a * 0.35, cy + a * 0.15),
                      (cx - a * 0.2, cy - a * 0.6), (cx + a * 0.05, cy - a * 0.05), (cx + a * 0.3, cy - a),
                      (cx + a * 0.75, cy - a * 0.1), (cx + a * 0.7, cy + a * 0.85)], fill=W)
    elif glyph == "shield":
        draw.polygon([(cx - a * 0.75, cy - a * 0.75), (cx + a * 0.75, cy - a * 0.75), (cx + a * 0.75, cy + a * 0.05),
                      (cx, cy + a), (cx - a * 0.75, cy + a * 0.05)], fill=W)
    elif glyph == "people":
        for dx in (-a * 0.45, a * 0.45):
            hr = a * 0.26
            draw.ellipse((cx + dx - hr, cy - a * 0.75 - hr * 0.2, cx + dx + hr, cy - a * 0.75 + hr * 1.8), fill=W)
            draw.rectangle((cx + dx - a * 0.26, cy - a * 0.15, cx + dx + a * 0.26, cy + a), fill=W)
    elif glyph == "roof":
        draw.polygon([(cx, cy - a), (cx + a, cy), (cx - a, cy)], fill=W)
        draw.rectangle((cx - a * 0.6, cy, cx + a * 0.6, cy + a * 0.85), fill=W)
    elif glyph == "door":
        draw.rectangle((cx - a * 0.5, cy - a, cx + a * 0.5, cy + a), fill=W)
    elif glyph == "pump":
        draw.rectangle((cx - a * 0.65, cy - a, cx + a * 0.25, cy + a), fill=W)
        draw.rectangle((cx + a * 0.25, cy - a * 0.55, cx + a * 0.75, cy - a * 0.3), fill=W)
        draw.rectangle((cx + a * 0.55, cy - a * 0.55, cx + a * 0.75, cy + a * 0.5), fill=W)
    elif glyph == "basket":
        draw.polygon([(cx - a, cy - a * 0.35), (cx + a, cy - a * 0.35), (cx + a * 0.65, cy + a * 0.8),
                      (cx - a * 0.65, cy + a * 0.8)], fill=W)


KEEP_ROWS = 12       # filas de más por cada color que no se puede perder


def to_palette(img, keep: list):
    """256 colores, y los de `keep` tal cual. Un símbolo ocupa pocos píxeles, y
    en una zona con muchos tonos su color acababa mezclado con otro: el 29 % de
    los de San Diego–Tijuana, con baños del color del agua potable. Una franja
    de más con cada uno le da sitio propio en la paleta; luego se recorta."""
    w, h = img.size
    if keep:
        tall = Image.new("RGB", (w, h + KEEP_ROWS * len(keep)))
        tall.paste(img, (0, 0))
        for i, color in enumerate(keep):
            tall.paste(color, (0, h + i * KEEP_ROWS, w, h + (i + 1) * KEEP_ROWS))
        img = tall
    out = img.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    return out.crop((0, 0, w, h)) if keep else out


class TileTexts:
    """Los textos de un zoom, repartidos por tesela: cada una mira solo los
    suyos, en el orden de la lista. `box_at` es dónde lleva cada texto su caja
    (x0, y0, x1, y1 en px de mundo). Reparte de más, nunca de menos: el
    contacto exacto lo decide render_tile."""

    def __init__(self, texts: list, box_at: int):
        self.tiles: dict = {}
        for t in texts:
            x0, y0, x1, y1 = t[box_at]
            for tx in range(int((x0 - BUFFER) // TILE) - 1, int((x1 + BUFFER) // TILE) + 2):
                for ty in range(int((y0 - BUFFER) // TILE) - 1, int((y1 + BUFFER) // TILE) + 2):
                    self.tiles.setdefault((tx, ty), []).append(t)

    def at(self, tx: int, ty: int) -> list:
        return self.tiles.get((tx, ty), [])


def render_tile(z: int, tx: int, ty: int, feats: list, idx: GridIndex, labels: list, font_path: str,
                street_lbls: list | None = None, poi_lbls: list | None = None,
                area_lbls: list | None = None, shield_lbls: list | None = None,
                poi_ok: set | None = None) -> bytes:
    street_lbls = street_lbls or []
    poi_lbls = poi_lbls or []
    area_lbls = area_lbls or []
    shield_lbls = shield_lbls or []
    n = 2 ** z
    size = TILE * SS
    scale = size * n                      # normalizado -> px del lienzo
    ox, oy = tx * size, ty * size         # origen del lienzo en px de mundo (sobremuestreado)
    buf = BUFFER / (TILE * n)
    cand = idx.query(tx / n - buf, ty / n - buf, (tx + 1) / n + buf, (ty + 1) / n + buf)
    chosen = [feats[i] for i in cand]
    by_layer: dict = {}
    for f in chosen:
        by_layer.setdefault(f.layer, []).append(f)

    img = Image.new("RGB", (size, size), LAND)
    draw = ImageDraw.Draw(img)

    def pts(ring):
        return [(x * scale - ox, y * scale - oy) for (x, y) in ring]

    def tiny(f) -> bool:
        return (f.bbox[2] - f.bbox[0]) * scale < 2 and (f.bbox[3] - f.bbox[1]) * scale < 2

    def fill_kind(layer: str, kind: str, color):
        fill_areas(layer, color, only_kind=kind)

    def fill_areas(layer: str, color, outline=None, only_kind=None):
        areas = [f for f in by_layer.get(layer, ()) if not tiny(f) and (only_kind is None or f.kind == only_kind)]
        if not areas:
            return
        mask = Image.new("L", (size, size), 0)
        md = ImageDraw.Draw(mask)
        any_drawn = False
        for f in areas:
            for poly in f.rings:
                if len(poly[0]) < 3:
                    continue
                any_drawn = True
                if len(poly) == 1:
                    md.polygon(pts(poly[0]), fill=255)
                    continue
                # Constructor 13: un hueco quita solo lo de su polígono. Antes
                # borraba también lo ya pintado debajo, y el hueco que una isla
                # deja en el mar se llevaba los embalses de la isla.
                own = Image.new("L", (size, size), 0)
                od = ImageDraw.Draw(own)
                od.polygon(pts(poly[0]), fill=255)
                for hole in poly[1:]:
                    if len(hole) >= 3:
                        od.polygon(pts(hole), fill=0)
                mask.paste(ImageChops.lighter(mask, own))
        if any_drawn:
            img.paste(color, (0, 0, size, size), mask)
            if outline:
                for f in areas:
                    for poly in f.rings:
                        if len(poly[0]) >= 3:
                            ring = pts(poly[0])
                            draw.line(ring + [ring[0]], fill=outline, width=max(1, SS))

    if z >= 10:
        for lk in ("farmland", "scrub", "sand", "rock", "residential", "commercial", "retail", "industrial",
                   "railway", "military", "education", "health", "parking"):
            if lk == "parking" and z < 15:
                continue
            fill_kind("landuse", lk, LANDUSE[lk])
    fill_areas("green", GREEN)
    fill_areas("forest", FOREST)
    fill_areas("water", WATER)

    for f in chosen:
        if f.layer == "waterline" and z >= 10:
            w = width_at(WATER_LINES[f.kind], z) * SS
            for line in f.rings:
                draw.line(pts(line), fill=WATER_LINE, width=max(1, round(w)), joint="curve")

    if z >= 15:
        fill_areas("building", BUILDING, outline=BUILDING_EDGE)

    if z >= 14:
        for f in chosen:
            if f.layer == "path":
                w = max(SS, round((1.5 if z >= 16 else 1.0) * SS))
                for line in f.rings:
                    draw.line(pts(line), fill=PATH_SOFT, width=w)

    for f in chosen:
        if f.layer == "rail" and z >= 10:
            w = max(SS, round(width_at(3, z) * SS))
            for line in f.rings:
                draw.line(pts(line), fill=RAIL, width=w)

    roads = [f for f in chosen if f.layer == "road" and z >= ROADS[f.kind][0]]
    roads.sort(key=lambda f: ROADS[f.kind][3])
    for f in roads:  # bordes
        w = width_at(ROADS[f.kind][1], z) * SS
        if w >= 3 * SS:
            for line in f.rings:
                draw.line(pts(line), fill=CASING, width=round(w + 2 * SS), joint="curve")
    for f in roads:  # rellenos
        w = width_at(ROADS[f.kind][1], z) * SS
        for line in f.rings:
            draw.line(pts(line), fill=ROADS[f.kind][2], width=max(1, round(w)), joint="curve")

    if z >= ONEWAY_MIN_ZOOM:
        for f in roads:
            d = f.extra.get("oneway") if f.extra else None
            if not d or f.kind.startswith("motorway"):
                continue
            for line in f.rings:
                draw_oneway_arrows(draw, pts(line), d, z)

    marks: dict = {}   # los colores de los símbolos que salen en esta tesela
    if z >= POI_MIN_ZOOM:
        r = POI_HALF * SS
        for f in chosen:
            if f.layer != "poi":
                continue
            if poi_ok is not None and id(f) not in poi_ok:
                continue
            k, v = f.kind.split("=", 1)
            _cls, color, glyph = POIS[(k, v)]
            marks[color] = True
            cx, cy = pts(f.rings[0])[0]
            draw.rounded_rectangle((cx - r, cy - r, cx + r, cy + r), radius=round(r * 0.3), fill=color, outline=HALO, width=2 * SS)
            draw_glyph(draw, glyph, cx, cy, r)

    def text_box_hits(box) -> bool:
        x0w, y0w = tx * TILE - BUFFER, ty * TILE - BUFFER
        x1w, y1w = (tx + 1) * TILE + BUFFER, (ty + 1) * TILE + BUFFER
        return not (box[2] < x0w or box[0] > x1w or box[3] < y0w or box[1] > y1w)

    for name, px, py, ang, box in street_lbls:
        if not text_box_hits(box):
            continue
        im = street_label_image(name, ang, font_path)
        draw_x = round(px * SS - ox - im.width / 2)
        draw_y = round(py * SS - oy - im.height / 2)
        img.paste(im, (draw_x, draw_y), im)

    for name, px, py, fsize, box, color in area_lbls:
        if not text_box_hits(box):
            continue
        font = font_for(font_path, fsize * SS)
        draw.text((px * SS - ox, py * SS - oy), name, font=font, fill=color, anchor="mm",
                  stroke_width=3 * SS, stroke_fill=HALO)

    for text, px, py, w, h, box in shield_lbls:
        if not text_box_hits(box):
            continue
        cx, cy = px * SS - ox, py * SS - oy
        draw.rounded_rectangle((cx - w * SS / 2, cy - h * SS / 2, cx + w * SS / 2, cy + h * SS / 2),
                               radius=4 * SS, fill=HALO, outline=SHIELD_INK, width=2 * SS)
        draw.text((cx, cy), text, font=font_for(font_path, SHIELD_SIZE * SS), fill=SHIELD_INK, anchor="mm")

    for group in (labels, poi_lbls):
        for name, px, py, fsize, box in group:
            if not text_box_hits(box):
                continue
            font = font_for(font_path, fsize * SS)
            draw.text((px * SS - ox, py * SS - oy), name, font=font, fill=LABEL, anchor="mm",
                      stroke_width=3 * SS, stroke_fill=HALO)

    out = img.resize((TILE, TILE), Image.Resampling.LANCZOS)
    out = to_palette(out, list(marks))
    bio = io.BytesIO()
    out.save(bio, format="PNG", optimize=False, compress_level=9)
    return bio.getvalue()


# Lo que hace falta para dibujar un zoom. Los procesos hijos lo heredan al
# bifurcar, sin copiarlo ni mandarlo.
_ZOOM: tuple = ()


def _draw_one(at: tuple) -> bytes:
    z, feats, idx, labels, font_path, streets, pois, areas, shields, icons = _ZOOM
    tx, ty = at
    return render_tile(z, tx, ty, feats, idx, labels.at(tx, ty), font_path, streets.at(tx, ty),
                       pois.at(tx, ty), areas.at(tx, ty), shields.at(tx, ty), icons)


def draw_tiles(cells: list, jobs: int):
    """Las teselas de un zoom, en el orden de `cells`. Cada una depende solo de
    los datos, así que se reparten entre los núcleos y el pack sale igual, byte
    a byte, con uno que con ocho (lo exige check-map-pack-builder.py)."""
    if jobs < 2 or len(cells) < 2 * jobs or "fork" not in multiprocessing.get_all_start_methods():
        yield from map(_draw_one, cells)
        return
    # Fuera del recolector: si lo recorriera cada hijo, copiaría los datos enteros.
    gc.collect()
    gc.freeze()
    with multiprocessing.get_context("fork").Pool(jobs) as pool:
        yield from pool.imap(_draw_one, cells, chunksize=8)


# ── Pack ───────────────────────────────────────────────────────────────

def poi_rows(feats: list, bbox: tuple) -> list:
    """(clase, nombre, lat, lon) de cada punto de ayuda dentro de la zona, en orden estable."""
    w, s, e, n = bbox
    rows = set()
    for f in feats:
        if f.layer != "poi":
            continue
        k, v = f.kind.split("=", 1)
        cls = POIS[(k, v)][0]
        x, y = f.rings[0][0]
        lon, lat = unproject(x, y)
        if not (w <= lon <= e and s <= lat <= n):
            continue
        rows.add((cls, f.name.strip(), round(lat, 6), round(lon, 6)))
    return sorted(rows)


# ── Red de calles para rutas (constructor 4) ───────────────────────────
#
# Pasada del dueño (2026-12-16): «mételo como Google, el mejor mapa del
# mercado». El pack guarda la red de calles de la zona y el teléfono busca
# la ruta a pie o en coche sin red (src/maps/routing.ts). Formato de la
# tabla `graph` (name TEXT, data BLOB), todo en little endian:
#   v   Int32 por vértice: lat, lon en 1e-7 grados (cruces y extremos)
#   e   Int32 x 6 por tramo: desde, hasta, nombre (-1 sin nombre),
#       inicio en g, puntos en g, clase << 8 | permisos
#   el  Float32 por tramo: largo en metros
#   g   Int32: puntos intermedios de cada tramo (lat, lon en 1e-7)
#   names  UTF-8 JSON: lista de nombres de calle
# Permisos: 1 a pie, 2 coche en el sentido del tramo, 4 coche al revés.
GRAPH_VERSION = 1
ROUTE_CLASSES = list(ROADS.keys()) + sorted(PATHS)
NO_FOOT = {"motorway", "motorway_link", "trunk", "trunk_link"}
NO_CAR = set(PATHS) | {"pedestrian"}


def _haversine(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def load_ways(path: str, bbox: tuple) -> list:
    """Las vías por las que se puede ir (con túneles y puentes), dentro de la zona."""
    w, s, e, n = bbox
    mw, ms = (e - w) * 0.02, (n - s) * 0.02
    ways = []
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            raw = raw.strip().lstrip("\x1e").strip()
            if not raw:
                continue
            feat = json.loads(raw)
            geom = feat.get("geometry") or {}
            tags = feat.get("properties") or {}
            hw = tags.get("highway")
            if hw not in ROADS and hw not in PATHS:
                continue
            if tags.get("area") == "yes" or tags.get("access") in ("private", "no"):
                continue
            lines = []
            if geom.get("type") == "LineString":
                lines = [geom["coordinates"]]
            elif geom.get("type") == "MultiLineString":
                lines = geom["coordinates"]
            foot = hw not in NO_FOOT and tags.get("foot") != "no"
            car = hw not in NO_CAR and tags.get("motor_vehicle") != "no" and tags.get("motorcar") != "no"
            ow = tags.get("oneway")
            implied = hw in ("motorway", "motorway_link") or tags.get("junction") in ("roundabout", "circular")
            fwd, bwd = car, car
            if ow in ("yes", "true", "1") or (implied and ow not in ("no", "false", "0")):
                bwd = False
            elif ow == "-1":
                fwd = False
            for line in lines:
                pts = [(round(float(c[1]), 7), round(float(c[0]), 7)) for c in line]
                if len(pts) < 2:
                    continue
                if not any(s - ms <= la <= n + ms and w - mw <= lo <= e + mw for la, lo in pts):
                    continue
                ways.append((hw, str(tags.get("name") or "").strip(), foot, fwd, bwd, pts))
    ways.sort(key=lambda x: (x[5][0], x[5][-1], x[0], x[1], len(x[5])))
    return ways


def build_graph(ways: list) -> dict:
    """Vértices en cruces y extremos; un tramo por cada trozo entre vértices."""
    import struct
    uses: dict = {}
    for way in ways:
        pts = way[5]
        for i, p in enumerate(pts):
            uses[p] = uses.get(p, 0) + (2 if i in (0, len(pts) - 1) else 1)
    vkeys = sorted(k for k, c in uses.items() if c >= 2)
    vid = {k: i for i, k in enumerate(vkeys)}
    names: list = []
    name_id: dict = {}
    edges = []
    geom: list = []
    for hw, name, foot, fwd, bwd, pts in ways:
        flags = (1 if foot else 0) | (2 if fwd else 0) | (4 if bwd else 0)
        if not flags:
            continue
        cls = ROUTE_CLASSES.index(hw)
        nid = -1
        if name:
            if name not in name_id:
                name_id[name] = len(names)
                names.append(name)
            nid = name_id[name]
        start = 0
        for i in range(1, len(pts)):
            if pts[i] in vid or i == len(pts) - 1:
                seg = pts[start:i + 1]
                length = sum(_haversine(seg[j][0], seg[j][1], seg[j + 1][0], seg[j + 1][1]) for j in range(len(seg) - 1))
                if length > 0:
                    mid = seg[1:-1]
                    edges.append((vid[seg[0]], vid[seg[-1]], nid, len(geom) // 2, len(mid), (cls << 8) | flags, length))
                    for la, lo in mid:
                        geom.extend((round(la * 1e7), round(lo * 1e7)))
                start = i
    v = []
    for la, lo in vkeys:
        v.extend((round(la * 1e7), round(lo * 1e7)))
    pack = lambda fmt, arr: struct.pack(f"<{len(arr)}{fmt}", *arr)
    e = [x for ed in edges for x in ed[:6]]
    return {
        "v": pack("i", v),
        "e": pack("i", e),
        "el": pack("f", [ed[6] for ed in edges]),
        "g": pack("i", geom),
        "names": json.dumps(names, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
        "_vertices": len(vkeys),
        "_edges": len(edges),
    }


def tile_range(bbox: tuple, z: int) -> tuple[int, int, int, int]:
    w, s, e, n = bbox
    x0, y0 = project(w, n)
    x1, y1 = project(e, s)
    k = 2 ** z
    tx0, ty0 = int(x0 * k), int(y0 * k)
    # Un borde que cae justo en la raya entre teselas no arrastra una fila vacía.
    tx1 = max(tx0, min(k - 1, math.ceil(x1 * k) - 1))
    ty1 = max(ty0, min(k - 1, math.ceil(y1 * k) - 1))
    return (tx0, ty0, tx1, ty1)


def build(args) -> dict:
    bbox = tuple(float(v) for v in args.bbox.split(","))
    if len(bbox) != 4:
        sys.exit("build-map-pack: --bbox es W,S,E,N")
    w, s, e, n = bbox
    if not (-180 <= w < e <= 180 and -MAX_LAT <= s < n <= MAX_LAT):
        sys.exit("build-map-pack: --bbox fuera de rango o al revés")
    if not (0 <= args.minzoom <= args.maxzoom <= MAX_ZOOM):
        sys.exit(f"build-map-pack: zooms entre 0 y {MAX_ZOOM}, mínimo <= máximo")
    if args.osm_date and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", args.osm_date):
        sys.exit("build-map-pack: --osm-date es AAAA-MM-DD")
    font_path = args.font or DEFAULT_FONT
    if not os.path.isfile(font_path):
        sys.exit(f"build-map-pack: no está la fuente {font_path}")

    found: list = []
    feats = load_features(args.input, bbox, found)
    idx = GridIndex(feats)
    total = sum((r[2] - r[0] + 1) * (r[3] - r[1] + 1)
                for r in (tile_range(bbox, z) for z in range(args.minzoom, args.maxzoom + 1)))
    if total > args.max_tiles:
        sys.exit(f"build-map-pack: saldrían {total} teselas (> --max-tiles {args.max_tiles}); "
                 "reduce la zona o el zoom máximo")

    if os.path.exists(args.output):
        os.remove(args.output)
    db = sqlite3.connect(args.output)
    db.execute("PRAGMA page_size = 4096")
    db.execute("PRAGMA application_id = 1297105496")  # «MPBX», el de MBTiles
    db.execute("CREATE TABLE metadata (name TEXT, value TEXT)")
    db.execute("CREATE TABLE tiles (zoom_level INTEGER, tile_column INTEGER, tile_row INTEGER, tile_data BLOB)")
    db.execute("CREATE UNIQUE INDEX tile_index ON tiles (zoom_level, tile_column, tile_row)")
    # Constructor 3: cada punto de ayuda, para «Lugares cerca» en la app.
    db.execute("CREATE TABLE pois (kind TEXT NOT NULL, name TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL)")
    # Constructor 4: la red de calles para buscar rutas en el teléfono.
    db.execute("CREATE TABLE graph (name TEXT PRIMARY KEY, data BLOB NOT NULL)")
    # Constructor 11: lo que tiene nombre, para buscarlo en la app.
    db.execute("CREATE TABLE named (kind TEXT NOT NULL, name TEXT NOT NULL, key TEXT NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL)")

    digest = hashlib.sha256()
    count = 0
    for z in range(args.minzoom, args.maxzoom + 1):
        # Constructor 8: nada se encima. Anclan primero los nombres
        # principales de lugar (ciudad, pueblo, aldea); luego los
        # símbolos de ayuda que caben, y después, por prioridad:
        # escudos, nombres de vías principales, arteriales, el resto
        # de lugares y zonas, calles menores y el nombre de cada punto
        # de ayuda. Lo que no cabe sin tocar lo ya colocado, no se
        # dibuja.
        space = LabelSpace()
        seen_places: dict = {}
        labels = place_labels(feats, z, font_path, space, {0, 1, 2}, seen_places)
        icons = poi_icons(feats, z, space)
        shields = shield_labels(feats, z, font_path, space)
        rep_names: dict = {}
        slabels = street_labels(feats, z, font_path, space, STREET_LABEL_MAJOR, rep_names)
        slabels += street_labels(feats, z, font_path, space, STREET_LABEL_ARTERIAL, rep_names)
        labels += place_labels(feats, z, font_path, space, {3, 4, 5}, seen_places)
        alabels = area_labels(feats, z, font_path, space)
        slabels += street_labels(feats, z, font_path, space, STREET_LABEL_MINOR, rep_names)
        plabels = poi_labels(feats, z, font_path, space, icons)
        x0, y0, x1, y1 = tile_range(bbox, z)
        cells = [(tx, ty) for tx in range(x0, x1 + 1) for ty in range(y0, y1 + 1)]
        global _ZOOM
        _ZOOM = (z, feats, idx, TileTexts(labels, 4), font_path, TileTexts(slabels, 4),
                 TileTexts(plabels, 4), TileTexts(alabels, 4), TileTexts(shields, 5), icons)
        for (tx, ty), png in zip(cells, draw_tiles(cells, args.jobs)):
            row = (2 ** z) - 1 - ty   # TMS
            db.execute("INSERT INTO tiles VALUES (?, ?, ?, ?)", (z, tx, row, png))
            digest.update(f"{z}/{tx}/{ty}:".encode() + hashlib.sha256(png).digest())
            count += 1
        if not args.quiet:
            print(f"build-map-pack: zoom {z} listo ({count} teselas)", file=sys.stderr)

    pois = poi_rows(feats, bbox)
    for row in pois:
        db.execute("INSERT INTO pois VALUES (?, ?, ?, ?)", row)
        digest.update(f"poi:{row[0]}|{row[1]}|{row[2]:.6f}|{row[3]:.6f}\n".encode())

    names = named_rows(found, bbox)
    for row in names:
        db.execute("INSERT INTO named VALUES (?, ?, ?, ?, ?)", row)
        digest.update(f"named:{row[0]}|{row[1]}|{row[2]}|{row[3]:.6f}|{row[4]:.6f}\n".encode())

    graph = build_graph(load_ways(args.input, bbox))
    for key in ("v", "e", "el", "g", "names"):
        db.execute("INSERT INTO graph VALUES (?, ?)", (key, graph[key]))
        digest.update(f"graph:{key}:".encode() + hashlib.sha256(graph[key]).digest())

    center_lon, center_lat = (w + e) / 2, (s + n) / 2
    center_zoom = min(args.maxzoom, max(args.minzoom, args.minzoom + 2))
    meta = {
        "name": args.name,
        "format": "png",
        "type": "baselayer",
        "version": "1",
        "description": f"Mapa sin red de {args.name} para NIDO",
        "nido_format": FORMAT,
        "nido_format_version": str(FORMAT_VERSION),
        "bounds": ",".join(f"{v:.6f}" for v in bbox),
        "center": f"{center_lon:.6f},{center_lat:.6f},{center_zoom}",
        "minzoom": str(args.minzoom),
        "maxzoom": str(args.maxzoom),
        "tile_size": str(TILE),
        "attribution": ATTRIBUTION,
        "license": LICENSE,
        "osm_data_date": args.osm_date or "",
        "source": args.source or "",
        "builder": f"NIDO build-map-pack.py {BUILDER_VERSION}, Pillow {PIL.__version__}",
        "tile_count": str(count),
        "nido_pois": str(len(pois)),
        "nido_named": str(len(names)),
        "nido_graph": str(GRAPH_VERSION),
        "nido_graph_edges": str(graph["_edges"]),
    }
    for k in sorted(meta):
        db.execute("INSERT INTO metadata VALUES (?, ?)", (k, meta[k]))
        digest.update(f"{k}={meta[k]}\n".encode())
    db.commit()
    db.execute("VACUUM")
    db.close()

    with open(args.output, "rb") as fh:
        file_sha = hashlib.sha256(fh.read()).hexdigest()
    summary = {
        "output": os.path.basename(args.output),
        "tile_count": count,
        "features": len(feats),
        "size_bytes": os.path.getsize(args.output),
        "sha256": file_sha,
        "content_sha256": digest.hexdigest(),
        "map_bounds": [round(v, 6) for v in bbox],
        "metadata": meta,
    }
    return summary


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description="Construye un pack de mapa sin red (MBTiles raster) para NIDO.")
    ap.add_argument("--input", required=True, help="GeoJSON-seq de osmium export")
    ap.add_argument("--output", required=True, help="archivo .mbtiles de salida")
    ap.add_argument("--bbox", required=True, help="W,S,E,N en grados")
    ap.add_argument("--minzoom", type=int, default=10)
    ap.add_argument("--maxzoom", type=int, default=16)
    ap.add_argument("--name", required=True)
    ap.add_argument("--osm-date", default="", help="fecha del extracto, AAAA-MM-DD")
    ap.add_argument("--source", default="", help="de dónde salió el extracto")
    ap.add_argument("--font", default="", help="fuente TTF para los nombres")
    ap.add_argument("--max-tiles", type=int, default=60000)
    ap.add_argument("--summary", default="", help="escribe aquí el resumen JSON")
    ap.add_argument("--jobs", type=int, default=os.cpu_count() or 1, help="procesos que dibujan a la vez")
    ap.add_argument("--quiet", action="store_true")
    # argparse toma un valor que empieza por «-» como otra opción, y toda
    # longitud oeste empieza por «-» (Tucson, toda América): «--bbox -111,…»
    # fallaba con «expected one argument» (run 49841679255). Se acepta
    # igual que «--bbox=-111,…».
    raw = list(sys.argv[1:] if argv is None else argv)
    fixed: list[str] = []
    i = 0
    while i < len(raw):
        if raw[i] == "--bbox" and i + 1 < len(raw):
            fixed.append(f"--bbox={raw[i + 1]}")
            i += 2
            continue
        fixed.append(raw[i])
        i += 1
    args = ap.parse_args(fixed)
    summary = build(args)
    text = json.dumps(summary, ensure_ascii=False, indent=2, sort_keys=True)
    if args.summary:
        with open(args.summary, "w", encoding="utf-8") as fh:
            fh.write(text + "\n")
    print(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
