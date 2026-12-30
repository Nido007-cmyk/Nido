# MIT License
# Copyright (c) 2026 NIDO contributors
# See LICENSE file for details.
"""
Recorta las piezas de NIDO y su guardarropa, y las deja listas para la app.

Uso: python empaqueta.py <carpeta con los PNG de piezas.py>

Escribe:
- assets/mascot/*.webp: cada pieza recortada a lo que ocupa, y las muestras del editor (thumb-*).
- src/ui/mascot/layers.generated.ts: dónde va cada una en la cuadrícula de 720.
- src/ui/mascot/measures.generated.ts: los hombros, las manos, los ojos y las cejas, la copa de cada sombrero y el
  sitio de la luz en cada prenda.
- src/ui/mascot/avatar.generated.ts: las piezas en reposo a 96 px, para componer de una vez el
  NIDO pequeño de la cabecera y de cada mensaje.
- assets/mascot/nido.webp: el NIDO de fábrica, entero y ya compuesto, a 192 px, y assets/mascot-nido.png,
  a 480 px, el del README.

Los complementos (los sombreros, cosas para la mano y lugares nuevos) no van en la app: salen en un paquete
aparte, `--paquete ruta.json` (por defecto, junto a las piezas), que se descarga desde el editor. Al acabar se
apuntan su tamaño y su huella en la entrada «mascot-extras» de src/models/manifest.ts; firmarla es de la casa.

Si las piezas vienen pintadas más grandes que la cuadrícula (1440 px, el doble), las medidas, las muestras y el
NIDO pequeño se sacan igual, a 720; y cada pieza se guarda con todo su detalle, al doble de píxeles, en el mismo
recuadro de la cuadrícula: la app la estira a su sitio y en pantallas grandes se ve nítida.
"""
import base64
import hashlib
import io
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

GRID, SMALL = 720, 96
# El NIDO pequeño va entero, nunca recortado: de las hojas a los pies y con el ala del sombrero más ancho.
# (x, y, lado) en la cuadrícula. Empieza un poco por encima: con el gorro de cocinero el brote sube.
WHOLE = (2, -6, 716)
ROOT = Path(__file__).resolve().parents[2]
SRC = Path(sys.argv[1])
PACK = Path(sys.argv[sys.argv.index("--paquete") + 1]) if "--paquete" in sys.argv else SRC / "mascot-extras-1.json"
# Lo que va en el paquete de complementos (src/mascot/look.ts, ADDON_OPTIONS). Los lugares: su nombre en la app y en escenas.py.
ADDON_HATS, ADDON_OBJECTS = ("beret", "tophat", "flowercrown"), ("sunflower", "icecream", "bottle", "radio", "ball", "umbrella")
SCENES = {"meadow": "prado", "beach": "playa", "snow": "nieve", "night": "noche"}


def is_addon(name):
    """¿Va en el paquete? Piezas, forros y muestras de los complementos."""
    n = name[6:] if name.startswith("thumb-") else name
    return any(n == f"{k}-{h}" for k in ("hat", "back") for h in ADDON_HATS) or any(n == f"object-{o}" for o in ADDON_OBJECTS) or n.startswith("scene-")
ART = ROOT / "assets" / "mascot"
UI = ROOT / "src" / "ui" / "mascot"
HEAD = """/**
 * MIT License
 * Copyright (c) 2026 NIDO contributors
 * See LICENSE file for details.
 */

// Generado por scripts/mascot3d/empaqueta.py. No editar a mano.
"""
PAIRS = ("sleeve-", "hand-", "eyes-", "lids-", "brows", "pupils", "shines")
# Lana y fieltro: llevan pelusa, y la pelusa se peina.
WOOLLY = ("body-", "hand-", "hat-felt", "hat-beanie", "hat-nightcap", "hat-santa", "extra-neckwarmer")
# Lo que se apoya en la cara deja su sombra de contacto: cuánta.
RESTS = {"eyes-": 0.30, "lids-": 0.28, "brows": 0.22, "mouth-": 0.22}
SHORT = ("overalls", "apron")


def load(name):
    im = Image.open(SRC / f"{name}.png").convert("RGBA")
    if im.width != GRID:  # pintada más grande (o un ensayo más pequeño): a la cuadrícula, con el color pesado por su opacidad
        im = im.convert("RGBa").resize((GRID, GRID), Image.LANCZOS).convert("RGBA")
    return np.array(im)


def load_hi(name):
    """La pieza tal como se pintó, con todo su detalle."""
    return np.array(Image.open(SRC / f"{name}.png").convert("RGBA"))


def escala(im):
    """Cuántas veces la cuadrícula mide esta imagen: los radios y los desplazamientos crecen con ella."""
    return im.shape[0] / GRID


def odd(n):
    n = max(1, int(round(n)))
    return n if n % 2 else n + 1


def half(im, side):
    out = np.zeros_like(im)
    m = im.shape[1] // 2
    if side == "left":
        out[:, :m] = im[:, :m]
    else:
        out[:, m:] = im[:, m:]
    return out


def premultiply(im):
    a = im[..., 3:4].astype(np.float32) / 255
    return np.concatenate([im[..., :3].astype(np.float32) * a, im[..., 3:4].astype(np.float32)], axis=-1)


def straighten(p):
    a = np.maximum(p[..., 3:4], 1e-3) / 255
    return np.clip(np.concatenate([p[..., :3] / a, p[..., 3:4]], axis=-1) + 0.5, 0, 255).astype(np.uint8)


def blur(im, r):
    """Desenfoca con el color pesado por su opacidad: sin halos."""
    return np.array(Image.fromarray(im, "RGBA").convert("RGBa").filter(ImageFilter.GaussianBlur(r)).convert("RGBA"))


def comb(im):
    """Peina la pelusa: fuera las fibras sueltas que brillan de más, y el borde, suave en vez de dentado."""
    rgb, a = im[..., :3].astype(np.int16), im[..., 3]
    f = escala(im)
    calm = np.array(Image.fromarray(im[..., :3]).filter(ImageFilter.MedianFilter(odd(5 * f)))).astype(np.int16)
    solid = np.array(Image.fromarray(a).filter(ImageFilter.MinFilter(odd(5 * f)))) == 255
    out = im.copy()
    out[..., :3] = np.where(solid[..., None], np.clip(rgb, calm - 9, calm + 9), rgb).astype(np.uint8)
    edge = np.array(Image.fromarray(np.where((a > 0) & (a < 255), 255, 0).astype(np.uint8)).filter(ImageFilter.MaxFilter(odd(3 * f)))) > 0
    return np.where(edge[..., None], blur(out, 0.9 * f), out)


def rest(im, strength):
    """La sombra de contacto: lo que hace que un ojo o una boca se apoyen en la lana."""
    f = escala(im)
    a = Image.fromarray(np.roll(im[..., 3], (round(3 * f), round(f)), (0, 1))).filter(ImageFilter.GaussianBlur(3.2 * f))
    shade = tint((np.array(a) * strength).astype(np.uint8), (74, 48, 32))
    p, q = premultiply(im), premultiply(shade)
    return straighten(p + q * (1 - p[..., 3:4] / 255))


def lining(hat, body):
    """El forro del sombrero, metido un poco por detrás de la cabeza: al mirar a los lados no se abre una rendija."""
    wide = lambda m, n: np.any([np.roll(m, d, 1) for d in range(-n, n + 1)], axis=0)  # noqa: E731
    # Solo hacia los lados: por debajo del ala asomaría un pico.
    f = escala(hat)
    out = blur(hat, 4 * f)
    out[..., 3] = np.where(wide(hat[..., 3] > 128, round(6 * f)) & wide(body[..., 3] < 128, round(10 * f)) & (body[..., 3] > 0), 255, 0)
    return out


def shrink(im, size):
    """A `size` px promediando por área, con el color pesado por su opacidad."""
    p = premultiply(im)
    f = im.shape[0] / size
    edges = [int(round(i * f)) for i in range(size + 1)]
    rows = np.add.reduceat(p, edges[:-1], axis=0)
    cells = np.add.reduceat(rows, edges[:-1], axis=1)
    n = np.diff(edges)
    return straighten(cells / (n[:, None, None] * n[None, :, None]))


def small_size(im, size):
    """NIDO entero, a `size` px."""
    x, y, s = WHOLE
    im = np.pad(im, ((-y, 0), (0, 0), (0, 0)))
    y = 0
    return shrink(im[y : y + s, x : x + s], size)


def crop(im, floor, pad):
    ys, xs = np.where(im[..., 3] > floor)
    h, w = im.shape[:2]
    x0, y0 = max(0, xs.min() - pad), max(0, ys.min() - pad)
    x1, y1 = min(w, xs.max() + 1 + pad), min(h, ys.max() + 1 + pad)
    return im[y0:y1, x0:x1], (int(x0), int(y0), int(x1 - x0), int(y1 - y0))


def tiny(im):
    """Cuatro bits por canal: a ese tamaño no se distingue y ocupa la mitad."""
    cut, box = crop(im, 2, 0)
    q = (cut.astype(np.uint16) * 15 + 127) // 255
    return box, base64.b64encode(np.stack([(q[..., 0] << 4 | q[..., 1]), (q[..., 2] << 4 | q[..., 3])], axis=-1).astype(np.uint8).tobytes()).decode()


def soft(cx, cy, rx, ry, peak, color=(255, 255, 255), size=GRID):
    """Una mancha suave: el resplandor del pecho y la sombra del suelo. `size`: el lado de la imagen."""
    f = size / GRID
    y, x = (np.mgrid[0:size, 0:size].astype(np.float32) + 0.5) / f - 0.5
    d = np.sqrt(((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2)
    a = np.where(d < 1, (0.5 + 0.5 * np.cos(np.pi * np.minimum(d, 1))) ** 1.5, 0) * peak * 255
    im = np.zeros((size, size, 4), np.uint8)
    im[..., :3], im[..., 3] = color, a.astype(np.uint8)
    return im


def hat_shade(get=None):
    """La sombra del sombrero en la frente: lo que se oscurece el cuerpo al ponérselo."""
    get = get or load
    bare, worn = get("body-cream").astype(np.float32), get("body-shade").astype(np.float32)
    f = escala(bare)
    lum = lambda a: a[..., :3].mean(-1) + 1  # noqa: E731
    r = np.clip(1 - lum(worn) / lum(bare), 0, 0.85) * (bare[..., 3] > 250)
    r[int(bare.shape[0] * 0.60) :] = 0
    a = Image.fromarray((r * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.6 * f))
    return tint(np.array(a), (52, 34, 20))


def tint(alpha, color):
    im = np.zeros(alpha.shape[:2] + (4,), np.uint8)
    im[..., :3], im[..., 3] = color, alpha
    return im


def arm_shade(pose, side, get=None):
    """La sombra blanda del brazo sobre la prenda. Una para todas: se mide con la sudadera."""
    get = get or load
    a = np.maximum(half(get(f"hand-cream-under-{pose}"), side)[..., 3], half(get(f"sleeve-hoodie-blue-{pose}"), side)[..., 3])
    f = escala(a)
    a = np.roll(a, (round(7 * f), round((4 if side == "left" else -4) * f)), (0, 1))
    a = np.array(Image.fromarray(a).filter(ImageFilter.GaussianBlur(9 * f))).astype(np.float32)
    inside = np.array(Image.fromarray(get("outfit-hoodie-blue")[..., 3]).filter(ImageFilter.MinFilter(odd(7 * f)))).astype(np.float32) / 255
    return tint((a * inside * 0.40).astype(np.uint8), (58, 40, 28))


def treat(n, im):
    """Lo que se le hace a cada pieza antes de guardarla: peinar la pelusa, suavizar las mejillas, la sombra de contacto."""
    if n.startswith(WOOLLY):
        im = comb(im)
    if n == "cheeks":
        im = blur(im, 4 * escala(im))
    for pre, strength in RESTS.items():
        if n.startswith(pre):
            im = rest(im, strength)
    return im


HI = Image.open(next(SRC.glob("body-cream.png"))).width / GRID if (SRC / "body-cream.png").exists() else 1.0
_hi = {}


def hi_piece(n):
    """La pieza `n`, como la guarda la app, pero con los píxeles con que se pintó."""
    if n in _hi:
        return _hi[n]
    side = n.rsplit("-", 1)[1] if n.endswith(("-left", "-right")) else None
    if n == "shade-hat":
        im = hat_shade(load_hi)
    elif n.startswith("shade-arm-"):
        _, _, pose, s = n.split("-")
        im = arm_shade(pose, s, load_hi)
    elif n.startswith("back-"):
        im = lining(hi_piece(f"hat-{n[5:]}"), hi_piece("body-cream"))
    else:
        src = n[: -len(side) - 1] if side and n.startswith(PAIRS) else n
        im = treat(src, load_hi(src))
        if side and n.startswith(PAIRS):
            im = half(im, side)
    if n in ("body-cream",) or n.startswith("hat-"):
        _hi[n] = im  # los forros los vuelven a pedir
    return im


def place(im, dx=0.0, dy=0.0, s=1.0, at=(0.0, 0.0)):
    """Mueve la pieza y la escala alrededor de `at`."""
    if not dx and not dy and s == 1:
        return im
    p = Image.fromarray(im, "RGBA")
    return np.array(p.transform(p.size, Image.AFFINE, (1 / s, 0, at[0] - (at[0] + dx) / s, 0, 1 / s, at[1] - (at[1] + dy) / s), Image.BICUBIC))


def uncovered(pieces, faces, eye_at, brow_at):
    """Ningún sombrero tapa los ojos ni las cejas, y ninguna prenda la boca, en ninguna cara. Si pasa, no se empaqueta."""
    over = lambda top, under: float((top.astype(np.float32) * under).sum() / (255.0 * max(1, under.sum())))  # noqa: E731
    bad = []
    for face, f in faces.items():
        look = []
        for side in ("left", "right"):
            eye = place(pieces[f"eyes-amber-{side}" if f[side] == "open" else f"lids-{f[side]}-{side}"], s=f.get("eyes", 1), at=eye_at[side])
            look.append(("ojo", eye[..., 3] > 128))
            if f.get("brows"):
                b = f["brows"][side]
                im = Image.fromarray(pieces[f"brows-{side}"], "RGBA").rotate(-b["turn"], Image.BICUBIC, center=brow_at[side])
                look.append(("ceja", place(np.array(im), 0, -b["up"])[..., 3] > 128))
        for n, im in pieces.items():
            if n.startswith("hat-"):
                bad += [f"{n} tapa {what} en «{face}»: {over(im[..., 3], m):.0%}" for what, m in look if over(im[..., 3], m) > 0.03]
            elif n.startswith("outfit-") or n == "extra-neckwarmer":
                m = pieces[f"mouth-{f['mouth']}"][..., 3] > 128
                bad += [f"{n} tapa la boca en «{face}»: {over(im[..., 3], m):.0%}"] if over(im[..., 3], m) > 0.03 else []
    if bad:
        raise SystemExit("\n".join(bad))


def from_app():
    """Los conjuntos y las caras, de src/mascot/look.ts: el mismo sitio que lee la app."""
    code = "import('./src/mascot/look.ts').then((m) => console.log(JSON.stringify({ sets: m.MASCOT_SETS, faces: m.FACES, reach: m.REACH })))"
    return json.loads(subprocess.run(["node", "--experimental-strip-types", "--no-warnings", "-e", code], cwd=ROOT, capture_output=True, text=True, check=True).stdout)


def write_pack(pack, marks, app_bytes):
    """El paquete de complementos: brotes, lugares, y su tamaño y su huella en el catálogo."""
    for h in ADDON_HATS:
        x, y = marks["sprout"][h]
        pack["sprout"][h] = {"x": x, "y": y}
    for en, es in SCENES.items():
        png = SRC / f"scene-{es}.png"
        if not png.exists():
            raise SystemExit(f"falta el lugar {es}: pinta escenas.py en {SRC}")
        im = np.array(Image.open(png).convert("RGBA"))
        f = im.shape[1] / (GRID * 2)  # el encuadre de escenas.py mide dos cuadrículas de ancho
        x0, y0 = round(360 * f), round(180 * f)
        cut = im[y0 : y0 + round(GRID * f), x0 : x0 + round(GRID * f)]
        sky = (SRC / f"scene-{es}.txt").read_text().strip()
        b = io.BytesIO()
        Image.fromarray(cut, "RGBA").save(b, "WEBP", quality=86, alpha_quality=90, method=6)
        pack["scenes"][en] = {"sky": sky, "webp": base64.b64encode(b.getvalue()).decode()}
        bg = Image.new("RGBA", (cut.shape[1], cut.shape[0]), sky)
        bg.alpha_composite(Image.fromarray(cut, "RGBA"))
        t = io.BytesIO()
        bg.resize((144, 144), Image.LANCZOS).save(t, "WEBP", quality=86, method=6)
        pack["thumbs"][f"scene-{en}"] = base64.b64encode(t.getvalue()).decode()
    # Lo que la app sabe de los complementos sin tenerlos: dónde va cada pieza y el brote. Las pruebas miden con
    # esto que nada se salga, y al instalar el paquete se comprueba que trae justo esto.
    out = [HEAD, "/** Los recuadros de las piezas de los complementos, en la cuadrícula de 720. */", "export const EXTRAS_BOXES: Readonly<Record<string, { x: number; y: number; w: number; h: number }>> = {"]
    out += [f'  "{n}": {{ x: {l["x"]}, y: {l["y"]}, w: {l["w"]}, h: {l["h"]} }},' for n, l in sorted(pack["layers"].items())]
    out += ["};", "", "/** Cuánto se mueve el brote con cada sombrero de los complementos. */", "export const EXTRAS_SPROUT_AT: Readonly<Record<string, { x: number; y: number }>> = {"]
    out += [f'  "{h}": {{ x: {v["x"]}, y: {v["y"]} }},' for h, v in pack["sprout"].items()]
    out += ["};", ""]
    (UI / "extras.generated.ts").write_text("\n".join(out))
    data = json.dumps(pack, separators=(",", ":")).encode()
    PACK.write_bytes(data)
    sha = hashlib.sha256(data).hexdigest()
    manifest = ROOT / "src" / "models" / "manifest.ts"
    text = manifest.read_text()
    at = text.index('id: "mascot-extras"')
    end = text.index("},", at)
    entry = re.sub(r"sizeBytes: \d+", f"sizeBytes: {len(data)}", text[at:end])
    entry = re.sub(r'sha256: "[0-9a-f]{64}"', f'sha256: "{sha}"', entry)
    manifest.write_text(text[:at] + entry + text[end:])
    print(f"app: {app_bytes / 1e6:.2f} MB en assets/mascot; complementos: {len(data) / 1e6:.2f} MB en {PACK}")
    print(f"huella {sha}: firmar la entrada mascot-extras y subir el paquete a la release mascot-extras-v1")


def main():
    ART.mkdir(parents=True, exist_ok=True)
    UI.mkdir(parents=True, exist_ok=True)
    for old in ART.glob("*.webp"):
        old.unlink()
    marks = json.loads(next(SRC.glob("medidas-*.json")).read_text())
    light = {f.stem[4:]: json.loads(f.read_text()) for f in SRC.glob("luz-*.json")}
    pieces = {}
    for f in sorted(SRC.glob("*.png")):
        n = f.stem
        if n == "body-shade" or not re.match(r"^(body|outfit|sleeve|hand|light|hat|object|extra|sprout|eyes|pupils|shines|lids|brows|cheeks|mouth)(-|$)", n):
            continue
        im = treat(n, load(n))
        if n.startswith(PAIRS):
            for side in ("left", "right"):
                pieces[f"{n}-{side}"] = half(im, side)
        else:
            pieces[n] = im
    for n in [n for n in pieces if n.startswith("hat-") and n not in ("hat-headphones", "hat-flowercrown")]:
        pieces[f"back-{n[4:]}"] = lining(pieces[n], pieces["body-cream"])
    pieces["shade-hat"] = hat_shade()
    for pose in ("rest", "front"):
        for side in ("left", "right"):
            pieces[f"shade-arm-{pose}-{side}"] = arm_shade(pose, side)

    for n, im in pieces.items():
        x, y, w, h = crop(im, 40, 0)[1]
        if not (WHOLE[0] <= x and WHOLE[1] <= y and x + w <= WHOLE[0] + WHOLE[2] and y + h <= WHOLE[1] + WHOLE[2]):
            raise SystemExit(f"{n} se sale del NIDO pequeño: saldría cortado")

    # Antes de escribir nada: si un sombrero tapa la cara, no se toca lo que ya hay en la app.
    app = from_app()
    middle = lambda b: (b[0] + b[2] / 2, b[1] + b[3] / 2)  # noqa: E731
    # Los ojos y las cejas giran y crecen desde su centro: el del dibujo, sin su sombra.
    eye_at, brow_at = ({s: middle(crop(half(load(n), s), 40, 0)[1]) for s in ("left", "right")} for n in ("eyes-amber", "brows"))
    uncovered(pieces, app["faces"], eye_at, brow_at)

    layers, small, total = {}, {}, 0

    pack = {"format": "nido-mascot-extras", "version": 1, "layers": {}, "thumbs": {}, "avatar": {}, "sprout": {}, "scenes": {}}

    def webp64(im, quality, alpha):
        b = io.BytesIO()
        Image.fromarray(im, "RGBA").save(b, "WEBP", quality=quality, alpha_quality=alpha, method=6)
        return base64.b64encode(b.getvalue()).decode()

    def save(name, im, floor=3, quality=88, pad=2, hi=None):
        """Recorta y guarda. El recuadro sale de la pieza a 720; con piezas más grandes, se guarda ese recuadro del original.
        Los complementos van al paquete, no a la app."""
        nonlocal total
        cut, box = crop(im, floor, pad)
        if HI > 1:
            big = hi if hi is not None else hi_piece(name)
            x, y, w, h = (round(v * HI) for v in box)
            cut = big[y : y + h, x : x + w]
        if is_addon(name):
            pack["layers"][name] = {"x": box[0], "y": box[1], "w": box[2], "h": box[3], "webp": webp64(cut, quality, 90)}
            return box
        f = ART / f"{name}.webp"
        Image.fromarray(cut, "RGBA").save(f, "WEBP", quality=quality, alpha_quality=90, method=6)
        total += f.stat().st_size
        return box

    for n, im in pieces.items():
        box = save(n, im)
        if is_addon(n):
            if not re.search(r"-(lift\d|up)-", n):
                b, px = tiny(small_size(im, SMALL))
                pack["avatar"][n] = {"x": b[0], "y": b[1], "w": b[2], "h": b[3], "rgba": px}
            continue
        layers[n] = box
        # En pequeño está quieto: sin brazos levantados ni la sombra de los brazos, que a ese tamaño no se ve.
        if re.search(r"-(lift\d|up)-", n) or n.startswith("shade-arm"):
            continue
        small[n] = tiny(small_size(im, SMALL))
    base = light["base"]["at"]
    glow, shadow = soft(*base, 150, 150, 0.62), soft(360, 692, 196, 24, 0.34, (38, 36, 28))
    S = round(GRID * HI)
    glow_box = save("glow", glow, 1, 80, hi=soft(*base, 150, 150, 0.62, size=S))
    shadow_box = save("shadow", shadow, 1, 80, hi=soft(360, 692, 196, 24, 0.34, (38, 36, 28), size=S))
    small["glow"] = tiny(small_size(glow, SMALL))


    def dressed(outfit, hat="felt-cream", obj="none", face=app["faces"]["smile"], extra="none", body=True):
        """El orden de layersOf en src/mascot/look.ts."""
        kind, wool, eyes = outfit.split("-")[0], "cream", "amber"
        pose = "front" if obj in ("map", "book") else "rest"
        look, reach = face.get("gaze", {"x": 0, "y": 0}), app["reach"]
        to = lambda k: (look["x"] * reach[k]["x"], look["y"] * reach[k]["y"])  # noqa: E731
        head = to("face")
        out = np.zeros((GRID, GRID, 4), np.float32)

        def lay(im):
            nonlocal out
            p = premultiply(im)
            out = p + out * (1 - p[..., 3:4] / 255)

        if body:
            dx, dy = marks["sprout"].get(hat, (0, 0))
            lay(place(pieces["sprout-leaves"], dx + head[0], dy + head[1]))
            if hat not in ("none", "headphones"):
                lay(place(pieces[f"back-{hat}"], *head))
            lay(pieces[f"body-{wool}"])
            if hat not in ("none", "headphones"):
                lay(pieces["shade-hat"])
            lay(place(pieces["cheeks"], *head))
            for side in ("left", "right"):
                if face[side] != "open":
                    lay(place(pieces[f"lids-{face[side]}-{side}"], *head))
                    continue
                size = face.get("eyes", 1)
                lay(place(pieces[f"eyes-{eyes}-{side}"], *head, size, eye_at[side]))
                lay(place(pieces[f"pupils-{side}"], *to("pupils"), size * face.get("pupils", 1), eye_at[side]))
                lay(place(pieces[f"shines-{side}"], *to("shines"), size, eye_at[side]))
            if extra == "glasses":
                lay(place(pieces["extra-glasses"], *head))
            for side in ("left", "right") if face.get("brows") else ():
                b = face["brows"][side]
                im = Image.fromarray(pieces[f"brows-{side}"], "RGBA").rotate(-b["turn"], Image.BICUBIC, center=brow_at[side])
                lay(place(np.array(im), head[0], head[1] - b["up"]))
            lay(place(pieces[f"mouth-{face['mouth']}"], *to("mouth")))
        lay(pieces[f"outfit-{outfit}"])
        q = light[kind]
        lay(place(pieces["light-amber"], q["at"][0] - base[0], q["at"][1] - base[1], q["r"] / light["base"]["r"], base))
        if extra == "neckwarmer":
            lay(pieces["extra-neckwarmer"])
        if body and hat != "none":
            lay(place(pieces[f"hat-{hat}"], *head))
        for side in ("left", "right"):
            lay(pieces[f"shade-arm-{pose}-{side}"])
            if kind == "scarf":
                lay(pieces[f"hand-{wool}-bare-{pose}-{side}"])
                continue
            lay(pieces[f"hand-{wool}-under-{pose}-{side}"])
            lay(pieces[f"sleeve-{outfit}-{pose}-{side}"])
            lay(pieces[f"hand-{wool}-{'short' if kind in SHORT else 'long'}-{pose}-{side}"])
        if obj != "none":
            lay(pieces[f"object-{obj}"])
        return straighten(out)

    def thumb(name, im, size):
        nonlocal total
        cut, (x, y, w, h) = crop(im, 3, 4)
        s = max(w, h)
        sq = np.zeros((s, s, 4), np.uint8)
        sq[(s - h) // 2 : (s - h) // 2 + h, (s - w) // 2 : (s - w) // 2 + w] = cut
        small_sq = np.array(Image.fromarray(sq, "RGBA").resize((size, size), Image.LANCZOS))
        if is_addon(name):
            pack["thumbs"][name] = webp64(small_sq, 86, 88)
            return None
        f = ART / f"thumb-{name}.webp"
        Image.fromarray(small_sq, "RGBA").save(f, "WEBP", quality=86, alpha_quality=88, method=6)
        total += f.stat().st_size
        return name

    thumbs = []
    for n in list(pieces):
        if n.startswith("outfit-"):
            thumbs.append(thumb(n, dressed(n[7:], body=False), 168))
        elif n.startswith(("hat-", "object-", "extra-", "sprout-")):
            thumbs.append(thumb(n, pieces[n], 144))
        elif n.startswith("eyes-") and n.endswith("-left"):
            eye = np.zeros((GRID, GRID, 4), np.float32)
            for q in (n, "pupils-left", "shines-left"):
                p = premultiply(pieces[q])
                eye = p + eye * (1 - p[..., 3:4] / 255)
            thumbs.append(thumb(n[:-5], straighten(eye), 144))
    for k, v in app["sets"].items():
        if f"outfit-{v['outfit']}" in pieces:
            thumbs.append(thumb(f"set-{k}", dressed(v["outfit"], v["hat"], v["object"], app["faces"][v["face"]], v["extra"]), 288))
    for k, f in app["faces"].items():
        if k != "sad":
            thumbs.append(thumb(f"face-{k}", dressed("knit-sage", face=f), 288))
    if "outfit-knit-sage" in pieces:
        whole = dressed("knit-sage")
        Image.fromarray(small_size(whole, 192), "RGBA").save(ART / "nido.webp", "WEBP", quality=92, alpha_quality=95, method=6)
        Image.fromarray(small_size(whole, 480), "RGBA").save(ROOT / "assets" / "mascot-nido.png")

    def row(name, b):
        return f'{{ src: require("../../../assets/mascot/{name}.webp"), x: {b[0]}, y: {b[1]}, w: {b[2]}, h: {b[3]} }}'

    out = [HEAD, "export const MASCOT_LAYERS = {"]
    out += [f'  "{n}": {row(n, b)},' for n, b in layers.items()]
    out += ["} as const;", "", "export type LayerName = keyof typeof MASCOT_LAYERS;", ""]
    thumbs = [n for n in thumbs if n]
    out += ["/** Las muestras del editor. */", "export const MASCOT_THUMBS: Readonly<Record<string, number>> = {", *[f'  "{n}": require("../../../assets/mascot/thumb-{n}.webp"),' for n in thumbs], "};", ""]
    out += ["/** El resplandor de la luz, blanco: toma su color. */", f"export const MASCOT_GLOW = {row('glow', glow_box)};", "", "/** La sombra del suelo. */", f"export const MASCOT_SHADOW = {row('shadow', shadow_box)};", ""]
    (UI / "layers.generated.ts").write_text("\n".join(out))
    pt = lambda p: f"{{ x: {p[0]}, y: {p[1]} }}"  # noqa: E731
    out = [HEAD, "/** El lado de la cuadrícula en la que están pintadas todas las piezas. */", f"export const GRID = {GRID};", ""]
    out += ["/** Los hombros, en cada postura: ahí gira el brazo. */", "export const SHOULDERS = {", *[f'  "{k}": {pt(v)},' for k, v in marks["shoulder"].items()], "} as const;", ""]
    out += ["/** El centro de la mano, en cada postura: por ahí se empalman al subir el brazo. */", "export const HANDS = {", *[f'  "{k}": {pt(v)},' for k, v in marks["hand"].items()], "} as const;", ""]
    out += ["/** Los ojos y las cejas: desde aquí crecen y giran. */", *[f'export const {k} = {{ left: {pt(v["left"])}, right: {pt(v["right"])} }} as const;' for k, v in (("EYE_AT", eye_at), ("BROW_AT", brow_at))], ""]
    out += ["/** Cuánto se mueve el brote con cada sombrero. */", "export const SPROUT_AT: Readonly<Record<string, { x: number; y: number }>> = {", *[f'  "{k}": {pt(v)},' for k, v in marks["sprout"].items() if k not in ADDON_HATS], "};", ""]
    out += ["/** El sitio de la luz: `base` es donde está pintada; en cada prenda, su centro y su tamaño. */", "export const LIGHT_AT: Readonly<Record<string, { x: number; y: number; scale: number }>> = {", *[f'  "{k}": {{ x: {v["at"][0]}, y: {v["at"][1]}, scale: {round(v["r"] / light["base"]["r"], 4)} }},' for k, v in sorted(light.items())], "};", ""]
    (UI / "measures.generated.ts").write_text("\n".join(out))
    out = [HEAD, "/** El lado del NIDO pequeño. */", f"export const AVATAR = {SMALL};", "/** El trozo de la cuadrícula que enseña: NIDO entero. */", f"export const WHOLE = {{ x: {WHOLE[0]}, y: {WHOLE[1]}, side: {WHOLE[2]} }};", "", "/** Cada pieza en reposo: dónde va y sus píxeles RGBA de 4 bits por canal, en base64. */", "export const AVATAR_LAYERS: Readonly<Record<string, { x: number; y: number; w: number; h: number; rgba: string }>> = {"]
    out += [f'  "{n}": {{ x: {b[0]}, y: {b[1]}, w: {b[2]}, h: {b[3]}, rgba: "{px}" }},' for n, (b, px) in small.items()]
    out += ["};", ""]
    (UI / "avatar.generated.ts").write_text("\n".join(out))
    write_pack(pack, marks, total)
    print(len(layers), "piezas y", len(thumbs), "muestras:", round(total / 1024), "KB; el avatar,", round((UI / "avatar.generated.ts").stat().st_size / 1024), "KB")


if __name__ == "__main__":
    main()
