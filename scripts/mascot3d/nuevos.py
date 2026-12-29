# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Lo nuevo del guardarropa (diciembre de 2026): tres sombreros y seis cosas para la mano.
Con las mismas herramientas y materiales que mundo.py, para que se vean de la misma familia.
Se apuntan solos en las listas de mundo.py al importar este módulo.
"""
import math

from mathutils import Vector

import modelo as M
import premium as P
import ropa as R
import mundo as W

PI = math.pi


# ---------- sombreros ----------


def boina(color="#b8504a"):
    """Boina de fieltro, caída hacia un lado. Deja ver las cejas y el brote."""
    m = R.tela("boina", color, bump=0.12, scale=11)
    per = [(0.0, 2.600), (0.42, 2.590), (0.80, 2.535), (1.00, 2.440), (1.035, 2.375), (0.955, 2.310), (0.800, 2.265), (0.735, 2.230), (0.700, 2.215), (0.0, 2.250)]
    parts = [W.torno("boina", per, m), W.cinta(R.tela("boina-r", P.shade(color, 0.82), bump=0.2), 0.735, 2.225, 0.705, 2.255, 0.016)]
    rabito = P.yarn([Vector((0.02, 0.10, z)) for z in (2.585, 2.625, 2.655)], 0.026, m, plies=1, seg=12, step=0.01, taper=0.4)
    return W.ladea([*parts, rabito], -9, 13), [(color, 0.020)]


def chistera(color="#3b3f4a", banda="#c7953f"):
    """Sombrero de copa pequeño, que no tapa el brote."""
    m, b = R.tela("chistera", color, bump=0.08, scale=12), R.tela("chistera-b", banda, bump=0.10)
    per = [(0.0, 2.600), (0.40, 2.600), (0.43, 2.585), (0.43, 2.300), (0.46, 2.285), (0.86, 2.270), (0.90, 2.255), (0.86, 2.240), (0.46, 2.245), (0.0, 2.250)]
    parts = [W.torno("chistera", per, m), W.cinta(b, 0.432, 2.300, 0.432, 2.385, 0.018)]
    return W.ladea(parts, -8, -9, pivote=(0, 0.10, 2.25)), []


def corona(petalo="#f3b8c6", otro="#f6e4a0", hoja="#7f9a5a"):
    """Corona de flores alrededor de la cabeza: la copa queda al aire y el brote, en su sitio."""
    pet = [R.tela("corona-p1", petalo, bump=0.05), R.tela("corona-p2", otro, bump=0.05), R.tela("corona-p3", "#fbf6ec", bump=0.05)]
    centro, verde = R.tela("corona-c", "#e2a43c", bump=0.3, scale=24), R.tela("corona-h", hoja, bump=0.05)
    parts = []
    n = 9
    for i in range(n):
        a = 2 * PI * i / n + 0.15
        r, z = 0.66, 2.275
        c = Vector((r * math.cos(a), r * math.sin(a), z))
        normal = Vector((math.cos(a), math.sin(a), 0.55)).normalized()
        mat = pet[i % 3]
        for k in range(5):
            b = 2 * PI * k / 5 + i
            # Los pétalos, en el plano que mira hacia fuera de la cabeza.
            u = normal.cross(Vector((0, 0, 1))).normalized()
            v = normal.cross(u).normalized()
            p = c + (u * math.cos(b) + v * math.sin(b)) * 0.080 + normal * 0.01
            parts.append(M.blob(f"corona-p{i}-{k}", p, (0.066, 0.066, 0.022), mat, wob=0.02, rot=normal.to_track_quat("Z", "Y").to_euler()))
        parts.append(M.blob(f"corona-c{i}", c + normal * 0.03, (0.040, 0.040, 0.026), centro, wob=0, rot=normal.to_track_quat("Z", "Y").to_euler()))
        h = Vector((r * math.cos(a + PI / n), r * math.sin(a + PI / n), z - 0.02))
        parts.append(M.blob(f"corona-h{i}", h, (0.075, 0.030, 0.014), verde, wob=0.01, rot=(0.4, 0, a + PI / 2)))
    return W.ladea(parts, -10, 4, pivote=(0, 0.10, 2.25)), []


# ---------- para la mano ----------


def girasol():
    tallo, petalo = R.tela("tallo", "#5f8a4a", bump=0.06), R.tela("girasol", "#f0b437", bump=0.06)
    centro = R.tela("semillas", "#6b4226", bump=0.45, scale=30)
    parts = [P.yarn([Vector((0, 0, z)) for z in (-0.13, 0.10, 0.32, 0.52)], 0.024, tallo, plies=1, seg=14, step=0.02)]
    c = Vector((0, -0.03, 0.62))
    parts.append(M.blob("girasol-c", c, (0.105, 0.045, 0.105), centro, wob=0.01))
    for i in range(16):
        a = 2 * PI * i / 16
        p = c + Vector((0.165 * math.cos(a), 0.012, 0.165 * math.sin(a)))
        parts.append(M.blob(f"girasol-p{i}", p, (0.080, 0.018, 0.036), petalo, wob=0.02, rot=(0, -a, 0)))
    parts.append(M.blob("girasol-h", (0.085, 0, 0.26), (0.105, 0.014, 0.045), tallo, wob=0.02, rot=(0, math.radians(-35), 0)))
    return parts


def helado():
    galleta = R.tela("galleta", "#d49a55", bump=0.40, scale=22)
    parts = [W.cilindro("cono", galleta, [(0.112, 0.200), (0.122, 0.190), (0.100, 0.100), (0.058, -0.040), (0.014, -0.165), (0.0, -0.172)])]
    parts.append(M.blob("bola-fresa", (0, 0, 0.270), (0.132, 0.126, 0.112), R.tela("fresa", "#f2a7b8", bump=0.18), wob=0.04))
    parts.append(M.blob("bola-menta", (0.005, 0.0, 0.395), (0.106, 0.104, 0.095), R.tela("menta", "#9fd8c0", bump=0.18), wob=0.04, seed=2.0))
    parts.append(M.blob("cereza", (0.025, -0.03, 0.495), (0.040, 0.040, 0.040), M.flat("cereza", "#c8343a", rough=0.2), wob=0))
    return parts


def cantimplora():
    m, tapa = R.hule("botella", "#3f8f9a", rough=0.32, coat=0.4), M.flat("tapa", "#2d3640", rough=0.45)
    parts = [
        W.cilindro("botella", m, [(0.060, 0.300), (0.100, 0.282), (0.116, 0.240), (0.118, 0.0), (0.115, -0.160), (0.100, -0.186), (0.0, -0.192)]),
        W.cilindro("tapa", tapa, [(0.0, 0.372), (0.060, 0.372), (0.069, 0.356), (0.069, 0.302), (0.060, 0.296)]),
        W.cilindro("banda", R.tela("banda-b", "#e9dcc3"), [(0.121, 0.080), (0.125, 0.075), (0.125, -0.030), (0.121, -0.035)]),
    ]
    return parts


def radio():
    m, rej, crema = R.hule("radio", "#d9743f", rough=0.40), M.flat("rejilla", "#3a3330", rough=0.6), M.flat("dial", "#f3e7cf", rough=0.4)
    parts = [W.caja("radio", m, 0.36, 0.14, 0.23, c=(0, 0, 0.15), r=0.045)]
    parts.append(M.blob("rejilla", (-0.075, -0.068, 0.15), (0.078, 0.014, 0.078), rej, wob=0))
    parts.append(M.blob("dial", (0.095, -0.068, 0.18), (0.042, 0.014, 0.042), crema, wob=0))
    parts.append(M.blob("boton", (0.095, -0.066, 0.09), (0.020, 0.012, 0.020), rej, wob=0))
    parts.append(P.yarn([Vector((0.13, 0, z)) for z in (0.26, 0.42, 0.58)], 0.009, W.metal("antena", "#b9bcc0"), plies=1, seg=10, step=0.02))
    return parts


def pelota():
    """Una pelota de tela con dos franjas, sujeta delante de la mano."""
    blanco, rojo, azul = R.tela("pelota", "#f6efe2", bump=0.10), R.tela("pelota-r", "#cf5540", bump=0.10), R.tela("pelota-a", "#4f7fa6", bump=0.10)
    c = (0, 0, 0.0)
    parts = [M.blob("pelota", c, (0.165, 0.165, 0.165), blanco, wob=0)]
    # Las franjas, de lado: se ven como bandas curvas, no como un aro.
    parts.append(M.torus("pelota-r", c, 0.163, 0.028, rojo, rot=(0.35, 0.95, 0.0)))
    parts.append(M.torus("pelota-a", c, 0.163, 0.028, azul, rot=(0.35, -0.95, 0.0)))
    return parts


def paraguas():
    """Paraguas cerrado, cogido por el puño y apoyado como un bastón: no sube hasta el sombrero."""
    tela_, madera = R.hule("paraguas", "#c9474a", rough=0.40), R.tela("mango-p", "#7a4d31", rough=0.5)
    parts = [W.cilindro("tela-p", tela_, [(0.0, -0.620), (0.024, -0.600), (0.090, -0.480), (0.118, -0.300), (0.104, -0.140), (0.036, -0.050), (0.0, -0.040)])]
    parts.append(P.yarn([Vector((0, 0, z)) for z in (-0.60, -0.66, -0.72)], 0.012, W.metal("punta", "#b9bcc0"), plies=1, seg=10, step=0.02))
    parts.append(P.yarn([Vector(p) for p in ((0, 0, -0.06), (0, 0, 0.10), (-0.03, 0, 0.19), (-0.09, 0, 0.20), (-0.115, 0, 0.14))], 0.026, madera, plies=1, seg=14, step=0.015))
    return parts


SOMBREROS = {"boina": boina, "chistera": chistera, "corona": corona}
COPAS = {"boina": (0.10, 0.08, 2.56), "chistera": (-0.02, 0.06, 2.57), "corona": W.COPA["ninguno"]}
EN_MANO = {
    "girasol": (girasol, dict(sube=0.02, delante=0.12, k=1.2)),
    "helado": (helado, dict(sube=0.08, delante=0.15, k=1.6)),
    "cantimplora": (cantimplora, dict(sube=0.06, delante=0.15, fuera=0.03, k=1.45)),
    "radio": (radio, dict(sube=0.04, delante=0.20, fuera=0.02, k=1.55)),
    "pelota": (pelota, dict(sube=-0.02, delante=0.24, fuera=0.02, k=1.55)),
    "paraguas": (paraguas, dict(sube=0.0, delante=0.12, fuera=0.04, k=1.1, giro=4)),
}

W.SOMBRERO.update(SOMBREROS)
W.COPA.update(COPAS)
W.UNA.update(EN_MANO)
