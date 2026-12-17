#!/usr/bin/env python3
"""build-poi-legend.py: dibuja los símbolos de la leyenda del mapa.

Mapas sin red, constructor 3 (pasada del dueño en la Tab A9+: «dónde
están las leyendas»). La leyenda de la app enseña cada clase de punto de
ayuda con el MISMO dibujo que el constructor pone en las teselas: este
script importa scripts/build-map-pack.py y usa su draw_glyph y sus colores,
y escribe un PNG por clase en assets/maps/legend/:
  * poi-<clase>.png: el símbolo del constructor 3;
  * poi-v2-<clase>.png: el de los packs del constructor 2 (solo color y
    cruz), para que la leyenda de un pack viejo diga la verdad.

Reproducible con Pillow 13.0.0; check-map-pack-builder.py lo vuelve a
dibujar y exige los mismos píxeles (los bytes del PNG dependen de zlib). Uso: python3 scripts/build-poi-legend.py
[--out DIR]
"""

from __future__ import annotations

import argparse
import importlib.util
import io
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUILDER = os.path.join(ROOT, "scripts", "build-map-pack.py")
OUT = os.path.join(ROOT, "assets", "maps", "legend")
SIZE = 96          # px del PNG (24 dp a 4x)
R = 38             # medio lado del cuadrado

# Constructor 2 (el primer Tucson publicado): (clase, color, ¿cruz?).
POIS_V2 = [
    ("hospital", (200, 40, 40), True),
    ("clinic", (200, 40, 40), True),
    ("pharmacy", (40, 150, 70), True),
    ("police", (60, 60, 70), False),
    ("fire_station", (220, 90, 30), False),
    ("defibrillator", (0, 140, 110), False),
    ("drinking_water", (0, 100, 100), False),
]


def load_builder():
    spec = importlib.util.spec_from_file_location("build_map_pack", BUILDER)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = mod
    spec.loader.exec_module(mod)
    return mod


def symbol(mod, color, glyph: str | None) -> bytes:
    img = Image.new("RGBA", (SIZE, SIZE), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    c = SIZE / 2
    d.rounded_rectangle((c - R, c - R, c + R, c + R), radius=round(R * 0.3), fill=color + (255,),
                        outline=mod.HALO + (255,), width=5)
    if glyph:
        mod.draw_glyph(d, glyph, c, c, R)
    bio = io.BytesIO()
    img.save(bio, format="PNG", optimize=False, compress_level=9)
    return bio.getvalue()


def render() -> dict:
    mod = load_builder()
    out: dict = {}
    for _key, (cls, color, glyph) in mod.POIS.items():
        out[f"poi-{cls}.png"] = symbol(mod, color, glyph)
    for cls, color, cross in POIS_V2:
        out[f"poi-v2-{cls}.png"] = symbol(mod, color, "cross" if cross else None)
    return out


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=OUT)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    for name, data in sorted(render().items()):
        with open(os.path.join(args.out, name), "wb") as fh:
            fh.write(data)
    print(f"build-poi-legend: {len(render())} símbolos en {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
