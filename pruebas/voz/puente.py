"""Ejecuta pruebas/emulador/orden.sh cada vez que cambia en la rama y deja lo que
sale como un «check» del commit: el texto y, si la orden escribió captura.jpg, la
imagen en base64. Así se maneja la tablet emulada sin publicar ficheros."""
import base64
import json
import os
import subprocess
import time

REPO = os.environ["GITHUB_REPOSITORY"]
SHA = os.environ["GITHUB_SHA"]
RAMA = os.environ.get("RAMA", "pruebas/emulador")
ORDEN = os.environ.get("ORDEN", "pruebas/emulador/orden.sh")


def sh(*a, **k):
    return subprocess.run(a, capture_output=True, text=True, **k)


def dejar(nombre, texto, imagen=None):
    cuerpo = {
        "name": nombre, "head_sha": SHA, "status": "completed", "conclusion": "neutral",
        "output": {"title": nombre, "summary": "```\n" + texto[-60000:] + "\n```"},
    }
    if imagen:
        cuerpo["output"]["text"] = imagen
    for intento in range(4):
        r = sh("gh", "api", "-X", "POST", f"repos/{REPO}/check-runs", "--input", "-", input=json.dumps(cuerpo))
        if r.returncode == 0:
            return
        print(r.stderr[-300:])
        time.sleep(3)


def reducida(ruta):
    """La captura, en JPEG y en base64, por debajo del tope de 65.535 letras."""
    for ancho, calidad in ((720, 60), (600, 50), (540, 40), (420, 35)):
        subprocess.run(["convert", ruta, "-resize", f"{ancho}x", "-quality", str(calidad), "/tmp/r.jpg"], check=False)
        if os.path.exists("/tmp/r.jpg"):
            b = base64.b64encode(open("/tmp/r.jpg", "rb").read()).decode()
            if len(b) < 65000:
                return b
    return None


visto = ""
fin = time.time() + 5 * 3600
dejar("tablet lista", sh("adb", "shell", "getprop ro.product.cpu.abilist; getprop ro.build.version.release; wm size; wm density; df -h /data | tail -1; free -m | head -2").stdout)
while time.time() < fin:
    sh("git", "fetch", "-q", "origin", RAMA)
    r = sh("git", "show", f"origin/{RAMA}:{ORDEN}")
    if r.returncode == 0 and r.stdout.strip() and r.stdout != visto:
        visto = r.stdout
        nombre = next((l[2:].strip() for l in visto.splitlines() if l.startswith("# ")), "orden")
        if nombre == "fin":
            break
        if os.path.exists("captura.png"):
            os.remove("captura.png")
        open("/tmp/orden.sh", "w").write(visto)
        t0 = time.time()
        try:
            s = subprocess.run(["bash", "/tmp/orden.sh"], capture_output=True, text=True, timeout=1500)
            texto = s.stdout + (("\n[error]\n" + s.stderr[-3000:]) if s.stderr.strip() else "") + f"\n[{s.returncode}] {time.time() - t0:.1f} s"
        except subprocess.TimeoutExpired as e:
            texto = (e.stdout or b"").decode("utf8", "replace")[-8000:] + "\n[tiempo agotado]"
        dejar(nombre, texto, reducida("captura.png") if os.path.exists("captura.png") else None)
    time.sleep(2)
