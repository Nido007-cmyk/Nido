# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Los escenarios de NIDO: el suelo que pisa y lo que hay alrededor, sin NIDO.

Se pintan con la misma cámara y la misma luz que las piezas, en un encuadre de
1440 × 1080 que contiene el de 720 de NIDO: su punto (x, y) es aquí
(x + 360, y + 180). Así el suelo cae siempre bajo los pies, a cualquier tamaño.
El cielo sale transparente: lo pone la app con el color de cada escenario.

Uso: python escenas.py salida/ [--solo prado,playa] [--muestras 48] [--escala 2] [--figura]

Con --escala 2 se pinta al doble (2880 × 2160), como las piezas a 1440; con --figura, con su misma luz.
"""
import math
import os
import random

import bpy
from mathutils import Vector

import modelo as M
import premium as P
import ropa as R
import capas as C
import mundo as W

PI = math.pi
OUT = str(M.OUT)
SOLO = [p for p in M.opt("--solo", "").split(",") if p]
ESCALA = float(M.opt("--escala", "1"))
if "--figura" in __import__("sys").argv:
    import figura  # noqa: F401  (la misma luz que las piezas de figura)


def loma(color, radio=3.2, alto=0.06, caida=0.55, z0=0.0, y0=0.9, name="loma", bump=0.10):
    """Una isla de fieltro bajo los pies: alta en el centro, cae hacia los bordes."""
    per = [(0.0, z0 + alto)]
    for i in range(1, 25):
        r = radio * i / 24
        per.append((r, z0 + alto - caida * (r / radio) ** 2.6))
    per.append((radio * 0.985, z0 + alto - caida - 0.10))
    per.append((0.0, z0 + alto - caida - 0.12))
    ob = W.torno(name, per, R.tela(name, color, bump=bump, scale=9), n=200, pasos=4)
    ob.location = (0, y0, 0)
    return ob


def flor(c, color, r=0.055, tallo="#6f8f4f"):
    c = Vector(c)
    parts = [P.yarn([c + Vector((0, 0, -0.22)), c + Vector((0.01, 0, -0.10)), c], 0.010, R.tela("tallo-e", tallo), plies=1, seg=8, step=0.03)]
    m = R.tela(f"flor-{color}", color, bump=0.05)
    for k in range(5):
        a = 2 * PI * k / 5
        parts.append(M.blob("petalo", c + Vector((r * math.cos(a), -0.01, r * math.sin(a))), (r * 0.85, r * 0.35, r * 0.6), m, wob=0.01, rot=(0, -a, 0)))
    parts.append(M.blob("centro", c + Vector((0, -0.02, 0)), (r * 0.5, r * 0.4, r * 0.5), R.tela("centro-e", "#e2a43c"), wob=0))
    return parts


def seta(c, s=1.0, color="#cf5540", brillo=None):
    c = Vector(c)
    pie = W.cilindro("pie", R.tela("pie", "#f3ead9"), [(0.0, 0.26 * s), (0.07 * s, 0.25 * s), (0.08 * s, 0.05 * s), (0.10 * s, 0.0), (0.0, 0.0)])
    pie.location = c
    sombrero = M.blob("seta", c + Vector((0, 0, 0.26 * s)), (0.22 * s, 0.22 * s, 0.13 * s), M.glow("seta-luz", color, brillo) if brillo else R.tela("seta-s", color, bump=0.08), wob=0.02)
    parts = [pie, sombrero]
    if not brillo:
        for k in range(5):
            a = 2 * PI * k / 5 + 0.4
            parts.append(M.blob("lunar", c + Vector((0.13 * s * math.cos(a), 0.13 * s * math.sin(a) - 0.02, 0.33 * s)), (0.032 * s, 0.032 * s, 0.018 * s), R.tela("lunar", "#fbf6ec"), wob=0))
    return parts


def pino(c, s=1.0, color="#3f6e5a", nieve=False):
    c = Vector(c)
    parts = [W.cilindro("tronco", R.tela("tronco", "#7a4d31"), [(0.0, 0.30 * s), (0.08 * s, 0.30 * s), (0.09 * s, 0.0), (0.0, 0.0)])]
    parts[0].location = c
    for i, (r, z) in enumerate(((0.62, 0.25), (0.48, 0.62), (0.32, 0.95))):
        cono = W.cilindro(f"copa{i}", R.tela(f"pino{i}", color, bump=0.12), [(0.0, (z + 0.55) * s), (0.04 * s, (z + 0.52) * s), (r * s, z * s), (r * 0.8 * s, (z - 0.04) * s), (0.0, (z - 0.02) * s)])
        cono.location = c
        parts.append(cono)
        if nieve:
            capa = W.cilindro(f"nieve{i}", R.tela("nieve-p", "#f7f7f4", bump=0.2), [(0.0, (z + 0.56) * s), (0.05 * s, (z + 0.53) * s), (r * 0.55 * s, (z + 0.27) * s), (r * 0.5 * s, (z + 0.24) * s), (0.0, (z + 0.3) * s)])
            capa.location = c
            parts.append(capa)
    return parts


def matas(color, n, radio, seed, y=0.9, z=0.0, alto=0.12):
    """Matitas de hierba de hilo, sueltas por la loma (lejos de los pies)."""
    rnd = random.Random(seed)
    m = R.tela("hierba", color, bump=0.1)
    parts = []
    for _ in range(n):
        a = rnd.uniform(0, 2 * PI)
        r = rnd.uniform(1.25, radio)
        x, yy = r * math.cos(a), y + r * math.sin(a) * 0.9
        base = Vector((x, yy, z - 0.55 * (r / 3.2) ** 2.6 + 0.04))
        for k in range(3):
            t = rnd.uniform(-0.5, 0.5)
            parts.append(P.yarn([base, base + Vector((t * 0.05, 0, alto * 0.6)), base + Vector((t * 0.12, 0, alto))], 0.012, m, plies=1, seg=8, step=0.03, taper=0.6))
    return parts


def prado():
    parts = [loma("#8fae6b")]
    parts += matas("#6f9a55", 26, 3.0, 1)
    for c, col in (((-1.55, 0.2, 0.22), "#f3b8c6"), ((-1.85, 1.3, 0.12), "#fbf6ec"), ((1.70, 0.5, 0.18), "#f6e4a0"), ((1.35, -0.2, 0.25), "#fbf6ec"), ((2.2, 1.6, 0.05), "#f3b8c6"), ((-2.4, 2.0, 0.0), "#f6e4a0")):
        parts += flor(c, col)
    parts += seta((-1.45, 1.1, 0.0), 0.9) + seta((-1.85, 1.6, -0.05), 0.55)
    for x, y, r, col in ((-3.0, 6.0, 2.6, "#a9c28b"), (2.6, 6.8, 3.0, "#9db981"), (0.2, 9.5, 4.2, "#b8cfa0")):
        parts.append(M.blob("colina", (x, y, -0.8), (r, r * 0.6, r * 0.75), R.tela("colina", col, bump=0.06), wob=0.05))
    return parts, "#dfeee0"


def playa():
    parts = [loma("#e8d3a6", bump=0.18)]
    mar = M.blob("mar", (0, 7.5, -1.1), (9.0, 3.6, 1.5), R.tela("mar", "#7fb9c9", bump=0.06), wob=0.01)
    espuma = W.cinta(R.tela("espuma", "#f4f7f5"), 3.55, -0.02, 3.65, 0.02, 0.03)
    espuma.location = (0, 0.9, -0.62)
    parts += [mar, espuma]
    for c, rr in (((1.6, 0.1, 0.20), 0.10), ((-1.9, 0.9, 0.08), 0.08)):
        parts.append(M.blob("concha", c, (rr, rr * 0.6, rr * 0.7), R.tela("concha", "#f1c7b4", bump=0.3, scale=30), wob=0.02))
    st = C.star(Vector((-1.45, 0.0, 0.18)), 0.16, R.tela("estrella-mar", "#e0862f", bump=0.3, scale=26), normal=(0, -0.6, 1), depth=0.05, spin=0.3)
    parts.append(st)
    cubo = W.cilindro("cubo", R.hule("cubo", "#4f7fa6"), [(0.0, 0.36), (0.20, 0.36), (0.20, 0.33), (0.15, 0.0), (0.0, 0.0)])
    cubo.location = (1.95, 1.2, -0.08)
    parts.append(cubo)
    return parts, "#e2f1f4"


def nieve():
    parts = [loma("#f4f4f1", bump=0.22)]
    for c, s in (((-2.1, 2.2, -0.25), 1.6), ((2.3, 2.6, -0.3), 1.9), ((-3.4, 4.6, -0.6), 2.2), ((3.6, 5.2, -0.7), 2.4)):
        parts += pino(c, s, nieve=True)
    for c, r in (((-1.5, 0.3, 0.12), 0.20), ((1.6, 0.6, 0.10), 0.26), ((1.25, -0.1, 0.20), 0.12)):
        parts.append(M.blob("bola-nieve", c, (r, r, r * 0.85), R.tela("nieve-b", "#fbfbf9", bump=0.3), wob=0.03))
    return parts, "#e6edf5"


def noche():
    parts = [loma("#3f5e50")]
    parts += matas("#3e5a4a", 22, 3.0, 4)
    parts += seta((-1.5, 0.8, 0.05), 0.85, "#7fe3c8", 3.0) + seta((1.65, 1.1, 0.0), 0.65, "#b99bff", 3.0) + seta((-1.95, 1.7, -0.05), 0.5, "#ffd27a", 3.0)
    luna = M.blob("luna", (3.4, 9.0, 4.5), (0.42, 0.15, 0.42), M.glow("luna", "#fff3cf", 2.2), wob=0)
    parts.append(luna)
    rnd = random.Random(7)
    for _ in range(26):
        x, z = rnd.uniform(-6.5, 6.5), rnd.uniform(3.2, 6.6)
        if abs(x) < 1.7 and z < 4.8:
            continue
        parts.append(M.blob("estrella", (x, 9.5, z), (0.045, 0.02, 0.045), M.glow("estrella", "#fff6d8", 2.0), wob=0))
    return parts, "#2f3d55"


ESCENAS = {"prado": prado, "playa": playa, "nieve": nieve, "noche": noche}


def main():
    os.makedirs(OUT, exist_ok=True)
    sc = R.estudio()
    sc.render.resolution_x, sc.render.resolution_y = round(1440 * ESCALA), round(1080 * ESCALA)
    sc.camera.data.sensor_width = 72
    for name, hacer in ESCENAS.items():
        if SOLO and name not in SOLO:
            continue
        antes = set(bpy.data.objects)
        parts, cielo = hacer()
        sc.render.filepath = f"{OUT}/scene-{name}.png"
        bpy.ops.render.render(write_still=True)
        with open(f"{OUT}/scene-{name}.txt", "w") as f:
            f.write(cielo)
        print("escena", name, flush=True)
        for ob in set(bpy.data.objects) - antes:
            bpy.data.objects.remove(ob, do_unlink=True)


if __name__ == "__main__":
    main()
