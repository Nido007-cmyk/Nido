# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
La cara de NIDO, pieza a pieza: ojos de vidrio con la pupila y los brillos aparte (la app
los mueve por dentro), párpados, cejas, bocas y mejillas.
"""
import math

import bpy
from mathutils import Vector

import modelo as M
import premium as P
import ropa as R

PI = math.pi
TRAZO, BOCA, CEJA = "#39261b", "#4b2b1c", "#573624"
RX, RZ = 0.172, 0.208


class Tinta:
    """Un material hecho a mano, sin repetir cada vez el papeleo de los nodos."""

    def __init__(self, name, rough=0.5, brillo=0.2):
        self.m = bpy.data.materials.new(name)
        self.m.use_nodes = True
        self.n, self.link = self.m.node_tree.nodes, self.m.node_tree.links.new
        self.b = self.n["Principled BSDF"]
        self.b.inputs["Roughness"].default_value = rough
        self.b.inputs["Specular IOR Level"].default_value = brillo
        geo, self.p = self.n.new("ShaderNodeNewGeometry"), self.n.new("ShaderNodeSeparateXYZ")
        self.link(geo.outputs["Position"], self.p.inputs[0])

    def op(self, kind, a, b=None):
        q = self.n.new("ShaderNodeMath")
        q.operation = kind
        for i, x in enumerate((a, b)):
            if x is None:
                continue
            if isinstance(x, (int, float)):
                q.inputs[i].default_value = x
            else:
                self.link(x, q.inputs[i])
        return q.outputs[0]

    def eje(self, k, c, r):
        """Coordenada X o Z, de -1 a 1 dentro de la pieza."""
        return self.op("DIVIDE", self.op("SUBTRACT", self.p.outputs[k], c), r)

    def lejos(self, cx, cz, rx, rz):
        """Distancia a un centro medida en elipses: 1 en el borde de la de radios rx, rz."""
        u, v = self.eje("X", cx, rx), self.eje("Z", cz, rz)
        return self.op("SQRT", self.op("ADD", self.op("MULTIPLY", u, u), self.op("MULTIPLY", v, v)))

    def anillo(self):
        """0 en el centro de la pieza y 1 en su contorno."""
        q = self.n.new("ShaderNodeAttribute")
        q.attribute_name = "anillo"
        return q.outputs["Fac"]

    def suave(self, x, lo, hi, a=0.0, b=1.0):
        q = self.n.new("ShaderNodeMapRange")
        q.interpolation_type = "SMOOTHSTEP"
        self.link(x, q.inputs["Value"])
        for k, v in (("From Min", lo), ("From Max", hi), ("To Min", a), ("To Max", b)):
            q.inputs[k].default_value = v
        return q.outputs[0]

    def mezcla(self, f, c1, c2):
        q = self.n.new("ShaderNodeMixRGB")
        self.link(f, q.inputs["Fac"])
        for k, c in (("Color1", c1), ("Color2", c2)):
            if isinstance(c, str):
                q.inputs[k].default_value = M.srgb(c)
            else:
                self.link(c, q.inputs[k])
        return q.outputs[0]

    def color(self, c):
        if isinstance(c, str):
            self.b.inputs["Base Color"].default_value = M.srgb(c)
        else:
            self.link(c, self.b.inputs["Base Color"])
        return self

    def alfa(self, a):
        self.link(a, self.b.inputs["Alpha"])
        return self


def cupula(name, cx, cz, outline, mat, low, high, rings=22):
    """Una pieza abombada, pegada a la curva del cuerpo, que sabe a qué distancia del contorno está cada punto."""
    n, verts, faces, ring = len(outline), [M.on_body(cx, cz, high)], [], [0.0]
    for i in range(1, rings + 1):
        f = i / rings
        h = low + (high - low) * math.sqrt(max(0.0, 1 - f**2.6))
        for x, z in outline:
            verts.append(M.on_body(cx + x * f, cz + z * f, h))
            ring.append(f)
    faces += [(0, 1 + k, 1 + (k + 1) % n) for k in range(n)]
    for i in range(rings - 1):
        for k in range(n):
            a, b = 1 + i * n + k, 1 + i * n + (k + 1) % n
            faces.append((a, a + n, b + n, b))
    ob = M.mesh(name, verts, faces, mat)
    ob.data.attributes.new("anillo", "FLOAT", "POINT").data.foreach_set("value", ring)
    return ob


def linea(name, pts, r, mat, lift=0.012, fino=0.62):
    """Un trazo que adelgaza hacia las puntas y termina redondo."""
    n = len(pts)
    P3 = [Vector(M.on_body(x, z, lift)) for x, z in pts]
    rad = [r * (fino + (1 - fino) * math.sin(PI * i / (n - 1)) ** 0.7) for i in range(n)]
    ini, fin = (P3[0] - P3[1]).normalized(), (P3[-1] - P3[-2]).normalized()
    punta = [(math.sin(a), math.cos(a)) for a in [PI / 2 * k / 6 for k in range(1, 7)]]
    P3 = [P3[0] + ini * rad[0] * s for s, _ in reversed(punta)] + P3 + [P3[-1] + fin * rad[-1] * s for s, _ in punta]
    rad = [rad[0] * max(0.02, c) for _, c in reversed(punta)] + rad + [rad[-1] * max(0.02, c) for _, c in punta]
    cu = bpy.data.curves.new(name, "CURVE")
    cu.dimensions, cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = "3D", 1.0, 6, True
    sp = cu.splines.new("POLY")
    sp.points.add(len(P3) - 1)
    for p, v, q in zip(sp.points, P3, rad):
        p.co, p.radius = (*v, 1), q
    ob = bpy.data.objects.new(name, cu)
    bpy.context.collection.objects.link(ob)
    cu.materials.append(mat)
    return ob


def lima(pts, veces=3):
    """Redondea las esquinas de un contorno cerrado."""
    for _ in range(veces):
        q = []
        for i, a in enumerate(pts):
            b = pts[(i + 1) % len(pts)]
            q += [(0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]), (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1])]
        pts = q
    return pts


# ---------- ojos ----------


def contorno(s):
    return M.egg(RX, RZ, tilt=-s * 0.12, point=0.13, n=96)


def vidrio(s, color):
    """El ojo sin pupila: iris que se enciende abajo, sombra del párpado arriba y un borde hondo y parejo."""
    cx = s * M.EYE_X
    t = Tinta("iris", rough=0.16, brillo=0.32)
    hondo = P.shade(color, 0.15)
    v = t.eje("Z", M.EYE_Z, RZ)
    c = t.mezcla(t.suave(v, -0.85, 0.72), P.shade(color, 1.06), P.shade(color, 0.40))
    c = t.mezcla(t.suave(t.lejos(cx, M.EYE_Z - 0.66 * RZ, RX * 0.86, RZ * 0.62), 1.0, 0.10, 0.0, 0.92), c, P.shade(color, 1.95))
    c = t.mezcla(t.suave(v, 0.25, 1.05, 0.0, 0.72), c, hondo)
    c = t.mezcla(t.suave(t.anillo(), 0.83, 0.955), c, hondo)
    t.color(c)
    return [cupula("ojo", cx, M.EYE_Z, contorno(s), t.m, 0.004, 0.046)]


def pupila(s):
    cx = s * M.EYE_X
    t = Tinta("pupila", rough=0.35, brillo=0.0).color("#1b1310")
    t.alfa(t.suave(t.lejos(cx, M.EYE_Z + 0.012, RX * 0.60, RZ * 0.585), 1.0, 0.78))
    return [cupula("pupila", cx, M.EYE_Z, contorno(s), t.m, 0.010, 0.052)]


def brillos(s):
    cx = s * M.EYE_X
    a, b = M.flat("brillo", "#ffffff", emission=1.0), M.flat("brillo-2", "#fff6e8", emission=0.85)
    return [
        M.patch("brillo", cx - 0.050, M.EYE_Z + 0.078, M.egg(0.054, 0.062, tilt=0.35, point=0.05), a, lift=0.060),
        M.patch("brillo-2", cx + 0.068, M.EYE_Z - 0.088, M.egg(0.023, 0.025, point=0), b, lift=0.056),
    ]


def estrella(s):
    """Ojos de estrella: caramelo dorado."""
    cx, pts = s * M.EYE_X, []
    for i in range(10):
        a, r = PI / 2 + PI * i / 5, 0.212 if i % 2 == 0 else 0.118
        pts.append((r * math.cos(a) * 0.98, r * math.sin(a)))
    pts = [(x * math.cos(0.1 * s) - z * math.sin(0.1 * s), x * math.sin(0.1 * s) + z * math.cos(0.1 * s)) for x, z in pts]
    t = Tinta("estrella", rough=0.22, brillo=0.5)
    c = t.mezcla(t.suave(t.eje("Z", M.EYE_Z, 0.2), -0.9, 0.9), "#f6b73c", "#ffd766")
    t.color(t.mezcla(t.suave(t.anillo(), 0.80, 0.97), c, "#c9761f"))
    return [cupula("estrella", cx, M.EYE_Z, lima(pts, 3), t.m, 0.004, 0.056), M.patch("brillo", cx - 0.045, M.EYE_Z + 0.052, M.egg(0.026, 0.034, tilt=0.5, point=0), M.flat("brillo", "#ffffff", emission=0.9), lift=0.066)]


def corazon(s):
    """Ojos de corazón."""
    cx, pts = s * M.EYE_X, []
    for i in range(72):
        a = 2 * PI * i / 72
        x, z = 16 * math.sin(a) ** 3, 13 * math.cos(a) - 5 * math.cos(2 * a) - 2 * math.cos(3 * a) - math.cos(4 * a)
        pts.append((x * 0.0118, (z + 2.2) * 0.0125))
    g = -0.12 * s
    pts = [(x * math.cos(g) - z * math.sin(g), x * math.sin(g) + z * math.cos(g)) for x, z in lima(pts, 1)]
    t = Tinta("corazon", rough=0.20, brillo=0.5)
    c = t.mezcla(t.suave(t.eje("Z", M.EYE_Z, 0.2), -0.9, 0.9), "#d8344f", "#f0607a")
    t.color(t.mezcla(t.suave(t.anillo(), 0.80, 0.97), c, "#a3203a"))
    return [cupula("corazon", cx, M.EYE_Z, pts, t.m, 0.004, 0.058), M.patch("brillo", cx - 0.082, M.EYE_Z + 0.078, M.egg(0.030, 0.042, tilt=0.6, point=0), M.flat("brillo", "#ffffff", emission=0.9), lift=0.066)]


# ---------- párpados y cejas ----------


def parpado(s, up=1):
    """up=1: ojos que ríen (∩). up=-1: ojos cerrados (∪)."""
    cx, w, h = s * M.EYE_X, 0.152, 0.120 if up > 0 else 0.080
    z0 = M.EYE_Z - (0.052 if up > 0 else -0.012)
    pts = [(cx + w * math.cos(a), z0 + up * h * math.sin(a)) for a in [PI * i / 32 for i in range(33)]]
    return [linea("parpado", pts, 0.0255, M.flat("trazo", TRAZO, rough=0.55), fino=0.60)]


def ceja(s, w=0.082):
    """Una ceja de fieltro, corta y rechoncha, pegada al ojo: ningún sombrero la tapa."""
    cx, z = s * M.EYE_X, M.EYE_Z + RZ + 0.056
    pts = [(cx + w * u, z + 0.024 * (1 - u * u)) for u in [i / 8 - 1 for i in range(17)]]
    ob = linea("ceja", pts, 0.0290, R.tela("ceja", CEJA, bump=0.25), lift=0.016, fino=0.70)
    return [ob]


# ---------- bocas ----------


def comba(a, z0, alto, desde=0.10, n=32):
    return [(a * math.cos(q), z0 + alto * math.sin(q)) for q in [PI + desde + (PI - 2 * desde) * i / n for i in range(n + 1)]]


def dentro(z):
    """El fondo de la boca: más oscuro arriba."""
    t = Tinta("boca-dentro", rough=0.65, brillo=0.1)
    return t.color(t.mezcla(t.suave(t.eje("Z", z, 0.10), -0.9, 0.9), "#7d3b30", "#43201a")).m


def abierta(a, hondo):
    """Contorno de una boca abierta, de comisura a comisura, con las esquinas redondas."""
    top = [(a * u, 0.016 * u * u) for u in (-1, -0.5, 0, 0.5, 1)]
    return lima(top + [(a * math.cos(q), hondo * math.sin(q)) for q in [-PI * i / 14 for i in range(1, 14)]], 3)


def recorta(pts, borde, k):
    """Mete un contorno dentro de otro (los dos vistos desde el mismo centro)."""
    ang = sorted((math.atan2(z, x), math.hypot(x, z)) for x, z in borde)

    def radio(a):
        for (a0, r0), (a1, r1) in zip(ang, ang[1:]):
            if a0 <= a <= a1:
                return r0 + (r1 - r0) * (a - a0) / (a1 - a0 + 1e-9)
        return ang[0][1]

    out = []
    for x, z in pts:
        a, r = math.atan2(z, x), math.hypot(x, z)
        r = min(r, k * radio(a))
        out.append((r * math.cos(a), r * math.sin(a)))
    return out


def boca(kind):
    z, trazo = M.MOUTH_Z, M.flat("boca", BOCA, rough=0.6)
    if kind == "sonrisa":
        return [linea("boca", comba(0.128, z + 0.046, 0.104), 0.0205, trazo)]
    if kind == "dormida":
        return [linea("boca", comba(0.062, z + 0.022, 0.038), 0.0185, trazo, fino=0.7)]
    if kind == "triste":
        return [linea("boca", [(x, 2 * (z - 0.018) - q) for x, q in comba(0.096, z - 0.002, 0.064)], 0.0200, trazo)]
    if kind == "lado":
        return [linea("boca", [(-0.092 + 0.205 * t, z - 0.004 + 0.086 * t**2.2 - 0.030 * math.sin(PI * t)) for t in [i / 24 for i in range(25)]], 0.0200, trazo)]
    if kind == "o":
        out = [(0.060 * math.cos(q), 0.072 * math.sin(q)) for q in [2 * PI * i / 48 for i in range(48)]]
        leng = recorta([(0.044 * math.cos(q), -0.048 + 0.026 * math.sin(q)) for q in [2 * PI * i / 40 for i in range(40)]], out, 0.86)
        return [M.patch("boca", 0, z - 0.004, out, dentro(z), lift=0.012), lengua(0, z - 0.004, leng)]
    if kind == "lengua":
        b = abierta(0.146, 0.118)
        # La lengua sale un poco por encima del labio y se queda ahí: nunca llega al cuello de la ropa.
        fuera = [(0.030 + 0.072 * math.cos(q) * (1 + 0.10 * math.sin(q)), -0.098 + 0.076 * math.sin(q)) for q in [2 * PI * i / 48 for i in range(48)]]
        surco = linea("surco", [(0.030, z + 0.040 - 0.062 - 0.058 * i / 8) for i in range(9)], 0.0065, M.flat("surco", "#cf6459", rough=0.6), lift=0.047, fino=0.5)
        return [M.patch("boca", 0, z + 0.040, b, dentro(z + 0.01), lift=0.012), lengua(0, z + 0.040, fuera, 0.040), surco]
    b = abierta(0.152, 0.150)
    leng = recorta([(0.098 * math.cos(q), -0.128 + 0.066 * math.sin(q)) for q in [2 * PI * i / 60 for i in range(60)]], b, 0.90)
    return [M.patch("boca", 0, z + 0.046, b, dentro(z), lift=0.012), lengua(0, z + 0.046, leng)]


def lengua(cx, cz, pts, lift=0.020):
    """El contorno viene visto desde el centro de la boca; la pieza se hace desde el suyo."""
    mx, mz = sum(x for x, _ in pts) / len(pts), sum(q for _, q in pts) / len(pts)
    return cupula("lengua", cx + mx, cz + mz, [(x - mx, q - mz) for x, q in pts], M.flat("lengua", "#ea8576", rough=0.42), lift * 0.7, lift + 0.010, rings=8)


# ---------- mejillas ----------


def mejillas(fuerza=0.50, color="#f0806c"):
    out = []
    for s in (-1, 1):
        cx, cz, rx, rz = s * 0.605, M.EYE_Z - 0.262, 0.128, 0.088
        t = Tinta("mejilla", rough=1.0, brillo=0.0).color(color)
        t.alfa(t.suave(t.lejos(cx, cz, rx, rz), 1.0, 0.0, 0.0, fuerza))
        out.append(M.patch("mejilla", cx, cz, M.egg(rx * 1.02, rz * 1.02, point=0), t.m, lift=0.006, rings=8))
    return out


OJOS = {"amber": "#d98f48", "green": "#74ad5f", "blue": "#5da0dc", "hazel": "#a3683a", "violet": "#9c7cd9"}
