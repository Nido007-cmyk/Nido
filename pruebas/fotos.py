import sys, os, io, json, sqlite3, base64, subprocess, math
from PIL import Image
inp, pub = sys.argv[1:3]; W = os.environ["W"]
def mos(path, lat, lon, z):
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True); n = 2 ** z
    x = (lon + 180) / 360 * n; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n; im = Image.new("RGB", (1024, 1024), "white"); cx, cy = round(x), round(y)
    for i in range(2):
        for j in range(2):
            r = db.execute("select tile_data from tiles where zoom_level=? and tile_column=? and tile_row=?", (z, cx-1+i, n-1-(cy-1+j))).fetchone()
            if r: im.paste(Image.open(io.BytesIO(r[0])).convert("RGB"), (i*512, j*512))
    return im
S = json.load(open(W + "/sitios.json")) + ([tuple(float(v) for v in os.environ["CENTRO"].split(","))] if os.environ.get("CENTRO") else [])
for k, (lat, lon) in enumerate(S):
    h = .014; o = f"{W}/m{k}.mbtiles"
    subprocess.run([sys.executable, "scripts/build-map-pack.py", "--input", inp, "--output", o, f"--bbox={lon-h},{lat-h},{lon+h},{lat+h}", "--minzoom", "15", "--maxzoom", "15", "--name", "Muestra", "--quiet"], check=True, stdout=subprocess.DEVNULL)
    a, b = mos(pub, lat, lon, 15), mos(o, lat, lon, 15); im = Image.new("RGB", (2060, 1024), "red"); im.paste(a, (0, 0)); im.paste(b, (1036, 0)); im.thumbnail((1400, 1400)); q = io.BytesIO(); im.save(q, "JPEG", quality=80)
    print(f"FOTO {k} {lat} {lon} {base64.b64encode(q.getvalue()).decode()}", flush=True)
