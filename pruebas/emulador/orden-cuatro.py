# siete-cero | tope=3300
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
subprocess.run('pkill -f "adb install"', shell=True)
apk = trae(); t0 = time.time()
r = subprocess.run(['adb', 'push', apk, '/data/local/tmp/n.apk'], capture_output=True, text=True, timeout=400); print('push', round(time.time() - t0), 's', (r.stdout + r.stderr)[-200:])
r = subprocess.run(['adb', 'shell', 'pm install -r -g /data/local/tmp/n.apk'], capture_output=True, text=True, timeout=900); print('install', round(time.time() - t0), 's', (r.stdout + r.stderr)[-300:]); sh('rm', '/data/local/tmp/n.apk')
t0 = time.time(); print('lista:', lista(), round(time.time() - t0), 's'); corrector(False); capturas(); foto('listo'); ve(); arreglos(); pantallas()
