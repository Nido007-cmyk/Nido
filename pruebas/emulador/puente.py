"""Ejecuta pruebas/emulador/orden-<aparato>.py cada vez que cambia en la rama y deja
lo que sale (texto y fotos) como «checks» del commit que lanzó la construcción."""
import base64, glob, json, os, re, subprocess, time
from PIL import Image

REPO, SHA, AP = os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_SHA"], os.environ["APARATO"]
RAMA, D = "pruebas/emulador-extremo3", "pruebas/emulador/"


def sh(*a, **k):
    return subprocess.run(a, capture_output=True, text=True, **k)


def dejar(nombre, texto, imagen=None):
    c = {"name": f"{AP}:{nombre}", "head_sha": SHA, "status": "completed", "conclusion": "neutral",
         "output": {"title": nombre, "summary": "```\n" + texto[-60000:] + "\n```"}}
    if imagen: c["output"]["text"] = imagen
    for _ in range(4):
        r = sh("gh", "api", "-X", "POST", f"repos/{REPO}/check-runs", "--input", "-", input=json.dumps(c))
        if r.returncode == 0: return
        print(r.stderr[-300:]); time.sleep(4)


def fotos(orden):
    for f in sorted(glob.glob("/tmp/fs/*.png")):
        try: im = Image.open(f).convert("RGB")
        except Exception: continue
        for an, ca in ((900, 70), (900, 55), (720, 55), (720, 40), (600, 35)):
            i = im.resize((an, round(im.height * an / im.width))) if im.width > an else im
            i.save("/tmp/s.webp", quality=ca, method=4)
            b = base64.b64encode(open("/tmp/s.webp", "rb").read()).decode()
            if len(b) < 65000: break
        dejar(orden + "#" + os.path.basename(f)[:-4], "foto", b)


visto, fin = "", time.time() + 5.3 * 3600
os.makedirs("/tmp/fs", exist_ok=True); os.makedirs("/tmp/t", exist_ok=True)
dejar("listo", sh("adb", "devices").stdout + "\n".join(sh("ls", "-R", "apks").stdout.split()))
while time.time() < fin:
    sh("git", "fetch", "-q", "origin", RAMA)
    r = sh("git", "show", f"origin/{RAMA}:{D}orden-{AP}.py")
    if r.returncode == 0 and r.stdout.strip() and r.stdout != visto:
        visto = r.stdout
        cab = visto.splitlines()[0].lstrip("# ")
        nombre = cab.split("|")[0].strip()
        if nombre == "fin": break
        tope = int((re.search(r"tope=(\d+)", cab) or [0, 1300])[1])
        for f in glob.glob("/tmp/fs/*"): os.remove(f)
        open("/tmp/t/lib.py", "w").write(sh("git", "show", f"origin/{RAMA}:{D}lib.py").stdout)
        open("/tmp/t/orden.py", "w").write(visto)
        t0 = time.time()
        with open("/tmp/t/sale.txt", "w") as o:
            try:
                rc = subprocess.run(["python3", "-u", "/tmp/t/orden.py"], stdout=o, stderr=subprocess.STDOUT, timeout=tope).returncode
            except subprocess.TimeoutExpired: rc = "tiempo agotado"
        texto = open("/tmp/t/sale.txt", errors="replace").read() + f"\n[{rc}] {time.time() - t0:.0f} s"
        try: texto += "\n" + sh("python3", "-c", "import sys; sys.path.insert(0,'/tmp/t'); from lib import *; errores()", timeout=90).stdout
        except Exception as e: texto += f"\n(registro: {e})"
        fotos(nombre); dejar(nombre, texto)
    time.sleep(3)
