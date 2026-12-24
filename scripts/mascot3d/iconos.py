# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Los iconos adaptable y monocromo de Android con el NIDO de fábrica, entero
dentro de la zona segura (un círculo de 66 dp en un lienzo de 108 dp).

Uso: python iconos.py <nido de fábrica a 720 px> <primer plano.png> <monocromo.png> <vista previa.png> [icono.png]

Con el quinto argumento escribe también el icono cuadrado de siempre (Android 7
y las pantallas Acerca de y del menú): NIDO sobre verde pino, con un radio de
0,36 del lado, que cabe entero aunque se le redondeen las esquinas.

El NIDO de fábrica se compone con las piezas de assets/mascot en la cuadrícula
de 720 (layers.generated.ts), en el orden de layersOf(OFFICIAL_LOOK).
"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw
src, out_fg, out_mono, prev = sys.argv[1:5]
nido = Image.open(src).convert("RGBA")
nido = nido.crop(nido.getbbox())
a = np.array(nido)[..., 3]
ys, xs = np.nonzero(a > 8)
cx, cy = nido.width / 2, nido.height / 2
far = math.sqrt(((xs - cx) ** 2 + (ys - cy) ** 2).max())

def place(size, radius):
    k = radius / far
    im = nido.resize((round(nido.width * k), round(nido.height * k)), Image.LANCZOS)
    c = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    c.paste(im, ((size - im.width) // 2, (size - im.height) // 2), im)
    return c

# Zona segura del icono adaptable: un círculo de 66 dp en un lienzo de 108 dp (radio 0,3056 del lado). Margen: 0,29.
fg = place(1024, 1024 * 0.29); fg.save(out_fg)
mono = place(432, 432 * 0.29)
m = np.array(mono); white = np.zeros_like(m); white[..., :3] = 255; white[..., 3] = np.where(m[..., 3] > 127, 255, 0)
Image.fromarray(white, "RGBA").save(out_mono)
# Vista previa: con máscara redonda y de «squircle», sobre los fondos candidatos, y el monocromo.
tiles = []
for bg in ["#0A0E0A", "#1E5B45", "#DCEBE3"]:
    for shape in ["circle", "square"]:
        t = Image.new("RGBA", (1024, 1024), bg); t.alpha_composite(fg)
        # El lanzador recorta el lienzo de 108 dp a 72 dp visibles (66,7 %).
        v = t.crop((171, 171, 853, 853)).resize((256, 256), Image.LANCZOS)
        mask = Image.new("L", (256, 256), 0); d = ImageDraw.Draw(mask)
        (d.ellipse if shape == "circle" else d.rounded_rectangle)((0, 0, 255, 255), **({} if shape == "circle" else {"radius": 60}), fill=255)
        o = Image.new("RGBA", (256, 256), (200, 200, 200, 255)); o.paste(v, (0, 0), mask); tiles.append(o)
mo = Image.new("RGBA", (432, 432), "#1E5B45"); mo.alpha_composite(Image.fromarray(white, "RGBA")); tiles.append(mo.crop((72, 72, 360, 360)).resize((256, 256)))
sheet = Image.new("RGBA", (256 * 4, 512), (230, 230, 230, 255))
for i, t in enumerate(tiles): sheet.paste(t, ((i % 4) * 256, (i // 4) * 256))
sheet.convert("RGB").save(prev)
print("lejos:", far, "fg bbox:", fg.getbbox(), "mono bbox:", Image.fromarray(white).getbbox())

if len(sys.argv) > 5:
    sq = Image.new("RGBA", (1024, 1024), "#1E5B45")
    sq.alpha_composite(place(1024, 1024 * 0.36))
    sq.convert("RGB").save(sys.argv[5])
