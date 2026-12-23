# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Las prendas, con sus mangas, sus costuras y la luz cosida al pecho.
"""
import math
import random

import bpy
from mathutils import Quaternion, Vector, noise

import modelo as M

ORIG = {k: getattr(M, k) for k in ("BODY", "EYE_X", "EYE_Z", "MOUTH_Z", "CAP", "CAP_PIVOT", "CAP_TILT")}
import premium as P  # noqa: E402

for _k, _v in ORIG.items():
    setattr(M, _k, _v)
import manos as V  # noqa: E402

LANA = "#efe6d6"
FRENTE = -math.pi / 2
PI = math.pi


def en(x, z, off):
    """Un punto de la ropa por delante: x hacia la derecha, medido sobre la tela."""
    return P.around_body(FRENTE + x / (M.body_radius(z) + max(0, off)), z, off)


# ---------- telas ----------


def tela(name, color, bump=0.08, scale=14, sheen=0.55, rough=0.92, mottle=0.08):
    return M.material(name, color, bump=bump, scale=scale, sheen=sheen, rough=rough, mottle=mottle, sss=0.02, stretch=(1, 1, 1))


def mezclilla(name, color):
    """Sarga: rayitas diagonales finas, más claras."""
    m = tela(name, color, bump=0.10, scale=20, sheen=0.25, mottle=0.16)
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    antes = b.inputs["Base Color"].links[0].from_socket
    co, mp, w, mix = n.new("ShaderNodeTexCoord"), n.new("ShaderNodeMapping"), n.new("ShaderNodeTexWave"), n.new("ShaderNodeMixRGB")
    mp.inputs["Rotation"].default_value = (0, math.radians(38), 0)
    link.new(co.outputs["Object"], mp.inputs["Vector"])
    link.new(mp.outputs["Vector"], w.inputs["Vector"])
    w.inputs["Scale"].default_value, w.inputs["Distortion"].default_value = 17, 0.4
    link.new(w.outputs["Fac"], mix.inputs["Fac"])
    link.new(antes, mix.inputs["Color1"])
    mix.inputs["Color2"].default_value = M.srgb(P.shade(color, 1.45))
    f = n.new("ShaderNodeMath")
    f.operation = "MULTIPLY"
    f.inputs[1].default_value = 0.42
    link.new(w.outputs["Fac"], f.inputs[0])
    link.new(f.outputs[0], mix.inputs["Fac"])
    link.new(mix.outputs[0], b.inputs["Base Color"])
    return m


def hule(name, color, rough=0.30, coat=0.55):
    m = M.flat(name, color, rough=rough)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.16
    b.inputs["Subsurface Weight"].default_value = 0.06
    b.inputs["Subsurface Radius"].default_value = (0.10, 0.08, 0.04)
    return m


def tenida(name, **k):
    """Una tela que toma el color de cada punto (rayas y dibujos)."""
    m = tela(name, "#ffffff", **k)
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    antes = b.inputs["Base Color"].links[0].from_socket
    at, mix = n.new("ShaderNodeAttribute"), n.new("ShaderNodeMixRGB")
    at.attribute_name, mix.blend_type = "tinte", "MULTIPLY"
    mix.inputs["Fac"].default_value = 1
    link.new(antes, mix.inputs["Color1"])
    link.new(at.outputs["Color"], mix.inputs["Color2"])
    link.new(mix.outputs[0], b.inputs["Base Color"])
    return m


def tine(ob, colores):
    c = ob.data.color_attributes.new("tinte", "FLOAT_COLOR", "POINT")
    c.data.foreach_set("color", [x for q in colores for x in q])
    return ob


# ---------- formas ----------


def canto(d, r):
    """Sube redondo desde el borde: 0 en el filo, 1 a la distancia r."""
    t = min(1.0, max(0.0, d / r))
    return math.sqrt(max(0.0, t * (2 - t)))


def prenda(name, mat, off=0.06, z0=0.13, z1=1.10, baja=0.05, n=260, filas=72, arruga=0.010, seed=0.0, abre=None, tinte=None, esc=2.2):
    """Tela alrededor del cuerpo. `abre(z)` deja una abertura por delante (medio ancho, en unidades)."""
    verts, faces, col = [], [], []
    m = n if abre is None else n + 1
    for i in range(filas + 1):
        u = i / filas
        for k in range(m):
            a = 2 * PI * k / n
            zz = z0 + (z1 - z0) * u
            if abre:
                h = abre(zz) / 0.97
                a = FRENTE + h + (2 * PI - 2 * h) * k / n
            top = z1 - baja * max(0.0, -math.sin(a)) ** 2
            z = z0 + (top - z0) * u
            d = off(a, z, u) if callable(off) else off
            e = min(u, 1 - u) * (top - z0)
            if abre:
                e = min(e, min(k, n - k) / n * 2 * PI * 0.95)
            d = -0.015 + (d + 0.015) * canto(e, 0.035)
            p = P.around_body(a, z, 0)
            w = noise.noise(Vector((p.x * esc + seed, p.y * esc, z * esc * 1.5))) + 0.5 * noise.noise(Vector((p.x * 5 + seed, p.y * 5, z * 3)))
            verts.append(P.around_body(a, z, d + arruga * w * canto(e, 0.10)))
            if tinte:
                col.append(tinte(a, z, u))
    for i in range(filas):
        for k in range(n if abre is None else n):
            a, b = i * m + k, i * m + (k + 1) % m if abre is None else i * m + k + 1
            faces.append((a, b, b + m, a + m))
    ob = M.mesh(name, verts, faces, mat)
    if tinte:
        tine(ob, col)
    return ob


def rollo(name, mat, zc, off, rz, ro, n=240, m=22, cuad=0.85, onda=None, a0=None, a1=None):
    """Un tubo alrededor del cuerpo: cuellos, dobladillos, capuchas y acolchados. Todo puede depender del ángulo."""
    F = [q if callable(q) else (lambda a, q=q: q) for q in (zc, off, rz, ro)]
    abierto = a0 is not None
    verts, faces = [], []
    for k in range(n + (1 if abierto else 0)):
        a = 2 * PI * k / n if not abierto else a0 + (a1 - a0) * k / n
        z_, o_, h_, w_ = (f(a) for f in F)
        t = 1.0 if not abierto else canto(min(k, n - k) / n * abs(a1 - a0) * 0.95, 0.05)
        for j in range(m):
            b = 2 * PI * j / m
            s, c = math.sin(b), math.cos(b)
            k_ = onda(a, b) if onda else 1.0
            z = z_ + math.copysign(abs(s) ** cuad, s) * h_ * t
            verts.append(P.around_body(a, max(0.03, min(2.2, z)), o_ + c * w_ * k_ * t))
    q = n
    for k in range(q):
        for j in range(m):
            k1 = (k + 1) % n if not abierto else k + 1
            faces.append((k * m + j, k1 * m + j, k1 * m + (j + 1) % m, k * m + (j + 1) % m))
    if abierto:
        faces += [tuple(range(m)), tuple(n * m + j for j in range(m))[::-1]]
    return M.mesh(name, verts, faces, mat)


def canale(costillas, fuerza=0.35):
    return lambda a, b: 1 + fuerza * (abs(math.cos(costillas / 2 * a)) ** 0.6 - 0.6) * max(0.0, math.cos(b)) ** 0.5


def parche(name, mat, cx, cz, w, h, off=0.09, grosor=0.03, redondo=0.62, g=30, arriba=1.0, pico=0.0):
    """Una pieza cosida por delante: bolsillos, petos y solapas. `arriba` estrecha el borde de arriba."""
    verts, faces = [], []
    for i in range(g + 1):
        v = i / g * 2 - 1
        for j in range(g + 1):
            u = j / g * 2 - 1
            x = u * math.sqrt(1 - redondo * v * v / 2) * w / 2 * (1 + (arriba - 1) * (v + 1) / 2)
            z = v * math.sqrt(1 - redondo * u * u / 2) * h / 2
            if pico and v < 0:
                z -= pico * (1 - abs(u)) * -v
            e = (1 - max(abs(u), abs(v))) * min(w, h) / 2
            verts.append(en(cx + x, cz + z, off - 0.02 + (grosor + 0.02) * canto(e, 0.028)))
    for i in range(g):
        for j in range(g):
            a = i * (g + 1) + j
            faces.append((a, a + 1, a + g + 2, a + g + 1))
    return M.mesh(name, verts, faces, mat)


def contorno(cx, cz, w, h, redondo=0.62, arriba=1.0, k=0.86, n=72, cierra=True):
    """El borde de un parche, un poco hacia dentro: por ahí va la costura."""
    out = []
    for i in range(n + (1 if cierra else 0)):
        t = i / n * 4
        q, f = int(t) % 4, (t % 1) * 2 - 1
        u, v = [(f, -1), (1, f), (-f, 1), (-1, -f)][q]
        x = u * math.sqrt(1 - redondo * v * v / 2) * w / 2 * k * (1 + (arriba - 1) * (v + 1) / 2)
        z = v * math.sqrt(1 - redondo * u * u / 2) * h / 2 * (1 - (1 - k) * w / h)
        out.append((cx + x, cz + z))
    return out


def costura(pts, color="#e8c27a", r=0.0075, largo=0.034, hueco=0.024):
    """Puntadas: capsulitas seguidas a lo largo de una línea."""
    m = tela("hilo", color, bump=0.05, sheen=0.3)
    q = P.resample(pts, 0.006)
    a, b = max(2, round(largo / 0.006)), max(1, round(hueco / 0.006))
    parts, i = [], 0
    while i + a < len(q):
        parts.append(P.yarn([q[i], q[i + a // 2], q[i + a]], r, m, plies=1, seg=8, step=0.008, taper=0.012))
        i += a + b
    return une(parts, "costura")


def une(parts, name):
    """Junta mallas del mismo material en un solo objeto."""
    if not parts:
        return []
    verts, faces = [], []
    for ob in parts:
        b = len(verts)
        verts += [ob.matrix_world @ v.co for v in ob.data.vertices]
        faces += [tuple(b + i for i in p.vertices) for p in ob.data.polygons]
    mat = parts[0].data.materials[0]
    for ob in parts:
        bpy.data.objects.remove(ob, do_unlink=True)
    return M.mesh(name, verts, faces, mat)


def boton(x, z, off, r, mat, hoyos=True, hondo=0.35):
    c = en(x, z, off)
    n_ = (c - Vector((0, 0, c.z))).normalized()
    ob = M.blob("boton", (0, 0, 0), (r, r, r * hondo), mat, wob=0)
    ob.matrix_world = __import__("mathutils").Matrix.Translation(c) @ n_.to_track_quat("Z", "Y").to_matrix().to_4x4()
    parts = [ob]
    if hoyos:
        ring = P.yarn([c + n_ * (r * hondo * 0.72) + (Vector((0, 0, 1)) * math.sin(t) + n_.cross(Vector((0, 0, 1))) * math.cos(t)) * r * 0.70 for t in [2 * PI * i / 24 for i in range(25)]], r * 0.17, mat, plies=1, seg=8, step=0.01, closed=True)
        parts.append(ring)
    return parts


# Dónde quedó la última luz cosida: la app la pone encima de cada prenda en su sitio.
LUZ = {}


def luz(off, tela_, z=0.80, r=0.165, orilla=0.034, cabos=1, puntadas=None, cx=0.0, cal=("#e8892a", "#ffe9bf")):
    """
    La luz de NIDO, cosida a la prenda: una ventanita redonda que sigue la curva de la tela,
    con la orilla del mismo material y la luz saliendo de dentro.
    """
    P0 = lambda q, t, o: en(cx + q * math.cos(t), z + q * math.sin(t), o)  # noqa: E731
    LUZ.update(z=z, r=r, off=off)
    N, parts = 96, []
    m = bpy.data.materials.new("luz")
    m.use_nodes = True
    n, link = m.node_tree.nodes, m.node_tree.links
    b = n["Principled BSDF"]
    at = n.new("ShaderNodeAttribute")
    at.attribute_name = "luz"
    sep = n.new("ShaderNodeSeparateColor")
    link.new(at.outputs["Color"], b.inputs["Emission Color"])
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    b.inputs["Emission Strength"].default_value = 1.0
    b.inputs["Roughness"].default_value = 0.25
    link.new(at.outputs["Alpha"], b.inputs["Alpha"])
    n.remove(sep)
    fuera, claro = M.srgb(cal[0]), M.srgb(cal[1])
    # (radio, color, opacidad): el centro tibio, el aro encendido y el filo ámbar.
    medio = tuple(x * 0.72 + y * 0.28 for x, y in zip(fuera, claro))
    pasos = [(0.0, medio, 1), (0.35, medio, 1), (0.62, fuera, 1), (0.675, fuera, 1), (0.715, claro, 1), (0.86, claro, 1), (0.915, fuera, 1), (1.05, tuple(x * 0.80 for x in fuera[:3]) + (1,), 1)]
    verts, faces, col, R = [], [], [], 44
    for i in range(R + 1):
        q = 1.05 * i / R
        for k in range(len(pasos) - 1):
            if pasos[k][0] <= q <= pasos[k + 1][0] + 1e-9:
                f = (q - pasos[k][0]) / (pasos[k + 1][0] - pasos[k][0])
                f = f * f * (3 - 2 * f)
                c = [x + (y - x) * f for x, y in zip(pasos[k][1][:3], pasos[k + 1][1][:3])]
                al = pasos[k][2] + (pasos[k + 1][2] - pasos[k][2]) * f
                break
        alto = 0.010 * math.exp(-(((q - 0.78) / 0.13) ** 2))
        for j in range(N):
            verts.append(P0(r * q, 2 * PI * j / N, off + 0.004 + alto))
            col.append((*c, al))
    for i in range(R):
        for j in range(N):
            faces.append((i * N + j, i * N + (j + 1) % N, (i + 1) * N + (j + 1) % N, (i + 1) * N + j))
    ob = M.mesh("luz", verts, faces, m)
    c = ob.data.color_attributes.new("luz", "FLOAT_COLOR", "POINT")
    c.data.foreach_set("color", [x for q in col for x in q])
    parts.append(ob)
    parts.append(P.yarn([P0(r + orilla * 0.80, 2 * PI * j / 60, off + orilla * 0.30) for j in range(61)], orilla, tela_, plies=cabos, pitch=0.15, seg=20, step=0.012, closed=True))
    if puntadas:
        parts.append(costura([P0(r + orilla * 2.7, 2 * PI * j / 72, off + 0.003) for j in range(73)], puntadas, r=0.0068, largo=0.030, hueco=0.024))
    return parts


# ---------- brazos y mangas ----------


# Cómo tiene puesto cada brazo: a los lados, delante (para sostener algo con las dos manos) o arriba (saluda).
POSE = {-1: "lado", 1: "lado"}
CAMINO = {
    "lado": ((1.32, 1.06, 0.06), (1.20, 0.945, 0.215), (1.035, 0.775, 0.300)),
    "frente": ((1.32, 1.05, 0.06), (1.05, 0.860, 0.290), (0.560, 0.690, 0.400)),
    "arriba": ((1.34, 1.02, 0.05), (1.44, 1.120, 0.255), (1.500, 1.360, 0.360)),
}


# Del brazo caído al brazo en alto: cuánto lleva hecho cada postura del medio.
SUBIDA = {"sube1": 0.25, "sube2": 0.5, "sube3": 0.75}

BRAZO = 0.045


def huesos(s, off, pose):
    """Hombro, codo y muñeca. A medio subir giran el hombro y el codo, y cada tramo conserva su largo."""
    de = lambda k: [P.around_body(FRENTE + s * a, z, o + off) for a, z, o in CAMINO[k]]  # noqa: E731
    if pose not in SUBIDA:
        return de(pose)
    t, a, b = SUBIDA[pose], de("lado"), de("arriba")
    out = [a[0].lerp(b[0], t)]
    for i in (0, 1):
        u, v = a[i + 1] - a[i], b[i + 1] - b[i]
        giro = Quaternion().slerp(u.rotation_difference(v), t)
        out.append(out[-1] + (giro @ u.normalized()) * (u.length + (v.length - u.length) * t))
    return out


def eje(s, off=0.0):
    return P.resample(huesos(s, off, POSE[s]), 0.012)


def r_brazo(t):
    """El hombro redondo, la muñeca un poco más fina."""
    return 0.146 + 0.010 * t - 0.020 * math.exp(-(((t - 0.72) / 0.16) ** 2))


def punta(s, off=0.0):
    """El centro de la mano, hacia dónde apunta el brazo y hacia dónde queda el pulgar."""
    q = eje(s, off)
    d = (q[-1] - q[-6]).normalized()
    c = q[-1] + d * 0.020
    dentro = Vector((-s, 0, 0.55))
    dentro = (dentro - d * dentro.dot(d)).normalized()
    return c, d, dentro


def manos(off=0.0, color=LANA, desde=0.0):
    """Las dos manos con su brazo; `desde` quita el tramo de brazo que tapa la manga."""
    out = []
    for s in (-1, 1):
        q = eje(s, off)[::3]
        t0, q = desde, q[int(len(q) * desde) :]
        k = len(q)
        c, d, dentro = punta(s, off)
        pulgar = P.resample([c + dentro * 0.090 - d * 0.045 + Vector((0, -0.050, 0)), c + dentro * 0.165 - d * 0.030 + Vector((0, -0.075, 0)), c + dentro * 0.205 + d * 0.012 + Vector((0, -0.085, 0))], 0.015)
        pieza = [P.tube(q, [r_brazo(t0 + (1 - t0) * i / (k - 1)) for i in range(k)], n=28), P.tube(pulgar, [0.066 - 0.008 * i / (len(pulgar) - 1) for i in range(len(pulgar))], n=20)]
        out.append(V.blend(pieza, [(q[0], 0.136 if not desde else 0.106), (c, 0.184), (c + d * 0.030, 0.172), (pulgar[-1], 0.058)], f"mano-{s}", V.skin("mano", color), smooth=14))
    return out


def tubo(name, mat, q, radio, n=48, tinte=None):
    """Tubo por un camino; `radio(t, ang)` con t de 0 a 1."""
    verts, faces, col, u, k = [], [], [], None, len(q)
    for i, p in enumerate(q):
        t = (q[min(k - 1, i + 1)] - q[max(0, i - 1)]).normalized()
        u = (t.orthogonal() if u is None else u - t * u.dot(t)).normalized()
        v = t.cross(u)
        for j in range(n):
            a = 2 * PI * j / n
            verts.append(p + (u * math.cos(a) + v * math.sin(a)) * radio(i / (k - 1), a))
            if tinte:
                col.append(tinte(i / (k - 1)))
    for i in range(k - 1):
        for j in range(n):
            faces.append((i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j))
    faces += [tuple(range(n))[::-1], tuple((k - 1) * n + j for j in range(n))]
    ob = M.mesh(name, verts, faces, mat)
    if tinte:
        tine(ob, col)
    return ob


def manga(s, mat, off=0.0, hasta=0.62, gruesa=0.030, tinte=None, forma=None):
    q = eje(s, off)
    q = q[: max(4, int(len(q) * hasta))]
    d = (q[0] - q[1]).normalized()
    # El hombro se cierra redondo por detrás.
    antes = [q[0] + d * (0.150 * (1 - i / 9)) for i in range(9)]
    k0, q = len(antes), antes + q
    k = len(q)

    def radio(t, a):
        i = t * (k - 1)
        base = r_brazo(max(0, (i - k0) / (k - k0)) * hasta) + gruesa
        if i < k0:
            base *= math.sqrt(max(0.02, 1 - (1 - i / k0) ** 2))
        return base * (forma(t, a) if forma else 1.0)

    return tubo(f"manga-{s}", mat, q, radio, tinte=tinte)


def puno(s, mat, off=0.0, en_=0.62, alto=0.075, gruesa=0.048, costillas=0):
    q = eje(s, off)
    c = int(len(q) * en_)
    h = max(2, int(alto / 0.012 / 2))
    q = q[max(0, c - h) : c + h + 1]

    def radio(t, a):
        e = math.sqrt(max(0.0, 1 - abs(2 * t - 1) ** 4))
        w = 1 + (0.055 * (abs(math.cos(costillas / 2 * a)) ** 0.6 - 0.6) if costillas else 0)
        return (r_brazo(en_) + 0.004 + gruesa * e) * w

    return tubo(f"puno-{s}", mat, q, radio, n=96 if costillas else 48)


def ambos(f, *a, **k):
    return [f(s, *a, **k) for s in (-1, 1)]


# ---------- las prendas: cada una devuelve torso, mangas y manos por separado ----------


def sueter(c="#8d9a6b"):
    """Suéter de punto grueso, con canalé en cuello, bajo y puños."""
    claro, medio = P.wool_mat("canale", c, bump=0.12), [P.wool_mat(f"punto-{i}", P.shade(c, k), bump=0.12) for i, k in enumerate((0.95, 1.0, 1.05))]
    fondo = M.material("fondo", P.shade(c, 0.40), bump=0.2, scale=9)
    torso = [prenda("fondo", fondo, 0.030, 0.15, 1.06, arruga=0)]
    rnd, cols, rows, z0, dz = random.Random(3), 44, 8, 0.262, 0.108
    puntos = {m: [] for m in range(3)}
    for j in range(rows):
        for i in range(cols):
            a, half = 2 * PI * (i + 0.5) / cols, PI / cols
            for lado in (-1, 1):
                pts = []
                for t in (0.0, 0.3, 0.65, 1.0):
                    b = a + lado * half * (0.86 * (1 - t) ** 0.9 + 0.10)
                    z = z0 + dz * j + dz * (0.86 - 1.28 * t)
                    z -= 0.045 * max(0.0, -math.sin(b)) ** 2 * (j / (rows - 1)) ** 2
                    pts.append(P.around_body(b, z, 0.044 + 0.034 * math.sin(PI * (0.15 + 0.7 * t))))
                m = rnd.randrange(3)
                puntos[m].append(P.yarn(pts, 0.0390, medio[m], pitch=0.26, seg=14, step=0.024, taper=0.05))
    torso += [une(p, f"puntos-{m}") for m, p in puntos.items()]
    torso.append(rollo("bajo", claro, 0.165, 0.040, 0.075, 0.062, onda=canale(76), n=912))
    torso.append(rollo("cuello", claro, lambda a: 1.085 - 0.045 * max(0, -math.sin(a)) ** 2, 0.030, 0.070, 0.078, onda=canale(68), n=816))
    mangas = []
    for s in (-1, 1):
        vueltas = lambda t, a: 1 + 0.075 * abs(math.sin(PI * 7.5 * t)) ** 0.7 + 0.018 * math.sin(14 * a + 40 * t)  # noqa: E731
        mangas += [manga(s, medio[1], BRAZO, 0.60, 0.026, forma=vueltas), puno(s, claro, BRAZO, 0.62, 0.095, 0.052, costillas=34)]
    return torso + luz(0.112, claro, r=0.175, orilla=0.040, cabos=3), mangas, manos(BRAZO)


def sudadera(c="#cf7f69"):
    """Sudadera con capucha, bolsillo canguro y cordones."""
    m, res = tela("felpa", c), tela("canale", P.shade(c, 0.90), bump=0.10)
    torso = [prenda("torso", m, lambda a, z, u: 0.075 + 0.022 * math.sin(PI * u), 0.17, 1.08, arruga=0.020, seed=4)]
    torso.append(rollo("bajo", res, 0.165, 0.042, 0.070, 0.055, onda=canale(90, 0.20), n=900))
    atras = lambda a: max(0.0, 0.5 + 0.5 * math.sin(a))  # noqa: E731
    torso.append(rollo("capucha", m, lambda a: 1.105 - 0.050 * max(0, -math.sin(a)) ** 2 + 0.050 * atras(a) ** 2, lambda a: 0.060 + 0.085 * atras(a), lambda a: 0.068 + 0.085 * atras(a), lambda a: 0.082 + 0.085 * atras(a)))
    torso.append(parche("bolsillo", m, 0, 0.415, 0.86, 0.34, off=0.093, grosor=0.030, redondo=0.55, arriba=0.66))
    torso.append(costura([en(x, z, 0.128) for x, z in contorno(0, 0.415, 0.86, 0.34, 0.55, 0.66, k=0.90)], P.shade(c, 1.35), r=0.006))
    cord, punta = tela("cordon", "#f3e9d8", bump=0.05), M.flat("herrete", "#d9a441", rough=0.3)
    for s in (-1, 1):
        pts = [en(s * 0.155, 1.045, 0.135), en(s * 0.200, 0.985, 0.150), en(s * 0.262, 0.86, 0.122), en(s * 0.270, 0.72, 0.120), en(s * 0.262, 0.635, 0.122)]
        torso += [P.yarn(pts, 0.0165, cord, plies=2, pitch=0.07, seg=14, step=0.010, taper=0.01), P.yarn([pts[-1], en(s * 0.260, 0.575, 0.122)], 0.020, punta, plies=1, seg=12, step=0.01, taper=0.012)]
    pliegue = lambda t, a: 1 + 0.030 * math.sin(26 * t + 2 * math.cos(a)) * t  # noqa: E731
    mangas = ambos(manga, m, BRAZO, 0.62, 0.036, forma=pliegue) + ambos(puno, res, BRAZO, 0.64, 0.085, 0.040, costillas=40)
    return torso + luz(0.100, res, z=0.830, r=0.150, orilla=0.026, puntadas=P.shade(c, 1.45)), mangas, manos(BRAZO)


def rayas(c1, c2, paso=0.118, fase=0.0, parte=0.42):
    a, b = M.srgb(c1), M.srgb(c2)
    return lambda x: b if ((x + fase) / paso) % 1.0 < parte else a


def overol(c="#5f86ab", raya="#d9983f"):
    """Overol de mezclilla sobre una camiseta de rayas."""
    camiseta, denim = tenida("camiseta"), mezclilla("mezclilla", c)
    laton = M.flat("laton", "#d3a24a", rough=0.28)
    laton.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.85
    r = rayas("#f6eddc", raya)
    torso = [prenda("camiseta", camiseta, 0.040, 0.45, 1.10, filas=160, arruga=0.008, tinte=lambda a, z, u: r(z))]
    torso.append(rollo("cuello", tela("cuello", "#f6eddc"), lambda a: 1.085 - 0.050 * max(0, -math.sin(a)) ** 2, 0.028, 0.034, 0.044))
    torso.append(prenda("pantalon", denim, lambda a, z, u: 0.082 + 0.018 * math.sin(PI * u), 0.115, 0.665, baja=-0.02, arruga=0.018, seed=2))
    torso.append(rollo("cinturilla", denim, lambda a: 0.655 + 0.02 * max(0, -math.sin(a)) ** 2, 0.066, 0.036, 0.036))
    torso.append(parche("peto", denim, 0, 0.800, 0.80, 0.47, off=0.070, grosor=0.034, redondo=0.40, arriba=0.80))
    torso.append(costura([en(x, z, 0.108) for x, z in contorno(0, 0.800, 0.80, 0.47, 0.40, 0.80, k=0.91)]))
    for s in (-1, 1):
        a = lambda x, z, o: P.around_body(FRENTE + s * x, z, o)  # noqa: E731
        torso.append(P.yarn([en(s * 0.262, 0.955, 0.100), en(s * 0.300, 1.02, 0.090), a(0.62, 1.085, 0.085), a(1.05, 1.125, 0.085), a(1.6, 1.15, 0.08)], 0.052, denim, plies=1, seg=20, step=0.03, taper=0.02, flat=0.42))
        torso += boton(s * 0.262, 0.952, 0.128, 0.046, laton)
        torso.append(parche("bolsillo", denim, s * 0.60, 0.44, 0.30, 0.26, off=0.092, grosor=0.026, redondo=0.45))
        torso.append(costura([en(x, z, 0.122) for x, z in contorno(s * 0.60, 0.44, 0.30, 0.26, 0.45, k=0.86)]))
        # La vuelta del pantalón, sobre cada pie.
        pie = Vector((s * 0.37, -0.40, 0.165))
        torso.append(P.yarn([pie + Vector((0.265 * math.cos(t), 0.285 * math.sin(t), 0.012 * math.sin(3 * t))) for t in [2 * PI * i / 40 for i in range(41)]], 0.050, mezclilla("vuelta", P.shade(c, 1.35)), plies=1, seg=16, step=0.03, closed=True))
    mangas = ambos(manga, camiseta, BRAZO, 0.50, 0.024, tinte=lambda t: r(t * 0.42 + 0.03)) + ambos(puno, tela("cuello-2", "#f6eddc"), BRAZO, 0.51, 0.045, 0.034)
    return torso + luz(0.108, denim, z=0.800, r=0.142, orilla=0.026, puntadas="#e8c27a"), mangas, manos(BRAZO)


def impermeable(c="#e8ae35"):
    """Impermeable amarillo, con vuelo abajo, broches y tapas en los bolsillos."""
    m, oscuro = hule("hule", c), hule("hule-2", P.shade(c, 0.80))
    broche = M.flat("broche", "#fbf3e2", rough=0.25)
    torso = [prenda("abrigo", m, lambda a, z, u: 0.075 + 0.105 * (1 - u) ** 1.6 + 0.012 * math.sin(9 * a) * (1 - u) ** 2, 0.115, 1.075, arruga=0.014, seed=9)]
    torso.append(rollo("bajo", oscuro, 0.140, lambda a: 0.158 + 0.012 * math.sin(9 * a), 0.020, 0.026))
    torso.append(parche("tapeta", m, 0.0, 0.575, 0.205, 0.86, off=0.105, grosor=0.030, redondo=0.10, g=44))
    for z in (0.545, 0.330):
        torso += boton(0, z, 0.150 + 0.055 * (1 - (z - 0.115) / 0.96) ** 1.6, 0.050, broche)
    for s in (-1, 1):
        torso.append(parche("bolsillo", m, s * 0.47, 0.375, 0.34, 0.27, off=0.118, grosor=0.030, redondo=0.35))
        torso.append(parche("tapa", oscuro, s * 0.47, 0.485, 0.37, 0.115, off=0.142, grosor=0.028, redondo=0.35))
        # Las puntas del cuello.
        torso.append(parche("solapa", oscuro, s * 0.245, 0.985, 0.42, 0.165, off=0.092, grosor=0.030, redondo=0.50, pico=0.05))
    torso.append(rollo("cuello", oscuro, lambda a: 1.080 - 0.040 * max(0, -math.sin(a)) ** 2, 0.045, 0.058, 0.060))
    ancho = lambda t, a: 1 + 0.05 * t  # noqa: E731
    mangas = ambos(manga, m, BRAZO, 0.64, 0.034, forma=ancho) + ambos(puno, oscuro, BRAZO, 0.64, 0.055, 0.052)
    return torso + luz(0.140, oscuro, z=0.790, r=0.150, orilla=0.034), mangas, manos(BRAZO)


def explorador(c="#ab8f60", pan="#c4573f"):
    """Chaleco con bolsillos sobre camisa clara, y pañuelo sujeto con la luz."""
    camisa, chaleco, orilla = tela("camisa", "#cfd8cf"), mezclilla("chaleco", c), tela("orilla", P.shade(c, 0.72))
    torso = [prenda("camisa", camisa, 0.035, 0.13, 1.09, arruga=0.010)]
    abre = lambda z: 0.085 + 0.16 * max(0, (z - 0.62) / 0.46) ** 1.5  # noqa: E731
    torso.append(prenda("chaleco", chaleco, lambda a, z, u: 0.082 + 0.012 * math.sin(PI * u), 0.155, 1.085, baja=0.02, arruga=0.014, abre=abre, seed=6))
    for s in (-1, 1):
        torso.append(P.yarn([en(s * (abre(z) + 0.008), z, 0.092) for z in [0.170 + 0.87 * i / 24 for i in range(25)]], 0.0165, orilla, plies=1, seg=12, step=0.02))
        for cz, w, h in ((0.360, 0.37, 0.30),):
            torso.append(parche("bolsillo", chaleco, s * 0.395, cz, w, h, off=0.090, grosor=0.040, redondo=0.35))
            torso.append(parche("tapa", chaleco, s * 0.395, cz + 0.125, w + 0.03, 0.12, off=0.128, grosor=0.026, redondo=0.35))
            torso.append(costura([en(x, z, 0.158) for x, z in contorno(s * 0.395, cz + 0.125, w + 0.03, 0.12, 0.35, k=0.90)], "#f0dcae", r=0.006))
            torso += boton(s * 0.395, cz + 0.100, 0.160, 0.026, M.flat("boton", "#6e4f33", rough=0.4), hoyos=False)
    torso.append(rollo("bajo", orilla, 0.158, 0.080, 0.018, 0.022, a0=FRENTE + 0.10, a1=FRENTE + 2 * PI - 0.10))
    p = tela("panuelo", pan, bump=0.10)
    torso.append(rollo("panuelo", p, lambda a: 1.085 - 0.070 * max(0, -math.sin(a)) ** 2, 0.052, 0.062, 0.074, onda=lambda a, b: 1 + 0.10 * math.sin(7 * a + 2 * b)))
    for s, l in ((-1, 0.30), (1, 0.27)):
        q = [en(s * 0.02, 0.915, 0.120), en(s * 0.085, 0.80, 0.130), en(s * 0.165, 0.915 - l, 0.112)]
        torso.append(P.yarn(q, 0.074, p, plies=1, seg=18, step=0.02, taper=0.20, flat=0.36))
    mangas = ambos(manga, camisa, BRAZO, 0.60, 0.028) + ambos(puno, camisa, BRAZO, 0.61, 0.060, 0.044)
    return torso + luz(0.165, tela("cuero", "#8a5a36", rough=0.6), z=0.900, r=0.112, orilla=0.030), mangas, manos(BRAZO)


def chamarra(c="#3f6e5a"):
    """Chamarra acolchada: vueltas gorditas, cierre y cuello alto."""
    m, forro = M.material("nylon", c, rough=0.52, bump=0.10, scale=7, sheen=0.25, mottle=0.10, stretch=(1, 1, 2.4)), tela("forro", "#efe2c8")
    torso = []
    for i, z in enumerate((0.225, 0.420, 0.615, 0.810, 0.990)):
        arr = lambda a, b, i=i: 1 + 0.10 * noise.noise(Vector((math.cos(a) * 5, math.sin(a) * 5, i * 3.1 + math.sin(b)))) + 0.05 * math.sin(46 * a + i) * abs(math.sin(b)) ** 3  # noqa: E731
        torso.append(rollo(f"vuelta-{i}", m, lambda a, z=z: z - 0.030 * max(0, -math.sin(a)) ** 2 * (z / 1.0) ** 2, 0.030, 0.104, 0.120, onda=arr, n=300, m=26, cuad=0.72))
    torso.append(rollo("cuello", m, lambda a: 1.125 - 0.055 * max(0, -math.sin(a)) ** 2, 0.040, 0.066, 0.092))
    torso.append(rollo("forro", forro, lambda a: 1.170 - 0.055 * max(0, -math.sin(a)) ** 2, 0.018, 0.034, 0.055))
    metal = M.flat("cierre", "#cfd3d2", rough=0.25)
    metal.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.8
    torso.append(parche("cinta", tela("cinta", P.shade(c, 0.62)), 0, 0.60, 0.085, 0.95, off=0.128, grosor=0.028, redondo=0.05, g=40))
    dientes = [P.yarn([en(-0.021, z, 0.160), en(0.021, z, 0.160)], 0.0085, metal, plies=1, seg=8, step=0.01, taper=0.004) for z in [0.15 + 0.0235 * i for i in range(39)]]
    torso.append(une(dientes, "dientes"))
    infla = lambda t, a: 1 + 0.105 * (abs(math.sin(PI * 3.4 * t)) ** 0.55 - 0.5)  # noqa: E731
    mangas = ambos(manga, m, BRAZO, 0.64, 0.052, forma=infla) + ambos(puno, tela("canale", P.shade(c, 0.75)), BRAZO, 0.66, 0.055, 0.034, costillas=36)
    return torso + luz(0.158, m, z=0.800, r=0.160, orilla=0.040), mangas, manos(BRAZO)


def estrella(cx, cz, r, mat, off, giro=0.0):
    pts = [(cx + (r if i % 2 == 0 else r * 0.48) * math.cos(giro + PI / 2 + PI * i / 5), cz + (r if i % 2 == 0 else r * 0.48) * math.sin(giro + PI / 2 + PI * i / 5)) for i in range(10)]
    verts = [en(cx, cz, off + 0.014)] + [en(x, z, off) for x, z in pts]
    ob = M.mesh("estrella", verts, [(0, 1 + i, 1 + (i + 1) % 10) for i in range(10)], mat, smooth=False)
    so = ob.modifiers.new("grueso", "SOLIDIFY")
    so.thickness = 0.012
    bv = ob.modifiers.new("canto", "BEVEL")
    bv.width, bv.segments = 0.006, 2
    return ob


def pijama(c="#4f5c86"):
    """Pijama de noche: vivos claros, botones y estrellitas."""
    m, vivo, oro = tela("franela", c), tela("vivo", "#f3e8d2"), tela("oro", "#efc868", bump=0.05)
    torso = [prenda("camisa", m, lambda a, z, u: 0.055 + 0.030 * (1 - u), 0.125, 1.085, arruga=0.016, seed=8)]
    torso.append(rollo("bajo", vivo, 0.140, 0.078, 0.013, 0.018))
    torso.append(parche("tapeta", m, 0, 0.56, 0.150, 0.84, off=0.072, grosor=0.022, redondo=0.06, g=40))
    for s in (-1, 1):
        torso.append(P.yarn([en(s * 0.078, z, 0.090) for z in [0.155 + 0.80 * i / 20 for i in range(21)]], 0.0105, vivo, plies=1, seg=10, step=0.02))
        torso.append(parche("solapa", m, s * 0.225, 0.990, 0.40, 0.165, off=0.078, grosor=0.028, redondo=0.45, pico=0.06))
        torso.append(P.yarn([en(x, z, 0.106) for x, z in [(s * (0.225 + u * 0.19), 0.990 - 0.078 - 0.055 * (1 - abs(u))) for u in [i / 8 - 1 for i in range(17)]]], 0.0105, vivo, plies=1, seg=10, step=0.02))
    for z in (0.545, 0.375, 0.215):
        torso += boton(0, z, 0.102, 0.034, vivo)
    rnd = random.Random(5)
    for x, z in ((-0.30, 0.74), (-0.56, 0.56), (-0.27, 0.42), (-0.52, 0.27), (0.33, 0.62), (0.60, 0.77), (0.55, 0.42), (0.28, 0.27), (-0.76, 0.80), (0.82, 0.58), (-0.82, 0.40), (0.80, 0.27)):
        torso.append(estrella(x, z, rnd.uniform(0.040, 0.062), oro, 0.094, rnd.uniform(-0.4, 0.4)))
    mangas = ambos(manga, m, BRAZO, 0.62, 0.032) + ambos(puno, vivo, BRAZO, 0.63, 0.032, 0.040)
    return torso + luz(0.100, vivo, z=0.790, r=0.150, orilla=0.018), mangas, manos(BRAZO)


def delantal(c="#efe3cb"):
    """Delantal de cocina sobre camiseta de rayas azules."""
    camiseta, lino = tenida("camiseta"), tela("lino", c, bump=0.12, scale=9)
    r = rayas("#f7f1e4", "#6d8fae")
    torso = [prenda("camiseta", camiseta, 0.045, 0.13, 1.10, filas=170, arruga=0.008, tinte=lambda a, z, u: r(z))]
    torso.append(rollo("cuello", tela("cuello", "#f7f1e4"), lambda a: 1.085 - 0.050 * max(0, -math.sin(a)) ** 2, 0.030, 0.034, 0.044))
    torso.append(parche("delantal", lino, 0, 0.560, 1.24, 0.90, off=0.070, grosor=0.026, redondo=0.42, arriba=0.60, g=44))
    torso.append(parche("bolsillo", lino, 0, 0.355, 0.62, 0.24, off=0.094, grosor=0.024, redondo=0.45))
    torso.append(costura([en(x, z, 0.122) for x, z in contorno(0, 0.355, 0.62, 0.24, 0.45, k=0.92)], "#b8763f", r=0.0065))
    for s in (-1, 1):
        a = lambda x, z, o: P.around_body(FRENTE + s * x, z, o)  # noqa: E731
        torso.append(P.yarn([en(s * 0.300, 0.965, 0.088), a(0.52, 1.06, 0.080), a(1.0, 1.12, 0.080), a(1.6, 1.15, 0.075)], 0.030, lino, plies=1, seg=16, step=0.03, taper=0.02, flat=0.5))
        torso.append(P.yarn([en(s * 0.600, 0.50, 0.090), a(0.95, 0.52, 0.070), a(1.6, 0.54, 0.065)], 0.026, lino, plies=1, seg=16, step=0.03, taper=0.02, flat=0.5))
    mangas = ambos(manga, camiseta, BRAZO, 0.50, 0.026, tinte=lambda t: r(t * 0.42 + 0.03)) + ambos(puno, tela("cuello-2", "#f7f1e4"), BRAZO, 0.51, 0.045, 0.036)
    return torso + luz(0.098, lino, z=0.800, r=0.142, orilla=0.026, puntadas="#b8763f"), mangas, manos(BRAZO)


def rescate(c="#cf5538"):
    """La chamarra en rojo, con franjas que brillan."""
    torso, mangas, m = chamarra(c)
    f = M.flat("franja", "#f3efdf", rough=0.35)
    for z, o in ((0.322, 0.128),):
        torso.append(rollo("franja", f, lambda a, z=z: z - 0.004 * max(0, -math.sin(a)) ** 2, o, 0.034, 0.020))
    return torso, mangas, m


def bufanda(c="#8d9a6b"):
    """La bufanda de siempre: tres vueltas de lana y los brazos al aire."""
    M_ = M.material
    M.material = lambda name, color, **k: M_(name, color, **{**k, "bump": min(k.get("bump", 0.25), 0.13)})
    torso = M.build_scarf(c)
    M.material = M_
    torso += P.fuzz(torso[:3], c, length=0.030, density=5200)
    return torso + luz(0.205, P.wool_mat("orilla", c, bump=0.12), z=0.840, r=0.170, orilla=0.036, cabos=3), [], manos(BRAZO + 0.03)


ROPA = {"sueter": sueter, "sudadera": sudadera, "overol": overol, "impermeable": impermeable, "explorador": explorador, "chamarra": chamarra, "pijama": pijama, "delantal": delantal, "rescate": rescate, "bufanda": bufanda}


# ---------- el resto del muñeco ----------


def cuerpo(color=LANA):
    m = M.material("cuerpo", color, bump=0.08, scale=8.5, sss=0.12, sheen=0.7, mottle=0.10)
    return [M.lathe("cuerpo", M.BODY, m, wob=0.014, seed=3.1), *[M.blob("pie", (s * 0.37, -0.47, 0.115), (0.250, 0.270, 0.130), m, wob=0.006, seed=s) for s in (-1, 1)]]


def gorro(color=LANA):
    M_ = M.material
    M.material = lambda name, c, **k: M_(name, c, **{**k, "bump": min(k.get("bump", 0.25), 0.13)})
    g = M.build_cap(color)
    M.material = M_
    return g


def estudio():
    sc = P.studio()
    bpy.data.objects["pecho"].data.energy = 3.2
    bpy.data.objects["pecho"].location = (0, -(M.body_radius(0.8) + 0.52), 0.86)
    return sc
