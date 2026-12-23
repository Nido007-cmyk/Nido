#!/usr/bin/env python3
"""map-pack-preflight.py: revisión previa de un pack de mapa, en minutos.

El dueño (2026-12-17): «antes de hacer paquetes y cosas que tarden tanto,
verifica toda esta información para que no pasen esos errores; se pierden
2 horas cada vez». El Tucson del constructor 5 se compiló dos horas y al
revisarlo salieron 1045 «refugios» que eran techados de parada y ramadas,
y un escudo «US 80 Hi». Todo eso se veía en los datos sin dibujar nada.

Con el mismo GeoJSON-seq que usará la compilación (osmium export de la
zona), este script:
  * cuenta los puntos de ayuda por clase, y por cada clave de punto de
    ayuda los valores en bruto que trae la zona (amenity, shop,
    emergency) y los tipos de refugio (shelter_type), entren o no;
  * lista los escudos de carretera tal como saldrían y los nombres de
    lugar repetidos (antes de quitar duplicados);
  * mide la red de calles: tramos, nombres, parte sin nombre, a pie y en
    coche;
  * dibuja un pack de muestra de una ventana pequeña alrededor de un
    centro (con el constructor de verdad) y pega sus teselas en PNG por
    zoom, para mirarlas.

Escribe report.json y sample-z<zoom>.png en --out. No toca la red ni
sube nada. Uso:
  python3 scripts/map-pack-preflight.py --input area.geojsonseq \
    --bbox=W,S,E,N --center LAT,LON --out DIR
"""

from __future__ import annotations

import argparse
import collections
import importlib.util
import io
import json
import os
import sqlite3
import subprocess
import sys

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
BUILDER = os.path.join(HERE, "build-map-pack.py")


def load_builder():
    spec = importlib.util.spec_from_file_location("build_map_pack", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def raw_tag_stats(path: str) -> dict:
    """Valores en bruto de las claves que dan puntos de ayuda o zonas."""
    keys = ("amenity", "shop", "emergency", "shelter_type", "leisure", "landuse")
    stats = {k: collections.Counter() for k in keys}
    shelter_types = collections.Counter()
    shelter_with_bus = 0
    with open(path, "r", encoding="utf-8") as fh:
        for raw in fh:
            raw = raw.strip().lstrip("\x1e").strip()
            if not raw:
                continue
            tags = (json.loads(raw).get("properties") or {})
            for k in keys:
                v = tags.get(k)
                if v:
                    stats[k][str(v)] += 1
            if tags.get("amenity") == "shelter":
                shelter_types[str(tags.get("shelter_type") or "(sin tipo)")] += 1
                if tags.get("highway") == "bus_stop" or tags.get("public_transport"):
                    shelter_with_bus += 1
    return {
        "tags": {k: dict(c.most_common(40)) for k, c in stats.items()},
        "shelter_types": dict(shelter_types.most_common()),
        "shelters_at_bus_stops": shelter_with_bus,
    }


def junta_valores_negativos(argv: list[str]) -> list[str]:
    """Reescribe «--bbox -33,…» y «--center -33.4,…» a la forma con «=».

    argparse toma un valor que empieza por «-» como otra opción, y toda
    latitud sur y toda longitud oeste empiezan por «-»: el flujo de
    packs pasa --center como argumento separado, así que un pack del
    hemisferio sur moría en esta revisión con «expected one argument»,
    igual que le pasó al --bbox de Tucson en el constructor (run
    49841679255). El constructor trae este mismo truco para su --bbox
    (build-map-pack.py); allí la reescritura vive dentro de su main y
    no se puede importar sin arrastrarlo, así que aquí va la misma
    forma, generalizada a --center, que es la opción que el flujo
    separa. M-101.
    """
    fixed: list[str] = []
    i = 0
    while i < len(argv):
        if argv[i] in ("--bbox", "--center") and i + 1 < len(argv):
            fixed.append(f"{argv[i]}={argv[i + 1]}")
            i += 2
            continue
        fixed.append(argv[i])
        i += 1
    return fixed


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--bbox", required=True)
    ap.add_argument("--center", required=True, help="LAT,LON del centro de la muestra")
    ap.add_argument("--out", required=True)
    ap.add_argument("--window", type=float, default=0.03, help="lado de la ventana de muestra, en grados")
    args = ap.parse_args(junta_valores_negativos(sys.argv[1:]))
    os.makedirs(args.out, exist_ok=True)
    mod = load_builder()
    bbox = tuple(float(x) for x in args.bbox.split(","))
    lat, lon = (float(x) for x in args.center.split(","))

    feats = mod.load_features(args.input, bbox)
    report: dict = {"builder": mod.BUILDER_VERSION, "bbox": bbox, "features": len(feats)}
    report["layers"] = dict(collections.Counter(f.layer for f in feats).most_common())
    report["landuse"] = dict(collections.Counter(f.kind for f in feats if f.layer == "landuse").most_common())
    pois = mod.poi_rows(feats, bbox)
    report["pois_total"] = len(pois)
    report["pois"] = dict(collections.Counter(p[0] for p in pois).most_common())
    report["pois_sin_nombre"] = dict(collections.Counter(p[0] for p in pois if not p[1]).most_common())
    report["raw"] = raw_tag_stats(args.input)

    names = collections.Counter(f.name for f in feats if f.layer == "place" and f.name)
    report["lugares_repetidos_en_datos"] = {n: c for n, c in names.most_common(30) if c > 1}
    report["lugares_z14"] = len(mod.place_labels(feats, 14, mod.DEFAULT_FONT, mod.LabelSpace()))
    shields = collections.Counter()
    for z in (12, 13, 14):
        for lbl in mod.shield_labels(feats, z, mod.DEFAULT_FONT, mod.LabelSpace()):
            shields[lbl[0]] += 1
    report["escudos"] = dict(shields.most_common(60))
    report["refs_en_bruto"] = dict(collections.Counter(
        (f.extra or {}).get("ref") for f in feats if f.layer == "road" and (f.extra or {}).get("ref")).most_common(40))

    graph = mod.build_graph(mod.load_ways(args.input, bbox))
    import struct
    e = struct.unpack(f"<{len(graph['e']) // 4}i", graph["e"])
    ne = len(e) // 6
    flags = [e[6 * i + 5] & 0xFF for i in range(ne)]
    unnamed = sum(1 for i in range(ne) if e[6 * i + 2] < 0)
    report["red"] = {
        "cruces": graph["_vertices"],
        "tramos": ne,
        "nombres": len(json.loads(graph["names"].decode("utf-8"))),
        "sin_nombre_%": round(100 * unnamed / max(1, ne), 1),
        "a_pie": sum(1 for f in flags if f & 1),
        "coche": sum(1 for f in flags if f & 6),
        "sentido_unico": sum(1 for f in flags if (f & 6) in (2, 4)),
        "bytes": sum(len(graph[k]) for k in ("v", "e", "el", "g", "names")),
    }

    # Pack de muestra con el constructor de verdad, en una ventana pequeña.
    h = args.window / 2
    sb = (max(bbox[0], lon - h), max(bbox[1], lat - h), min(bbox[2], lon + h), min(bbox[3], lat + h))
    sample = os.path.join(args.out, "sample.mbtiles")
    subprocess.run([sys.executable, BUILDER, "--input", args.input, "--output", sample,
                    f"--bbox={sb[0]},{sb[1]},{sb[2]},{sb[3]}", "--minzoom", "12", "--maxzoom", "16",
                    "--name", "Muestra", "--quiet"], check=True, stdout=subprocess.DEVNULL)
    db = sqlite3.connect(sample)
    for z in (12, 14, 16):
        rows = db.execute("SELECT tile_column, tile_row, tile_data FROM tiles WHERE zoom_level = ?", (z,)).fetchall()
        if not rows:
            continue
        ys = [(2 ** z - 1 - r[1]) for r in rows]
        xs = [r[0] for r in rows]
        # Como mucho 4 x 4 teselas alrededor del centro.
        cx, cy = (min(xs) + max(xs)) // 2, (min(ys) + max(ys)) // 2
        keep = [(c, y, d) for (c, r, d), y in zip(rows, ys) if abs(c - cx) <= 1 and abs(y - cy) <= 1]
        x0, y0 = min(k[0] for k in keep), min(k[1] for k in keep)
        w = (max(k[0] for k in keep) - x0 + 1) * 512
        hh = (max(k[1] for k in keep) - y0 + 1) * 512
        img = Image.new("RGB", (w, hh), (255, 255, 255))
        for c, y, d in keep:
            img.paste(Image.open(io.BytesIO(d)).convert("RGB"), ((c - x0) * 512, (y - y0) * 512))
        img.save(os.path.join(args.out, f"sample-z{z}.png"))
    db.close()
    report["muestra_bbox"] = sb

    with open(os.path.join(args.out, "report.json"), "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
    print(json.dumps({k: report[k] for k in ("builder", "features", "pois_total", "pois", "escudos", "red")},
                     ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
