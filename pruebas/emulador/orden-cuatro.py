# siete-cero-2 | tope=3000
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
subprocess.run('pkill -f "adb install"', shell=True); sh('pm', 'uninstall', P)
t0 = time.time(); print('lista:', lista(), round(time.time() - t0), 's'); corrector(False); capturas(); foto('listo'); ve(); arreglos(); papel(('escuela',), modelo=False); pantallas()
