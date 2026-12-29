# montar | tope=2400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
import threading, os
C = '''import sys; sys.path.insert(0, "/tmp/t"); from casos import *
import lib; lib._f[0] = %d
monta(); capturas(); print(sh('ip', '-4', 'addr', 'show', 'wlan0')); print('bt', sh('settings', 'get', 'global', 'bluetooth_on'))
'''
def uno(s, n):
    r = subprocess.run(['python3', '-u', '-c', C % n], env={**os.environ, 'ANDROID_SERIAL': s, 'APARATO': 'es'}, capture_output=True, text=True); print('#####', s, r.stdout[-9000:], r.stderr[-800:])
X = [threading.Thread(target=uno, args=a) for a in (('emulator-5554', 100), ('emulator-5556', 200))]
[x.start() for x in X]; [x.join() for x in X]
