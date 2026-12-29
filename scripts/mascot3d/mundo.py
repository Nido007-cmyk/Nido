# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Sombreros, objetos para llevar, lentes, audífonos y bufandita.
"""
import math
import random

import bpy
from mathutils import Matrix, Vector

import modelo as M
import ropa as R
import premium as P
import capas as C

PI, FRENTE = math.pi, -math.pi / 2
CREMA = R.LANA


# ---------- sombreros ----------


def torno(name, perfil, mat, n=240, frente=None, onda=None, pasos=9):
    """Un sombrero de revolución. `frente(a, r, z)` levanta el ala por delante."""
    prof = M.smooth_profile(perfil, steps=pasos)
    verts, faces = [], []
    for i, (r, z) in enumerate(prof):
        for k in range(n):
            a = 2 * PI * k / n
            q = r * (onda(a, r, z) if onda else 1)
            verts.append(Vector((q * math.cos(a), q * math.sin(a), z + (frente(a, r, z) if frente else 0))))
    for i in range(len(prof) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    return M.mesh(name, verts, faces, mat)


def ladea(parts, grados=-13, giro=0.0, pivote=(0, 0.10, 2.0)):
    """Echa el sombrero hacia atrás (y un poco de lado)."""
    bpy.context.view_layer.update()
    pv = Vector(pivote)
    T = Matrix.Translation(pv) @ Matrix.Rotation(math.radians(giro), 4, "Y") @ Matrix.Rotation(math.radians(grados), 4, "X") @ Matrix.Translation(-pv)
    for ob in parts:
        ob.matrix_world = T @ ob.matrix_world
    return parts


def cinta(mat, r0, z0, r1, z1, grueso=0.022, n=200):
    """Una cinta alrededor de la copa."""
    verts, faces, m = [], [], 14
    for k in range(n):
        a = 2 * PI * k / n
        for j in range(m):
            b = 2 * PI * j / m
            t = 0.5 + 0.5 * math.copysign(abs(math.sin(b)) ** 0.4, math.sin(b))
            r = r0 + (r1 - r0) * t + grueso * (0.5 + 0.5 * math.cos(b))
            verts.append((r * math.cos(a), r * math.sin(a), z0 + (z1 - z0) * t))
    for k in range(n):
        for j in range(m):
            faces.append((k * m + j, ((k + 1) % n) * m + j, ((k + 1) % n) * m + (j + 1) % m, k * m + (j + 1) % m))
    return M.mesh("cinta", verts, faces, mat)


def sube_frente(alto, desde=0.93, hasta=1.40):
    def f(a, r, z):
        t = max(0.0, min(1.0, (r - desde) / (hasta - desde)))
        return alto * max(0.0, -math.sin(a)) ** 1.6 * t
    return f


def fieltro(color=CREMA):
    return R.gorro(color), [(color, 0.024)]


def punto(color="#c9763f"):
    g = (M.CAP, M.CAP_PIVOT, M.CAP_TILT)
    M.CAP, M.CAP_PIVOT, M.CAP_TILT = P.BEANIE, Vector((0, 0.10, 2.01)), math.radians(-15.5)  # alto por delante: deja sitio a las cejas
    out = P.cap(color)
    M.CAP, M.CAP_PIVOT, M.CAP_TILT = g
    return out, [(color, 0.020)]


def hongo():
    return C.cap("seta"), []


def bellota():
    return C.cap("bellota"), []


def explorador(color="#b08f5c"):
    m, banda = R.tela("fieltro", color, bump=0.10, scale=10), R.tela("banda", "#5d4030", rough=0.6)
    per = [(0.0, 2.640), (0.30, 2.655), (0.54, 2.680), (0.665, 2.620), (0.745, 2.42), (0.835, 2.16), (0.905, 2.035), (1.04, 1.995), (1.26, 1.990), (1.400, 2.020), (1.420, 2.000), (1.390, 1.985), (1.24, 1.955), (1.02, 1.960), (0.90, 1.990), (0.84, 2.08), (0.0, 2.12)]
    ala = lambda a, r, z: 0.10 * max(0, -math.sin(a)) ** 1.4 * max(0, (r - 0.93) / 0.47) + 0.10 * abs(math.cos(a)) ** 3 * max(0, (r - 1.0) / 0.40) ** 1.5 if r > 0.93 else -0.055 * math.exp(-((math.cos(a) * r / 0.17) ** 2)) * max(0.0, min(1.0, (z - 2.40) / 0.20)) ** 2  # noqa: E731
    parts = [torno("sombrero", per, m, frente=ala), cinta(banda, 0.885, 2.065, 0.815, 2.205)]
    return ladea(parts, -12, 4), []


def lluvia(color="#e8ae35"):
    m, osc = R.hule("hule-g", color), R.hule("hule-g2", P.shade(color, 0.80))
    per = [(0.0, 2.63), (0.36, 2.605), (0.66, 2.48), (0.86, 2.26), (0.935, 2.08), (1.05, 1.945), (1.22, 1.830), (1.315, 1.775), (1.310, 1.750), (1.20, 1.795), (1.02, 1.905), (0.91, 2.02), (0.84, 2.10), (0.0, 2.14)]
    f = sube_frente(0.34, 0.95, 1.30)
    parts = [torno("suroeste", per, m, frente=f), cinta(osc, 0.955, 2.045, 0.930, 2.130, 0.020)]
    gajos = []
    for i in range(6):
        a = 2 * PI * (i + 0.5) / 6
        pts = [Vector((r * math.cos(a), r * math.sin(a), z + 0.008)) for r, z in ((0.10, 2.628), (0.36, 2.612), (0.66, 2.488), (0.865, 2.262), (0.940, 2.13))]
        gajos.append(P.yarn(pts, 0.0125, osc, plies=1, seg=10, step=0.03))
    return ladea(parts + [R.une(gajos, "gajos")], -11, -3), []


def paja(color="#dcb56b", liston="#b8504a"):
    """Sombrero de paja: vueltas de trenza, una junto a otra."""
    mats = [M.material(f"paja-{i}", P.shade(color, k), bump=0.22, scale=26, sheen=0.15, rough=0.75) for i, k in enumerate((0.88, 1.0, 1.10))]
    per = [(0.02, 2.555), (0.26, 2.565), (0.50, 2.545), (0.64, 2.44), (0.72, 2.28), (0.80, 2.12), (0.92, 2.03), (1.10, 2.005), (1.32, 2.000), (1.50, 2.010)]
    prof = M.smooth_profile(per, steps=26)
    q, acc, f = [prof[0]], 0.0, sube_frente(0.13, 0.95, 1.50)
    for (r1, z1), (r2, z2) in zip(prof, prof[1:]):
        acc += math.hypot(r2 - r1, z2 - z1)
        if acc >= 0.047:
            q.append((r2, z2))
            acc = 0
    grupos = {0: [], 1: [], 2: []}
    rnd = random.Random(4)
    for i, (r, z) in enumerate(q):
        if r < 0.05:
            continue
        n = max(12, int(2 * PI * r / 0.05))
        w = max(6, round(2 * PI * r / 0.095))
        pts = []
        for k in range(n + 1):
            a = 2 * PI * k / n
            e = 0.008 * math.sin(w * a + PI * (i % 2))
            pts.append(Vector(((r + e) * math.cos(a), (r + e) * math.sin(a), z + f(a, r, z) + 0.008 * math.cos(w * a + PI * (i % 2)))))
        m = rnd.randrange(3)
        grupos[m].append(P.yarn(pts, 0.0290, mats[m], plies=2, pitch=0.095, seg=12, step=0.022, closed=True, phase=i))
    parts = [R.une(g, f"trenza-{k}") for k, g in grupos.items() if g]
    parts.append(torno("forro", [(0.0, 2.50), (0.46, 2.49), (0.60, 2.38), (0.76, 2.08), (0.90, 1.985), (1.48, 1.975)], M.material("forro", P.shade(color, 0.86), bump=0.2, scale=20), frente=f))
    parts.append(cinta(R.tela("liston", liston), 0.825, 2.085, 0.745, 2.235, 0.034))
    return ladea(parts, -14, 5), []


def gorra(color="#3f6e5a", frente_="#f1e7d2"):
    m, c = R.tela("gorra", color, bump=0.08), R.tela("gorra-f", frente_, bump=0.08)
    per = [(0.0, 2.590), (0.34, 2.565), (0.62, 2.455), (0.82, 2.28), (0.905, 2.09), (0.925, 1.955), (0.905, 1.93), (0.875, 1.96), (0.80, 2.10), (0.0, 2.14)]
    parts = [torno("gorra", per, m, frente=lambda a, r, z: 0.10 * max(0, -math.sin(a)) ** 2 if z < 2.0 and r > 0.80 else 0)]
    # La visera, hacia delante y un poco arriba.
    verts, faces, U, W = [], [], 60, 18
    for cara in (0, 1):
        for i in range(W + 1):
            t = i / W
            for j in range(U + 1):
                u = j / U * 2 - 1
                a = FRENTE + u * 1.02
                sale = 0.50 * t * math.cos(u * 1.02 * 1.05) ** 0.8
                r = 0.915 + sale
                z = 2.045 + 0.030 * math.cos(u * 1.4) - 0.10 * u * u * (0.3 + t) - 0.02 * t - (0.040 if cara else 0) * R.canto(min((1 - t) * 0.5, (1 - abs(u)) * 0.9), 0.05)
                verts.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    k = (W + 1) * (U + 1)
    for cara in (0, 1):
        for i in range(W):
            for j in range(U):
                a = cara * k + i * (U + 1) + j
                faces.append((a, a + 1, a + U + 2, a + U + 1))
    parts.append(M.mesh("visera", verts, faces, c))
    gajos = []
    for i in range(6):
        a = 2 * PI * i / 6 + PI / 6
        gajos.append(P.yarn([Vector((r * math.cos(a), r * math.sin(a), z + 0.004)) for r, z in ((0.05, 2.592), (0.34, 2.570), (0.62, 2.462), (0.825, 2.285), (0.912, 2.09))], 0.0095, R.tela("costura-g", P.shade(color, 0.72)), plies=1, seg=10, step=0.03))
    parts.append(R.une(gajos, "gajos"))
    return ladea(parts, -13, 0), []


def dormilon(color, banda, pompon, estrellas=None):
    """Gorro largo que cae de lado: de dormir o de Navidad."""
    m, b = R.tela("gorro-l", color, bump=0.10), R.tela("banda-l", banda, bump=0.35, scale=16)
    path = P.resample([(0, 0.06, 2.02), (0.0, 0.06, 2.25), (0.09, 0.04, 2.47), (0.36, -0.02, 2.62), (0.68, -0.12, 2.54), (0.92, -0.22, 2.26), (1.01, -0.28, 1.94)], 0.030)
    k = len(path)
    rad = lambda t: 0.860 * (1 - t) ** 1.55 + 0.080 + 0.075 * math.sin(PI * min(1, t * 2.4)) * (1 - t)  # noqa: E731
    parts = [R.tubo("gorro-l", m, path, lambda t, a: rad(t) * (1 + 0.020 * math.sin(3 * a + 14 * t) * t), n=96)]
    pelo = P.yarn([Vector((0.925 * math.cos(a), 0.06 + 0.925 * math.sin(a), 2.02 + 0.055 * max(0, -math.sin(a)) ** 2)) for a in [2 * PI * i / 60 for i in range(61)]], 0.120, b, plies=1, seg=24, step=0.03, closed=True)
    bola = M.blob("pompon", path[-1] + Vector((0.01, -0.01, -0.09)), (0.155, 0.155, 0.150), R.tela("pompon", pompon, bump=0.35, scale=16), wob=0.03)
    if estrellas:
        oro = R.tela("oro-g", estrellas, bump=0.05)
        for t, a, r in ((0.16, -1.75, 0.105), (0.20, -1.10, 0.085), (0.34, -1.75, 0.075), (0.46, -1.35, 0.070), (0.14, -2.45, 0.080), (0.63, -1.6, 0.055)):
            i = int(t * (k - 1))
            c = path[i] + Vector((math.cos(a), math.sin(a), 0.25)) * (rad(t) * 1.0)
            st = C.star(c, r, oro, normal=(math.cos(a), math.sin(a), 0.35), depth=0.020, spin=a)
            st.modifiers["canto"].width = r * 0.10
            parts.append(st)
    ladea([*parts, pelo, bola], -13, 0)  # alto por delante: deja sitio a las cejas
    return [*parts, pelo, bola], [("banda", pelo, banda, 0.050), ("bola", bola, pompon, 0.055)]


def casco(color="#d5533d"):
    """Casco de rescate con su lámpara."""
    m, osc, claro = R.hule("casco", color, rough=0.22, coat=0.8), M.flat("casco-o", "#3b4046", rough=0.5), M.flat("casco-c", "#f4efe6", rough=0.3)
    per = [(0.0, 2.640), (0.34, 2.615), (0.64, 2.500), (0.86, 2.300), (0.955, 2.100), (0.975, 1.985), (1.040, 1.955), (1.085, 1.945), (1.080, 1.920), (1.00, 1.915), (0.93, 1.945), (0.86, 2.08), (0.0, 2.14)]
    parts = [torno("casco", per, m, frente=sube_frente(0.10, 0.90, 1.05), onda=lambda a, r, z: 1 + (0.016 * math.exp(-((math.sin(a) * 1.0 + 0) ** 2) / 0.006) + 0) * (1 if z > 2.0 else 0))]
    for x in (-0.20, 0.0, 0.20):
        pts = []
        for i in range(25):
            t = PI * (0.07 + 0.86 * i / 24)
            y = -math.cos(t)
            rr = math.sqrt(max(0.05, 1 - (x / 0.96) ** 2))
            pts.append(Vector((x, y * 0.925 * rr, 2.02 + math.sin(t) ** 0.92 * 0.605 * (1 - 0.25 * (x / 0.6) ** 2))))
        parts.append(P.yarn(pts, 0.050 if x == 0 else 0.036, m, plies=1, seg=16, step=0.03, taper=0.10))
    parts.append(cinta(osc, 0.985, 2.050, 0.970, 2.125, 0.020))
    y = -1.005
    parts += [M.blob("faro", (0, y, 2.165), (0.150, 0.070, 0.150), osc, wob=0), M.torus("faro-aro", (0, y - 0.055, 2.165), 0.112, 0.024, claro), M.blob("faro-luz", (0, y - 0.050, 2.165), (0.100, 0.040, 0.100), M.glow("faro-luz", "#fff1c9", 1.05), wob=0)]
    return ladea(parts, -10, 0), []


def cocinero():
    m = R.tela("lino", "#fbf7ee", bump=0.10, scale=8)
    per = [(0.0, 2.70), (0.40, 2.70), (0.80, 2.645), (0.99, 2.52), (0.975, 2.385), (0.905, 2.285), (0.895, 2.20), (0.900, 2.00), (0.890, 1.955), (0.86, 1.975), (0.84, 2.20), (0.0, 2.24)]
    pliegue = lambda a, r, z: 1 + (0.050 * abs(math.sin(8 * a)) ** 0.7 - 0.02) * max(0, min(1, (z - 2.27) / 0.16))  # noqa: E731
    parts = [torno("toque", per, m, onda=pliegue, frente=lambda a, r, z: 0.05 * max(0, -math.sin(a)) ** 2 if z < 2.1 else 0)]
    parts.append(cinta(m, 0.925, 1.985, 0.920, 2.215, 0.018))
    return ladea(parts, -11, 3), []


def solo_audifonos():
    g = (M.CAP, M.CAP_PIVOT, M.CAP_TILT)
    M.CAP, M.CAP_PIVOT, M.CAP_TILT = [(r + 0.012, z + 0.012) for r, z in M.BODY], Vector((0, 0, 2.0)), 0.0
    parts = audifonos()
    M.CAP, M.CAP_PIVOT, M.CAP_TILT = g
    return parts, []


SOMBRERO = {
    "fieltro": fieltro, "punto": punto, "hongo": hongo, "bellota": bellota, "explorador": explorador, "lluvia": lluvia, "paja": paja, "gorra": gorra,
    "dormir": lambda: dormilon("#4f5c86", "#f3e8d2", "#f3e8d2", "#efc868"), "navidad": lambda: dormilon("#b8423d", "#fbf6ec", "#fbf6ec"),
    "casco": casco, "cocinero": cocinero, "ninguno": lambda: ([], []), "audifonos": solo_audifonos,
}
# Dónde nace el brote en cada sombrero: (x, y, z) y cuánto se inclina.
COPA = {"explorador": (0.03, 0.14, 2.58), "paja": (0.03, 0.12, 2.47), "gorra": (0.0, 0.12, 2.52), "lluvia": (0.0, 0.12, 2.55), "punto": (0, 0.10, 2.52), "dormir": (-0.36, -0.06, 2.36), "navidad": (-0.36, -0.06, 2.36), "casco": (0, 0.14, 2.56), "cocinero": (0.02, 0.16, 2.60), "ninguno": (0, 0.02, 2.26), "audifonos": (0, 0.06, 2.28)}


def brote(kind="hojas", donde=(0, 0, 2.55)):
    d = Vector(donde)
    if kind == "hojas":
        return [P.leaf(d + Vector((0.06, 0.05, 0)), d + Vector((0.44, 0.02, 0.78)), 0.300, P.leaf_mat("hoja-oscura", "#7e8d55", "#4f5e35"), twist=0.10), P.leaf(d + Vector((-0.04, -0.03, 0)), d + Vector((-0.38, -0.02, 0.67)), 0.290, P.leaf_mat("hoja-clara", "#b4bf8c", "#8a9a5f"), twist=-0.12)]
    a, b = C.sprout(kind)
    parts = [*a, *b]
    bpy.context.view_layer.update()
    T = Matrix.Translation(d - Vector((0, 0, 2.55)))
    for ob in parts:
        ob.matrix_world = T @ ob.matrix_world
    return parts


# ---------- objetos: el origen es la mano ----------


def en_mano(parts, s, off, giro=0.0, sube=0.0, fuera=0.0, delante=0.0, k=1.0, vuelta=0.0):
    c, d, _ = R.punta(s, off)
    bpy.context.view_layer.update()
    T = Matrix.Translation(c + Vector((s * fuera, -delante, sube))) @ Matrix.Rotation(math.radians(vuelta), 4, "Z") @ Matrix.Rotation(math.radians(giro), 4, "Y") @ Matrix.Scale(k, 4)
    for ob in parts:
        ob.matrix_world = T @ ob.matrix_world
    return parts


def metal(name, color, rough=0.28):
    m = M.flat(name, color, rough=rough)
    m.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.9
    return m


def cilindro(name, mat, perfil, n=72):
    """Perfil (r, z) de arriba abajo, con cantos."""
    verts, faces = [], []
    for r, z in perfil:
        for k in range(n):
            a = 2 * PI * k / n
            verts.append((r * math.cos(a), r * math.sin(a), z))
    for i in range(len(perfil) - 1):
        for k in range(n):
            a, b = i * n + k, i * n + (k + 1) % n
            faces.append((a, b, b + n, a + n))
    faces += [tuple(range(n))[::-1], tuple((len(perfil) - 1) * n + k for k in range(n))]
    ob = M.mesh(name, verts, faces, mat)
    return ob


def caja(name, mat, w, d, h, c=(0, 0, 0), r=0.03):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c)
    ob = bpy.context.object
    ob.name = name
    ob.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    b = ob.modifiers.new("canto", "BEVEL")
    b.width, b.segments = r, 5
    ob.data.materials.append(mat)
    ob.data.polygons.foreach_set("use_smooth", [True] * len(ob.data.polygons))
    return ob


def farol():
    """Un farolito con la misma luz de NIDO."""
    cobre, vidrio = metal("cobre", "#b0733f", 0.34), M.flat("vidrio", "#ffd48a", rough=0.08, alpha=0.30)
    parts = [
        cilindro("techo", cobre, [(0.02, 0.02), (0.05, -0.01), (0.10, -0.045), (0.165, -0.085), (0.170, -0.105), (0.12, -0.110)]),
        cilindro("base", cobre, [(0.13, -0.395), (0.160, -0.400), (0.170, -0.425), (0.165, -0.455), (0.10, -0.462)]),
        cilindro("vidrio", vidrio, [(0.128, -0.110), (0.140, -0.18), (0.142, -0.32), (0.130, -0.395)]),
        M.blob("llama", (0, 0, -0.275), (0.052, 0.052, 0.082), M.glow("llama", "#ffd27a", 1.6), wob=0),
    ]
    for i in range(4):
        a = PI / 4 + PI / 2 * i
        parts.append(P.yarn([Vector((0.150 * math.cos(a), 0.150 * math.sin(a), z)) for z in (-0.10, -0.25, -0.41)], 0.010, cobre, plies=1, seg=10, step=0.02))
    parts.append(P.yarn([Vector((0.105 * math.cos(a), 0, 0.02 + 0.125 * math.sin(a))) for a in [PI * i / 16 for i in range(17)]], 0.0115, cobre, plies=1, seg=10, step=0.015))
    l = bpy.data.lights.new("farol", "POINT")
    l.energy, l.color, l.shadow_soft_size = 2.2, (1.0, 0.74, 0.40), 0.05
    o = bpy.data.objects.new("farol-luz", l)
    o.location = (0, -0.02, -0.27)
    bpy.context.collection.objects.link(o)
    parts.append(o)
    return parts


def taza(color="#e6ded0", raya="#c9763f"):
    m, b, t = M.flat("loza", color, rough=0.22), M.flat("raya", raya, rough=0.25), M.flat("te", "#8a4e25", rough=0.12)
    parts = [cilindro("taza", m, [(0.118, 0.150), (0.150, 0.160), (0.158, 0.140), (0.155, 0.0), (0.140, -0.115), (0.105, -0.140), (0.05, -0.142)]), cilindro("te", t, [(0.02, 0.142), (0.139, 0.142), (0.139, 0.12)]), cilindro("raya", b, [(0.157, 0.060), (0.1610, 0.055), (0.1605, 0.015), (0.156, 0.010)])]
    parts.append(P.yarn([Vector((0.150 + 0.098 * math.sin(a), 0, 0.005 + 0.082 * math.cos(a))) for a in [PI * i / 14 for i in range(15)]], 0.0225, m, plies=1, seg=16, step=0.012))
    return parts


def lupa():
    cobre, mango = metal("laton", "#c79a45", 0.25), R.tela("mango", "#7a4d31", rough=0.5)
    v = M.flat("cristal", "#dff2f5", rough=0.03, alpha=0.26)
    v.node_tree.nodes["Principled BSDF"].inputs["Coat Weight"].default_value = 1
    return [M.torus("aro-lupa", (0, 0, 0.36), 0.185, 0.027, cobre), M.blob("cristal", (0, 0, 0.36), (0.178, 0.030, 0.178), v, wob=0), P.yarn([Vector((0, 0, z)) for z in (0.165, 0.05, -0.15)], 0.040, mango, plies=1, seg=20, step=0.02, taper=0.02), P.yarn([Vector((0, 0, z)) for z in (0.190, 0.165, 0.140)], 0.044, cobre, plies=1, seg=20, step=0.01, taper=0.01)]


def brujula():
    laton, cara_ = metal("laton-b", "#c79a45", 0.24), M.flat("esfera", "#f7f0df", rough=0.4)
    parts = [M.torus("aro-b", (0, 0, 0), 0.170, 0.034, laton), M.blob("esfera", (0, 0.012, 0), (0.165, 0.020, 0.165), cara_, wob=0), M.torus("asa", (0, 0, 0.235), 0.042, 0.014, laton)]
    for col, sg in (("#c4443a", 1), ("#44607a", -1)):
        m = M.flat("aguja", col, rough=0.35)
        a = math.radians(28)
        d, q = Vector((math.sin(a), 0, math.cos(a))) * sg, Vector((math.cos(a), 0, -math.sin(a)))
        parts.append(M.mesh("aguja", [d * 0.128 + Vector((0, -0.028, 0)), q * 0.030 + Vector((0, -0.028, 0)), Vector((0, -0.044, 0)), q * -0.030 + Vector((0, -0.028, 0))], [(0, 1, 2), (0, 2, 3)], m, smooth=False))
    parts.append(M.blob("eje", (0, -0.036, 0), (0.017, 0.012, 0.017), laton, wob=0))
    for i in range(4):
        a = PI / 2 * i
        parts.append(M.blob("marca", (0.128 * math.sin(a), -0.012, 0.128 * math.cos(a)), (0.012, 0.008, 0.012), M.flat("marca", "#5a4632"), wob=0))
    return parts


def botiquin(color="#3f7d62"):
    m, b = M.flat("botiquin", color, rough=0.38), M.flat("cruz", "#fbf7ee", rough=0.4)
    parts = [caja("caja", m, 0.50, 0.20, 0.34, (0, 0, -0.255), 0.055), P.yarn([Vector((0.150 * math.cos(a), 0, -0.090 + 0.165 * math.sin(a) ** 0.6)) for a in [PI * i / 20 for i in range(21)]], 0.024, m, plies=1, seg=16, step=0.012)]
    parts += [caja("cruz-1", b, 0.165, 0.030, 0.056, (0, -0.100, -0.265), 0.012), caja("cruz-2", b, 0.056, 0.034, 0.165, (0, -0.100, -0.265), 0.012)]
    parts.append(caja("junta", M.flat("junta", P.shade(color, 0.72), rough=0.4), 0.508, 0.206, 0.014, (0, 0, -0.155), 0.004))
    return parts


def maceta():
    barro, tierra, tallo = R.tela("barro", "#c4704a", bump=0.10, rough=0.8, sheen=0.1), R.tela("tierra", "#5b4030", bump=0.6), R.tela("tallo", "#7d8f4e")
    parts = [cilindro("maceta", barro, [(0.125, 0.105), (0.170, 0.110), (0.176, 0.095), (0.174, 0.045), (0.152, 0.038), (0.118, -0.130), (0.110, -0.140), (0.02, -0.142)]), cilindro("tierra", tierra, [(0.02, 0.098), (0.13, 0.095), (0.15, 0.080)])]
    parts.append(P.yarn([Vector((0, 0, 0.08)), Vector((0.012, 0, 0.20)), Vector((-0.005, 0, 0.30))], 0.015, tallo, plies=1, seg=12, step=0.012))
    parts += [P.leaf((0, 0, 0.27), (0.205, -0.02, 0.42), 0.078, P.leaf_mat("h1", "#a9bb74", "#6f8a48"), small=True), P.leaf((0, 0, 0.27), (-0.185, -0.02, 0.45), 0.078, P.leaf_mat("h2", "#b9c986", "#86a058"), small=True)]
    return parts


def regalo():
    m, l = R.tela("papel", "#b8423d", rough=0.55, sheen=0.1, bump=0.04), R.tela("liston-r", "#f0c665", rough=0.45, bump=0.05)
    parts = [caja("regalo", m, 0.40, 0.34, 0.30, (0, 0, 0.02), 0.022), caja("tapa", m, 0.425, 0.365, 0.075, (0, 0, 0.175), 0.018), caja("cinta-1", l, 0.066, 0.372, 0.386, (0, 0, 0.022), 0.008), caja("cinta-2", l, 0.432, 0.060, 0.386, (0, 0, 0.022), 0.008)]
    for s in (-1, 1):
        parts.append(P.yarn([Vector((0, -0.02, 0.215)), Vector((s * 0.085, -0.03, 0.315)), Vector((s * 0.165, -0.02, 0.290)), Vector((s * 0.120, -0.03, 0.225)), Vector((0, -0.02, 0.215))], 0.024, l, plies=1, seg=14, step=0.012, flat=0.7))
    parts.append(M.blob("nudo", (0, -0.03, 0.225), (0.036, 0.032, 0.032), l, wob=0))
    return parts


def cuchara():
    w = M.material("madera-c", "#b98350", bump=0.25, scale=8, sheen=0.05, rough=0.6, stretch=(3, 3, 0.6))
    return [P.yarn([Vector((0, 0, z)) for z in (-0.20, 0.05, 0.30)], 0.026, w, plies=1, seg=16, step=0.02, taper=0.02), M.blob("cuenco", (0, 0, 0.385), (0.088, 0.042, 0.118), w, wob=0)]


def libreta():
    t, h, a = R.tela("pasta", "#4f7f9a", bump=0.05, rough=0.6), M.flat("hoja-l", "#fbf6e9", rough=0.8), metal("espiral", "#cfd3d2", 0.3)
    parts = [caja("pasta", t, 0.36, 0.030, 0.46, (0, 0.012, 0.02), 0.012), caja("hojas-l", h, 0.325, 0.026, 0.42, (0, -0.010, 0.012), 0.006)]
    for i in range(5):
        parts.append(caja("renglon", M.flat("renglon", "#b9c7c9"), 0.22 - 0.05 * (i == 4), 0.004, 0.010, (-0.015 - 0.025 * (i == 4), -0.0245, 0.125 - 0.055 * i), 0.001))
    for i in range(8):
        parts.append(M.torus("espiral", (-0.140 + 0.040 * i, 0, 0.250), 0.022, 0.0055, a, rot=(0, PI / 2, 0)))
    return parts


# ---------- objetos de dos manos, delante de la panza ----------


def mapa(z=0.60, off=0.44):
    """Un mapa abierto, con sus dobleces, la ruta y el punto de llegada."""
    papel, verde, agua = M.flat("papel-m", "#f4e8cb", rough=0.85), M.flat("parque", "#a9bf86", rough=0.85), M.flat("agua", "#9cc3d2", rough=0.8)
    W, H, y0 = 1.26, 0.62, -(0.905 + off)
    def pt(u, v, sale=0.0):  # u, v de -1 a 1
        doblez = 0.050 * abs(((u + 1) * 2) % 2 - 1)
        return Vector((u * W / 2, y0 - doblez + 0.10 * u * u - sale, z + v * H / 2 + 0.012 * math.sin(3 * u)))
    def hoja(name, forma, mat, sale):
        U = 150
        verts, faces = [], []
        for i in range(U + 1):
            for j in range(U + 1):
                verts.append(pt(i / U * 2 - 1, j / U * 2 - 1, sale))
        for i in range(U):
            for j in range(U):
                if forma((i + 0.5) / U * 2 - 1, (j + 0.5) / U * 2 - 1):
                    a = i * (U + 1) + j
                    faces.append((a, a + 1, a + U + 2, a + U + 1))
        return M.mesh(name, verts, faces, mat)
    parts = [hoja("mapa", lambda u, v: True, papel, 0), hoja("parque", lambda u, v: ((u + 0.52) / 0.34) ** 2 + ((v - 0.35) / 0.42) ** 2 < 1, verde, 0.004), hoja("agua", lambda u, v: abs(v - (-0.55 + 0.25 * math.sin(2.6 * u + 0.6))) < 0.16, agua, 0.004)]
    calle = M.flat("calle", "#ffffff", rough=0.8)
    for q in ([(-0.95, 0.05), (-0.3, 0.0), (0.3, 0.12), (0.95, 0.02)], [(0.10, 0.95), (0.05, 0.3), (0.12, -0.3), (0.05, -0.95)], [(0.55, 0.95), (0.60, 0.2), (0.52, -0.95)]):
        parts.append(P.yarn([pt(u, v, 0.006) for u, v in q], 0.0085, calle, plies=1, seg=8, step=0.02))
    parts.append(R.costura([pt(u, v, 0.012) for u, v in [(-0.72, -0.10), (-0.40, 0.02), (-0.10, 0.02), (0.08, 0.20), (0.10, 0.45), (0.34, 0.62)]], "#d0512f", r=0.0105, largo=0.040, hueco=0.026))
    pin = M.flat("pin", "#d0402f", rough=0.3)
    c = pt(0.36, 0.66, 0.0)
    parts += [M.blob("pin", c + Vector((0, -0.055, 0.085)), (0.050, 0.050, 0.050), pin, wob=0), P.yarn([c + Vector((0, -0.050, 0.055)), c + Vector((0, -0.030, 0.02)), c + Vector((0, -0.008, -0.01))], 0.022, pin, plies=1, seg=14, step=0.008, taper=0.06)]
    return parts


def libro(z=0.55, off=0.40):
    """Un libro abierto, apoyado en las manos."""
    pasta, hoja = R.tela("pasta-l", "#7b3f3a", bump=0.08, rough=0.6), M.flat("pagina", "#fbf5e6", rough=0.85)
    y0 = -(0.905 + off)
    parts = []
    for s in (-1, 1):
        def pagina(name, mat, w, h, sube, grueso):
            verts, faces, U, W_ = [], [], 26, 10
            for i in range(U + 1):
                t = i / U
                x = s * (0.006 + w * t)
                curva = 0.075 * math.sin(PI * min(1, t * 1.05)) ** 0.9 * (1 - 0.35 * t) + 0.085 * t
                for j in range(W_ + 1):
                    v = j / W_ * 2 - 1
                    # Echado hacia atrás: se ve la portada desde fuera y el canto de las hojas.
                    verts.append(Vector((x, y0 - curva - sube + v * h / 2 * 0.42, z + v * h / 2)))
            for i in range(U):
                for j in range(W_):
                    a = i * (W_ + 1) + j
                    faces.append((a, a + 1, a + W_ + 2, a + W_ + 1))
            ob = M.mesh(name, verts, faces, mat)
            so = ob.modifiers.new("grueso", "SOLIDIFY")
            so.thickness, so.offset = grueso, 0
            return ob
        parts += [pagina("portada", pasta, 0.600, 0.60, 0.030, 0.026), pagina("hojas", hoja, 0.565, 0.56, -0.004, 0.034)]
    parts.append(P.yarn([Vector((0, y0 - 0.030 + v * 0.118, z + v * 0.28)) for v in (-1, 0, 1)], 0.022, pasta, plies=1, seg=12, step=0.02))
    # Una hoja en la portada, como la marca.
    oro = M.flat("oro-l", "#e5b85a", rough=0.35)
    for s in (-1, 1):
        parts.append(M.torus("sello", (s * 0.300, y0 - 0.165, z), 0.075, 0.0085, oro, rot=(PI / 2 - 0.40, 0, 0)))
    return parts


# Cada cosa, agarrada en su punto: por el asa, el mango o desde abajo, nunca pegada delante de la mano.
UNA = {"farol": (farol, dict(sube=-0.02, delante=0.13, fuera=0.02)), "taza": (taza, dict(sube=0.045, delante=0.135, fuera=-0.215)), "lupa": (lupa, dict(sube=0.02, delante=0.10, giro=14)), "brujula": (brujula, dict(sube=0.18, delante=0.07, fuera=-0.05)), "botiquin": (botiquin, dict(sube=-0.085, delante=0.06, fuera=0.03)), "maceta": (maceta, dict(sube=0.17, delante=0.06)), "regalo": (regalo, dict(sube=0.14, delante=0.10, fuera=-0.02)), "cuchara": (cuchara, dict(sube=0.03, delante=0.10, giro=12)), "libreta": (libreta, dict(sube=0.05, delante=0.20, giro=-8))}
DOS = {"mapa": mapa, "libro": libro}


# ---------- extras ----------


def audifonos(color="#3d4658", almohada="#e5836f", tapa="#f1e7d2"):
    """Diadema por encima del sombrero y una copa gordita a cada lado, a la altura de las mejillas."""
    b, a, t = M.flat("carcasa", color, rough=0.32), R.tela("almohada", almohada, bump=0.12), M.flat("tapa-a", tapa, rough=0.3)
    cy, cz, cx = -0.10, 1.68, 0.945
    # La diadema: un arco limpio de copa a copa, justo por encima de la cabeza (o del gorro).
    alto = max(z for _, z in M.CAP) + 0.060 - cz
    pts = [Vector(((cx + 0.085) * math.copysign(abs(math.cos(t)) ** 0.90, math.cos(t)), -0.03, cz + 0.10 + (alto - 0.10) * math.sin(t) ** 0.90)) for t in [PI * i / 40 for i in range(41)]]
    parts = [P.yarn(pts, 0.066, b, plies=1, seg=22, step=0.03, taper=0.02, flat=0.66)]
    for s in (-1, 1):
        parts += [M.blob("almohada", (s * (cx + 0.010), cy, cz), (0.105, 0.225, 0.255), a, wob=0), M.blob("carcasa", (s * (cx + 0.115), cy, cz), (0.095, 0.185, 0.215), b, wob=0), M.blob("tapa-a", (s * (cx + 0.178), cy, cz), (0.045, 0.115, 0.135), t, wob=0)]
    return parts


def gafas(color="#33261f"):
    """Redondas y finas, un pelo más bajas que el ojo: las cejas se apoyan encima y se siguen viendo."""
    m = M.flat("montura", color, rough=0.22)
    z, r = M.EYE_Z - 0.020, 0.252
    parts = []
    for s in (-1, 1):
        cx = s * M.EYE_X
        aro = [M.on_body(cx + r * math.cos(a), z + r * math.sin(a), 0.075) for a in [2 * PI * i / 48 for i in range(49)]]
        parts.append(P.yarn(aro, 0.0200, m, plies=1, seg=14, step=0.02, closed=True))
        parts.append(P.yarn([M.on_body(cx + s * r, z + 0.02, 0.070), Vector((s * 0.885, -0.42, z + 0.05)), Vector((s * 0.96, -0.05, z + 0.06))], 0.0165, m, plies=1, seg=12, step=0.02))
    a, b = M.on_body(-0.150, z + 0.045, 0.085), M.on_body(0.150, z + 0.045, 0.085)
    parts.append(P.yarn([a, (a + b) / 2 + Vector((0, -0.005, 0.035)), b], 0.0180, m, plies=1, seg=12, step=0.015))
    return parts


def bufandita(color="#c4573f"):
    m = P.wool_mat("bufandita", color, bump=0.14)
    parts = [R.rollo("bufandita", m, lambda a: 1.095 - 0.060 * max(0, -math.sin(a)) ** 2, 0.085, 0.082, 0.092, onda=R.canale(60, 0.22), n=720)]
    q = [R.en(0.42, 1.02, 0.20), R.en(0.47, 0.80, 0.215), R.en(0.455, 0.56, 0.190)]
    parts.append(P.yarn(q, 0.092, m, plies=1, seg=24, step=0.02, taper=0.02, flat=0.36))
    return parts


EXTRA = {"audifonos": audifonos, "gafas": gafas, "bufandita": bufandita}
