# papel-ocho | tope=3000
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print("lista:", lista()); actualiza(); capturas(); corrector(False); papel(('escuela', 'desalojo'), modelo=False); aviso_papel(); amano()
