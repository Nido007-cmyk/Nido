#!/usr/bin/env python3
"""check-map-pack-builder.py: prueba del constructor de packs de mapa.

Mapas sin red (2026-12-16). Construye dos veces el pack de la zona
sintética de scripts/fixtures/map-pack (datos inventados, no de
OpenStreetMap) y exige:
  * que las dos construcciones den los mismos bytes (reproducible), una
    dibujada con un proceso y la otra repartida entre cuatro;
  * que la metadata sea la que la app acepta (mismas reglas que
    src/maps/mapPackMeta.ts, cuyas constantes se leen del propio archivo)
    y coincida con scripts/fixtures/map-pack/expected-metadata.json, que
    también lee la prueba de vitest con el validador real de la app;
  * que estén todas las teselas de la zona, en filas TMS, y cada una sea
    un PNG de 512 x 512;
  * que el dibujo no esté vacío: a zoom 16 hay agua, verde y carretera;
  * (constructor 7) que el mar salga de la línea de costa: bahía e isla
    bien cerradas, la reserva marina en agua y no en verde, y que sin
    vías de costa no se genere mar (zonas de interior como Tucson);
  * (constructor 8) que dos orillas que se miran a través de un corte
    de la zona formen una sola cara de agua, y que los símbolos de
    ayuda no se encimen: el que no cabe sin tocar a otro no se dibuja,
    y manda la clase más importante;
  * (constructor 12) que una zona con una isla entera dentro, sin costa
    que cruce el borde, se construya: mar alrededor, la isla en tierra; y
    que una punta de tierra que entra por un solo borde no lo deje dando
    vueltas;
  * (constructor 10) que cada símbolo salga con el color de su clase, y
    que las carreteras históricas no lleven escudo.

Uso: python3 scripts/check-map-pack-builder.py  (necesita Pillow 13.0.0)
Sale 0 con «check-map-pack-builder: PASS».
"""

from __future__ import annotations

import importlib.util
import io
import json
import math
import os
import re
import sqlite3
import subprocess
import sys
import tempfile
import tracemalloc

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(ROOT, "scripts", "build-map-pack.py")
FIXTURE = os.path.join(ROOT, "scripts", "fixtures", "map-pack", "villa-prueba.geojsonseq")
EXPECTED = os.path.join(ROOT, "scripts", "fixtures", "map-pack", "expected-metadata.json")
EXPECTED_GRAPH = os.path.join(ROOT, "scripts", "fixtures", "map-pack", "expected-graph.json")
EXPECTED_NAMED = os.path.join(ROOT, "scripts", "fixtures", "map-pack", "expected-named.json")
META_TS = os.path.join(ROOT, "src", "maps", "mapPackMeta.ts")
BBOX = (0.0, 0.0, 0.02, 0.012)
MINZ, MAXZ = 12, 17
ARGS = [
    "--input", FIXTURE,
    "--bbox", ",".join(str(v) for v in BBOX),
    "--minzoom", str(MINZ), "--maxzoom", str(MAXZ),
    "--name", "Villa Prueba",
    "--osm-date", "2026-12-01",
    "--source", "Datos sintéticos de prueba, no son de OpenStreetMap",
    "--quiet",
]

failures: list[str] = []


def check(cond: bool, msg: str) -> None:
    if not cond:
        failures.append(msg)


def ts_const(name: str) -> str:
    text = open(META_TS, encoding="utf-8").read()
    m = re.search(rf"export const {name} = (\"?[\w-]+\"?);", text)
    if not m:
        sys.exit(f"check-map-pack-builder: no encuentro {name} en mapPackMeta.ts")
    return m.group(1).strip('"')


def build(out: str, jobs: int) -> dict:
    res = subprocess.run([sys.executable, BUILDER, *ARGS, "--jobs", str(jobs), "--output", out], capture_output=True, text=True)
    if res.returncode != 0:
        sys.exit(f"check-map-pack-builder: el constructor falló\n{res.stderr}")
    return json.loads(res.stdout)


def check_west_bbox(tmp: str) -> None:
    """Una zona al oeste de Greenwich (longitud negativa) se acepta con
    las dos formas de pasar --bbox: separada, como la daba el flujo de
    packs (run 49841679255, «expected one argument»), y con «=»."""
    west = "-0.02,0.0,-0.001,0.012"
    for form in (["--bbox", west], [f"--bbox={west}"]):
        res = subprocess.run(
            [sys.executable, BUILDER, "--input", FIXTURE, *form, "--minzoom", "12", "--maxzoom", "12",
             "--name", "Oeste", "--quiet", "--output", os.path.join(tmp, "oeste.mbtiles")],
            capture_output=True, text=True,
        )
        check(res.returncode == 0, f"--bbox con longitud oeste ({form[0]}) falla: {res.stderr.strip()[-200:]}")
        if res.returncode == 0:
            check(json.loads(res.stdout)["map_bounds"][0] == -0.02, "--bbox con longitud oeste pierde el signo")


def check_preflight_sur(tmp: str) -> None:
    """M-101: el preflight acepta su CLI desde cualquier llamante: con
    latitud sur (y longitud oeste) en forma separada, como el flujo
    pasa --center, no muere con «expected one argument»; y la forma
    del flujo de hoy para Tucson (centro norte separado, --bbox con
    «=») queda intacta tras la reescritura."""
    pre = os.path.join(ROOT, "scripts", "map-pack-preflight.py")
    spec = importlib.util.spec_from_file_location("map_pack_preflight", pre)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    junta = getattr(mod, "junta_valores_negativos", None)
    check(junta is not None, "al preflight le falta la reescritura de valores negativos (M-101)")
    if junta is None:
        return
    check(
        junta(["--center", "-33.4,-70.6"]) == ["--center=-33.4,-70.6"],
        "el preflight no junta un --center con latitud sur",
    )
    check(
        junta(["--bbox", "-70.7,-33.5,-70.6,-33.4"]) == ["--bbox=-70.7,-33.5,-70.6,-33.4"],
        "el preflight no junta un --bbox del hemisferio sur",
    )
    check(
        junta(["--bbox=-111.2,32.0,-110.8,32.4", "--center", "32.2217,-110.9742"])
        == ["--bbox=-111.2,32.0,-110.8,32.4", "--center=32.2217,-110.9742"],
        "la reescritura del preflight toca la invocación del flujo de hoy",
    )
    # Nivel de parseo, de punta a punta: con la muestra inexistente el
    # script ya no puede morir en argparse; muere después, al abrirla.
    res = subprocess.run(
        [sys.executable, pre, "--input", os.path.join(tmp, "no-existe.geojsonseq"),
         "--bbox", "-70.7,-33.5,-70.6,-33.4", "--center", "-33.4,-70.6",
         "--out", os.path.join(tmp, "previa")],
        capture_output=True, text=True,
    )
    check("expected one argument" not in res.stderr, "el preflight sigue muriendo en argparse con el hemisferio sur")
    check(res.returncode != 2, "el preflight sigue saliendo con el código de argparse (2) con el hemisferio sur")


def check_points_unlike_gps_dot() -> None:
    """Ningún punto del mapa puede parecerse a «aquí estás» de la app (un
    círculo azul con borde blanco): ni azul ni dibujado como círculo
    (revisión del pack de Tucson, 2026-12-16: el agua potable y la policía
    salían como círculos azules)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("build_map_pack", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod  # las dataclasses del constructor lo necesitan
    spec.loader.exec_module(mod)
    dot = mod.GPS_DOT_RGB
    app_blue = re.search(r'const BLUE = "#([0-9A-Fa-f]{6})"', open(os.path.join(ROOT, "src", "ui", "maps", "TileMapView.tsx"), encoding="utf-8").read())
    check(app_blue is not None and tuple(int(app_blue.group(1)[i:i + 2], 16) for i in (0, 2, 4)) == dot,
          "GPS_DOT_RGB no es el azul del punto de la app (TileMapView.tsx)")
    for key, (_cls, rgb, _glyph) in mod.POIS.items():
        r, g, b = rgb
        check(math.dist(rgb, dot) > 120, f"{key}: su color {rgb} se parece al punto de la posición")
        check(not (b > r + 40 and b > g + 20), f"{key}: su color {rgb} es azul, como el punto de la posición")
    src = open(BUILDER, encoding="utf-8").read()
    poi_block = src[src.index("if z >= POI_MIN_ZOOM:"):src.index("def text_box_hits")]
    check("ellipse" not in poi_block and "rounded_rectangle" in poi_block, "los puntos se dibujan como círculos, como la posición")


def check_legend_matches_app() -> None:
    """Constructor 3: las clases, colores y símbolos del constructor son los
    de la leyenda de la app (src/maps/places.ts, POI_KINDS), y los PNG de
    assets/maps/legend/ están al día (se vuelven a dibujar y se comparan)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("build_map_pack", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    ts = open(os.path.join(ROOT, "src", "maps", "places.ts"), encoding="utf-8").read()
    block = ts[ts.index("export const POI_KINDS:"):ts.index("export const POI_KINDS_V2")]
    app = {m.group(1): ((int(m.group(2)), int(m.group(3)), int(m.group(4))), m.group(5))
           for m in re.finditer(r'id: "(\w+)", rgb: \[(\d+), (\d+), (\d+)\], glyph: "(\w+)"', block)}
    builder = {cls: (rgb, glyph) for (cls, rgb, glyph) in mod.POIS.values()}
    check(app == builder, f"la leyenda de la app {app} no es la del constructor {builder}")
    spec2 = importlib.util.spec_from_file_location("build_poi_legend", os.path.join(ROOT, "scripts", "build-poi-legend.py"))
    leg = importlib.util.module_from_spec(spec2)
    sys.modules[spec2.name] = leg
    spec2.loader.exec_module(leg)
    want = leg.render()
    folder = os.path.join(ROOT, "assets", "maps", "legend")
    have = sorted(os.listdir(folder))
    check(have == sorted(want), f"assets/maps/legend tiene {have}, se esperan {sorted(want)}")
    # Se comparan los píxeles, no los bytes: el PNG comprimido cambia con
    # la versión de zlib de cada máquina (CI 49955997648) aunque el dibujo
    # sea idéntico.
    def pixels(data: bytes):
        im = Image.open(io.BytesIO(data))
        return im.mode, im.size, im.tobytes()

    for name, data in want.items():
        path = os.path.join(folder, name)
        check(os.path.isfile(path) and pixels(open(path, "rb").read()) == pixels(data),
              f"{name} no está al día: python3 scripts/build-poi-legend.py")
    syms = open(os.path.join(ROOT, "src", "ui", "maps", "poiSymbols.ts"), encoding="utf-8").read()
    for name in want:
        check(f"assets/maps/legend/{name}" in syms, f"{name} falta en src/ui/maps/poiSymbols.ts")


def check_coastline(tmp: str) -> None:
    """Constructor 7: el mar se construye desde la línea de costa
    (natural=coastline), no de polígonos cerrados: la cadena cosida se
    cierra contra los bordes de la zona por el lado del agua, un anillo
    cerrado es una isla (hueco), una reserva marina dentro del mar se
    pinta de agua y lleva su nombre en azul, y sin vías de costa no se
    genera mar alguno (la regresión de Tucson, interior)."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("build_map_pack_coast", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)

    def feat(gtype, coords, props):
        return json.dumps({"type": "Feature", "geometry": {"type": gtype, "coordinates": coords},
                           "properties": props})

    costa = [
        # La costa en dos vías cosidas, de norte a sur (en OpenStreetMap
        # la tierra queda a la izquierda del sentido de la vía), con un
        # entrante que hace de bahía.
        feat("LineString", [[-0.0135, 0.012], [-0.0142, 0.0095], [-0.0148, 0.0075]], {"natural": "coastline"}),
        feat("LineString", [[-0.0148, 0.0075], [-0.0118, 0.0068], [-0.0112, 0.0058], [-0.0118, 0.0048],
                            [-0.0148, 0.0042], [-0.0140, 0.0020], [-0.0135, 0.0]], {"natural": "coastline"}),
        # Una isla: anillo cerrado de costa.
        feat("LineString", [[-0.018, 0.0082], [-0.0162, 0.0082], [-0.0162, 0.0098], [-0.018, 0.0098],
                            [-0.018, 0.0082]], {"natural": "coastline"}),
        # Una reserva marina dentro del mar y un parque en tierra.
        feat("Polygon", [[[-0.0195, 0.0012], [-0.0160, 0.0012], [-0.0160, 0.0028], [-0.0195, 0.0028],
                          [-0.0195, 0.0012]]], {"leisure": "nature_reserve", "name": "Reserva Marina Sintética"}),
        feat("Polygon", [[[-0.008, 0.008], [-0.006, 0.008], [-0.006, 0.010], [-0.008, 0.010],
                          [-0.008, 0.008]]], {"leisure": "park", "name": "Parque de Tierra"}),
    ]
    bbox = (-0.02, 0.0, 0.0, 0.012)
    con = os.path.join(tmp, "costa.geojsonseq")
    sin = os.path.join(tmp, "sincosta.geojsonseq")
    with open(con, "w", encoding="utf-8") as fh:
        fh.write("\n".join(costa) + "\n")
    with open(sin, "w", encoding="utf-8") as fh:
        fh.write("\n".join(costa[3:]) + "\n")

    feats = mod.load_features(con, bbox)
    sea = [f for f in feats if f.layer == "water" and f.kind == "sea"]
    check(len(sea) == 1, f"polígonos de mar desde la costa: {len(sea)}")
    if sea:
        poly = sea[0].rings[0]
        check(len(poly) == 2, f"la isla no entró como hueco del mar ({len(poly)} anillos)")

        def dentro(lon, lat, ring):
            return mod._point_in_ring(mod.project(lon, lat), ring)

        check(dentro(-0.019, 0.0055, poly[0]), "el mar abierto queda fuera del polígono del mar")
        check(dentro(-0.0128, 0.0058, poly[0]), "la bahía queda fuera del polígono del mar")
        check(not dentro(-0.004, 0.003, poly[0]), "la tierra firme queda dentro del polígono del mar")
        if len(poly) == 2:
            check(dentro(-0.0171, 0.009, poly[1]), "el interior de la isla no cae en su hueco")
    labels = {f.name: f.extra.get("label") for f in feats if f.name}
    check(labels.get("Reserva Marina Sintética") == "water",
          f"la reserva marina lleva la etiqueta en {labels.get('Reserva Marina Sintética')}, no en azul de agua")
    check(labels.get("Parque de Tierra") == "park", "el parque de tierra perdió su etiqueta verde")
    check(not [f for f in mod.load_features(sin, bbox) if f.kind == "sea"],
          "sin vías de costa se generó mar igual (regresión de zonas de interior)")

    def build_costa(out: str, inp: str) -> dict:
        res = subprocess.run([sys.executable, BUILDER, "--input", inp, "--bbox", ",".join(str(v) for v in bbox),
                              "--minzoom", "14", "--maxzoom", "16", "--name", "Costa Prueba",
                              "--font", mod.DEFAULT_FONT, "--quiet", "--output", out],
                             capture_output=True, text=True)
        check(res.returncode == 0, f"la construcción de costa falló: {res.stderr.strip()[-200:]}")
        return json.loads(res.stdout) if res.returncode == 0 else {}

    def pixel(db, z, lon, lat):
        x, y = project(lon, lat)
        k = 2 ** z
        tx, ty = int(x * k), int(y * k)
        row = db.execute("SELECT tile_data FROM tiles WHERE zoom_level = ? AND tile_column = ? AND tile_row = ?",
                         (z, tx, k - 1 - ty)).fetchone()
        if not row:
            return None
        img = Image.open(io.BytesIO(row[0])).convert("RGB")
        return img.getpixel((int((x * k - tx) * 512), int((y * k - ty) * 512)))

    agua, verde, fondo = (170, 211, 223), (205, 230, 192), (242, 239, 233)
    build_costa(os.path.join(tmp, "costa.mbtiles"), con)
    build_costa(os.path.join(tmp, "sincosta.mbtiles"), sin)
    db = sqlite3.connect(os.path.join(tmp, "costa.mbtiles"))
    for lon, lat, que in ((-0.019, 0.0055, "el mar abierto"), (-0.0128, 0.0058, "la bahía"),
                          (-0.0192, 0.0014, "la reserva marina")):
        px = pixel(db, 16, lon, lat)
        check(px is not None and math.dist(px, agua) < 25, f"a zoom 16 {que} no sale agua: {px}")
    px = pixel(db, 16, -0.0171, 0.009)
    check(px is not None and math.dist(px, agua) > 60, f"a zoom 16 la isla sale pintada de mar: {px}")
    px = pixel(db, 16, -0.0078, 0.0098)  # lejos del nombre, que va en el centro
    check(px is not None and math.dist(px, verde) < 25, f"a zoom 16 el parque de tierra no sale verde: {px}")
    parque_con = pixel(db, 16, -0.007, 0.009)
    db.close()
    db = sqlite3.connect(os.path.join(tmp, "sincosta.mbtiles"))
    px = pixel(db, 16, -0.019, 0.0055)
    check(px is not None and math.dist(px, fondo) < 25,
          f"sin costa, el oeste no queda en el fondo de siempre: {px}")
    check(pixel(db, 16, -0.007, 0.009) == parque_con, "sin costa, la tierra adentro cambió de color")
    db.close()

    # Constructor 8: dos orillas que se miran a través del corte este
    # de la zona (las dos orillas de una bahía que la zona parte en
    # dos) forman UNA sola cara de agua. Cerrada cada una por su
    # cuenta, la orilla norte encerraba también la península del sur
    # (el fallo de Point Loma en la subzona real de San Diego).
    bahia = [
        feat("LineString", [[0.02, 0.005], [0.008, 0.005], [0.008, 0.0]], {"natural": "coastline"}),
        feat("LineString", [[0.010, 0.012], [0.010, 0.009], [0.02, 0.009]], {"natural": "coastline"}),
    ]
    ruta_bahia = os.path.join(tmp, "bahia.geojsonseq")
    with open(ruta_bahia, "w", encoding="utf-8") as fh:
        fh.write("\n".join(bahia) + "\n")
    feats_b = mod.load_features(ruta_bahia, (0.0, 0.0, 0.02, 0.012))
    sea_b = [f for f in feats_b if f.layer == "water" and f.kind == "sea"]
    check(len(sea_b) == 1, f"la bahía partida en dos orillas da {len(sea_b)} polígonos de mar")
    if sea_b:
        anillo = sea_b[0].rings[0][0]
        check(mod._point_in_ring(mod.project(0.016, 0.007), anillo), "el canal entre las dos orillas no es agua")
        check(mod._point_in_ring(mod.project(0.003, 0.007), anillo), "el agua al oeste de las orillas no entra en la cara")
        check(not mod._point_in_ring(mod.project(0.016, 0.0105), anillo), "la tierra al norte de la bahía sale como agua")
        check(not mod._point_in_ring(mod.project(0.014, 0.002), anillo), "la península al sur de la bahía sale como agua")


def check_island_inside(tmp: str) -> None:
    """Constructor 12: una zona que encierra una isla entera. Ninguna costa
    cruza el borde, y el constructor 11 se caía con «'float' object is not
    subscriptable» (Isla de la Juventud, 2026-12-29). El mar es la zona menos
    las islas, y se mide en las teselas."""
    spec = importlib.util.spec_from_file_location("build_map_pack_island", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)

    def costa(*lines):
        return [{"type": "Feature", "geometry": {"type": "LineString", "coordinates": ln},
                 "properties": {"natural": "coastline"}} for ln in lines]

    def fichero(nombre, feats):
        ruta = os.path.join(tmp, nombre)
        with open(ruta, "w", encoding="utf-8") as fh:
            fh.write("\n".join(json.dumps(f) for f in feats) + "\n")
        return ruta

    bbox = (-0.02, 0.0, 0.0, 0.012)
    # La isla, en dos vías que hay que coser (contra el reloj: la tierra a la
    # izquierda), con una calle; y un cayo cerrado en una sola vía.
    sur = [[-0.015, 0.006], [-0.012, 0.003], [-0.007, 0.003], [-0.005, 0.006]]
    norte = [[-0.005, 0.006], [-0.007, 0.009], [-0.012, 0.009], [-0.015, 0.006]]
    cayo = [[-0.018, 0.009], [-0.017, 0.009], [-0.017, 0.010], [-0.018, 0.010], [-0.018, 0.009]]
    calle = {"type": "Feature", "geometry": {"type": "LineString", "coordinates": [[-0.012, 0.006], [-0.008, 0.006]]},
             "properties": {"highway": "residential", "name": "Calle de la Isla"}}
    out = os.path.join(tmp, "isla.mbtiles")
    res = subprocess.run([sys.executable, BUILDER, "--input", fichero("isla.geojsonseq", costa(sur, norte, cayo) + [calle]),
                          "--bbox", ",".join(str(v) for v in bbox), "--minzoom", "14", "--maxzoom", "16",
                          "--name", "Isla Prueba", "--quiet", "--output", out], capture_output=True, text=True)
    check(res.returncode == 0, f"una zona con una isla entera dentro no se construye: {res.stderr.strip()[-200:]}")
    if res.returncode == 0:
        # El mosaico de zoom 16, recortado a la zona: mar en las cuatro
        # esquinas, tierra en la isla y en el cayo, y el agua justa.
        z, k = 16, 2 ** 16 * 512
        x0, y0 = (int(v * k) for v in project(bbox[0], bbox[3]))
        x1, y1 = (int(v * k) for v in project(bbox[2], bbox[1]))
        mosaico = Image.new("RGB", (x1 - x0, y1 - y0))
        db = sqlite3.connect(out)
        for col, row, data in db.execute("SELECT tile_column, tile_row, tile_data FROM tiles WHERE zoom_level = ?", (z,)):
            tile = Image.open(io.BytesIO(data)).convert("RGB")
            mosaico.paste(tile, (col * 512 - x0, (2 ** z - 1 - row) * 512 - y0))
        db.close()
        agua = (170, 211, 223)
        es_agua = lambda px: math.dist(px, agua) < 25
        w, h = mosaico.size
        for esquina in ((4, 4), (w - 5, 4), (4, h - 5), (w - 5, h - 5)):
            check(es_agua(mosaico.getpixel(esquina)), f"la esquina {esquina} de la zona no es mar: {mosaico.getpixel(esquina)}")
        for lon, lat, que in ((-0.010, 0.0045, "la isla"), (-0.0175, 0.0095, "el cayo")):
            px, py = (v * k for v in project(lon, lat))
            color = mosaico.getpixel((int(px - x0), int(py - y0)))
            check(math.dist(color, mod.LAND) < 25, f"{que} no sale en tierra: {color}")
        mar = sum(n for n, px in mosaico.getcolors(w * h) if es_agua(px)) / (w * h)
        # Área de la isla (45 unidades) y del cayo (1), en milésimas de grado al cuadrado, sobre 240.
        check(abs(mar - (1 - 46 / 240)) < 0.01, f"el mar ocupa el {100 * mar:.1f} % de la zona, no el {100 * (1 - 46 / 240):.1f} %")

    # Una laguna con línea de costa tierra adentro (el agua por dentro, a la
    # derecha): la tierra de alrededor no se vuelve mar.
    laguna = mod.sea_features([[tuple(p) for p in reversed(norte)], [tuple(p) for p in reversed(sur)]], bbox)
    dentro = lambda lon, lat: any(mod._point_in_ring(mod.project(lon, lat), poly[0]) for f in laguna for poly in f.rings)
    check(dentro(-0.010, 0.006) and not dentro(-0.019, 0.001), "una laguna de costa tierra adentro inunda la tierra")
    # Una costa rota junto a una isla: no se adivina qué lado es mar.
    try:
        mod.sea_features([[(-0.004, 0.0), (-0.004, 0.005)], [tuple(p) for p in cayo]], bbox)
        check(False, "con la costa rota el constructor se inventa el mar")
    except SystemExit as err:
        check("la costa está rota" in str(err), f"mensaje de costa rota: {err}")


def check_island_water(tmp: str) -> None:
    """Constructor 13: el embalse de una isla no se borra con el hueco que la
    isla deja en el mar (Isla de la Juventud salía sin un solo embalse), y una
    bahía dibujada sin recortar sus cayos no los tapa (Golfo de Batabanó). Un
    lago con su isla sigue teniendo la isla en tierra."""
    spec = importlib.util.spec_from_file_location("build_map_pack_island_water", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    caja = lambda w, s, e, n: [[w, s], [e, s], [e, n], [w, n], [w, s]]
    ent = lambda tipo, coords, props: {"type": "Feature", "geometry": {"type": tipo, "coordinates": coords}, "properties": props}
    ruta = os.path.join(tmp, "isla-agua.geojsonseq")
    with open(ruta, "w", encoding="utf-8") as fh:
        for f in (ent("Polygon", [caja(-0.012, 0.004, -0.008, 0.008), caja(-0.0105, 0.0055, -0.0095, 0.0065)], {"natural": "water"}),
                  ent("Polygon", [caja(-0.0199, 0.0005, -0.0001, 0.0115)], {"natural": "bay", "name": "Golfo"}),
                  ent("LineString", caja(-0.015, 0.002, -0.005, 0.010), {"natural": "coastline"}),
                  ent("LineString", caja(-0.018, 0.009, -0.017, 0.010), {"natural": "coastline"})):
            fh.write(json.dumps(f) + "\n")
    bbox = (-0.02, 0.0, 0.0, 0.012)
    agua = (170, 211, 223)
    # Sin el mar detrás (el borde de la zona), la bahía sola tampoco tapa la isla.
    for con_mar in (True, False):
        feats = [f for f in mod.load_features(ruta, bbox) if con_mar or f.kind != "sea"]
        idx = mod.GridIndex(feats)
        for lon, lat, que, es_agua in ((-0.0115, 0.0045, "el embalse de la isla", True), (-0.010, 0.006, "la isla del embalse", False),
                                       (-0.0135, 0.003, "la isla", False), (-0.0175, 0.0095, "el cayo", False), (-0.0165, 0.006, "la bahía", True)):
            x, y = (v * 2 ** 16 for v in mod.project(lon, lat))
            tile = Image.open(io.BytesIO(mod.render_tile(16, int(x), int(y), feats, idx, [], ""))).convert("RGB")
            px = tile.getpixel((int(x % 1 * 512), int(y % 1 * 512)))
            check((math.dist(px, agua) < 25) == es_agua, f"{que} sale mal ({'con' if con_mar else 'sin'} mar): {px}")


def check_headland(tmp: str) -> None:
    """Constructor 12: una punta de tierra que entra por un solo borde, con mar
    en las cuatro esquinas (la punta de Maisí). El constructor 11 daba vueltas
    al borde sin parar hasta llenar la memoria, así que la prueba va en un
    proceso aparte, con tiempo y memoria contados."""
    casos = {"oeste": "[(-0.02, 0.008), (-0.01, 0.006), (-0.02, 0.004)]",
             "este": "[(0.0, 0.004), (-0.01, 0.006), (0.0, 0.008)]",
             "norte": "[(-0.008, 0.012), (-0.010, 0.006), (-0.012, 0.012)]",
             "sur": "[(-0.012, 0.0), (-0.010, 0.006), (-0.008, 0.0)]"}
    guion = os.path.join(tmp, "punta.py")
    with open(guion, "w", encoding="utf-8") as fh:
        fh.write(f"""
import importlib.util, json, sys
try:
    import resource
    resource.setrlimit(resource.RLIMIT_AS, (2 ** 30, 2 ** 30))
except (ImportError, ValueError, OSError):
    pass
spec = importlib.util.spec_from_file_location("bmp", {BUILDER!r})
mod = importlib.util.module_from_spec(spec); sys.modules["bmp"] = mod; spec.loader.exec_module(mod)
bbox = (-0.02, 0.0, 0.0, 0.012)
agua = lambda sea, lon, lat: any(mod._point_in_ring(mod.project(lon, lat), p[0]) for f in sea for p in f.rings)
out = {{}}
for nombre, costa in {{{", ".join(f"{k!r}: {v}" for k, v in casos.items())}}}.items():
    # La tierra a la izquierda: la punta es tierra. Al revés, una cala: solo ella es agua.
    for sentido, linea in (("punta", costa[::-1]), ("cala", costa)):
        sea = mod.sea_features([linea], bbox)
        x, y = (sum(p[i] for p in costa) / 3 for i in (0, 1))
        out[f"{{sentido}} {{nombre}}"] = [agua(sea, x, y)] + [agua(sea, lon, lat) for lon, lat in (
            (-0.0199, 0.0001), (-0.0001, 0.0001), (-0.0199, 0.0119), (-0.0001, 0.0119))]
print(json.dumps(out))
""")
    try:
        res = subprocess.run([sys.executable, guion], capture_output=True, text=True, timeout=60)
    except subprocess.TimeoutExpired:
        check(False, "una punta de tierra que entra por un solo borde deja al constructor dando vueltas")
        return
    check(res.returncode == 0, f"una punta de tierra que entra por un solo borde: {res.stderr.strip()[-200:]}")
    if res.returncode == 0:
        for caso, (dentro, *esquinas) in json.loads(res.stdout).items():
            punta = caso.startswith("punta")
            check(dentro != punta and all(e == punta for e in esquinas), f"{caso}: el agua sale donde no es ({dentro}, {esquinas})")


def check_label_collisions() -> None:
    """Constructor 8: los símbolos de ayuda no se enciman. Cuando dos
    caen a menos de la separación del zoom, queda el de la clase más
    importante (el orden de POIS) y el otro no se dibuja; los que
    caben sin tocarse se dibujan todos. Y los nombres de calles se
    pueden colocar por grupos de prioridad sin perder la distancia
    de repetición de un mismo nombre."""
    import importlib.util
    spec = importlib.util.spec_from_file_location("build_map_pack_labels8", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)

    def punto(lon, lat):
        return mod.project(lon, lat)

    def poi(kind, lon, lat, name=""):
        x, y = punto(lon, lat)
        return mod.Feature("poi", kind, [[(x, y)]], (x, y, x, y), name)

    # Un hospital y unos baños casi en el mismo sitio a zoom 14: solo
    # el hospital (la clase manda). Un parque de bomberos lejos: entra.
    cerca = [poi("amenity=toilets", -0.0100, 0.0060, "Baños"),
             poi("amenity=hospital", -0.0101, 0.0061, "Hospital"),
             poi("amenity=fire_station", -0.0040, 0.0100, "Bomberos")]
    ok = mod.poi_icons(cerca, 14, mod.LabelSpace())
    clases = {f.kind for f in cerca if id(f) in ok}
    check(clases == {"amenity=hospital", "amenity=fire_station"},
          f"a zoom 14 los símbolos que quedan no son los de más clase: {clases}")
    # A zoom 16 la separación es menor, pero dos símbolos a ~10 px
    # siguen sin caber los dos.
    ok16 = mod.poi_icons(cerca[:2], 16, mod.LabelSpace())
    check(len(ok16) == 1, f"a zoom 16 dos símbolos pegados dan {len(ok16)} dibujados")
    # Sin zoom de símbolos no se dibuja ninguno.
    check(mod.poi_icons(cerca, 13, mod.LabelSpace()) == set(), "a zoom 13 se dibujan símbolos")

    # Los grupos de prioridad reparten las clases sin solaparse y sin
    # dejar ninguna fuera.
    grupos = (mod.STREET_LABEL_MAJOR, mod.STREET_LABEL_ARTERIAL, mod.STREET_LABEL_MINOR)
    check(not (grupos[0] & grupos[1] or grupos[0] & grupos[2] or grupos[1] & grupos[2]),
          "los grupos de calles se solapan")
    check(set().union(*grupos) == mod.STREET_LABEL_CLASSES, "los grupos de calles no cubren todas las clases")
    check("primary" in grupos[0] and "tertiary" in grupos[1] and "residential" in grupos[2],
          "el reparto de prioridad de calles no es el pedido")


def project(lon: float, lat: float) -> tuple[float, float]:
    s = math.sin(math.radians(lat))
    return (lon + 180) / 360, 0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)


def check_centroid() -> None:
    """Constructor 11: el centro es el de la superficie, y siempre queda dentro."""
    spec = importlib.util.spec_from_file_location("build_map_pack_center", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["build_map_pack_center"] = mod
    spec.loader.exec_module(mod)
    detallado = [(0.0, 0.0)] + [(0.0, i / 100) for i in range(1, 100)] + [(0.0, 1.0), (1.0, 1.0), (1.0, 0.0), (0.0, 0.0)]
    check(all(abs(v - 0.5) < 1e-9 for v in mod._centroid(detallado)), f"un borde detallado mueve el centro: {mod._centroid(detallado)}")
    u = [(0, 0), (5, 0), (5, 9), (4, 9), (4, 1), (1, 1), (1, 9), (0, 9), (0, 0)]
    check(mod._point_in_ring(mod._centroid(u), u), f"el centro de una U cae fuera: {mod._centroid(u)}")
    check(mod._centroid([(1.0, 2.0), (3.0, 4.0)]) == (2.0, 3.0), "una línea no tiene superficie: vale la media")
    fold = json.load(open(os.path.join(ROOT, "scripts", "fixtures", "map-pack", "fold.json"), encoding="utf-8"))
    for text, want in fold:
        check(mod.fold(text) == want, f"fold({text!r}) = {mod.fold(text)!r}, la app dice {want!r}")


def check_feature_memory() -> None:
    """Las entidades van empaquetadas: con listas de tuplas, un área de 3,5 millones no cabía en la
    máquina que la dibuja (San Diego–Tijuana, 2026-12-22). Y lo que se abre es lo que se guardó."""
    spec = importlib.util.spec_from_file_location("build_map_pack_memory", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["build_map_pack_memory"] = mod
    spec.loader.exec_module(mod)
    formas = [
        [[(0.1, 0.2)]],                                                       # punto
        [[(0.1, 0.2), (0.3, 0.4)], [(0.5, 0.6), (0.7, 0.8), (0.9, 1 / 3)]],   # dos líneas
        [[[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0)], [(0.2, 0.2), (0.3, 0.2), (0.3, 0.3)]],
         [[(0.5, 0.5), (0.6, 0.5), (0.6, math.pi / 7)]]],                     # dos polígonos, uno con hueco
    ]
    for rings in formas:
        f = mod.Feature("building", "yes", rings, (0.0, 0.1, 0.2, 1 / 3))
        check(f.rings == rings, f"la geometría vuelve igual: {f.rings}")
        check(f.bbox == (0.0, 0.1, 0.2, 1 / 3), "la caja vuelve igual")
    n = 20000
    tracemalloc.start()
    casas = []
    for i in range(n):
        x, y = i / n, i / (2 * n)
        r = [[[(x, y), (x + 1e-6, y), (x + 1e-6, y + 1e-6), (x, y + 1e-6), (x, y)]]]
        casas.append(mod.Feature("building", "yes", r, (x, y, x + 1e-6, y + 1e-6)))
        del r
    por_casa = tracemalloc.get_traced_memory()[0] / len(casas)
    tracemalloc.stop()
    check(por_casa < 420, f"una casa ocupa {por_casa:.0f} bytes, más de 420")


def check_symbol_colors() -> None:
    """(Constructor 10) El color de un símbolo es su clave en la leyenda: en una
    tesela con miles de tonos no se puede mezclar con otro."""
    spec = importlib.util.spec_from_file_location("build_map_pack_colors", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules["build_map_pack_colors"] = mod
    spec.loader.exec_module(mod)
    colors = sorted({c for _cls, c, _g in mod.POIS.values()})
    # Un fondo con todos los tonos, y un símbolo pequeño de cada clase encima.
    img = Image.new("RGB", (mod.TILE, mod.TILE))
    img.putdata([(x // 2, y // 2, (x * 7 + y * 13) % 256) for y in range(mod.TILE) for x in range(mod.TILE)])
    at = {}
    for i, c in enumerate(colors):
        at[c] = (20 + i * 40, 60)
        img.paste(c, (at[c][0], at[c][1], at[c][0] + 12, at[c][1] + 12))
    off = lambda im: [c for c in colors if math.dist(im.convert("RGB").getpixel((at[c][0] + 6, at[c][1] + 6)), c) > 4]
    check(off(mod.to_palette(img, [])) != [], "la prueba de color no distingue: sin reservar ya salían bien")
    kept = mod.to_palette(img, colors)
    check(off(kept) == [], f"colores de símbolo cambiados: {off(kept)}")
    check(kept.size == (mod.TILE, mod.TILE) and kept.mode == "P", "to_palette cambia el tamaño o el modo")


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        a, b = os.path.join(tmp, "a.mbtiles"), os.path.join(tmp, "b.mbtiles")
        # Una con un solo proceso y otra repartida: tienen que ser el mismo fichero.
        sa, sb = build(a, 1), build(b, 4)
        check_west_bbox(tmp)
        check_coastline(tmp)
        check_island_inside(tmp)
        check_island_water(tmp)
        check_headland(tmp)
        check_label_collisions()
        check_preflight_sur(tmp)
        check_points_unlike_gps_dot()
        check_symbol_colors()
        check_feature_memory()
        check_centroid()
        check_legend_matches_app()
        check(sa["sha256"] == sb["sha256"], "dos construcciones iguales dan archivos distintos")
        check(sa["content_sha256"] == sb["content_sha256"], "dos construcciones iguales dan teselas distintas")

        db = sqlite3.connect(a)
        meta = dict(db.execute("SELECT name, value FROM metadata").fetchall())

        # Las reglas de la app (src/maps/mapPackMeta.ts).
        check(meta.get("nido_format") == ts_const("MAP_PACK_FORMAT"), "nido_format no es el de la app")
        check(meta.get("nido_format_version") == ts_const("MAP_PACK_FORMAT_VERSION"), "versión de formato distinta de la app")
        check(meta.get("format") == "png", "format no es png")
        check(meta.get("tile_size") in ("256", "512"), "tile_size no válido")
        check(int(meta.get("maxzoom", "99")) <= int(ts_const("MAX_PACK_ZOOM")), "maxzoom por encima del de la app")
        check(re.search("openstreetmap", meta.get("attribution", ""), re.I) is not None, "falta la atribución a OpenStreetMap")
        check(re.search(r"odbl|open database license", meta.get("license", ""), re.I) is not None, "falta la licencia ODbL")
        check(meta.get("tile_count") == str(sa["tile_count"]), "tile_count no cuadra")

        expected = json.load(open(EXPECTED, encoding="utf-8"))
        got = {k: v for k, v in meta.items() if k != "builder"}
        check(got == expected, f"la metadata difiere de expected-metadata.json:\n{json.dumps(got, ensure_ascii=False, indent=2, sort_keys=True)}")
        check(meta.get("builder", "").startswith("NIDO build-map-pack.py"), "falta builder")

        # Constructor 3: la tabla de lugares, con su cuenta y sin refugios de autobús.
        pois = db.execute("SELECT kind, name, lat, lon FROM pois ORDER BY kind, name").fetchall()
        check(meta.get("nido_pois") == str(len(pois)), "nido_pois no cuadra con la tabla pois")
        kinds = sorted({p[0] for p in pois})
        check(kinds == sorted(["assembly_point", "defibrillator", "drinking_water", "fire_station", "fuel", "hospital",
                               "pharmacy", "police", "shelter", "supermarket", "toilets"]), f"clases de lugares: {kinds}")
        check(sum(1 for p in pois if p[0] == "shelter") == 1, "un techado (parada o ramada) entró como refugio")
        check(("hospital", "Hospital de Prueba") in {(p[0], p[1]) for p in pois}, "falta el hospital con su nombre")
        # Constructor 5: un punto de ayuda dibujado como edificio no se pierde.
        check(("fire_station", "Estación de Bomberos 2") in {(p[0], p[1]) for p in pois}, "el parque de bomberos dibujado como edificio se perdió")
        for kind, name, lat, lon in pois:
            check(BBOX[1] <= lat <= BBOX[3] and BBOX[0] <= lon <= BBOX[2], f"{kind} {name} fuera de la zona")

        # Constructor 11: lo que tiene nombre, una vez cada cosa, y con la
        # clave que la app sabe buscar (src/maps/mapPackNamed.test.ts lee el
        # mismo volcado).
        named = [list(x) for x in db.execute("SELECT kind, name, key, lat, lon FROM named ORDER BY rowid")]
        check(meta.get("nido_named") == str(len(named)), "nido_named no cuadra con la tabla named")
        by = {}
        for kind, name, key, lat, lon in named:
            by.setdefault((kind, name), []).append((key, lat, lon))
            check(BBOX[1] <= lat <= BBOX[3] and BBOX[0] <= lon <= BBOX[2], f"{kind} {name} fuera de la zona")
        check(by.get(("museum", "Museo de la Villa")) == [(" museo de la villa | village museum | casa del conde | palacio viejo", 0.003, 0.005)],
              f"el museo: su recinto y su punto son uno, con sus otros nombres: {by.get(('museum', 'Museo de la Villa'))}")
        check(by.get(("airport", "Aeródromo Ñandú"), [("",)])[0][0] == " aerodromo nandu | ndu", "el aeropuerto, sin acentos y con su código")
        check(len(by.get(("food", "Tacos El Güero"), [])) == 2, "dos locales de la misma cadena son dos")
        check(("border", "Garita del Este") in by and ("area", "Barrio Norte") in by and ("park", "Parque Central") in by and
              ("shop", "No se dibuja") in by, "faltan clases con nombre")
        check(not any(k in ("hospital", "pharmacy") or n in ("Hospital de Prueba", "Nada", "") for k, n in by), "un punto de ayuda o algo sin clase entró en named")
        kinds_app = open(os.path.join(ROOT, "src", "maps", "named.ts"), encoding="utf-8").read()
        rules = re.search(r"^NAMED = \((.*?)^\)", open(BUILDER, encoding="utf-8").read(), re.S | re.M).group(1)
        for kind in re.findall(r'^    \("(\w+)", ', rules, re.M):
            check(f'"{kind}"' in kinds_app, f"la app no conoce la clase {kind}")
        if os.environ.get("NIDO_WRITE_GRAPH_FIXTURE") == "1":
            with open(EXPECTED_NAMED, "w", encoding="utf-8") as fh:
                fh.write("[\n" + ",\n".join(json.dumps(x, ensure_ascii=False) for x in named) + "\n]\n")
        check(named == json.load(open(EXPECTED_NAMED, encoding="utf-8")), "la tabla named difiere de expected-named.json (NIDO_WRITE_GRAPH_FIXTURE=1 la reescribe)")

        # Constructor 4: la red de calles. Coherente por dentro, con el
        # sentido único y el camino peatonal, y la misma que lee la prueba de
        # vitest (src/maps/routing.fixture.test.ts) con el decodificador real.
        import base64
        import struct
        graph = dict(db.execute("SELECT name, data FROM graph").fetchall())
        check(sorted(graph) == ["e", "el", "g", "names", "v"], f"tablas de la red: {sorted(graph)}")
        v = struct.unpack(f"<{len(graph['v']) // 4}i", graph["v"])
        e = struct.unpack(f"<{len(graph['e']) // 4}i", graph["e"])
        el = struct.unpack(f"<{len(graph['el']) // 4}f", graph["el"])
        names = json.loads(graph["names"].decode("utf-8"))
        ne = len(e) // 6
        check(meta.get("nido_graph_edges") == str(ne) and len(el) == ne, "nido_graph_edges no cuadra")
        for i in range(ne):
            a, b, nm = e[6 * i], e[6 * i + 1], e[6 * i + 2]
            check(0 <= a < len(v) // 2 and 0 <= b < len(v) // 2 and -1 <= nm < len(names) and el[i] > 0, f"tramo {i} roto")
        flags = {names[e[6 * i + 2]]: e[6 * i + 5] & 0xFF for i in range(ne) if e[6 * i + 2] >= 0}
        check(flags.get("Calle Única") == 1 | 2, f"Calle Única: permisos {flags.get('Calle Única')} (a pie y coche solo hacia delante)")
        check(flags.get("Camino Real") == 7, "Camino Real: a pie y coche en los dos sentidos")
        check(any(e[6 * i + 5] & 0xFF == 1 and e[6 * i + 2] == -1 for i in range(ne)), "falta el camino solo peatonal")
        dump = {k: base64.b64encode(graph[k]).decode("ascii") for k in sorted(graph)}
        if os.environ.get("NIDO_WRITE_GRAPH_FIXTURE") == "1":
            with open(EXPECTED_GRAPH, "w", encoding="utf-8") as fh:
                fh.write(json.dumps(dump, indent=2, sort_keys=True) + "\n")
        check(os.path.isfile(EXPECTED_GRAPH) and json.load(open(EXPECTED_GRAPH, encoding="utf-8")) == dump,
              "expected-graph.json no está al día (NIDO_WRITE_GRAPH_FIXTURE=1 python3 scripts/check-map-pack-builder.py)")

        # Todas las teselas de la zona, en filas TMS, PNG de 512.
        total = 0
        for z in range(MINZ, MAXZ + 1):
            k = 2 ** z
            x0, y0 = project(BBOX[0], BBOX[3])
            x1, y1 = project(BBOX[2], BBOX[1])
            tx0, ty0 = int(x0 * k), int(y0 * k)
            tx1, ty1 = max(tx0, math.ceil(x1 * k) - 1), max(ty0, math.ceil(y1 * k) - 1)
            want = {(x, k - 1 - y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)}
            have = {(c, r) for c, r in db.execute("SELECT tile_column, tile_row FROM tiles WHERE zoom_level = ?", (z,))}
            check(have == want, f"zoom {z}: teselas {sorted(have)} en vez de {sorted(want)}")
            total += len(want)
        check(total == sa["tile_count"], "el resumen cuenta otras teselas")
        for z, c, r, data in db.execute("SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles"):
            check(data[:8] == b"\x89PNG\r\n\x1a\n", f"{z}/{c}/{r} no es PNG")
            check(Image.open(io.BytesIO(data)).size == (512, 512), f"{z}/{c}/{r} no mide 512")

        # El dibujo tiene contenido: agua, verde y carretera primaria a z16.
        colors: set = set()
        for (data,) in db.execute("SELECT tile_data FROM tiles WHERE zoom_level = 16"):
            img = Image.open(io.BytesIO(data)).convert("RGB")
            colors.update(c for _, c in img.getcolors(maxcolors=1 << 16) or [])
        for name, rgb in (("agua", (170, 211, 223)), ("parque", (205, 230, 192)), ("carretera primaria", (245, 199, 126)),
                          ("zona escolar", (252, 244, 214)), ("zona residencial", (236, 233, 227))):
            check(rgb in colors, f"a zoom 16 no aparece {name}")
        # Constructor 3: nombres de calles a lo largo de la calle desde zoom 15.
        import importlib.util
        spec = importlib.util.spec_from_file_location("build_map_pack_labels", BUILDER)
        mod = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = mod
        spec.loader.exec_module(mod)
        feats = mod.load_features(FIXTURE, BBOX)
        for z in (15, 16, 17):
            names = {lbl[0] for lbl in mod.street_labels(feats, z, mod.DEFAULT_FONT, mod.LabelSpace())}
            check({"Avenida Mayor", "Calle Larga"} <= names, f"zoom {z}: faltan nombres de calles ({sorted(names)})")
        z14 = {lbl[0] for lbl in mod.street_labels(feats, 14, mod.DEFAULT_FONT, mod.LabelSpace())}
        check("Calle 1" not in z14 and "Avenida Mayor" in z14, f"a zoom 14 solo las vías principales ({sorted(z14)})")
        check(mod.street_labels(feats, 12, mod.DEFAULT_FONT, mod.LabelSpace()) == [], "a zoom 12 no van nombres de calles")
        # Constructor 5: zonas de color, nombres de parques y agua, escudos.
        kinds = {f.kind for f in feats if f.layer == "landuse"}
        check({"residential", "education", "industrial", "scrub"} <= kinds, f"zonas de uso del suelo: {sorted(kinds)}")
        areas = {lbl[0] for lbl in mod.area_labels(feats, 16, mod.DEFAULT_FONT, mod.LabelSpace())}
        check("Lago Sintético" in areas, f"falta el nombre del lago ({sorted(areas)})")
        shields = {lbl[0] for lbl in mod.shield_labels(feats, 14, mod.DEFAULT_FONT, mod.LabelSpace())}
        check(shields == {"I-10"}, f"escudos: {sorted(shields)}")
        doble = [lbl for lbl in mod.place_labels(feats, 16, mod.DEFAULT_FONT, mod.LabelSpace()) if lbl[0] == "Barrio Doble"]
        check(len(doble) == 1, f"Barrio Doble sale {len(doble)} veces (punto y área)")
        check(mod.shield_text("I 10;US 89") == "I-10" and mod.shield_text("AZ 77") == "AZ-77", "shield_text")
        check(mod.shield_text("County Highway S21") == "CR S21", f"shield_text condado: {mod.shield_text('County Highway S21')}")
        # Constructor 10: una carretera histórica no lleva escudo; la de negocios lo dice.
        for ref, want in (("US 80 Historic", ""), ("US 101 Historic;I 5", "I-5"), ("Old US 395", ""), ("I 15 Business", "I-15 BUS"), ("", "")):
            check(mod.shield_text(ref) == want, f"shield_text {ref!r}: {mod.shield_text(ref)!r}, no {want!r}")
        # Constructor 6: solo refugios para personas.
        check(mod.poi_key({"amenity": "shelter", "shelter_type": "basic_hut"}) == "amenity=shelter", "refugio de verdad")
        for st in (None, "picnic_shelter", "public_transport", "field_shelter"):
            tags = {"amenity": "shelter"} | ({"shelter_type": st} if st else {})
            check(mod.poi_key(tags) is None, f"un techado ({st}) entró como refugio")
        db.close()

    if failures:
        for f in failures:
            print(f"  - {f}")
        print(f"check-map-pack-builder: FAIL ({len(failures)})")
        return 1
    print(f"check-map-pack-builder: PASS ({sa['tile_count']} teselas, reproducible)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
