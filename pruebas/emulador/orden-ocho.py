# aviso-9 | tope=1800
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); ve(); capturas(); aviso_papel()
print('== otro papel con el primero abierto'); print(cajon(T('chatScreen.drawerItems.paper'))); comparte('desalojo'); foto('segundo'); ve(); toca(T('incoming.files.paper.title')); espera_papel(); recorre('segundo-papel', 3); comparte('escuela'); toca(T('incoming.files.paper.title')); espera_papel(); arriba(8); recorre('tercero', 3)
amano()
