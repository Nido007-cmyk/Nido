#!/usr/bin/env python3
"""check-map-pack-builder.py: prueba del constructor de packs de mapa.

Mapas sin red (2026-12-16). Construye dos veces el pack de la zona
sintética de scripts/fixtures/map-pack (datos inventados, no de
OpenStreetMap) y exige:
  * que las dos construcciones den los mismos bytes (reproducible);
  * que la metadata sea la que la app acepta (mismas reglas que
    src/maps/mapPackMeta.ts, cuyas constantes se leen del propio archivo)
    y coincida con scripts/fixtures/map-pack/expected-metadata.json, que
    también lee la prueba de vitest con el validador real de la app;
  * que estén todas las teselas de la zona, en filas TMS, y cada una sea
    un PNG de 512 x 512;
  * que el dibujo no esté vacío: a zoom 16 hay agua, verde y carretera.

Uso: python3 scripts/check-map-pack-builder.py  (necesita Pillow 13.0.0)
Sale 0 con «check-map-pack-builder: PASS».
"""

from __future__ import annotations

import io
import json
import math
import os
import re
import sqlite3
import subprocess
import sys
import tempfile

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(ROOT, "scripts", "build-map-pack.py")
FIXTURE = os.path.join(ROOT, "scripts", "fixtures", "map-pack", "villa-prueba.geojsonseq")
EXPECTED = os.path.join(ROOT, "scripts", "fixtures", "map-pack", "expected-metadata.json")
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


def build(out: str) -> dict:
    res = subprocess.run([sys.executable, BUILDER, *ARGS, "--output", out], capture_output=True, text=True)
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
    for key, (rgb, _cross) in mod.POIS.items():
        r, g, b = rgb
        check(math.dist(rgb, dot) > 120, f"{key}: su color {rgb} se parece al punto de la posición")
        check(not (b > r + 40 and b > g + 20), f"{key}: su color {rgb} es azul, como el punto de la posición")
    src = open(BUILDER, encoding="utf-8").read()
    poi_block = src[src.index("if z >= POI_MIN_ZOOM:"):src.index("if labels:")]
    check("ellipse" not in poi_block and "rounded_rectangle" in poi_block, "los puntos se dibujan como círculos, como la posición")


def project(lon: float, lat: float) -> tuple[float, float]:
    s = math.sin(math.radians(lat))
    return (lon + 180) / 360, 0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)


def main() -> int:
    with tempfile.TemporaryDirectory() as tmp:
        a, b = os.path.join(tmp, "a.mbtiles"), os.path.join(tmp, "b.mbtiles")
        sa, sb = build(a), build(b)
        check_west_bbox(tmp)
        check_points_unlike_gps_dot()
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
        for name, rgb in (("agua", (170, 211, 223)), ("parque", (205, 230, 192)), ("carretera primaria", (245, 199, 126))):
            check(rgb in colors, f"a zoom 16 no aparece {name}")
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
