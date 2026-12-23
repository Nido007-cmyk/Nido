# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Brotes (margarita, cerezo, trébol, estrella) y los gorros de seta y de bellota.
"""
import math

import bpy
from mathutils import Matrix, Vector

import modelo as M

ONLY = [p for p in M.opt("--solo", "").split(",") if p]

LANA = {"crema": "#e9e4da", "canela": "#d9b48c", "rosa": "#ecd0c9", "gris": "#b7bbbf"}
BUFANDA = {
    "salvia": "#8d9a6b", "cielo": "#7ba2c0", "coral": "#d8806f", "miel": "#d8a340",
    "lavanda": "#9c8dc0", "noche": "#434d6b", "cereza": "#a8434f", "arena": "#c8ad87",
}
LUZ = {
    "ambar": ("#c8791f", "#ffe0c2"), "menta": ("#2c9676", "#cffbe8"), "cielo": ("#2d7dbf", "#d8eeff"),
    "rosa": ("#cb4b77", "#ffdbe7"), "violeta": ("#7652c4", "#e9dcff"),
}
OJOS = {
    "ambar": ("#3b332b", "#d99355"), "verde": ("#2c332b", "#8db077"), "azul": ("#29313b", "#7fb0d6"),
    "avellana": ("#33281f", "#a9743f"), "violeta": ("#302b3a", "#ad93d6"),
}


# ---------- brotes ----------


def petals(name, center, n, radius, width, mat, normal=(0.1, -1, 0.35), cup=0.18, start=0.0, notch=0.0):
    """Una flor: n pétalos alrededor de un centro, mirando hacia `normal`."""
    nrm = Vector(normal).normalized()
    u = nrm.cross(Vector((0, 0, 1))).normalized()
    v = u.cross(nrm).normalized()
    c, parts = Vector(center), []
    for k in range(n):
        a = start + 2 * math.pi * k / n
        d = u * math.cos(a) + v * math.sin(a)
        s = u * -math.sin(a) + v * math.cos(a)
        verts, faces, L, W = [], [], 16, 8
        for i in range(L + 1):
            t = i / L
            w = width * math.sin(math.pi * min(0.98, 0.10 + 0.88 * t)) ** 0.7
            for j in range(W + 1):
                q = j / W * 2 - 1
                reach = radius * (0.12 + 0.88 * t) * (1 - notch * t**6 * (1 - abs(q)) ** 2)
                verts.append(c + d * reach + s * (q * w) + nrm * (cup * radius * t * t - 0.10 * width * q * q))
        for i in range(L):
            for j in range(W):
                a0 = i * (W + 1) + j
                faces.append((a0, a0 + 1, a0 + W + 2, a0 + W + 1))
        ob = M.mesh(f"{name}-{k}", verts, faces, mat, subsurf=1)
        so = ob.modifiers.new("grueso", "SOLIDIFY")
        so.thickness, so.offset = 0.02, 0
        parts.append(ob)
    return parts


def hearts(center, n, size, mat, normal, start=0.0):
    """Folíolos de trébol: corazones con la punta en el centro."""
    nrm = Vector(normal).normalized()
    u = nrm.cross(Vector((0, 0, 1))).normalized()
    v = u.cross(nrm).normalized()
    c, parts = Vector(center), []
    for k in range(n):
        a = start + 2 * math.pi * k / n
        d, s = u * math.cos(a) + v * math.sin(a), u * -math.sin(a) + v * math.cos(a)
        verts, faces, N, R = [c.copy()], [], 48, 8
        for i in range(1, R + 1):
            for j in range(N):
                t = 2 * math.pi * j / N
                x = 16 * math.sin(t) ** 3 / 34
                y = (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t) + 17) / 30
                q = i / R
                verts.append(c + d * (y * q * size) + s * (x * q * size) + nrm * (0.05 * q * q - 0.10 * abs(x) * q) * (size / 0.3))
        for j in range(N):
            faces.append((0, 1 + j, 1 + (j + 1) % N))
        for i in range(R - 1):
            for j in range(N):
                p, r = 1 + i * N + j, 1 + i * N + (j + 1) % N
                faces.append((p, p + N, r + N, r))
        ob = M.mesh(f"foliolo-{k}", verts, faces, mat)
        so = ob.modifiers.new("grueso", "SOLIDIFY")
        so.thickness, so.offset = 0.02, 0
        parts.append(ob)
    return parts


def stem(points, radius, mat):
    cu = bpy.data.curves.new("tallo", "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", radius, 6, True
    sp = cu.splines.new("BEZIER")
    sp.bezier_points.add(len(points) - 1)
    for bp, p in zip(sp.bezier_points, points):
        bp.co, bp.handle_left_type, bp.handle_right_type = p, "AUTO", "AUTO"
    ob = bpy.data.objects.new("tallo", cu)
    bpy.context.collection.objects.link(ob)
    cu.materials.append(mat)
    return ob


def on_cap(azimuth, height, lift=0.0):
    """Un punto de la cúpula del gorro (antes de echarlo atrás) y hacia dónde mira."""
    dome = [(r, z) for r, z in M.CAP if z >= 1.86]
    r1, z1 = min(dome, key=lambda p: abs(p[1] - height))
    i = dome.index((r1, z1))
    (ra, za), (rb, zb) = dome[max(0, i - 1)], dome[min(len(dome) - 1, i + 1)]
    n = Vector((zb - za, 0, -(rb - ra)))
    n = -n if n.z < 0 or (abs(n.z) < 1e-6 and n.x < 0) else n
    n.normalize()
    a = math.radians(azimuth)
    turn = Matrix.Rotation(a, 3, "Z")
    return turn @ Vector((r1, 0, z1)) + turn @ n * lift, turn @ n


def star(center, r, mat, normal=(0.05, -1, 0.1), depth=0.09, spin=0.0):
    nrm = Vector(normal).normalized()
    u = nrm.cross(Vector((0, 0, 1))).normalized()
    v = u.cross(nrm).normalized()
    c = Vector(center)
    rim = []
    for k in range(10):
        a = math.pi / 2 + spin + math.pi * k / 5
        q = r if k % 2 == 0 else r * 0.52
        rim.append(c + u * (q * math.cos(a)) + v * (q * math.sin(a)))
    verts = [*rim, c + nrm * depth, c - nrm * depth]
    faces = []
    for k in range(10):
        faces += [(k, (k + 1) % 10, 10), ((k + 1) % 10, k, 11)]
    ob = M.mesh("estrella", verts, faces, mat, smooth=False)
    be = ob.modifiers.new("canto", "BEVEL")
    be.width, be.segments = 0.022, 4
    return ob


def green(name="tallo", color="#7d8a55"):
    return M.material(name, color, bump=0.15, scale=6, sss=0.05)


def sprout(kind):
    """Dos piezas que se mecen por separado: la de atrás y la de delante."""
    if kind == "hojas":
        d = M.build_leaves()
        return d["hoja-d"], d["hoja-i"]
    if kind == "otono":
        d = M.build_leaves("#d9953f", "#b4552f")
        return d["hoja-d"], d["hoja-i"]
    if kind == "margarita":
        g = green()
        back = [M.leaf("hoja", (0.05, 0.05, 2.55), (0.40, 0.03, 3.02), 0.15, green("hoja", "#6f7d4a"), curl=0.3)]
        c = (-0.10, -0.08, 3.10)
        front = [stem([(-0.01, 0, 2.52), (-0.05, -0.02, 2.80), (c[0], c[1] + 0.05, c[2])], 0.030, g)]
        front += petals("petalo", c, 11, 0.255, 0.062, M.material("petalo", "#f6f2e8", bump=0.1, sss=0.1), cup=0.10)
        front.append(M.blob("centro", (c[0], c[1] - 0.045, c[2] + 0.012), (0.088, 0.05, 0.088), M.material("centro", "#dfa534", bump=0.5, scale=22), wob=0))
        return back, front
    if kind == "cerezo":
        bark = M.material("rama", "#7a5a45", bump=0.4, scale=12)
        pink = M.material("petalo", "#f0b9c4", bump=0.08, sss=0.12)
        core = M.material("centro", "#c45f78", bump=0.3, scale=20)
        def flower(c, r, normal, start):
            f = petals("petalo", c, 5, r, r * 0.42, pink, normal=normal, cup=0.22, start=start, notch=0.16)
            n = Vector(normal).normalized()
            f.append(M.blob("centro", Vector(c) + n * 0.03, (0.038, 0.03, 0.038), core, wob=0))
            return f
        back = [stem([(0.03, 0.04, 2.50), (0.13, 0.04, 2.80), (0.33, 0.02, 3.02)], 0.026, bark), *flower((0.34, -0.03, 3.05), 0.19, (0.35, -1, 0.35), 0.4)]
        front = [stem([(0.0, 0.0, 2.50), (-0.05, -0.02, 2.85), (-0.12, -0.05, 3.12)], 0.030, bark), *flower((-0.13, -0.11, 3.14), 0.235, (-0.15, -1, 0.30), 0.1)]
        return back, front
    if kind == "trebol":
        g, lf = green(), M.material("trebol", "#6f9450", bump=0.12, scale=5, sss=0.08)
        c = (-0.02, -0.06, 3.06)
        front = [stem([(0, 0, 2.50), (0.05, -0.01, 2.78), (c[0], c[1] + 0.03, c[2])], 0.028, g)]
        front += hearts(c, 4, 0.30, lf, normal=(-0.05, -1, 0.35), start=math.pi / 4 + 0.12)
        return [], front
    c = (-0.02, -0.05, 3.10)
    front = [stem([(0, 0, 2.50), (0.04, -0.01, 2.78), (c[0], c[1] + 0.02, c[2] - 0.12)], 0.024, green()), star(c, 0.24, M.material("oro", "#e6b13c", bump=0.12, scale=7, rough=0.6))]
    return [], front


# ---------- gorros ----------


def cap(kind):
    if kind == "crema":
        return M.build_cap()
    if kind == "seta":
        parts, ms = M.build_cap("#bf4a3e"), M.material("motas", "#f6f0e4", bump=0.18)
        for az, h, r in ((-92, 2.47, 0.155), (-52, 2.36, 0.125), (-133, 2.34, 0.135), (-74, 2.13, 0.10), (-20, 2.22, 0.12), (-163, 2.20, 0.11), (-108, 2.10, 0.075), (-35, 2.56, 0.09), (-150, 2.55, 0.095), (-45, 2.08, 0.07)):
            c, n = on_cap(az, h, 0.012)
            ob = M.blob("mota", (0, 0, 0), (r, r * 0.92, 0.042), ms, wob=0.012, seed=az)
            ob.matrix_world = Matrix.Translation(c) @ n.to_track_quat("Z", "Y").to_matrix().to_4x4()
            parts.append(M.tilt_cap(ob))
        return parts
    if kind == "musgo":
        return M.build_cap("#7f8b5a")
    if kind == "noche":
        parts = M.build_cap("#434d6b")
        gold = M.material("oro", "#e6b13c", bump=0.1, rough=0.6)
        for az, h, r in ((-114, 2.13, 0.165), (-68, 2.19, 0.185), (-34, 2.10, 0.135), (-150, 2.16, 0.140), (-91, 2.02, 0.090)):
            c, n = on_cap(az, h, 0.028)
            parts.append(M.tilt_cap(star(c, r, gold, normal=n, depth=0.022, spin=math.radians(az * 1.7))))
        return parts
    # bellota: cúpula de escamas
    m = M.material("escama", "#7d5434", bump=0.25, scale=8)
    parts = M.build_cap("#9a6d46")
    rows = [2.02, 2.10, 2.18, 2.26, 2.335, 2.40, 2.46, 2.51, 2.55, 2.585]
    for row, h in enumerate(rows):
        r = on_cap(0, h)[0].x
        n = max(5, round(2 * math.pi * r / 0.185))
        for k in range(n):
            c, nrm = on_cap(-90 + 360 * (k + (row % 2) / 2) / n, h, 0.004)
            ob = M.blob("escama", (0, 0, 0), (0.105, 0.085, 0.032), m, wob=0)
            # La escama se inclina: el borde de abajo, algo levantado.
            q = nrm.to_track_quat("Z", "Y").to_matrix().to_4x4()
            ob.matrix_world = Matrix.Translation(c) @ q
            parts.append(M.tilt_cap(ob))
    return parts


