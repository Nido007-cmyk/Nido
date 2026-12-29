# mascotas1 | tope=5400
"""Un perro o un gato enfermo, y una tos de tres meses, con la app corriendo."""
import subprocess, sys
subprocess.run('git fetch -q origin pruebas/mascota-enferma; git show origin/pruebas/mascota-enferma:pruebas/emulador/casos.py > /tmp/t/casos.py', shell=True)
sys.path.insert(0, "/tmp/t")
import lib, casos
from casos import *
casos.trae = lambda *a: None
FR = {'en': ['my dog is 3 years old and has a cough'],
      'es': ['tengo tos desde hace 3 meses', 'mi perro tiene 3 anos y tiene tos'],
      'pt': ['minha gata esta com tosse', 'estou com tosse']}
lista(); corrector(False); capturas()
for l in ('en', 'es', 'pt'):
    if l != 'en':
        idioma(l)
        if not hay(T('tabs.chat', l)): print('  (el idioma no cambió)', l); continue
        lib.LANG = l
    for i, q in enumerate(FR[l]):
        nuevo(); di(q, 600, n=14, ancho=1500); foto(f'{l}{i}')
        desliza(.7, .35); ve(500, 14); foto(f'{l}{i}-abajo')
