# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
La base: el cuerpo, el gorro y las hojas de NIDO, los materiales sencillos y la escena.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector, noise

ARGS = sys.argv[1:]
OUT = Path(next((a for a in ARGS if not a.startswith("--")), "salida"))


def opt(name, default):
    return type(default)(ARGS[ARGS.index(name) + 1]) if name in ARGS else default


PX = opt("--px", 720)
SAMPLES = opt("--muestras", 64)

# ---------- utilidades ----------


def srgb(hexa):
    h = hexa.lstrip("#")
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c) + (1.0,)


def material(name, color, rough=0.95, bump=0.25, scale=9.0, sheen=0.45, stretch=(1.25, 1.25, 1), sss=0.0, mottle=0.22):
    """Fieltro: mate, con hebra corta y algo de pelusa en el borde."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Sheen Weight"].default_value = sheen
    b.inputs["Sheen Roughness"].default_value = 0.5
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Radius"].default_value = (0.12, 0.07, 0.05)
    co, mp = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = stretch
    link.new(co.outputs["Object"], mp.inputs["Vector"])
    fine, coarse = n.new("ShaderNodeTexNoise"), n.new("ShaderNodeTexNoise")
    fine.inputs["Scale"].default_value, fine.inputs["Detail"].default_value = scale * 3.4, 6
    coarse.inputs["Scale"].default_value, coarse.inputs["Detail"].default_value = scale, 3
    for t in (fine, coarse):
        link.new(mp.outputs["Vector"], t.inputs["Vector"])
    mix = n.new("ShaderNodeMath")
    mix.operation = "MULTIPLY_ADD"
    link.new(coarse.outputs["Fac"], mix.inputs[0])
    mix.inputs[1].default_value = 1.4
    link.new(fine.outputs["Fac"], mix.inputs[2])
    bp = n.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value, bp.inputs["Distance"].default_value = bump, 0.035
    link.new(mix.outputs[0], bp.inputs["Height"])
    link.new(bp.outputs["Normal"], b.inputs["Normal"])
    # El color no es plano: la fibra lo aclara y lo oscurece un poco.
    ramp = n.new("ShaderNodeMixRGB")
    ramp.blend_type = "MULTIPLY"
    ramp.inputs["Fac"].default_value = mottle
    ramp.inputs["Color1"].default_value = srgb(color)
    link.new(coarse.outputs["Color"], ramp.inputs["Color2"])
    grey = n.new("ShaderNodeHueSaturation")
    grey.inputs["Saturation"].default_value = 0
    grey.inputs["Value"].default_value = 1.9
    link.new(coarse.outputs["Color"], grey.inputs["Color"])
    link.new(grey.outputs["Color"], ramp.inputs["Color2"])
    link.new(ramp.outputs["Color"], b.inputs["Base Color"])
    return m


def glow(name, color, strength):
    """Luz propia sin color de fondo: no se quema a blanco con las lámparas."""
    m = flat(name, "#000000", rough=1.0)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Specular IOR Level"].default_value = 0.0
    b.inputs["Emission Color"].default_value = srgb(color)
    b.inputs["Emission Strength"].default_value = strength
    return m


def flat(name, color, emission=0.0, rough=0.35, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = srgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Alpha"].default_value = alpha
    if emission:
        b.inputs["Emission Color"].default_value = srgb(color)
        b.inputs["Emission Strength"].default_value = emission
    return m


def mesh(name, verts, faces, mat, smooth=True, subsurf=0):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if mat:
        me.materials.append(mat)
    if smooth:
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    if subsurf:
        mod = ob.modifiers.new("sub", "SUBSURF")
        mod.levels = mod.render_levels = subsurf
    return ob


def lathe(name, profile, mat, n=96, wob=0.0, wob_scale=1.6, seed=0.0, squash=(1, 1), close=True):
    """Superficie de revolución: perfil [(radio, z)], de arriba abajo, con el pulso de lo hecho a mano."""
    verts, faces = [], []
    for r, z in profile:
        for k in range(n):
            a = 2 * math.pi * k / n
            p = Vector((r * math.cos(a) * squash[0], r * math.sin(a) * squash[1], z))
            if wob:
                d = noise.noise(p * wob_scale + Vector((seed, seed * 1.7, 0)))
                p += Vector((math.cos(a), math.sin(a), 0.35)) * d * wob
            verts.append(p)
    for i in range(len(profile) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    if close:
        faces.append(tuple(range(n))[::-1])
        last = (len(profile) - 1) * n
        faces.append(tuple(last + k for k in range(n)))
    return mesh(name, verts, faces, mat, subsurf=1)


def smooth_profile(points, steps=10):
    """Catmull-Rom por los puntos dados: perfiles suaves con pocos puntos."""
    pts = [points[0], *points, points[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1 : i + 3]
        for s in range(steps):
            t = s / steps
            out.append(
                tuple(
                    0.5
                    * (
                        2 * p1[j]
                        + (p2[j] - p0[j]) * t
                        + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t
                        + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t**3
                    )
                    for j in (0, 1)
                )
            )
    out.append(points[-1])
    return [(max(r, 0.0005), z) for r, z in out]


def blob(name, center, radii, mat, wob=0.02, seed=0.0, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1)
    ob = bpy.context.object
    ob.name = name
    for v in ob.data.vertices:
        d = noise.noise(v.co * 1.7 + Vector((seed, 0, seed)))
        v.co *= 1 + d * wob / max(radii)
        v.co = Vector((v.co.x * radii[0], v.co.y * radii[1], v.co.z * radii[2]))
    ob.location, ob.rotation_euler = center, rot
    ob.data.materials.append(mat)
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
    return ob


# ---------- medidas (1 unidad = 200 px del dibujo oficial; z=0 en los pies) ----------

BODY = smooth_profile(
    [(0.0, 2.36), (0.42, 2.33), (0.72, 2.18), (0.86, 1.92), (0.90, 1.55), (0.905, 1.15), (0.88, 0.75), (0.80, 0.38), (0.62, 0.16), (0.30, 0.05), (0.0, 0.02)]
)


def body_radius(z):
    for (r1, z1), (r2, z2) in zip(BODY, BODY[1:]):
        if z2 <= z <= z1:
            return r1 + (r2 - r1) * (z1 - z) / max(z1 - z2, 1e-6)
    return 0.6


CREAM = "#e9e4da"


CAP = smooth_profile(
    [(0.0, 2.63), (0.35, 2.60), (0.68, 2.47), (0.93, 2.25), (1.055, 1.99), (1.055, 1.80), (0.985, 1.70), (0.90, 1.755), (0.87, 1.90), (0.80, 2.05), (0.0, 2.1)]
)


CAP_PIVOT, CAP_TILT = Vector((0, 0.10, 2.02)), math.radians(-17)


def tilt_cap(ob):
    """El gorro va echado hacia atrás: por delante deja ver los ojos."""
    bpy.context.view_layer.update()
    ob.matrix_world = Matrix.Translation(CAP_PIVOT) @ Matrix.Rotation(CAP_TILT, 4, "X") @ Matrix.Translation(-CAP_PIVOT) @ ob.matrix_world
    return ob


def build_cap(color="#e6e2da", spots=None):
    m = material("gorro", color, bump=0.24, scale=5.5, stretch=(1, 1, 1.9), sss=0.05)
    cap = lathe("gorro", CAP, m, wob=0.035, wob_scale=1.3, seed=8.4)
    # El ala cae por los lados y sube en el centro.
    for v in cap.data.vertices:
        if v.co.z < 2.12:
            r = math.hypot(v.co.x, v.co.y) or 1
            front = max(0.0, -v.co.y / r)
            v.co.z += 0.20 * front**1.6 * min(1.0, (2.12 - v.co.z) / 0.25)
    parts = [cap]
    if spots:
        ms = material("motas", spots, bump=0.2)
        for a, e, r in ((-95, 52, 0.15), (-55, 34, 0.12), (-128, 30, 0.13), (-84, 20, 0.095), (-25, 50, 0.10), (-155, 55, 0.09), (-108, 74, 0.09)):
            a, e = math.radians(a), math.radians(e)
            z = 1.80 + 0.83 * math.sin(e)
            rad = next((r2 for r2, z2 in CAP if z2 <= z), 1.0) + 0.0
            parts.append(blob("mota", (rad * math.cos(a), rad * math.sin(a), z), (r, r, 0.035), ms, rot=(math.pi / 2 - e, 0, a + math.pi / 2)))
    return [tilt_cap(p) for p in parts]


def leaf(name, base, tip, width, mat, bend=0.10, twist=0.0, curl=0.22):
    """Una hoja: nervio central, borde curvo y las dos mitades algo levantadas."""
    base, tip = Vector(base), Vector(tip)
    axis = tip - base
    side = axis.cross(Vector((0, 1, 0))).normalized()
    front = side.cross(axis).normalized()
    ca, sa = math.cos(twist), math.sin(twist)
    side, front = side * ca + front * sa, front * ca - side * sa
    verts, faces, L, W = [], [], 28, 12
    for i in range(L + 1):
        t = i / L
        w = width * (math.sin(math.pi * min(1, t * 0.97 + 0.03)) ** 0.78) * (1 - 0.25 * t) if 0 < t < 1 else 0.004
        for j in range(W + 1):
            u = j / W * 2 - 1
            p = base + axis * t + side * (u * w)
            p -= front * (abs(u) ** 1.5 * w * curl) - front * (math.sin(t * math.pi) * bend)
            p += front * (0.012 * math.sin(t * 26 - abs(u) * 5) * (1 - abs(u)) * abs(u) * 2)
            verts.append(p)
    for i in range(L):
        for j in range(W):
            a = i * (W + 1) + j
            faces.append((a, a + 1, a + W + 2, a + W + 1))
    ob = mesh(name, verts, faces, mat, subsurf=1)
    so = ob.modifiers.new("grueso", "SOLIDIFY")
    so.thickness, so.offset = 0.028, 0
    return ob


def build_leaves(light="#a9b186", dark="#667045"):
    a = material("hoja-clara", light, bump=0.18, scale=5, stretch=(1, 1, 0.6), sss=0.06)
    b = material("hoja-oscura", dark, bump=0.18, scale=5, stretch=(1, 1, 0.6), sss=0.06)
    return {
        "hoja-d": [leaf("hoja-d", (0.06, 0.05, 2.55), (0.40, 0.02, 3.33), 0.275, b, twist=0.10)],
        "hoja-i": [leaf("hoja-i", (-0.04, -0.03, 2.55), (-0.35, -0.02, 3.22), 0.27, a, twist=-0.12)],
    }


def band(name, z, half, tilt, phase, mat, out=0.035, depth=0.085, seed=0.0, wave=0.02):
    """Una vuelta de bufanda pegada al cuerpo: `z` en el centro, `tilt` cuánto sube hacia la derecha."""
    n, m, verts, faces = 160, 22, [], []
    for k in range(n):
        a = 2 * math.pi * k / n
        zc = z + tilt * math.cos(a + phase)
        h = half * (1 + 0.10 * noise.noise(Vector((math.cos(a) * 1.6, math.sin(a) * 1.6, seed))))
        for j in range(m):
            b = 2 * math.pi * j / m
            cz = math.copysign(abs(math.sin(b)) ** 0.8, math.sin(b)) * h
            zz = zc + cz + wave * noise.noise(Vector((math.cos(a) * 2.2, math.sin(a) * 2.2, seed + 4)))
            r = body_radius(max(0.1, min(2.2, zz))) + out + depth * (0.5 + 0.5 * math.cos(b)) + 0.02 * noise.noise(Vector((math.cos(a) * 3, math.sin(a) * 3, zz * 3 + seed)))
            verts.append((r * math.cos(a), r * math.sin(a), zz))
    for k in range(n):
        for j in range(m):
            a, b = k * m + j, ((k + 1) % n) * m + j
            faces.append((a, b, ((k + 1) % n) * m + (j + 1) % m, k * m + (j + 1) % m))
    return mesh(name, verts, faces, mat, subsurf=1)


def build_scarf(color="#8d9a6b"):
    m = material("bufanda", color, bump=0.34, scale=8.5, stretch=(1, 1, 1.25))
    return [
        band("vuelta-3", 0.385, 0.225, -0.01, 0, m, out=-0.015, depth=0.115, seed=3),
        band("vuelta-2", 0.715, 0.235, -0.02, 0, m, out=0.0, depth=0.15, seed=7),
        band("vuelta-1", 1.00, 0.17, 0.115, 0, m, out=-0.01, depth=0.205, seed=1, wave=0.035),
        leaf("punta-d", (0.60, 0.35, 0.42), (0.74, 0.30, 0.03), 0.17, m, curl=0.05),
        leaf("punta-i", (-0.55, 0.35, 0.35), (-0.50, 0.30, 0.04), 0.16, m, curl=0.05),
    ]


RING_Z = 0.86


def ring_y(z=RING_Z):
    return -(body_radius(z) + 0.215)


def torus(name, center, major, minor, mat, rot=(math.pi / 2, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=96, minor_segments=24, major_radius=major, minor_radius=minor, location=center, rotation=rot)
    ob = bpy.context.object
    ob.name = name
    ob.data.materials.append(mat)
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
    return ob


# ---------- la cara ----------


def on_body(x, z, lift=0.004):
    r = body_radius(z) + 0.012
    return Vector((x, -math.sqrt(max(r * r - x * x, 0.0)) - lift, z))


def patch(name, cx, cz, outline, mat, lift=0.006, rings=6):
    """Una pieza plana de la cara, pegada a la curva del cuerpo."""
    n, verts, faces = len(outline), [on_body(cx, cz, lift)], []
    for i in range(1, rings + 1):
        for x, z in outline:
            verts.append(on_body(cx + x * i / rings, cz + z * i / rings, lift * (1.0 if i < rings else 0.4)))
    for k in range(n):
        faces.append((0, 1 + k, 1 + (k + 1) % n))
    for i in range(rings - 1):
        for k in range(n):
            a, b = 1 + i * n + k, 1 + i * n + (k + 1) % n
            faces.append((a, a + n, b + n, b))
    return mesh(name, verts, faces, mat)


def egg(rx, rz, tilt=0.0, point=0.16, n=72):
    out = []
    for k in range(n):
        a = 2 * math.pi * k / n
        x, z = rx * math.cos(a) * (1 + point * math.sin(a)), rz * math.sin(a)
        out.append((x * math.cos(tilt) - z * math.sin(tilt), x * math.sin(tilt) + z * math.cos(tilt)))
    return out


EYE_X, EYE_Z = 0.39, 1.765


MOUTH_Z = 1.315


# ---------- escena ----------


def scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces, sc.cycles.diffuse_bounces = 5, 3
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = PX
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    w = bpy.data.worlds.new("mundo")
    sc.world = w
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.95, 0.94, 0.95, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.54

    def area(name, loc, size, power, color, target=(0, 0, 1.3)):
        l = bpy.data.lights.new(name, "AREA")
        l.size, l.energy, l.color = size, power, color
        o = bpy.data.objects.new(name, l)
        o.location = loc
        o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        sc.collection.objects.link(o)

    area("principal", (-2.8, -5.4, 5.0), 4.0, 215, (1.0, 0.95, 0.87))
    area("relleno", (4.2, -4.6, 2.0), 5.0, 120, (0.95, 0.96, 1.0))
    area("contra", (1.5, 4.8, 4.8), 3.0, 230, (1.0, 0.97, 0.92))
    # La luz del pecho: calienta la barbilla y la bufanda, como en el dibujo oficial.
    p = bpy.data.lights.new("pecho", "POINT")
    p.energy, p.color, p.shadow_soft_size = 9.5, (1.0, 0.76, 0.46), 0.16
    o = bpy.data.objects.new("pecho", p)
    o.location = (0, ring_y() - 0.30, RING_Z + 0.08)
    sc.collection.objects.link(o)

    cam = bpy.data.cameras.new("cam")
    cam.lens, cam.sensor_width = 120, 36
    cam.shift_y = 0.0
    co = bpy.data.objects.new("cam", cam)
    # El dibujo oficial: 720 px de lado, 200 px por unidad, el pie en y=690.
    dist = 120 / 36 * 3.42
    co.location = (0, -dist - 0.9, 1.62)
    co.rotation_euler = (math.pi / 2, 0, 0)
    sc.collection.objects.link(co)
    sc.camera = co
    return sc
