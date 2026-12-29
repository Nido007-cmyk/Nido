# v883 | tope=1500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo4:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); corrector(False)
nuevo()
for q in ('cual es mi color favorito?', 'guarda una nota: pan', 'guarda una nota: pan', 'lee la nota pan', 'la segunda'): di(q, 60, n=5)
aviso_papel(); documentos()
nuevo(); di('a que hora abre el banco?', 200, n=6)
