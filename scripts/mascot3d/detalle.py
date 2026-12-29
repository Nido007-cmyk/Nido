# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Más detalle para el NIDO de siempre (diciembre de 2026), sin cambiar quién es.

Con `--detalle`, piezas.py lo importa y añade:
- una costura a lo largo del ala del gorro de fieltro;
- puntadas alrededor de la luz del pecho en todas las prendas (como ya llevaban el overol y el delantal);
- un tercer brillo pequeño en cada ojo, para que se vean más hondos;
- nervaduras de las hojas del brote algo más marcadas.
La silueta, la cara, los colores y las proporciones no cambian.
"""
import math

from mathutils import Vector

import modelo as M
import premium as P
import ropa as R
import cara as K
import mundo as W


# ---------- costura del ala del gorro ----------

_fieltro = W.fieltro


def _costura_ala(color):
    hilo = P.shade(color, 0.80)
    pts = []
    for j in range(181):
        a = 2 * math.pi * j / 180
        # Solo la mitad de delante: la de atrás no se ve.
        # Y sin llegar a los lados: ahí se saldría del borde del ala.
        if math.sin(a) > -0.42:
            continue
        r, z = 1.070, 1.815
        front = max(0.0, -math.sin(a))
        z += 0.20 * front**1.6 * min(1.0, (2.12 - z) / 0.25)
        pts.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    # La línea va de un lado al otro por delante, en orden.
    pts.sort(key=lambda v: math.atan2(-v.y, v.x))
    ob = R.costura(pts, hilo, r=0.0085, largo=0.040, hueco=0.026)
    return M.tilt_cap(ob)


def fieltro(color=W.CREMA):
    som, pelo = _fieltro(color)
    return [*som, _costura_ala(color)], pelo


W.fieltro = fieltro
W.SOMBRERO["fieltro"] = fieltro

# ---------- puntadas alrededor de la luz ----------

_luz = R.luz


def luz(*a, puntadas=None, **k):
    return _luz(*a, puntadas=puntadas or "#e8c27a", **k)


R.luz = luz

# ---------- un brillo más en cada ojo ----------

_brillos = K.brillos


def brillos(s):
    cx = s * M.EYE_X
    c = M.flat("brillo-3", "#ffffff", emission=0.75)
    return [*_brillos(s), M.patch("brillo-3", cx + 0.088, M.EYE_Z + 0.040, M.egg(0.012, 0.013, point=0), c, lift=0.055)]


K.brillos = brillos

# ---------- nervaduras más marcadas ----------

_leaf_mat = P.leaf_mat


def leaf_mat(name, light, dark):
    m = _leaf_mat(name, light, dark)
    for n in m.node_tree.nodes:
        if n.type == "MIX_RGB":
            n.inputs["Color2"].default_value = M.srgb(P.shade(light, 1.55))
    return m


P.leaf_mat = leaf_mat
