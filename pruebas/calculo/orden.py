"""La medición de la rama del dictado, tal cual, para subir sus resultados."""
import base64, gzip, subprocess, sys
LG = sys.argv[1]
subprocess.run("git clone -q --depth 1 -b voz/dictado-mas-preciso https://github.com/Nido007-cmyk/Nido /tmp/dic; cd /tmp/dic; git log --oneline -1", shell=True, check=True)
subprocess.run(["python3", "-u", "/tmp/dic/scripts/dictation-bench.py", "--langs", LG, "--out", "/tmp/r.json"], check=True)
print("DATOS", base64.b64encode(gzip.compress(open("/tmp/r.json", "rb").read(), 9)).decode())
