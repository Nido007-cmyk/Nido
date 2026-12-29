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
# Los tres asientan en la cabeza como los demás (el explorador apoya el ala hacia z 2.0): la cabeza
# entra en la copa, y ninguno queda posado encima. La copa de cada uno, para el brote, sale de su forma.


def _copa(punto, grados, giro, pivote=(0, 0.10, 2.0)):
    """Dónde queda un punto del sombrero después de ladearlo, igual que hace W.ladea."""
    from mathutils import Matrix
    pv = Vector(pivote)
    T = Matrix.Translation(pv) @ Matrix.Rotation(math.radians(giro), 4, "Y") @ Matrix.Rotation(math.radians(grados), 4, "X") @ Matrix.Translation(-pv)
    return tuple(round(c, 3) for c in (T @ Vector(punto)))


BOINA_LADO = (-17, 9)


def boina(color="#b8504a"):
    """Boina de fieltro calada en la cabeza y caída hacia un lado. Deja ver las cejas."""
    m = R.tela("boina", color, bump=0.12, scale=11)
    per = [(0.0, 2.600), (0.50, 2.595), (0.88, 2.530), (1.10, 2.400), (1.150, 2.300), (1.085, 2.200), (0.965, 2.120), (0.920, 2.080), (0.905, 2.040), (0.0, 2.100)]
    parts = [W.torno("boina", per, m), W.cinta(R.tela("boina-r", P.shade(color, 0.82), bump=0.2), 0.903, 2.035, 0.912, 2.088, 0.016)]
    rabito = P.yarn([Vector((0.02, 0.10, z)) for z in (2.590, 2.630, 2.660)], 0.026, m, plies=1, seg=12, step=0.01, taper=0.4)
    return W.ladea([*parts, rabito], *BOINA_LADO), [(color, 0.020)]


CHISTERA_LADO = (-10, -7)


def chistera(color="#3b3f4a", banda="#c7953f"):
    """Sombrero de copa bajito encajado en la cabeza; el brote asoma por arriba sin subir más que con el gorro de cocinero
    (más alto, NIDO se saldría del recuadro al saltar y del NIDO pequeño)."""
    m, b = R.tela("chistera", color, bump=0.08, scale=12), R.tela("chistera-b", banda, bump=0.10)
    per = [(0.0, 2.620), (0.80, 2.620), (0.862, 2.610), (0.875, 2.585), (0.860, 2.380), (0.848, 2.120), (0.862, 2.078), (1.10, 2.062), (1.235, 2.078), (1.262, 2.058), (1.222, 2.036), (1.05, 2.030), (0.86, 2.040), (0.0, 2.100)]
    parts = [W.torno("chistera", per, m), W.cinta(b, 0.855, 2.095, 0.852, 2.205, 0.018)]
    return W.ladea(parts, *CHISTERA_LADO), []


CORONA_LADO = (0, 0)
# La corona va por encima de la frente: por delante sube hasta lo alto de la cabeza (las cejas, al levantarse,
# quedan libres) y por detrás baja. Cada flor queda en la superficie de la cabeza: ni flota ni se hunde.
CORONA_ALTO, CORONA_SUBE = 2.115, 0.20


def _en_cabeza(a, encima=0.030):
    """El punto del aro a ese ángulo (delante es -y) y hacia dónde mira la cabeza ahí."""
    z = CORONA_ALTO
    for _ in range(30):  # el aro corta la cabeza por un plano inclinado: delante, más alto
        r = M.body_radius(z)
        z = CORONA_ALTO - CORONA_SUBE * r * math.sin(a)
    r = M.body_radius(z)
    pend = (M.body_radius(z + 0.01) - M.body_radius(z - 0.01)) / 0.02
    n = Vector((math.cos(a), math.sin(a), -0.6 * pend)).normalized()
    return Vector(((r + encima) * math.cos(a), (r + encima) * math.sin(a), z)), n


def corona(petalo="#f3b8c6", otro="#f6e4a0", hoja="#7f9a5a"):
    """Corona de flores ceñida a la cabeza, por encima de la frente y de las cejas."""
    pet = [R.tela("corona-p1", petalo, bump=0.05), R.tela("corona-p2", otro, bump=0.05), R.tela("corona-p3", "#fbf6ec", bump=0.05)]
    centro, verde = R.tela("corona-c", "#e2a43c", bump=0.3, scale=24), R.tela("corona-h", hoja, bump=0.05)
    n = 10
    # Un aro de rama apoyado en la cabeza: las flores van cosidas a él, no sueltas.
    aro = [_en_cabeza(2 * PI * k / 72, 0.012)[0] for k in range(73)]
    parts = [P.yarn(aro, 0.020, verde, plies=2, seg=12, step=0.012, taper=0.0, closed=True)]
    for i in range(n):
        a = 2 * PI * i / n + 0.15
        c, normal = _en_cabeza(a)
        mat = pet[i % 3]
        u = normal.cross(Vector((0, 0, 1))).normalized()
        v = normal.cross(u).normalized()
        giro = normal.to_track_quat("Z", "Y").to_euler()
        for k in range(5):
            b = 2 * PI * k / 5 + i
            p = c + (u * math.cos(b) + v * math.sin(b)) * 0.092 + normal * 0.030
            parts.append(M.blob(f"corona-p{i}-{k}", p, (0.078, 0.078, 0.024), mat, wob=0.02, rot=giro))
        parts.append(M.blob(f"corona-c{i}", c + normal * 0.052, (0.044, 0.044, 0.028), centro, wob=0, rot=giro))
        h, hn = _en_cabeza(a + PI / n, 0.016)
        parts.append(M.blob(f"corona-h{i}", h, (0.090, 0.036, 0.016), verde, wob=0.01, rot=hn.to_track_quat("Z", "X").to_euler()))
    return W.ladea(parts, *CORONA_LADO), []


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
COPAS = {"boina": _copa((0.0, 0.10, 2.58), *BOINA_LADO), "chistera": _copa((0.0, 0.10, 2.62), *CHISTERA_LADO), "corona": W.COPA["ninguno"]}
# Lo que tiene mango (tallo, cono, puño) pasa por dentro del puño: la mano lo agarra, no lo lleva pegado delante.
EN_MANO = {
    "girasol": (girasol, dict(sube=0.02, delante=0.02, k=1.2)),
    "helado": (helado, dict(sube=0.0, delante=0.02, k=1.6)),
    "cantimplora": (cantimplora, dict(sube=-0.42, delante=0.02, fuera=0.02, k=1.45)),
    "radio": (radio, dict(sube=0.04, delante=0.20, fuera=0.02, k=1.55)),
    "pelota": (pelota, dict(sube=0.10, delante=0.08, fuera=0.02, k=1.55)),
    "paraguas": (paraguas, dict(sube=0.0, delante=0.02, fuera=0.02, k=1.1, giro=4)),
}

W.SOMBRERO.update(SOMBREROS)
W.COPA.update(COPAS)
W.UNA.update(EN_MANO)
