# emparejar2 | tope=1500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
open('/tmp/t/dos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo:pruebas/emulador/dos.py'], capture_output=True, text=True).stdout)
from dos import *
C = {}
for s in (UNO, DOS): en(s); abre(); capturas(); aceptar_nido(); foto('nido'); C[s] = mi_codigo()
en(UNO); empareja(C[DOS]); print('  ', si(calla=True)); time.sleep(3); foto('emparejado'); recorre('contactos1', 6)
en(DOS); empareja(C[UNO]); print('  ', si(calla=True)); time.sleep(3); foto('emparejado'); recorre('contactos2', 6)
toca(T('nido.tabLink'), espera=2); recorre('enlace2', 6)
en(UNO); toca(T('nido.tabLink'), espera=2); recorre('enlace1', 3)
