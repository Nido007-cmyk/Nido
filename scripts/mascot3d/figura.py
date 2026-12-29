# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
NIDO como figura de colección (diciembre de 2026): el mismo muñeco, con luz de estudio.

Con `--figura`, piezas.py lo importa y cambia solo la luz:
- la principal, más recogida: sombras más definidas, y el volumen se lee mejor;
- menos relleno: más contraste entre la cara que da a la luz y la que no;
- las dos luces de contra, el doble: un brillo de contorno que lo despega del fondo;
- menos luz de suelo y de ambiente, para que no se aplane.
Formas, materiales, colores y proporciones no cambian.
"""
import bpy

import premium as P

_studio = P.studio


def studio():
    sc = _studio()
    luz = lambda n: bpy.data.objects[n].data  # noqa: E731
    luz("principal").energy, luz("principal").size = 330, 1.8
    luz("relleno").energy = 42
    luz("contra-i").energy = 430
    luz("contra-d").energy = 430
    luz("suelo").energy = 14
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.24
    return sc


P.studio = studio
