# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
El acabado: hilo torcido, lana, fieltro con pelusa de verdad y hojas con nervaduras. Y la luz del estudio.
"""
import math
import sys

import bpy
import numpy as np
from mathutils import Vector

import modelo as M

M.BODY = M.smooth_profile(
    [(0.0, 2.24), (0.40, 2.215), (0.70, 2.08), (0.870, 1.82), (0.945, 1.46), (0.985, 1.08), (0.965, 0.72), (0.865, 0.36), (0.64, 0.13), (0.30, 0.03), (0.0, 0.01)]
)
WOOL, OAT = "#f4e6cf", "#e0c8a2"
FUZZ = "--sin-pelusa" not in sys.argv


def shade(hexa, k):
    """Más oscuro con k < 1, más claro con k > 1."""
    c = [int(hexa[i : i + 2], 16) for i in (1, 3, 5)]
    return "#" + "".join(f"{max(0, min(255, round(v * k if k <= 1 else 255 - (255 - v) / k))):02x}" for v in c)


# ---------- lana torcida ----------


def resample(points, step):
    """Puntos a la misma distancia sobre una curva suave que pasa por los dados."""
    P = [Vector(p) for p in points]
    P = [P[0] * 2 - P[1], *P, P[-1] * 2 - P[-2]]
    dense = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1 : i + 3]
        n = max(4, int((p2 - p1).length / step * 2))
        for s in range(n):
            t = s / n
            dense.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t**3))
    dense.append(P[-2])
    out, acc = [dense[0]], 0.0
    for a, b in zip(dense, dense[1:]):
        acc += (b - a).length
        if acc >= step:
            out.append(b)
            acc = 0.0
    if (out[-1] - dense[-1]).length > step * 0.4:
        out.append(dense[-1])
    return out


def yarn(points, R, mat, plies=3, pitch=0.21, seg=21, step=0.017, taper=0.05, closed=False, phase=0.0, flat=1.0):
    """Una hebra de varios cabos torcidos, en geometría: la luz marca cada vuelta."""
    P = resample(points, step)
    if closed:
        P = P[:-1]
    n = len(P)
    tang = [(P[(i + 1) % n if closed else min(n - 1, i + 1)] - P[(i - 1) % n if closed else max(0, i - 1)]).normalized() for i in range(n)]
    up = Vector((0, 0, 1)) if abs(tang[0].z) < 0.9 else Vector((1, 0, 0))
    u = tang[0].cross(up).normalized()
    d, r1 = 0.46, 0.54
    verts, faces = [], []
    turns = 2 * math.pi / pitch
    if closed:
        turns = 2 * math.pi * max(1, round(n * step / pitch / plies)) * plies / (n * step) / plies
    for i, p in enumerate(P):
        t = tang[i]
        u = (u - t * u.dot(t)).normalized()
        v = t.cross(u)
        s = i * step
        k = 1.0
        if taper and not closed:
            e = min(s, (n - 1 - i) * step) / taper
            k = min(1.0, math.sqrt(max(0.0, min(1.0, e))) * 0.92 + 0.08)
        for j in range(seg):
            th = 2 * math.pi * j / seg
            w = (th - s * turns - phase) % (2 * math.pi / plies)
            f = min(w, 2 * math.pi / plies - w)
            rho = d * math.cos(f) + math.sqrt(max(0.0, r1 * r1 - (d * math.sin(f)) ** 2)) if plies > 1 else 1.0
            verts.append(p + (u * math.cos(th) + v * math.sin(th) * flat) * (R * k * rho))
    for i in range(n if closed else n - 1):
        a, b = i * seg, ((i + 1) % n) * seg
        for j in range(seg):
            faces.append((a + j, b + j, b + (j + 1) % seg, a + (j + 1) % seg))
    if not closed:
        faces.append(tuple(range(seg)))
        faces.append(tuple((n - 1) * seg + j for j in range(seg))[::-1])
    return M.mesh("hebra", verts, faces, mat)


def around_body(a, z, off):
    r = M.body_radius(max(0.08, min(2.2, z))) + off
    return Vector((r * math.cos(a), r * math.sin(a), z))


def wool_mat(name, color, bump=0.16, scale=26, sheen=0.7):
    return M.material(name, color, bump=bump, scale=scale, sheen=sheen, stretch=(1, 1, 1), sss=0.03)


# ---------- hojas ----------


def leaf_mat(name, light, dark):
    """Verde que va del claro de la base al oscuro de la punta, con la nervadura más clara."""
    m = M.material(name, light, bump=0.10, scale=14, sheen=0.25, sss=0.10, rough=0.72)
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    at, ramp = n.new("ShaderNodeAttribute"), n.new("ShaderNodeValToRGB")
    at.attribute_name = "vena"
    sep = n.new("ShaderNodeSeparateColor")
    link.new(at.outputs["Color"], sep.inputs[0])
    e = ramp.color_ramp.elements
    e[0].color, e[1].color = M.srgb(light), M.srgb(dark)
    link.new(sep.outputs[0], ramp.inputs["Fac"])
    mix = n.new("ShaderNodeMixRGB")
    mix.inputs["Color2"].default_value = M.srgb(shade(light, 1.35))
    link.new(sep.outputs[1], mix.inputs["Fac"])
    link.new(ramp.outputs[0], mix.inputs["Color1"])
    link.new(mix.outputs[0], b.inputs["Base Color"])
    return m


def leaf(base, tip, width, mat, face=(0, -1, 0), twist=0.0, curl=0.26, bend=0.10, small=False):
    """Una hoja con su nervio central hundido y sus nervaduras."""
    base, tip, face = Vector(base), Vector(tip), Vector(face)
    axis = tip - base
    side = axis.cross(-face).normalized()
    front = side.cross(axis).normalized()
    ca, sa = math.cos(twist), math.sin(twist)
    side, front = side * ca + front * sa, front * ca - side * sa
    L, W = (36, 16) if small else (84, 40)
    size = axis.length
    verts, faces, tint = [], [], []
    for i in range(L + 1):
        t = i / L
        w = width * max(0.0, math.sin(math.pi * (0.03 + 0.97 * t) ** 0.86)) ** 0.82 if t < 1 else 0.0
        w = max(w, 0.0025 * size)
        for j in range(W + 1):
            u = j / W * 2 - 1
            v = abs(u)
            vein = (t - v * 0.20 * width / 0.3) * 8.5
            q = vein - math.floor(vein) - 0.5
            line = math.exp(-((q / 0.085) ** 2)) * (1 - v**3) * (1 if 0.05 < t < 0.95 else 0)
            mid = math.exp(-((u * w / (0.020 * size)) ** 2))
            h = -front * (v**1.6 * w * curl) + front * (math.sin(t * math.pi) * bend * size)
            h += front * size * (0.012 * math.cos(2 * math.pi * q) * (1 - v**2) * min(1, v * 6) - 0.020 * mid)
            edge = 1 + 0.012 * math.sin(t * 70) * v**6
            verts.append(base + axis * t + side * (u * w * edge) + h)
            tint.append((min(1, 0.10 + 0.80 * t + 0.12 * v), min(1, 0.42 * line + 0.62 * mid * (1 - t)), 0, 1))
    for i in range(L):
        for j in range(W):
            a = i * (W + 1) + j
            faces.append((a, a + 1, a + W + 2, a + W + 1))
    ob = M.mesh("hoja", verts, faces, mat)
    col = ob.data.color_attributes.new("vena", "FLOAT_COLOR", "POINT")
    col.data.foreach_set("color", np.array(tint, np.float32).ravel())
    so = ob.modifiers.new("grueso", "SOLIDIFY")
    so.thickness, so.offset = 0.028 if not small else 0.014, 0
    return ob


def tube(points, radii, n=20):
    P = [Vector(p) for p in points]
    verts, faces = [], []
    u = None
    for i, p in enumerate(P):
        t = (P[min(len(P) - 1, i + 1)] - P[max(0, i - 1)]).normalized()
        u = (t.orthogonal() if u is None else u - t * u.dot(t)).normalized()
        v = t.cross(u)
        for j in range(n):
            a = 2 * math.pi * j / n
            verts.append(p + (u * math.cos(a) + v * math.sin(a)) * radii[i])
    for i in range(len(P) - 1):
        for j in range(n):
            faces.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    faces += [tuple(range(n))[::-1], tuple((len(P) - 1) * n + j for j in range(n))]
    return verts, faces


# ---------- el gorro ----------

BEANIE = M.smooth_profile(
    [(0.0, 2.610), (0.30, 2.590), (0.58, 2.505), (0.785, 2.345), (0.885, 2.165), (0.925, 2.000), (0.935, 1.900), (0.915, 1.815), (0.865, 1.810), (0.845, 1.880), (0.76, 2.02), (0.0, 2.1)]
)
M.CAP = BEANIE
M.CAP_PIVOT, M.CAP_TILT = Vector((0, 0.10, 1.98)), math.radians(-13)
RIBS = 40


def cap(color=OAT, ribs=True):
    """Un gorro de punto: canalé que se cierra hacia arriba y una vuelta doblada abajo."""
    m = wool_mat("gorro", color, bump=0.14, scale=20)
    n = RIBS * 12
    verts, faces = [], []
    prof = M.CAP
    for i, (r, z) in enumerate(prof):
        outside = i < len(prof) * 0.70
        fold = math.exp(-(((z - 1.905) / 0.090) ** 4)) if outside else 0
        for k in range(n):
            a = 2 * math.pi * k / n
            rr = r
            if outside and ribs:
                w = abs(math.cos(RIBS / 2 * a)) ** 0.62
                rr += (0.030 + 0.014 * fold) * (w - 0.62) * min(1.0, r / 0.50)
            if outside:
                rr += 0.045 * fold - 0.018 * math.exp(-(((z - 2.030) / 0.026) ** 2))
            verts.append(Vector((max(0.0004, rr) * math.cos(a), max(0.0004, rr) * math.sin(a), z)))
    for i in range(len(prof) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    ob = M.mesh("gorro", verts, faces, m)
    for v in ob.data.vertices:
        if v.co.z < 2.12:
            r = math.hypot(v.co.x, v.co.y) or 1
            front = max(0.0, -v.co.y / r)
            v.co.z += 0.10 * front**1.6 * min(1.0, (2.12 - v.co.z) / 0.25)
    return [M.tilt_cap(ob)]


M.EYE_X, M.EYE_Z, M.MOUTH_Z = 0.400, 1.560, 1.262


# ---------- cuerpo y pelusa ----------


def fuzz(objects, color, density=4600, length=0.024, radius=0.0010, lay=0.55, seed=5):
    """Pelusa corta de fieltro: fibras de verdad sobre la malla."""
    if not FUZZ:
        return []
    rng = np.random.default_rng(seed)
    bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    roots, normals = [], []
    for ob in objects:
        ev = ob.evaluated_get(dg)
        me = ev.to_mesh()
        me.calc_loop_triangles()
        co = np.empty(len(me.vertices) * 3, np.float32)
        me.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        w = np.array(ob.matrix_world, np.float32)
        co = co @ w[:3, :3].T + w[:3, 3]
        tri = np.empty(len(me.loop_triangles) * 3, np.int32)
        me.loop_triangles.foreach_get("vertices", tri)
        A, B, C = (co[tri.reshape(-1, 3)[:, i]] for i in range(3))
        nr = np.cross(B - A, C - A)
        area = np.linalg.norm(nr, axis=1) / 2
        k = int(area.sum() * density)
        pick = rng.choice(len(area), k, p=area / area.sum())
        r1, r2 = np.sqrt(rng.random(k))[:, None], rng.random(k)[:, None]
        roots.append((1 - r1) * A[pick] + r1 * (1 - r2) * B[pick] + r1 * r2 * C[pick])
        normals.append(nr[pick] / (2 * area[pick][:, None] + 1e-12))
        ev.to_mesh_clear()
    P, N = np.concatenate(roots), np.concatenate(normals)
    # Las mallas miran hacia fuera o hacia dentro: se endereza con el eje del cuerpo.
    flip = np.sum(N * (P - np.array([0, 0, 1.1])) * np.array([1, 1, 0.6]), axis=1) < 0
    N[flip] *= -1
    n = len(P)
    T = rng.normal(size=(n, 3))
    T -= N * np.sum(T * N, axis=1)[:, None]
    T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9
    L = (length * (0.45 + 0.85 * rng.random(n) ** 1.6))[:, None]
    d1 = N * 0.85 + T * lay * 0.6
    d2 = N * 0.55 + T * lay * 1.7 + np.array([0, 0, -0.18])
    pts = np.stack([P - N * 0.002, P + d1 * L * 0.5, P + d1 * L * 0.5 + d2 * L * 0.5], axis=1)
    cu = bpy.data.hair_curves.new("pelusa")
    cu.add_curves([3] * n)
    cu.attributes["position"].data.foreach_set("vector", pts.astype(np.float32).ravel())
    rad = np.tile(np.array([radius, radius * 0.8, radius * 0.25], np.float32), n)
    (cu.attributes.get("radius") or cu.attributes.new("radius", "FLOAT", "POINT")).data.foreach_set("value", rad)
    m = bpy.data.materials.new("fibra")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = M.srgb(shade(color, 1.14))
    b.inputs["Roughness"].default_value = 0.9
    b.inputs["Specular IOR Level"].default_value = 0.15
    cu.materials.append(m)
    ob = bpy.data.objects.new("pelusa", cu)
    ob.visible_shadow = False
    bpy.context.collection.objects.link(ob)
    return [ob]


# ---------- luz ----------


def studio():
    sc = M.scene()
    for ob in list(sc.objects):
        if ob.type == "LIGHT":
            bpy.data.objects.remove(ob, do_unlink=True)

    def area(name, loc, size, power, color, target=(0, 0, 1.3)):
        l = bpy.data.lights.new(name, "AREA")
        l.shape, l.size, l.energy, l.color = "DISK", size, power, color
        o = bpy.data.objects.new(name, l)
        o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        o.visible_glossy = False
        sc.collection.objects.link(o)

    area("principal", (-3.4, -4.6, 5.2), 2.6, 260, (1.0, 0.945, 0.86))
    area("relleno", (4.4, -4.8, 2.2), 5.0, 78, (0.90, 0.95, 1.0))
    area("contra-i", (-2.6, 4.2, 4.2), 2.2, 210, (1.0, 0.95, 0.86))
    area("contra-d", (3.4, 3.6, 3.4), 2.2, 210, (0.93, 0.96, 1.0))
    area("suelo", (0, -2.0, -1.4), 4.0, 26, (1.0, 0.94, 0.86))
    p = bpy.data.lights.new("pecho", "POINT")
    p.energy, p.color, p.shadow_soft_size = 3.2, (1.0, 0.74, 0.42), 0.14
    o = bpy.data.objects.new("pecho", p)
    o.location = (0, -(M.body_radius(0.8) + 0.62), 0.98)
    sc.collection.objects.link(o)
    sc.world.node_tree.nodes["Background"].inputs[1].default_value = 0.40
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces, sc.cycles.transparent_max_bounces = 6, 3, 12
    return sc
