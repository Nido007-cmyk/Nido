"""Mide, sin dibujar el pack, qué borraba el relleno anterior al constructor 13,
y compara las teselas publicadas con las del constructor 13 en los peores sitios."""
import sys, os, io, json, math, sqlite3, base64, collections, importlib.util, gc
from PIL import Image, ImageChops, ImageDraw
sp = importlib.util.spec_from_file_location("b", "scripts/build-map-pack.py"); b = importlib.util.module_from_spec(sp); sys.modules["b"] = b; sp.loader.exec_module(b)
inp, bbox_s, pub = sys.argv[1:4]; bbox = tuple(float(x) for x in bbox_s.split(","))
viejos = {}
orig = b.cut_islands
def con_registro(feats, islas):
    antes = {i: f.rings for i, f in enumerate(feats) if f.layer == "water"}
    orig(feats, islas)
    for i, r in antes.items():
        if feats[i].rings != r: viejos[i] = r
b.cut_islands = con_registro
feats = b.load_features(inp, bbox)
CAPAS = {"water", "green", "forest", "building", "landuse"}
idxs = [i for i, f in enumerate(feats) if f.layer in CAPAS]
print("entidades", len(feats), "zonas", len(idxs), "con huecos", dict(collections.Counter(feats[i].layer for i in idxs if any(len(p) > 1 for p in feats[i].rings))), "aguas que tapaban islas", len(viejos), flush=True)
# Solo importan las teselas con alguna zona con huecos (o agua que tapaba islas).
Z = 15; n = 2 ** Z; T = 1024
def celdas(bb): return ((x, y) for x in range(int(bb[0]*n), int(bb[2]*n)+1) for y in range(int(bb[1]*n), int(bb[3]*n)+1))
x0, y1 = b.project(bbox[0], bbox[1]); x1, y0 = b.project(bbox[2], bbox[3])
dentro = lambda c: int(x0*n) <= c[0] <= int(x1*n) and int(y0*n) <= c[1] <= int(y1*n)
def clave(f): return (f.layer, f.kind if f.layer == "landuse" else "")
porcelda = collections.defaultdict(lambda: collections.defaultdict(list)); malas = collections.defaultdict(set)
for i in idxs:
    f = feats[i]; k = clave(f); h = i in viejos or any(len(p) > 1 for p in f.rings)
    for c in celdas(f.bbox):
        if dentro(c):
            porcelda[c][k].append(i)
            if h: malas[c].add(k)
tot = collections.defaultdict(lambda: [0.0, 0.0]); ent = collections.Counter(); sitios = []
for c, ks in malas.items():
    lat = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (c[1] + .5) / n)))); m2 = (40075016.686 * math.cos(math.radians(lat)) / n / T) ** 2
    def pts(r): return [((x * n - c[0]) * T, (y * n - c[1]) * T) for x, y in r]
    for k in ks:
        v = Image.new("L", (T, T), 0); vd = ImageDraw.Draw(v); u = Image.new("L", (T, T), 0)
        for i in porcelda[c][k]:
            f = feats[i]
            for p in viejos.get(i, f.rings):
                if len(p[0]) < 3: continue
                vd.polygon(pts(p[0]), fill=255)
                for h in p[1:]:
                    if len(h) >= 3: vd.polygon(pts(h), fill=0)
            for p in f.rings:
                if len(p[0]) < 3: continue
                o = Image.new("L", (T, T), 0); od = ImageDraw.Draw(o); od.polygon(pts(p[0]), fill=255)
                for h in p[1:]:
                    if len(h) >= 3: od.polygon(pts(h), fill=0)
                u = ImageChops.lighter(u, o)
        perd = ImageChops.subtract(u, v); tap = ImageChops.subtract(v, u)
        a, t = perd.histogram()[255] * m2, tap.histogram()[255] * m2
        tot[k][0] += a; tot[k][1] += t
        if a + t < 300: continue
        quien = collections.Counter()
        if a >= 300:
            for i in porcelda[c][k]:
                f = feats[i]; o = Image.new("L", (T, T), 0); od = ImageDraw.Draw(o)
                for p in f.rings:
                    if len(p[0]) >= 3: od.polygon(pts(p[0]), fill=255)
                    for h in p[1:]:
                        if len(h) >= 3: od.polygon(pts(h), fill=0)
                s = ImageChops.multiply(o, perd).histogram()[255] * m2
                if s >= 300: quien[(f.name or "sin nombre", i)] += s; ent[(k, f.name or "sin nombre", i)] += s
        bb = ImageChops.lighter(perd, tap).getbbox(); px, py = (c[0] + (bb[0]+bb[2])/2/T)/n, (c[1] + (bb[1]+bb[3])/2/T)/n
        lon, la = b.unproject(px, py); sitios.append((a, t, k, round(la, 5), round(lon, 5), [f"{q[0]}:{int(s)}" for q, s in quien.most_common(4)]))
print("== metros cuadrados por capa: perdido / tapado de más")
for k, (a, t) in sorted(tot.items(), key=lambda e: -sum(e[1])):
    if a + t > 50: print(" ", k, int(a), int(t))
nom = collections.defaultdict(float); cuenta = collections.Counter()
for (k, q, i), s in ent.items(): cuenta[k] += 1; nom[(k, q)] += s
print("== entidades afectadas (300 m2 o más)", dict(cuenta))
for (k, q), s in sorted(nom.items(), key=lambda e: -e[1])[:45]: print("  ", k, q, int(s))
for capa in ("water", "building", "green", "forest", "landuse"):
    l = sorted((s for s in sitios if s[2][0] == capa), key=lambda s: -(s[0]+s[1]))
    print("== sitios", capa, len(l)); [print("  ", int(s[0]), int(s[1]), *s[2:]) for s in l[:12]]
ag = [s for s in sorted(sitios, key=lambda s: -(s[0]+s[1])) if s[2][0] == "water"][:4]; ed = [s for s in sorted(sitios, key=lambda s: -(s[0]+s[1])) if s[2][0] == "building"][:1]
db = sqlite3.connect(f"file:{pub}?mode=ro", uri=True)
json.dump([(s[3], s[4]) for s in ag + ed], open(os.environ["W"] + "/sitios.json", "w"))
