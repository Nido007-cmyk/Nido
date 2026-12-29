# mascota-4
# Permite capturas en Ajustes (de fábrica, NIDO las bloquea) y fotografía a NIDO en el inicio y en su editor.
set -u
rm -rf /tmp/fs
cd pruebas/emulador && APARATO=es python3 - <<'PY'
import sys, time
sys.path.insert(0, '.')
from lib2 import *
def limpio():
    for _ in range(5):
        time.sleep(2)
        if not quita_avisos(): break
mata(); abre(4); limpio()
pestana('settings'); time.sleep(2)
titulo = T('settings.screenCaptureTitle')
for _ in range(40):
    d = dump()
    N = [x for x in d if x['t'].startswith(titulo)]
    if N: break
    desliza(.8, .4, e=.8)
if N:
    y = centro(N[0]['b'])[1]
    S = [x for x in d if x['cls'] == 'Switch' and abs(centro(x['b'])[1] - y) < 120]
    print('fila:', N[0]['t'][:60], 'interruptor:', [(s['ck'], s['b']) for s in S])
    if S and not S[0]['ck']: pulsa(*centro(S[0]['b']), e=2)
    elif not S: pulsa(*centro(N[0]['b']), e=2)
    print('ahora:', [x['ck'] for x in dump() if x['cls'] == 'Switch' and abs(centro(x['b'])[1] - y) < 120])
else:
    print('(no encontré la fila de capturas)')
mata(); abre(4); limpio(); pestana('chat'); limpio(); time.sleep(6)
foto('inicio'); ve()
limpio(); toca(T('mascot.dressMe')); time.sleep(6); foto('editor'); ve(n=20)
pulsa(W // 2, int(H * .25), e=.25); foto('editor-salta')
time.sleep(2)
for p in ('hat', 'object', 'face'):
    if toca(T(f'mascot.parts.{p}')):
        time.sleep(2); foto('editor-' + p)
        desliza(.8, .35); time.sleep(1.5); foto('editor-' + p + '-abajo')
        arriba(3)
toca(T('mascot.parts.hat')); time.sleep(1.5)
toca('Sombrero: Campo', parte=False); time.sleep(3); foto('editor-con-sombrero-de-campo')
toca(T('mascot.parts.object')); time.sleep(1.5)
toca('En la mano: Taza'); time.sleep(3); foto('editor-con-taza')
atras(2); time.sleep(4); foto('inicio-vestido')
toca(T('mascot.dressMe')); time.sleep(4); toca(T('mascot.reset')); time.sleep(3); atras(2)
errores()
PY
python3 /tmp/manda.py
