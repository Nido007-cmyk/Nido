# foto-siete | tope=900
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); capturas(); papel(('escuela',), modelo=False); foto('fin')
nuevo(); di('my toddler ate grandmas pills', 60, n=4)
