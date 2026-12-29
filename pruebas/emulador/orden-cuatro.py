# todo-7f | tope=3500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
atras(); mata(); sh('pm','uninstall',P); print('lista:', lista()); corrector(False); capturas(); pantallas(); familia(); arreglos(); varios()
