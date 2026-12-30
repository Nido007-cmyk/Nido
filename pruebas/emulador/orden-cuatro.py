# respaldo-7 | tope=2400
import sys, subprocess; sys.path.insert(0, "/tmp/t")
open('/tmp/t/casos.py', 'w').write(subprocess.run(['git', 'show', 'origin/pruebas/emulador-siete:pruebas/emulador/casos.py'], capture_output=True, text=True).stdout)
from casos import *
import casos, lib

print('aparato:', AP, '| api:', SDK, '| idioma:', LANG)
print('apk de la corrida 52713754705:', trae(run='52713754705'))
monta()
capturas()
print('== respaldo: crear y Guardar en una carpeta (Android 7)')
B = lambda k: T('backup.' + k)
grupo('backup'); recorre('respaldo', 3); arriba(2)
baja_toca(B('createButton'), espera=8) or baja_toca(B('createNow'), espera=8)
foto('respaldo-creado'); ve(300, 20); revisa(dump(), 'respaldo')
toca(B('understood'), calla=True, espera=2) or toca(B('close'), calla=True, espera=2)
baja_toca(B('saveToDownloads'), espera=6)
time.sleep(3)
print('foco tras Guardar en una carpeta:', app())
print('== selector del sistema, tal como abre')
foto('carpeta'); ve(140, 40); print('TEXTOS:', textos(ancho=120, todo=True))
pulsa(int(W * 0.08), int(H * 0.075), e=2.5)
print('== cajon de raices (toque en el menu)')
foto('carpeta-cajon'); ve(140, 40); print('TEXTOS:', textos(ancho=120, todo=True))
sh('input', 'swipe', '1', str(H // 2), str(int(W * 0.75)), str(H // 2), '300'); time.sleep(2)
print('== cajon de raices (barrido desde el borde)')
foto('carpeta-cajon2'); ve(140, 40); print('TEXTOS:', textos(ancho=120, todo=True))
d = dump()
RAIZ = [x for x in d if re.search(r'(?i)storage|almacenamiento|internal|interno|emulated|sdk', x['t'])]
print('candidatos a almacenamiento del telefono:', [(x['t'], x['b'], x['c']) for x in RAIZ])
if RAIZ:
    pulsa(*centro(RAIZ[0]['b']), e=3)
    print('== dentro de la raiz elegida')
    foto('carpeta-raiz'); ve(140, 40); print('TEXTOS:', textos(ancho=120, todo=True))
    for q in ('Use this folder', 'USE THIS FOLDER', 'Usar esta carpeta', 'SELECT', 'Select', 'Allow', 'ALLOW', 'Permitir'):
        if toca(q, calla=True, espera=4): print('confirmado con:', q); break
    time.sleep(3)
    print('foco tras confirmar:', app())
    foto('guardado'); ve(200, 20)
    print('ficheros nido en /sdcard:', sh('find', '/sdcard', '-iname', '*nido*')[:600])
print('== fin de la prueba de respaldo en Android 7')
