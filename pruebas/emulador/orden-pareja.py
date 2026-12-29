# montar-b | tope=2400
import threading, os, subprocess
C = '''import sys; sys.path.insert(0, "/tmp/t"); open("/tmp/t/casos.py", "w").write(__import__("subprocess").run(["git", "show", "origin/pruebas/emulador-extremo2:pruebas/emulador/casos.py"], capture_output=True, text=True).stdout); from casos import *
import lib; lib._f[0] = %d
monta(); capturas()
'''
def uno(s, n):
    r = subprocess.run(['python3', '-u', '-c', C % n], env={**os.environ, 'ANDROID_SERIAL': s, 'APARATO': 'es'}, capture_output=True, text=True); print('#####', s, r.stdout[-9000:], r.stderr[-800:])
X = [threading.Thread(target=uno, args=a) for a in (('emulator-5554', 100), ('emulator-5556', 200))]
[x.start() for x in X]; [x.join() for x in X]
