#!/usr/bin/env python3
"""Mide los repartos del mapa de Cuba contra el extracto de hoy. Solo imprime resultados."""
import collections, importlib.util, json, math, sys, time
import numpy as np, shapely
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import polygonize, unary_union
from scipy.spatial import cKDTree
t0 = time.time()
def log(*a): print(f"[{time.time()-t0:.0f}s]", *a, flush=True)
spec = importlib.util.spec_from_file_location("bmp", sys.argv[1]); m = importlib.util.module_from_spec(spec)
sys.modules["bmp"] = m; spec.loader.exec_module(m)
LAYOUTS = json.load(open(sys.argv[3]))   # {nombre: {id: [w,s,e,n]}}
KX, KY = 111.32 * math.cos(math.radians(21.6)), 110.7
km2 = lambda g: g.area * KX * KY
def tiles(b): return sum((r[2]-r[0]+1)*(r[3]-r[1]+1) for r in (m.tile_range(tuple(b), z) for z in range(10, 17)))

coast, places, hosp = [], [], []
road_pts, road_km, builds, cells = [], [], [], set()
PL = {"city": 0, "town": 1, "village": 2, "suburb": 3, "hamlet": 4, "neighbourhood": 5}
def flat(g):
    c = g["coordinates"]; t = g["type"]
    if t == "Point": return [[c]]
    if t == "LineString": return [c]
    if t in ("MultiLineString", "Polygon"): return c
    if t == "MultiPolygon": return [r for p in c for r in p]
    return []
n = 0
for raw in open(sys.argv[2], encoding="utf-8"):
    raw = raw.strip().lstrip("\x1e")
    if not raw: continue
    n += 1
    f = json.loads(raw); g = f.get("geometry") or {}; p = f.get("properties") or {}; t = g.get("type")
    if t not in ("Point", "LineString", "MultiLineString", "Polygon", "MultiPolygon"): continue
    if p.get("natural") == "coastline" and t == "LineString": coast.append([tuple(c[:2]) for c in g["coordinates"]])
    rs = flat(g); c0 = rs[0][0]
    if p.get("place") in PL and p.get("name"):
        q = np.array(rs[0])[:, :2].mean(0)
        try: pop = int(str(p.get("population", "0")).replace(" ", "").replace(",", "").replace(".", ""))
        except ValueError: pop = 0
        places.append((p["name"], p["place"], pop, float(q[0]), float(q[1])))
    if p.get("amenity") == "hospital":
        q = np.array(rs[0])[:, :2].mean(0); hosp.append((p.get("name") or "", float(q[0]), float(q[1])))
    if p.get("building"): builds.append(c0[:2])
    if p.get("highway") and t != "Point":
        for r in rs:
            a = np.array(r)[:, :2]; road_pts.append(a)
            road_km.append((float(a[0][0]), float(a[0][1]), float(np.hypot(np.diff(a[:, 0])*KX, np.diff(a[:, 1])*KY).sum())))
    if m.classify(p, t) or p.get("landuse"):
        for r in rs[:1]:
            for c in r[::8]:
                x, y = m.project(c[0], c[1]); cells.add((int(x*65536), int(y*65536)))
seen = {}
for x in places:
    k = (x[0], round(x[3], 2), round(x[4], 2))
    if k not in seen or PL[x[1]] < PL[seen[k][1]]: seen[k] = x
places = list(seen.values())
log("entidades", n, "vías de costa", len(coast), "lugares", len(places), "hospitales", len(hosp), "km de vías", round(sum(r[2] for r in road_km)))

# La tierra, por un camino independiente del constructor: anillos cerrados de toda la costa.
rings, open_ = [], []
for pts, _v in m._stitch_chains(coast):
    (rings if len(pts) > 3 and pts[0] == pts[-1] else open_).append(pts)
polys = [shapely.make_valid(Polygon(r)) for r in rings]
ccw = [shapely.is_ccw(LineString(r)) for r in rings]
W = box(-85.3, 19.5, -73.95, 23.6)
log("anillos cerrados", len(rings), "que giran al revés", ccw.count(False), [([round(v, 4) for v in p.bounds], round(km2(p), 3)) for p, c in zip(polys, ccw) if not c][:10])
log("cadenas de costa sin cerrar en todo el extracto", len(open_), [(len(o), [round(v, 4) for v in o[0]], [round(v, 4) for v in o[-1]]) for o in open_][:15])
def cuba(p):
    c = p.representative_point(); x, y = c.x, c.y
    return -85.3 < x < -74.05 and 19.75 < y < 23.4 and not (y < 19.8 and x < -79) and not (y > 23.3 and x > -80.9 and False)
isl = [p for p, c in zip(polys, ccw) if c and cuba(p)]
land = unary_union(isl)
log("islas y cayos de Cuba", len(isl), "km2", round(km2(land)))
RP = np.vstack(road_pts); RP = RP[(RP[:, 0] < -74.05) & (RP[:, 1] > 19.7)]
RK = np.array([r for r in road_km if r[0] < -74.05 and r[1] > 19.7]); BP = np.array(builds); CE = np.array(list(cells))
def margin(b, lo, la): return min((lo-b[0])*KX, (b[2]-lo)*KX, (la-b[1])*KY, (b[3]-la)*KY)
def dist(a, b, c, d): return math.hypot((a-c)*KX, (b-d)*KY)
main = [p for p in places if p[1] in ("city", "town", "village") and p[3] < -74.05]
def ll(ring):
    a = np.array(ring); return np.column_stack([a[:, 0]*360-180, np.degrees(2*np.arctan(np.exp(np.pi*(1-2*a[:, 1])))-np.pi/2)])
HX = np.array([(h[1]*KX, h[2]*KY) for h in hosp]); HT = cKDTree(HX)
CR = RP[::max(1, len(RP)//150000)]; CK = CR*[KX, KY]; D0 = HT.query(CK)[0]; NH = HT.query(CK)[1]
def cruces(L, modo="dentro"):
    ks = list(L); B = np.array([L[k] for k in ks])
    M = np.array([np.minimum.reduce([(CR[:, 0]-b[0])*KX, (b[2]-CR[:, 0])*KX, (CR[:, 1]-b[1])*KY, (b[3]-CR[:, 1])*KY]) for b in B])
    if modo == "dentro": who = M.argmax(0)
    else: who = np.where(M >= 0, ((B[:, 2]-B[:, 0])*(B[:, 3]-B[:, 1]))[:, None], 9e9).argmin(0)
    d = np.full(len(CR), 999.)
    for i, b in enumerate(B):
        s = who == i; q = (HX[:, 0] >= b[0]*KX) & (HX[:, 0] <= b[2]*KX) & (HX[:, 1] >= b[1]*KY) & (HX[:, 1] <= b[3]*KY)
        if s.any() and q.any(): d[s] = cKDTree(HX[q]).query(CK[s])[0]
    return ks, who, d-D0
def grupos(L, modo="dentro"):
    ks, who, ex = cruces(L, modo); bad = np.where(ex > 1)[0]; g = collections.defaultdict(list)
    for j in bad: g[(ks[who[j]], int(NH[j]))].append(j)
    return ex, sorted(g.items(), key=lambda x: -len(x[1]))
def ajusta(L):
    """Ensancha cajas para que cada cruce tenga dentro su hospital más cercano, sin pasar de 59.000 teselas."""
    L = {k: list(b) for k, b in L.items()}
    for _ in range(60):
        ex, g = grupos(L); tot = int((ex > 1).sum()); hecho = False
        for (k, h), js in g[:12]:
            if len(js) < 5: break
            pts = CR[js]; hx, hy = hosp[h][1], hosp[h][2]; cand = []
            b = L[k]; cand.append((k, [min(b[0], hx-.02), min(b[1], hy-.02), max(b[2], hx+.02), max(b[3], hy+.02)]))
            for q, c in L.items():
                if q != k and c[0] <= hx <= c[2] and c[1] <= hy <= c[3]:
                    cand.append((q, [min(c[0], pts[:, 0].min()-.12), min(c[1], pts[:, 1].min()-.12), max(c[2], pts[:, 0].max()+.12), max(c[3], pts[:, 1].max()+.12)]))
            best = None
            for q, c in cand:
                c = [math.floor(c[0]*100)/100, math.floor(c[1]*100)/100, math.ceil(c[2]*100)/100, math.ceil(c[3]*100)/100]
                if tiles(c) > 59000: continue
                n2 = int((cruces({**L, q: c})[2] > 1).sum()); coste = tiles(c)-tiles(L[q])
                if n2 <= tot-max(5, len(js)//2) and (best is None or (n2, coste) < best[:2]): best = (n2, coste, q, c)
            if best:
                log("ajuste", best[2], L[best[2]], "->", best[3], "por", hosp[h], "cruces mal", tot, "->", best[0], "teselas +", best[1]); L[best[2]] = best[3]; hecho = True; break
        if not hecho: break
    return L
log("cruces de la muestra", len(CR), "de", len(RP))
def pule(L, tope=59500):
    """Mueve cada borde de 0,02 en 0,02 o más mientras mejore: cruces lejos de su hospital, poblaciones al borde, islas partidas y teselas, sin dejar tierra fuera."""
    ks = list(L); B = [list(L[k]) for k in ks]
    gx = np.arange(-85.0, -74.1, .01); gy = np.arange(19.8, 23.3, .01); G = np.array(np.meshgrid(gx, gy)).reshape(2, -1).T
    shapely.prepare(land); G = G[shapely.contains_xy(land, G[:, 0], G[:, 1])]
    V = np.vstack([np.array(p.exterior.coords) for p in isl if km2(p) > .3]); G = np.vstack([G, V[::4]])
    IS = np.array([p.bounds for p in isl if .3 < km2(p) < 5000])
    TW = np.array([(p[3], p[4], 50 if p[1] != "village" else 10) for p in main])
    def fila(b):
        m_ = np.minimum.reduce([(CR[:, 0]-b[0])*KX, (b[2]-CR[:, 0])*KX, (CR[:, 1]-b[1])*KY, (b[3]-CR[:, 1])*KY]); d = np.full(len(CR), 999.)
        q = (HX[:, 0] >= b[0]*KX) & (HX[:, 0] <= b[2]*KX) & (HX[:, 1] >= b[1]*KY) & (HX[:, 1] <= b[3]*KY); s_ = m_ >= 0
        if q.any() and s_.any(): d[s_] = cKDTree(HX[q]).query(CK[s_])[0]
        g_ = (G[:, 0] >= b[0]) & (G[:, 0] <= b[2]) & (G[:, 1] >= b[1]) & (G[:, 1] <= b[3])
        i_ = (IS[:, 0] >= b[0]) & (IS[:, 2] <= b[2]) & (IS[:, 1] >= b[1]) & (IS[:, 3] <= b[3])
        t_ = np.minimum.reduce([(TW[:, 0]-b[0])*KX, (b[2]-TW[:, 0])*KX, (TW[:, 1]-b[1])*KY, (b[3]-TW[:, 1])*KY])
        return m_, d, g_, i_, t_, tiles(b)
    F = [fila(b) for b in B]
    M = np.array([f[0] for f in F]); D = np.array([f[1] for f in F]); GG = np.array([f[2] for f in F]); II = np.array([f[3] for f in F]); TT = np.array([f[4] for f in F]); N = np.array([f[5] for f in F]); idx = np.arange(len(CR))
    def coste():
        ex = D[M.argmax(0), idx]-D0; fuera = int((~GG.any(0)).sum())
        return (ex > 1).sum()+3*(ex > 5).sum()+20*(ex > 500).sum()+2000*fuera+500*int((~II.any(0)).sum())+float(TW[TT.max(0) < 5][:, 2].sum())+.003*N.sum()
    log("pulir: de partida", round(coste()), "tierra fuera", int((~GG.any(0)).sum()), "islas partidas", int((~II.any(0)).sum()))
    c0 = coste(); mov = 0
    for vuelta in range(12):
        antes = c0
        for i in range(len(ks)):
            for lado in range(4):
                best = None; b0 = list(B[i]); f0 = [X[i].copy() for X in (M, D, GG, II, TT)]+[N[i]]
                for dl in (-.24, -.12, -.06, -.04, -.02, -.01, .01, .02, .04, .06, .12, .24):
                    b = list(b0); b[lado] = round(b[lado]+dl, 2)
                    if b[2]-b[0] < .3 or b[3]-b[1] < .2 or tiles(b) > tope: continue
                    f = fila(b); M[i], D[i], GG[i], II[i], TT[i], N[i] = f; c = coste()
                    if c < c0-1 and (best is None or c < best[0]): best = (c, b, f)
                if best: c0, B[i], f = best; M[i], D[i], GG[i], II[i], TT[i], N[i] = f; mov += 1
                else: B[i] = b0; M[i], D[i], GG[i], II[i], TT[i], N[i] = f0
        log("pulir: vuelta", vuelta, "coste", round(c0), "movimientos", mov, "teselas", int(N.sum()), "tierra fuera", int((~GG.any(0)).sum()), "islas partidas", int((~II.any(0)).sum()))
        if antes-c0 < 5: break
    return {k: b for k, b in zip(ks, B)}
for name, L in LAYOUTS.items():
    for modo in ("dentro", "pequeño"):
        ex, g = grupos(L, modo)
        log("CRUCES", name, modo, "a hospital >1 km más lejos: %.2f%%" % (100*(ex > 1).mean()), ">5 km: %.2f%%" % (100*(ex > 5).mean()), [(k, len(js), round(float(ex[js].mean()), 1), hosp[h][0], round(hosp[h][1], 3), round(hosp[h][2], 3), CR[js].min(0).round(2).tolist(), CR[js].max(0).round(2).tolist()) for (k, h), js in g[:14]])
out = {}
for name, L in LAYOUTS.items():
    log("=====", name, len(L), "mapas, teselas", sum(tiles(b) for b in L.values()))
    boxes = {k: box(*b) for k, b in L.items()}; U = unary_union(list(boxes.values()))
    if name != "servidos":
        fuera = land.difference(U); ps = sorted(getattr(fuera, "geoms", [fuera]), key=lambda g: -g.area)
        log("tierra fuera km2", round(km2(fuera), 3), [([round(v, 3) for v in g.bounds], round(km2(g), 3)) for g in ps if km2(g) > .005][:60])
        shapely.prepare(U); inU = shapely.contains_xy(U, RP[:, 0], RP[:, 1])
        log("puntos de calle fuera", int((~inU).sum()), "de", len(RP), RP[~inU][:5].round(3).tolist())
        ent = [i for i in isl if not any(i.within(b) for b in boxes.values())]
        log("islas que no salen enteras en ningún mapa", len(ent), [([round(v, 3) for v in i.bounds], round(km2(i), 2)) for i in sorted(ent, key=lambda g: -g.area)][:15])
        SITIOS = ("cayo guillermo", "cayo santa maría", "cayo coco", "maría la gorda", "guardalavaca", "varadero", "playa santa lucía", "cayo largo", "soledad", "playa girón", "playa larga", "surgidero de batabanó", "viñales", "gibara", "manzanillo", "puerto padre", "amancio", "guáimaro", "sandino", "cayo saetía", "cayo levisa", "cayo las brujas", "cayo sabinal", "cayo romano", "cayo cruz", "cayo paredón grande", "bahía de cochinos", "pilón", "mayarí", "sagua de tánamo", "maisí", "campechuela", "nueva gerona", "río cauto")
        for p in sorted(places):
            if p[0].lower() in SITIOS: print("SITIO", p[0], p[1], round(p[3], 3), round(p[4], 3), sorted(((round(margin(b, p[3], p[4]), 1), k) for k, b in L.items() if margin(b, p[3], p[4]) >= 0), reverse=True))
        best = {}
        for p in main:
            k = max(L, key=lambda q: margin(L[q], p[3], p[4])); best[p] = (k, margin(L[k], p[3], p[4]))
        near = sorted((round(v[1], 1), p[0], p[1], p[2], v[0], round(p[3], 3), round(p[4], 3)) for p, v in best.items() if v[1] < 4)
        log("ciudades, pueblos y aldeas", len(main), "a menos de 4 km del borde de su mejor mapa", len(near), near[:40])
        H = {k: [h for h in hosp if b[0] <= h[1] <= b[2] and b[1] <= h[2] <= b[3]] for k, b in L.items()}
        def hd(hs, p): return min(((dist(h[1], h[2], p[3], p[4]), h[0]) for h in hs), default=(999, ""))
        for modo in ("dentro", "pequeño"):
            bad = []
            for p in main:
                cov = [k for k, b in L.items() if margin(b, p[3], p[4]) >= 0]
                if not cov: continue
                k = best[p][0] if modo == "dentro" else min(cov, key=lambda q: (L[q][2]-L[q][0])*(L[q][3]-L[q][1]))
                a, b_ = hd(H[k], p), hd(hosp, p)
                if a[0] > b_[0] + 0.5: bad.append((round(a[0]-b_[0], 1), p[0], p[1], p[2], k, round(a[0], 1), round(b_[0], 1), b_[1]))
            bad.sort(reverse=True); log("hospital más cercano distinto eligiendo", modo, ":", len(bad), bad[:25])
        log("lugares por número de mapas", dict(collections.Counter(sum(margin(b, p[3], p[4]) >= 0 for b in L.values()) for p in main)))
    for k, b in L.items():
        w, s, e, nn = b; r = {"caja": b, "teselas": tiles(b)}
        ins = (RK[:, 0] >= w) & (RK[:, 0] <= e) & (RK[:, 1] >= s) & (RK[:, 1] <= nn); r["km_vias"] = round(float(RK[ins, 2].sum()))
        r["edificios"] = int(((BP[:, 0] >= w) & (BP[:, 0] <= e) & (BP[:, 1] >= s) & (BP[:, 1] <= nn)).sum()) if len(BP) else 0
        a = m.tile_range(tuple(b), 16); r["z16_con_algo"] = int(((CE[:, 0] >= a[0]) & (CE[:, 0] <= a[2]) & (CE[:, 1] >= a[1]) & (CE[:, 1] <= a[3])).sum())
        r["tierra_km2"] = round(km2(land.intersection(boxes[k])), 1)
        r["hospitales"] = sum(w <= h[1] <= e and s <= h[2] <= nn for h in hosp)
        if name != "servidos":
            seg = []
            for ln in coast:
                xs = [c[0] for c in ln]; ys = [c[1] for c in ln]
                if max(xs) < w or min(xs) > e or max(ys) < s or min(ys) > nn: continue
                seg += m._clip_line(ln, w, s, e, nn)
            ab = ce = 0; sueltas = []
            for pts, _v in m._stitch_chains(seg):
                if len(pts) >= 4 and m._same_point(pts[0], pts[-1]): ce += 1; continue
                q = m._trim_spur(pts, w, s, e, nn); q = m._trim_spur(q[::-1], w, s, e, nn)
                if m._boundary_t(q[0], w, s, e, nn) is None or m._boundary_t(q[-1], w, s, e, nn) is None: sueltas.append([round(v, 5) for v in pts[0] + pts[-1]])
                else: ab += 1
            r["costas"] = {"cruzan": ab, "cerradas": ce, "sueltas": sueltas}
            sea = Polygon()
            for f in m.sea_features(coast, tuple(b)):
                for poly in f.rings:
                    if len(poly[0]) < 3: continue
                    ho = unary_union([shapely.make_valid(Polygon(ll(h))) for h in poly[1:]])
                    sea = sea.union(shapely.make_valid(Polygon(ll(poly[0])))).difference(ho)
            real = boxes[k].difference(unary_union([p for p, c in zip(polys, ccw) if c and p.intersects(boxes[k])]))
            r["mar"] = {"km2": round(km2(real), 1), "falta": round(km2(real.difference(sea)), 3), "sobra": round(km2(sea.difference(real)), 3)}
            shapely.prepare(sea); q = RP[(RP[:, 0] >= w) & (RP[:, 0] <= e) & (RP[:, 1] >= s) & (RP[:, 1] <= nn)]
            r["calles_en_mar_%"] = round(100*float(shapely.contains_xy(sea, q[:, 0], q[:, 1]).mean()), 3) if len(q) else None
            mine = sorted((p for p in main if best[p][0] == k), key=lambda p: (PL[p[1]], -p[2]))
            r["sus_lugares"] = len(mine); r["mayores"] = [(p[0], p[1], p[2], round(p[3], 2), round(p[4], 2)) for p in mine[:16]]
        print("CAJA", name, k, json.dumps(r, ensure_ascii=False), flush=True)
log("fin")
