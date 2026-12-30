# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Pinta todas las piezas de NIDO y su guardarropa, cada una en su PNG de 720 px y con el mismo encuadre.
Las dos mangas (o las dos manos, o los dos ojos) salen juntas: empaqueta.py las separa por la mitad.

Uso: python piezas.py salida/ [--solo prefijo,prefijo] [--posturas rest,up] [--carril 0/2] [--px 720] [--muestras 48] [--detalle] [--figura] [--lista]
Con --posturas pinta solo las mangas y las manos de esas posturas.
"""
import json
import os

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

import modelo as M
import ropa as R
import premium as P
import mundo as W
import capas as C
import cara as K
import nuevos  # noqa: F401  (apunta lo nuevo en las listas de mundo.py)

if "--detalle" in __import__("sys").argv:
    import detalle  # noqa: F401  (más detalle en el NIDO de siempre: ver detalle.py)
if "--figura" in __import__("sys").argv:
    import figura  # noqa: F401  (luz de figura de colección: ver figura.py)

OUT = str(M.OUT)
SOLO = [p for p in M.opt("--solo", "").split(",") if p]
POSTURAS = [p for p in M.opt("--posturas", "").split(",") if p]
CARRIL = [int(x) for x in str(M.opt("--carril", "0/1")).split("/")]

WOOL = {"cream": "#efe6d6", "cinnamon": "#deb88c", "rose": "#f3cfc6", "gray": "#bfc4c8", "cocoa": "#a87d5c"}
OUTFIT = {
    "knit": ("sueter", {"sage": "#8d9a6b", "mustard": "#c7953f", "cherry": "#b8423d", "sky": "#7ba2c0"}),
    "hoodie": ("sudadera", {"coral": "#cf7f69", "blue": "#7d8fb3", "green": "#6f9a7c", "lilac": "#9c8dc0"}),
    "overalls": ("overol", {"denim": "#5f86ab", "clay": "#b0714d", "slate": "#5c6670"}),
    "raincoat": ("impermeable", {"yellow": "#e8ae35", "red": "#cf5540", "blue": "#4f7fa6"}),
    "ranger": ("explorador", {"khaki": "#ab8f60", "olive": "#76825a"}),
    "puffer": ("chamarra", {"forest": "#3f6e5a", "plum": "#7a4f6a", "sand": "#c8ad87"}),
    "rescue": ("rescate", {"red": "#cf5538", "orange": "#e0862f"}),
    "pajamas": ("pijama", {"night": "#4f5c86", "lilac": "#8d7fb5", "mint": "#6fa593"}),
    "apron": ("delantal", {"linen": "#efe3cb", "sage": "#a3b285"}),
    "scarf": ("bufanda", {"sage": "#8d9a6b", "coral": "#d8806f", "honey": "#d8a340", "night": "#4b567a"}),
}
HAT = {
    "felt-cream": lambda: W.fieltro(), "felt-moss": lambda: W.fieltro("#7f8b5a"), "felt-cocoa": lambda: W.fieltro("#9a7252"),
    "beanie-rust": lambda: W.punto("#c9763f"), "beanie-sage": lambda: W.punto("#8d9a6b"), "beanie-night": lambda: W.punto("#4f5c86"),
    "mushroom": W.hongo, "acorn": W.bellota, "ranger": W.explorador, "straw": W.paja, "rain": W.lluvia,
    "cap-forest": W.gorra, "cap-coral": lambda: W.gorra("#cf6f58", "#f6ecd9"),
    "nightcap": W.SOMBRERO["dormir"], "santa": W.SOMBRERO["navidad"], "helmet": W.casco, "chef": W.cocinero, "headphones": W.solo_audifonos,
    "beret": W.SOMBRERO["boina"], "tophat": W.SOMBRERO["chistera"], "flowercrown": W.SOMBRERO["corona"],
}
COPA = {"beret": "boina", "tophat": "chistera", "flowercrown": "corona", "ranger": "explorador", "straw": "paja", "rain": "lluvia", "nightcap": "dormir", "santa": "navidad", "helmet": "casco", "chef": "cocinero", "headphones": "audifonos", "none": "ninguno"}
OBJECT = {"lantern": "farol", "mug": "taza", "magnifier": "lupa", "compass": "brujula", "firstaid": "botiquin", "plant": "maceta", "gift": "regalo", "spoon": "cuchara", "notebook": "libreta", "map": "mapa", "book": "libro", "sunflower": "girasol", "icecream": "helado", "bottle": "cantimplora", "radio": "radio", "ball": "pelota", "umbrella": "paraguas"}
EXTRA = {"glasses": "gafas", "neckwarmer": "bufandita"}
SPROUT = {"leaves": "hojas", "autumn": "otono", "daisy": "margarita", "blossom": "cerezo", "clover": "trebol", "star": "estrella"}
LIGHT = {"amber": ("#e8892a", "#ffe9bf"), "mint": ("#2fa585", "#d6fbea"), "sky": ("#3d8fd1", "#dbefff"), "rose": ("#dc5f8b", "#ffe0ea"), "violet": ("#8763d6", "#ebe0ff")}
MOUTH = {"smile": "sonrisa", "open": "abierta", "small": "o", "side": "lado", "tongue": "lengua", "sleep": "dormida", "sad": "triste"}
# Del brazo caído al brazo en alto hay tres posturas en medio: la app las enseña una tras otra.
POSE = {"rest": "lado", "lift1": "sube1", "lift2": "sube2", "lift3": "sube3", "up": "arriba", "front": "frente"}
# El brazo que se levanta va por detrás del cuerpo: se pinta entero, con su hombro, y el cuerpo solo le da sombra.
SUELTAS = ("lift1", "lift2", "lift3", "up")


def quita(obs):
    for ob in obs:
        if ob is not None and ob.name in bpy.data.objects:
            bpy.data.objects.remove(ob, do_unlink=True)


# Dónde caben los brazos en cualquier postura (izquierda, derecha, abajo, arriba): pintar solo ahí tarda la mitad.
BRAZOS = (0.03, 0.97, 0.10, 0.62)


def pinta(sc, name, ver, hueco=(), presentes=(), zona=None):
    """Pinta `ver`. `hueco` recorta. `presentes` no se ven pero dan sombra; todo lo demás desaparece."""
    sc.render.use_border = zona is not None
    if zona:
        sc.render.border_min_x, sc.render.border_max_x, sc.render.border_min_y, sc.render.border_max_y = zona
    ver, hueco, presentes = set(ver), set(hueco), set(presentes)
    for ob in sc.objects:
        if ob.type in ("MESH", "CURVE", "CURVES"):
            esta = ob in ver or ob in hueco or ob in presentes
            ob.hide_render = not esta
            ob.is_holdout = ob in hueco and ob not in ver
            ob.visible_camera = ob in ver or ob in hueco
    sc.render.filepath = f"{OUT}/{name}.png"
    bpy.ops.render.render(write_still=True)
    print("pieza", name, flush=True)


def pose(k):
    R.POSE.update({-1: POSE[k], 1: POSE[k]})


def lista():
    """Todo lo que hay que pintar, en orden: (nombre, tipo, datos)."""
    L = [(f"body-{k}", "bare", c) for k, c in WOOL.items()] + [("body-shade", "body", WOOL["cream"])]
    for g, (f, cs) in OUTFIT.items():
        for k, c in cs.items():
            L.append((f"outfit-{g}-{k}", "outfit", (f, c, g, k)))
    # La mano entera va debajo de la manga; su parte de delante, encima (larga o corta, según la manga).
    for corte in ("under", "long", "short", "bare"):
        L += [(f"hand-{k}-{corte}-{p}", "hand", (c, p, corte)) for k, c in WOOL.items() for p in POSTURAS or POSE]
    if POSTURAS:
        return [x for x in L if x[1] in ("outfit", "hand") and x[2][0] != "bufanda"]
    L += [(f"light-{k}", "light", c) for k, c in LIGHT.items()]
    L += [(f"hat-{k}", "hat", f) for k, f in HAT.items()]
    L += [(f"object-{k}", "object", o) for k, o in OBJECT.items()]
    L += [(f"extra-{k}", "extra", e) for k, e in EXTRA.items()]
    L += [(f"sprout-{k}", "sprout", s) for k, s in SPROUT.items()]
    # Los ojos van en tres piezas: el vidrio, la pupila (que la app mueve por dentro) y los brillos.
    L += [(f"eyes-{k}", "par", (K.vidrio, c)) for k, c in K.OJOS.items()] + [("pupils", "par", (K.pupila,)), ("shines", "par", (K.brillos,))]
    L += [("lids-happy", "par", (K.parpado, 1)), ("lids-closed", "par", (K.parpado, -1)), ("lids-star", "par", (K.estrella,)), ("lids-heart", "par", (K.corazon,)), ("brows", "par", (K.ceja,))]
    L += [("cheeks", "suelta", (K.mejillas,))] + [(f"mouth-{k}", "suelta", (K.boca, m)) for k, m in MOUTH.items()]
    return L


def manguera(corte):
    """Una manga lisa de la medida más ancha: solo para recortar la mano por donde sale."""
    m = R.tela("manguera", "#c9bba4")
    hasta, gruesa = (0.50, 0.030) if corte == "short" else (0.62, 0.040)
    return R.ambos(R.manga, m, R.BRAZO, hasta, gruesa) + R.ambos(R.puno, m, R.BRAZO, hasta + 0.015, 0.060, 0.044)


def punto2d(sc, v):
    p = world_to_camera_view(sc, sc.camera, Vector(v))
    return [round(p.x * 720, 2), round((1 - p.y) * 720, 2)]


def medidas(sc):
    """Lo que la app necesita para mover y colocar: hombros, copas y el centro de la luz en cada prenda."""
    bpy.context.view_layer.update()
    out = {"shoulder": {}, "hand": {}, "sprout": {}, "light": {}}
    for k in POSE:
        pose(k)
        for s, lado in ((-1, "left"), (1, "right")):
            q = R.eje(s, R.BRAZO)
            out["shoulder"][f"{k}-{lado}"], out["hand"][f"{k}-{lado}"] = punto2d(sc, q[0]), punto2d(sc, R.punta(s, R.BRAZO)[0])
    pose("rest")
    base = punto2d(sc, (0, 0, 2.55))
    for k in [*HAT, "none"]:
        d = punto2d(sc, W.COPA.get(COPA.get(k, ""), (0, 0, 2.55)) if k in COPA else (W.COPA["gorra"] if k.startswith("cap-") else W.COPA["punto"] if k.startswith("beanie") else (0, 0, 2.55)))
        out["sprout"][k] = [round(d[0] - base[0], 2), round(d[1] - base[1], 2)]
    json.dump(out, open(f"{OUT}/medidas-{CARRIL[0]}.json", "w"), indent=1)
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    if "--lista" in __import__("sys").argv:
        # El censo: cada PNG que saldrá, sin pintar nada. Para comprobar antes de una tanda larga.
        for n, tipo, d in lista():
            print(n)
            if tipo == "outfit" and d[0] != "bufanda":
                for p in POSTURAS or POSE:
                    print(f"sleeve-{d[2]}-{d[3]}-{p}")
        raise SystemExit(0)
    sc = R.estudio()
    bpy.data.objects["pecho"].data.energy = 0.8
    sc.render.use_persistent_data = True
    medidas(sc)
    todo = [x for x in lista() if not SOLO or any(x[0].startswith(p) for p in SOLO)]
    todo = [x for i, x in enumerate(todo) if i % CARRIL[1] == CARRIL[0]]
    falta = lambda x: not os.path.exists(f"{OUT}/{x[0]}.png")  # noqa: E731
    mangas_de = lambda x: [f"sleeve-{x[2][2]}-{x[2][3]}-{p}" for p in POSTURAS or POSE] if x[1] == "outfit" and x[2][0] != "bufanda" else []  # noqa: E731
    todo = [x for x in todo if (falta(x) and not (POSTURAS and x[1] == "outfit")) or any(falta((m,)) for m in mangas_de(x))]
    # Lo que está siempre: el cuerpo de serie, el gorro de serie y una prenda lisa, para las sombras y los recortes.
    pose("rest")
    cuerpo, gorro = R.cuerpo(), R.gorro()
    lisa = [R.prenda("lisa", R.tela("lisa", "#c9bba4"), 0.055, 0.13, 1.03, arruga=0)]
    fino = [R.prenda("fino", R.tela("fino", "#c9bba4"), 0.012, 0.13, 1.09, arruga=0)]
    for name, tipo, d in todo:
        antes = set(bpy.data.objects)
        if tipo in ("body", "bare"):
            m = R.cuerpo(d)
            m += P.fuzz(m, d)
            pinta(sc, name, m, (), [*lisa, *(gorro if tipo == "body" else [])])
        elif tipo == "outfit":
            f, c, g, k = d
            pose("rest")
            torso, mangas, manos = R.ROPA[f](c)
            quita([o for o in torso if o.name.startswith("luz")])
            torso = [o for o in bpy.data.objects if o not in antes and o not in mangas and o not in manos and o.type in ("MESH", "CURVE", "CURVES")]
            c0, c1 = (punto2d(sc, R.en(x, R.LUZ["z"], R.LUZ["off"])) for x in (0, R.LUZ["r"]))
            json.dump({"at": c0, "r": round(c1[0] - c0[0], 2)}, open(f"{OUT}/luz-{g}.json", "w"))
            quita(manos)
            if not POSTURAS:
                pinta(sc, name, torso, cuerpo, gorro)
            if mangas:
                quita(mangas)
                for p in POSTURAS or POSE:
                    pose(p)
                    ya = set(bpy.data.objects)
                    t2, m2, h2 = R.ROPA[f](c)
                    m2 = list(m2)
                    quita([o for o in bpy.data.objects if o not in ya and o not in m2])
                    quien = [*cuerpo, *(torso if p != "front" else fino)]
                    pinta(sc, f"sleeve-{g}-{k}-{p}", m2, *(((), quien) if p in SUELTAS else (quien, ())), zona=BRAZOS)
                    quita(m2)
                pose("rest")
        elif tipo == "hand":
            c, p, corte = d
            pose(p)
            h = R.manos(R.BRAZO + (0.03 if corte == "bare" else 0), c, 0.0 if corte == "bare" else 0.56)
            h += P.fuzz(h, c, length=0.018)
            tapa = manguera(corte) if corte in ("long", "short") else []
            quien = [*cuerpo, *(lisa if corte == "bare" else fino)]
            pinta(sc, name, h, *((tapa, quien) if p in SUELTAS else ([*quien, *tapa], ())), zona=BRAZOS)
            pose("rest")
        elif tipo == "light":
            ob = R.luz(0.10, R.tela("x", "#ffffff"), cal=d)[:1]
            c0, c1 = (punto2d(sc, R.en(x, R.LUZ["z"], R.LUZ["off"])) for x in (0, R.LUZ["r"]))
            json.dump({"at": c0, "r": round(c1[0] - c0[0], 2)}, open(f"{OUT}/luz-base.json", "w"))
            pinta(sc, name, ob, (), ())
        elif tipo == "hat":
            som, pelo = d()
            for q in pelo:
                som = som + (P.fuzz([q[1]], q[2], length=q[3], density=5200) if len(q) == 4 else P.fuzz(som, q[0], length=q[1]))
            pinta(sc, name, som, cuerpo, ())
        elif tipo == "object":
            pose("front" if d in W.DOS else "rest")
            h = R.manos(R.BRAZO)
            ob = W.DOS[d]() if d in W.DOS else W.en_mano(W.UNA[d][0](), 1, R.BRAZO, **W.UNA[d][1])
            bpy.data.objects["pecho"].data.energy = 0.0 if d in W.DOS else 0.8
            pinta(sc, name, ob, [] if d in W.DOS else [*h, *manguera("long")], [*lisa] if d in W.DOS else ())
            bpy.data.objects["pecho"].data.energy = 0.8
            pose("rest")
        elif tipo == "extra":
            pinta(sc, name, W.EXTRA[d](), cuerpo, ())
        elif tipo == "sprout":
            if d == "hojas":
                pinta(sc, name, W.brote("hojas"), (), ())
            else:
                a, b = C.sprout(d)
                pinta(sc, name, [*a, *b], (), ())
        elif tipo == "par":
            pinta(sc, name, [o for s in (-1, 1) for o in d[0](s, *d[1:])], (), cuerpo)
        elif tipo == "suelta":
            pinta(sc, name, d[0](*d[1:]), (), cuerpo)
        quita([o for o in set(bpy.data.objects) - antes])
    print("fin", flush=True)


if __name__ == "__main__":
    main()
