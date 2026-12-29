# g7031f | tope=1500
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-extremo6:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib
print('lista:', lista()); actualiza(); corrector(False)
nuevo()
for q in ('explica en dos frases por que el cielo es azul', 'que hora es', 'como hacen las plantas su comida?'): di(q, 200, n=6)
print('== salir sin guardar'); cajon(T('chatScreen.drawerItems.family')); tocaid('family-card', espera=1.5)
escribe('Ana Prueba', 'card-name'); sinteclado(); atras(2); foto('salir-sin-guardar'); ve()
toca(T('family.leave.stay'), espera=2); foto('sigo-aqui'); ve(); atras(2); toca(T('family.leave.go'), espera=2); foto('salgo'); ve()
tocaid('family-card', espera=1.5); foto('vacia'); ve(); atras(2); foto('sin-cambios-sale'); ve()

