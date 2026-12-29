# pantallas-7d | tope=3500
import sys, subprocess, time; sys.path.insert(0, "/tmp/t")
def q(*a, t=60):
    t0 = time.time()
    try: r = subprocess.run(['adb', *a], capture_output=True, text=True, timeout=t, errors='replace'); print('$', *a, round(time.time() - t0, 1), 's', (r.stdout + r.stderr)[-500:].strip(), flush=True)
    except subprocess.TimeoutExpired: print('$', *a, 'NO CONTESTA en', t, 's', flush=True)
q('devices'); q('shell', 'getprop', 'ro.build.version.release'); q('shell', 'pm', 'list', 'packages', 'nido'); q('shell', 'uiautomator', 'dump', '/sdcard/u.xml'); q('logcat', '-d', '-t', '15')
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); capturas(); pantallas(); familia(); ajustes(); varios()
