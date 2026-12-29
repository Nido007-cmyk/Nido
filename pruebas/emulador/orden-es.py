# vuelta-es3 | tope=4000
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); capturas(); traductor(); familia(); amano(); documentos(); charla(); telefono(); avisos(); urgencias(); saber(); varios(); medida()
