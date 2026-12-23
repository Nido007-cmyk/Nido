# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Las manos: bolas de lana fundidas en una sola pieza, con su piel de fieltro.
"""

import bpy
from mathutils import Vector

import modelo as M


def blend(pieces, balls, name, mat, voxel=0.0085, smooth=9):
    """Une tubos y bolas en una sola forma, sin costuras."""
    verts, faces = [], []
    for vs, fs in pieces:
        b = len(verts)
        verts += vs
        faces += [tuple(b + i for i in q) for q in fs]
    for p, r in balls:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=16, radius=1)
        o = bpy.context.object
        b = len(verts)
        r3 = Vector((r, r, r)) if isinstance(r, (int, float)) else Vector(r)
        verts += [Vector(p) + Vector((v.co.x * r3.x, v.co.y * r3.y, v.co.z * r3.z)) for v in o.data.vertices]
        faces += [tuple(b + i for i in q.vertices) for q in o.data.polygons]
        bpy.data.objects.remove(o, do_unlink=True)
    ob = M.mesh(name, verts, faces, mat)
    rm = ob.modifiers.new("une", "REMESH")
    rm.mode, rm.voxel_size, rm.use_smooth_shade = "VOXEL", voxel, True
    sm = ob.modifiers.new("alisa", "SMOOTH")
    sm.factor, sm.iterations = 0.5, smooth
    return ob


def skin(name, color):
    return M.material(name, color, bump=0.06, scale=10, sss=0.12, sheen=0.7, mottle=0.09)
